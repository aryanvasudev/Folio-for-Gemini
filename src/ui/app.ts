import {
  applyPresetById,
  folioSettingsStorage,
  getAllPresets,
  migrateAndSanitizeSettings,
  uploadedFontsStorage,
} from '../storage/settings';
import { syncUploadedFontFace, uploadedFontCssFamily } from '../styles/fonts';
import { deriveFullSurfacePalette } from '../styles/theme';
import { DEFAULT_SETTINGS, type FolioSettings, type UploadedFontRecord } from '../types/settings';
import { createSliderRow, el } from './components';
import './styles.css';
import {
  renderBackupTab,
  renderCleanTab,
  renderColorsTab,
  renderLayoutTab,
  renderPresetsTab,
  renderTypeTab,
  type TabId,
  type UiTabContext,
} from './tabs';

export interface MountFolioUiOptions {
  mode: 'popup' | 'sidepanel';
  onOpenSidePanel?: () => Promise<void> | void;
}

const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'presets', label: 'Presets' },
  { id: 'type', label: 'Type' },
  { id: 'colors', label: 'Colors' },
  { id: 'layout', label: 'Layout' },
  { id: 'clean', label: 'Clean' },
  { id: 'backup', label: 'Backup' },
];

function resolveSpecimenFontFamily(
  settings: FolioSettings,
  uploadedFonts: UploadedFontRecord[],
): string {
  const { fontSource, fontName, customOsFont, googleFontName, uploadedFontId } = settings.typography;
  if (fontSource === 'os' && customOsFont.trim()) {
    return `"${customOsFont.trim()}", var(--ui-font-sans)`;
  }
  if (fontSource === 'uploaded' && uploadedFontId) {
    const match = uploadedFonts.find((f) => f.id === uploadedFontId);
    if (match) {
      return `"${uploadedFontCssFamily(match.id)}", var(--ui-font-sans)`;
    }
  }
  if (fontSource === 'google' && googleFontName.trim()) {
    return `"${googleFontName.trim()}", var(--ui-font-sans)`;
  }
  if (fontSource === 'bundled') {
    return `"Folio Specimen ${fontName}", var(--ui-font-sans)`;
  }
  return 'var(--ui-font-sans)';
}

function createSpecimenCard(
  settings: FolioSettings,
  uploadedFonts: UploadedFontRecord[],
): HTMLElement {
  const useCustom = settings.colors.useCustomColors;
  const bg = useCustom ? settings.colors.backgroundColor : '#1A1917';
  const fg = useCustom ? settings.colors.textColor : '#E6DFD3';
  const palette = deriveFullSurfacePalette(bg, fg);
  const fontFamily = resolveSpecimenFontFamily(settings, uploadedFonts);

  const sampleStyle = [
    `font-family: ${fontFamily}`,
    `font-size: ${Math.min(18, Math.max(13, settings.typography.fontSizePx * 0.88))}px`,
    `font-weight: ${settings.typography.fontWeight}`,
    `line-height: 1.35`,
    `letter-spacing: ${settings.typography.letterSpacingEm}em`,
  ].join(';');

  const cardStyle = [
    `background-color: ${palette.bgBase}`,
    `color: ${palette.textPrimary}`,
    `border-color: ${palette.borderSubtle}`,
  ].join(';');

  const swatches = el(
    'div',
    { class: 'folio-specimen-swatches' },
    ...[palette.bgBase, palette.bgSurface, palette.bgComposer, palette.bgCode].map((c) =>
      el('span', { class: 'folio-swatch-chip', style: `background:${c}` }),
    ),
  );

  const badgeText = settings.enabled
    ? useCustom
      ? `${palette.contrastRatio}:1`
      : 'Native palette'
    : 'Paused';

  const activeFontLabel =
    settings.typography.fontSource === 'os' && settings.typography.customOsFont
      ? settings.typography.customOsFont
      : settings.typography.fontSource === 'google' && settings.typography.googleFontName
        ? settings.typography.googleFontName
        : settings.typography.fontName;

  return el(
    'div',
    { class: 'folio-specimen', style: cardStyle },
    el(
      'div',
      { class: 'folio-specimen-top' },
      el('p', { class: 'folio-specimen-sample', style: sampleStyle }, 'The clarity of quiet ink on calm paper.'),
      el('span', { class: 'folio-specimen-badge' }, badgeText),
    ),
    el(
      'div',
      { class: 'folio-specimen-meta' },
      el('span', undefined, `${activeFontLabel} ${settings.typography.fontSizePx}px`),
      swatches,
    ),
  );
}

