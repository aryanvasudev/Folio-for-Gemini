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
import {
  createButton,
  createGroup,
  createIconSprite,
  createMasterSwitch,
  createSelect,
  createSliderRow,
  el,
} from './components';
import './styles.css';
import {
  renderBackupTab,
  renderCleanTab,
  renderColorsTab,
  renderLayoutTab,
  renderPresetsTab,
  renderTypeTab,
  type CommitOptions,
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
    return `"${customOsFont.trim()}", var(--font-sans)`;
  }
  if (fontSource === 'uploaded' && uploadedFontId) {
    const match = uploadedFonts.find((f) => f.id === uploadedFontId);
    if (match) {
      return `"${uploadedFontCssFamily(match.id)}", var(--font-sans)`;
    }
  }
  if (fontSource === 'google' && googleFontName.trim()) {
    return `"${googleFontName.trim()}", var(--font-sans)`;
  }
  if (fontSource === 'bundled') {
    return `"Folio Specimen ${fontName}", var(--font-sans)`;
  }
  return 'var(--font-sans)';
}

function getWcagRating(ratio: number): string {
  if (ratio >= 7) return 'AAA';
  if (ratio >= 4.5) return 'AA';
  return 'Low';
}

function createSpecimenController(): {
  root: HTMLElement;
  update: (settings: FolioSettings, uploadedFonts: UploadedFontRecord[]) => void;
} {
  const sampleEl = el(
    'p',
    { class: 'ui-specimen-sample' },
    'The clarity of quiet ink on calm paper.',
  );
  const fontEl = el('span', { class: 'ui-specimen-font' });
  const sizeEl = el('span', { class: 'ui-specimen-size' });
  const chipEls = [0, 1, 2, 3].map(() => el('span', { class: 'ui-palette-chip' }));
  const badgeEl = el('span', { class: 'ui-contrast-badge' });

  const root = el(
    'div',
    { class: 'ui-specimen' },
    sampleEl,
    el(
      'div',
      { class: 'ui-specimen-foot' },
      el('div', { class: 'ui-specimen-info' }, fontEl, sizeEl),
      el(
        'div',
        { class: 'ui-specimen-right' },
        el('div', { class: 'ui-chip-row', 'aria-hidden': 'true' }, ...chipEls),
        badgeEl,
      ),
    ),
  );

  const update = (settings: FolioSettings, uploadedFonts: UploadedFontRecord[]) => {
    const useCustom = settings.colors.useCustomColors;
    const fontFamily = resolveSpecimenFontFamily(settings, uploadedFonts);
    const previewSize = Math.min(22, Math.max(12, settings.typography.fontSizePx));
    const previewLineHeight = Math.min(2.1, Math.max(1.2, settings.typography.lineHeight));

    root.classList.toggle('is-paused', !settings.enabled);
    root.style.setProperty('--spec-font', fontFamily);
    root.style.setProperty('--spec-size', `${previewSize}px`);
    root.style.setProperty('--spec-weight', String(settings.typography.fontWeight));
    root.style.setProperty('--spec-lh', String(previewLineHeight));
    root.style.setProperty('--spec-ls', `${settings.typography.letterSpacingEm}em`);

    if (useCustom) {
      const palette = deriveFullSurfacePalette(
        settings.colors.backgroundColor,
        settings.colors.textColor,
      );
      root.style.setProperty('--spec-bg', palette.bgBase);
      root.style.setProperty('--spec-fg', palette.textPrimary);
      root.style.setProperty('--spec-border', palette.borderSubtle);

      const chipColors = [
        palette.bgBase,
        palette.bgSurface,
        palette.textPrimary,
        palette.accentSolid,
      ];
      chipEls.forEach((chip, idx) => {
        chip.style.background = chipColors[idx] ?? 'transparent';
        chip.hidden = false;
      });

      badgeEl.textContent = settings.enabled
        ? `${getWcagRating(palette.contrastRatio)} ${palette.contrastRatio}:1`
        : 'Paused';
    } else {
      root.style.removeProperty('--spec-bg');
      root.style.removeProperty('--spec-fg');
      root.style.removeProperty('--spec-border');

      const nativeChips = ['var(--bg-base)', 'var(--bg-raised)', 'var(--text-ink)', 'var(--accent-foil)'];
      chipEls.forEach((chip, idx) => {
        chip.style.background = nativeChips[idx] ?? 'transparent';
        chip.hidden = false;
      });
      badgeEl.textContent = settings.enabled ? 'Native' : 'Paused';
    }

    const activeFontLabel =
      settings.typography.fontSource === 'os' && settings.typography.customOsFont
        ? settings.typography.customOsFont
        : settings.typography.fontSource === 'google' && settings.typography.googleFontName
          ? settings.typography.googleFontName
          : settings.typography.fontName;

    fontEl.textContent = activeFontLabel;
    sizeEl.textContent = `${settings.typography.fontSizePx} px`;
  };

  return { root, update };
}