export async function mountFolioUi(
  container: HTMLElement,
  options: MountFolioUiOptions,
): Promise<() => void> {
  document.body.classList.add(`mode-${options.mode}`);

  let settings = migrateAndSanitizeSettings(await folioSettingsStorage.getValue());
  let uploadedFonts = await uploadedFontsStorage.getValue();
  let activeTab: TabId = 'presets';
  let editingPresetId: string | null = null;
  let resetConfirmArmed = false;
  let notice: { kind: 'ok' | 'warn' | 'error'; text: string } | null = null;
  let writeTimer: ReturnType<typeof setTimeout> | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let isLocalPendingWrite = false;

  const scheduleStorageWrite = (next: FolioSettings, immediate: boolean) => {
    if (writeTimer !== null) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    const flush = async () => {
      isLocalPendingWrite = true;
      try {
        await folioSettingsStorage.setValue(migrateAndSanitizeSettings(next));
      } finally {
        isLocalPendingWrite = false;
      }
    };
    if (immediate) {
      void flush();
    } else {
      // Debounce rapid slider drags to stay safely within chrome.storage.sync write rate limits
      writeTimer = setTimeout(() => {
        writeTimer = null;
        void flush();
      }, 180);
    }
  };

  const syncActiveUploadedSpecimen = () => {
    const match =
      settings.typography.fontSource === 'uploaded' && settings.typography.uploadedFontId
        ? uploadedFonts.find((f) => f.id === settings.typography.uploadedFontId) ?? null
        : null;
    syncUploadedFontFace(document, match);
  };

  let specimenSlot = createSpecimenCard(settings, uploadedFonts);

  const refreshSpecimenOnly = () => {
    syncActiveUploadedSpecimen();
    const nextSpecimen = createSpecimenCard(settings, uploadedFonts);
    specimenSlot.replaceWith(nextSpecimen);
    specimenSlot = nextSpecimen;
  };

  const tabContext: UiTabContext = {
    get settings() {
      return settings;
    },
    get uploadedFonts() {
      return uploadedFonts;
    },
    previewUpdate: (mutator) => {
      settings = migrateAndSanitizeSettings(mutator(settings));
      refreshSpecimenOnly();
      scheduleStorageWrite(settings, false);
    },
    commitUpdate: (mutator) => {
      settings = migrateAndSanitizeSettings(mutator(settings));
      resetConfirmArmed = false;
      render();
      scheduleStorageWrite(settings, true);
    },
    saveUploadedFont: async (record) => {
      const next = [...uploadedFonts.filter((f) => f.id !== record.id), record];
      uploadedFonts = next;
      await uploadedFontsStorage.setValue(next);
      render();
    },
    deleteUploadedFont: async (id) => {
      const next = uploadedFonts.filter((f) => f.id !== id);
      uploadedFonts = next;
      await uploadedFontsStorage.setValue(next);
      if (settings.typography.uploadedFontId === id) {
        settings = migrateAndSanitizeSettings({
          ...settings,
          typography: { ...settings.typography, fontSource: 'bundled', uploadedFontId: null },
        });
        scheduleStorageWrite(settings, true);
      }
      render();
    },
    setNotice: (kind, text) => {
      notice = { kind, text };
      if (noticeTimer !== null) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => {
        notice = null;
        render();
      }, 4500);
      render();
    },
  };

  const renderPopupBody = (): HTMLElement => {
    const wrap = el('div', { class: 'folio-body' });
    const allPresets = getAllPresets(settings);
    const presetSelect = el(
      'select',
      { class: 'folio-select', 'aria-label': 'Active preset' },
      el('option', { value: '', selected: settings.activePresetId === null }, 'Custom (unsaved)'),
      ...allPresets.map((p) =>
        el('option', { value: p.id, selected: settings.activePresetId === p.id }, p.name),
      ),
    ) as HTMLSelectElement;

    presetSelect.addEventListener('change', () => {
      if (!presetSelect.value) return;
      tabContext.commitUpdate((curr) => applyPresetById(curr, presetSelect.value));
    });

    wrap.append(
      el(
        'section',
        { class: 'folio-section' },
        el('div', { class: 'folio-section-title' }, el('span', undefined, 'Preset')),
        presetSelect,
      ),
      el(
        'section',
        { class: 'folio-section' },
        createSliderRow({
          id: 'popup-font-size',
          label: 'Font size',
          min: 12,
          max: 26,
          step: 0.5,
          value: settings.typography.fontSizePx,
          formatValue: (v) => `${v}px`,
          onLiveInput: (v) =>
            tabContext.previewUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              typography: { ...curr.typography, fontSizePx: v },
            })),
          onCommit: (v) =>
            tabContext.commitUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              typography: { ...curr.typography, fontSizePx: v },
            })),
        }),
        createSliderRow({
          id: 'popup-chat-width',
          label: 'Conversation width',
          min: 45,
          max: 98,
          step: 1,
          value: settings.layout.chatMaxWidthPercent,
          formatValue: (v) => `${v}%`,
          onLiveInput: (v) =>
            tabContext.previewUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              layout: { ...curr.layout, chatMaxWidthPercent: v },
            })),
          onCommit: (v) =>
            tabContext.commitUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              layout: { ...curr.layout, chatMaxWidthPercent: v },
            })),
        }),
        createSliderRow({
          id: 'popup-brightness',
          label: 'Brightness',
          min: 60,
          max: 140,
          step: 1,
          value: settings.filters.brightness,
          formatValue: (v) => `${v}%`,
          onLiveInput: (v) =>
            tabContext.previewUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              filters: { ...curr.filters, brightness: v },
            })),
          onCommit: (v) =>
            tabContext.commitUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              filters: { ...curr.filters, brightness: v },
            })),
        }),
      ),
    );
    return wrap;
  };

  const render = () => {
    const shell = el('div', { class: 'folio-shell' });

    const masterBtn = el(
      'button',
      {
        type: 'button',
        class: 'folio-pill-btn',
        'aria-pressed': settings.enabled ? 'true' : 'false',
        title: 'Toggle Folio on or off (Alt+Shift+F)',
      },
      el('span', { class: 'folio-status-dot' }),
      settings.enabled ? 'Active' : 'Paused',
    );
    masterBtn.addEventListener('click', () => {
      tabContext.commitUpdate((curr) => ({ ...curr, enabled: !curr.enabled }));
    });

    const focusBtn = el(
      'button',
      {
        type: 'button',
        class: 'folio-pill-btn is-focus',
        'aria-pressed': settings.focusMode ? 'true' : 'false',
        title: 'Toggle Focus Mode (Alt+Shift+M)',
      },
      el('span', { class: 'folio-status-dot' }),
      'Focus',
    );
    focusBtn.addEventListener('click', () => {
      tabContext.commitUpdate((curr) => ({
        ...curr,
        enabled: true,
        activePresetId: null,
        focusMode: !curr.focusMode,
      }));
    });

    syncActiveUploadedSpecimen();
    specimenSlot = createSpecimenCard(settings, uploadedFonts);

    const header = el(
      'header',
      { class: 'folio-header' },
      el(
        'div',
        { class: 'folio-header-row' },
        el(
          'div',
          { class: 'folio-brand' },
          el('h1', { class: 'folio-brand-title' }, 'Folio'),
          el('span', { class: 'folio-brand-sub' }, 'for Gemini'),
        ),
        el('div', { class: 'folio-header-actions' }, focusBtn, masterBtn),
      ),
      specimenSlot,
    );

    if (options.mode === 'sidepanel') {
      const tabBar = el(
        'nav',
        { class: 'folio-tabs', role: 'tablist', 'aria-label': 'Folio settings sections' },
        ...TABS.map((t) => {
          const btn = el(
            'button',
            {
              type: 'button',
              role: 'tab',
              class: 'folio-tab-btn',
              'aria-selected': activeTab === t.id ? 'true' : 'false',
            },
            t.label,
          );
          btn.addEventListener('click', () => {
            activeTab = t.id;
            editingPresetId = null;
            resetConfirmArmed = false;
            render();
          });
          return btn;
        }),
      );
      header.append(tabBar);
    }

    shell.append(header);

    if (notice) {
      shell.append(
        el(
          'div',
          { class: 'folio-body', style: 'padding-bottom:0' },
          el('div', { class: `folio-banner is-${notice.kind}`, role: 'status' }, notice.text),
        ),
      );
    }

    if (options.mode === 'popup') {
      shell.append(renderPopupBody());
      const openSidePanelBtn = el(
        'button',
        { type: 'button', class: 'folio-btn is-primary is-full' },
        'Open side panel',
      );
      openSidePanelBtn.addEventListener('click', async () => {
        await options.onOpenSidePanel?.();
      });

      shell.append(
        el(
          'footer',
          { class: 'folio-popup-footer' },
          openSidePanelBtn,
          el(
            'div',
            { class: 'folio-kbd-hint' },
            el('span', undefined, 'Toggle: Alt+Shift+F'),
            el('span', undefined, 'Focus: Alt+Shift+M'),
          ),
        ),
      );
    } else {
      const editingState = {
        id: editingPresetId,
        set: (id: string | null) => {
          editingPresetId = id;
          render();
        },
      };
      const resetState = {
        armed: resetConfirmArmed,
        set: (v: boolean) => {
          resetConfirmArmed = v;
          render();
        },
      };

      const content =
        activeTab === 'presets'
          ? renderPresetsTab(tabContext, editingState)
          : activeTab === 'type'
            ? renderTypeTab(tabContext)
            : activeTab === 'colors'
              ? renderColorsTab(tabContext)
              : activeTab === 'layout'
                ? renderLayoutTab(tabContext)
                : activeTab === 'clean'
                  ? renderCleanTab(tabContext)
                  : renderBackupTab(tabContext, resetState);

      shell.append(content);
    }

    container.replaceChildren(shell);
  };

  render();

  const unwatchSettings = folioSettingsStorage.watch((next) => {
    if (isLocalPendingWrite || writeTimer !== null) return;
    settings = migrateAndSanitizeSettings(next ?? DEFAULT_SETTINGS);
    render();
  });

  const unwatchFonts = uploadedFontsStorage.watch((nextFonts) => {
    uploadedFonts = Array.isArray(nextFonts) ? nextFonts : [];
    render();
  });

  return () => {
    if (writeTimer !== null) clearTimeout(writeTimer);
    if (noticeTimer !== null) clearTimeout(noticeTimer);
    unwatchSettings();
    unwatchFonts();
  };
}