export async function mountFolioUi(
  container: HTMLElement,
  options: MountFolioUiOptions,
): Promise<() => void> {
  document.documentElement.classList.add(`mode-${options.mode}`);
  document.body.classList.add(`mode-${options.mode}`);

  let settings = migrateAndSanitizeSettings(await folioSettingsStorage.getValue());
  let uploadedFonts = await uploadedFontsStorage.getValue();
  let activeTab: TabId = 'presets';
  let editingPresetId: string | null = null;
  let resetConfirmArmed = false;
  let writeTimer: ReturnType<typeof setTimeout> | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let previewRafId: number | null = null;
  let pendingFrameCallback: (() => void) | null = null;
  let isLocalPendingWrite = false;

  const syncActiveUploadedSpecimen = () => {
    const match =
      settings.typography.fontSource === 'uploaded' && settings.typography.uploadedFontId
        ? uploadedFonts.find((f) => f.id === settings.typography.uploadedFontId) ?? null
        : null;
    syncUploadedFontFace(document, match);
  };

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
      // Debounce rapid slider drags to stay within chrome.storage.sync write rate limits
      writeTimer = setTimeout(() => {
        writeTimer = null;
        void flush();
      }, 180);
    }
  };

  const specimen = createSpecimenController();
  const masterSwitch = createMasterSwitch({
    id: 'folio-master-switch',
    checked: settings.enabled,
    onChange: (checked) => {
      tabContext.commitUpdate((curr) => ({ ...curr, enabled: checked }), { skipPanelRender: true });
    },
  });

  const toastEl = el('div', { class: 'ui-toast', role: 'status', 'aria-live': 'polite', hidden: true });
  const toastSlot = el('div', { class: 'ui-toast-slot' }, toastEl);

  const showNotice = (kind: 'ok' | 'warn' | 'error', text: string) => {
    toastEl.className = `ui-toast is-${kind}`;
    toastEl.textContent = text;
    toastEl.hidden = false;
    if (noticeTimer !== null) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      toastEl.hidden = true;
      noticeTimer = null;
    }, 4000);
  };

  const flushPreviewFrame = () => {
    previewRafId = null;
    syncActiveUploadedSpecimen();
    specimen.update(settings, uploadedFonts);
    pendingFrameCallback?.();
    pendingFrameCallback = null;
  };

  const requestPreviewFrame = (onFrame?: () => void) => {
    if (onFrame) pendingFrameCallback = onFrame;
    if (previewRafId !== null) return;
    if (typeof requestAnimationFrame === 'function') {
      previewRafId = requestAnimationFrame(flushPreviewFrame);
    } else {
      flushPreviewFrame();
    }
  };

  let renderActiveView = () => {};

  const tabContext: UiTabContext = {
    get settings() {
      return settings;
    },
    get uploadedFonts() {
      return uploadedFonts;
    },
    previewUpdate: (mutator, onFrame) => {
      settings = migrateAndSanitizeSettings(mutator(settings));
      requestPreviewFrame(onFrame);
      scheduleStorageWrite(settings, false);
    },
    commitUpdate: (mutator, opts?: CommitOptions) => {
      settings = migrateAndSanitizeSettings(mutator(settings));
      resetConfirmArmed = false;
      masterSwitch.setChecked(settings.enabled);
      syncActiveUploadedSpecimen();
      specimen.update(settings, uploadedFonts);
      if (!opts?.skipPanelRender) {
        renderActiveView();
      }
      scheduleStorageWrite(settings, true);
    },
    saveUploadedFont: async (record) => {
      const next = [...uploadedFonts.filter((f) => f.id !== record.id), record];
      uploadedFonts = next;
      await uploadedFontsStorage.setValue(next);
      syncActiveUploadedSpecimen();
      specimen.update(settings, uploadedFonts);
      renderActiveView();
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
      syncActiveUploadedSpecimen();
      specimen.update(settings, uploadedFonts);
      renderActiveView();
    },
    setNotice: showNotice,
  };

  const header = el(
    'header',
    { class: 'ui-header' },
    el(
      'div',
      { class: 'ui-header-top' },
      el(
        'div',
        { class: 'ui-wordmark' },
        el('h1', { class: 'ui-wordmark-title' }, 'Folio'),
        el('span', { class: 'ui-wordmark-sub' }, 'for Gemini'),
      ),
      masterSwitch.root,
    ),
    specimen.root,
  );

  const main = el('main', { class: 'ui-main' });
  const shell = el('div', { class: 'ui-shell' }, createIconSprite(), header, main);

  if (options.mode === 'popup') {
    const popupPanel = el('div', { class: 'ui-panel' });
    main.append(popupPanel);

    const openSidePanelBtn = createButton({
      label: 'Open side panel',
      variant: 'primary',
      full: true,
      onClick: () => {
        void options.onOpenSidePanel?.();
      },
    });

    shell.append(
      el(
        'footer',
        { class: 'ui-popup-footer' },
        openSidePanelBtn,
        el('span', { class: 'ui-shortcut' }, 'Shortcut: Alt+Shift+F'),
      ),
    );

    renderActiveView = () => {
      const allPresets = getAllPresets(settings);
      const quickGroup = createGroup(
        'Quick adjustments',
        null,
        createSliderRow({
          id: 'popup-font-size',
          label: 'Font size',
          min: 12,
          max: 26,
          step: 0.5,
          value: settings.typography.fontSizePx,
          formatValue: (v) => `${v} px`,
          onLiveInput: (v) =>
            tabContext.previewUpdate((curr) => ({
              ...curr,
              activePresetId: null,
              typography: { ...curr.typography, fontSizePx: v },
            })),
          onCommit: (v) =>
            tabContext.commitUpdate(
              (curr) => ({
                ...curr,
                activePresetId: null,
                typography: { ...curr.typography, fontSizePx: v },
              }),
              { skipPanelRender: true },
            ),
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
            tabContext.commitUpdate(
              (curr) => ({
                ...curr,
                activePresetId: null,
                layout: { ...curr.layout, chatMaxWidthPercent: v },
              }),
              { skipPanelRender: true },
            ),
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
            tabContext.commitUpdate(
              (curr) => ({
                ...curr,
                activePresetId: null,
                filters: { ...curr.filters, brightness: v },
              }),
              { skipPanelRender: true },
            ),
        }),
      );

      popupPanel.replaceChildren(
        el(
          'div',
          { class: 'ui-popup-preset' },
          el('label', { class: 'ui-label', for: 'popup-preset-select' }, 'Preset'),
          createSelect({
            id: 'popup-preset-select',
            ariaLabel: 'Active preset',
            options: [
              {
                value: '',
                label: 'Custom (unsaved)',
                selected: settings.activePresetId === null,
              },
              ...allPresets.map((p) => ({
                value: p.id,
                label: p.name,
                selected: settings.activePresetId === p.id,
              })),
            ],
            onChange: (value) => {
              if (!value) return;
              tabContext.commitUpdate((curr) => applyPresetById(curr, value));
            },
          }).wrap,
        ),
        quickGroup,
      );
    };
  } else {
    const tabIndicator = el('span', { class: 'ui-tab-indicator', 'aria-hidden': 'true' });
    const tabButtons = new Map<TabId, HTMLButtonElement>();
    const tabPanels = new Map<TabId, HTMLElement>();

    const tabBar = el('nav', {
      class: 'ui-tabs',
      role: 'tablist',
      'aria-label': 'Folio settings sections',
    });

    const activateTab = (nextId: TabId, focusTab = false) => {
      activeTab = nextId;
      editingPresetId = null;
      resetConfirmArmed = false;

      const idx = Math.max(0, TABS.findIndex((t) => t.id === nextId));
      tabBar.style.setProperty('--tab-index', String(idx));

      for (const t of TABS) {
        const btn = tabButtons.get(t.id);
        const selected = t.id === nextId;
        if (btn) {
          btn.setAttribute('aria-selected', selected ? 'true' : 'false');
          btn.setAttribute('tabindex', selected ? '0' : '-1');
          if (selected && focusTab) btn.focus();
        }
      }
      renderActiveView();
    };

    TABS.forEach((t, index) => {
      const btn = el(
        'button',
        {
          id: `folio-tab-${t.id}`,
          type: 'button',
          role: 'tab',
          class: 'ui-tab',
          'aria-selected': index === 0 ? 'true' : 'false',
          'aria-controls': `folio-panel-${t.id}`,
          tabindex: index === 0 ? '0' : '-1',
        },
        t.label,
      ) as HTMLButtonElement;

      btn.addEventListener('click', () => activateTab(t.id));
      tabButtons.set(t.id, btn);
      tabBar.append(btn);

      const panel = el('div', {
        id: `folio-panel-${t.id}`,
        class: 'ui-panel',
        role: 'tabpanel',
        'aria-labelledby': `folio-tab-${t.id}`,
        hidden: index !== 0,
      });
      tabPanels.set(t.id, panel);
      main.append(panel);
    });

    tabBar.append(tabIndicator);
    tabBar.style.setProperty('--tab-index', '0');

    tabBar.addEventListener('keydown', (e) => {
      const currIdx = TABS.findIndex((t) => t.id === activeTab);
      if (currIdx < 0) return;
      let nextIdx = currIdx;
      if (e.key === 'ArrowRight') nextIdx = (currIdx + 1) % TABS.length;
      else if (e.key === 'ArrowLeft') nextIdx = (currIdx - 1 + TABS.length) % TABS.length;
      else if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = TABS.length - 1;
      else return;

      e.preventDefault();
      const target = TABS[nextIdx];
      if (target) activateTab(target.id, true);
    });

    header.append(tabBar);

    const editingState = {
      get id() {
        return editingPresetId;
      },
      set: (id: string | null) => {
        editingPresetId = id;
        renderActiveView();
      },
    };
    const resetState = {
      get armed() {
        return resetConfirmArmed;
      },
      set: (v: boolean) => {
        resetConfirmArmed = v;
        renderActiveView();
      },
    };

    const buildActiveTabContent = (tabId: TabId): HTMLElement => {
      switch (tabId) {
        case 'presets':
          return renderPresetsTab(tabContext, editingState);
        case 'type':
          return renderTypeTab(tabContext);
        case 'colors':
          return renderColorsTab(tabContext);
        case 'layout':
          return renderLayoutTab(tabContext);
        case 'clean':
          return renderCleanTab(tabContext);
        case 'backup':
          return renderBackupTab(tabContext, resetState);
      }
    };

    renderActiveView = () => {
      for (const t of TABS) {
        const panel = tabPanels.get(t.id);
        if (!panel) continue;
        if (t.id === activeTab) {
          panel.hidden = false;
          panel.replaceChildren(buildActiveTabContent(t.id));
        } else {
          panel.hidden = true;
          panel.replaceChildren();
        }
      }
    };
  }

  shell.append(toastSlot);
  syncActiveUploadedSpecimen();
  specimen.update(settings, uploadedFonts);
  renderActiveView();
  container.replaceChildren(shell);

  const unwatchSettings = folioSettingsStorage.watch((next) => {
    if (isLocalPendingWrite || writeTimer !== null) return;
    settings = migrateAndSanitizeSettings(next ?? DEFAULT_SETTINGS);
    masterSwitch.setChecked(settings.enabled);
    syncActiveUploadedSpecimen();
    specimen.update(settings, uploadedFonts);
    renderActiveView();
  });

  const unwatchFonts = uploadedFontsStorage.watch((nextFonts) => {
    uploadedFonts = Array.isArray(nextFonts) ? nextFonts : [];
    syncActiveUploadedSpecimen();
    specimen.update(settings, uploadedFonts);
    renderActiveView();
  });

  return () => {
    if (writeTimer !== null) clearTimeout(writeTimer);
    if (noticeTimer !== null) clearTimeout(noticeTimer);
    if (previewRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(previewRafId);
    }
    unwatchSettings();
    unwatchFonts();
  };
}
