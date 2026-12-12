import { browser } from 'wxt/browser';
import {
  applyPresetById,
  folioSettingsStorage,
  getAllPresets,
  migrateAndSanitizeSettings,
  uploadedFontsStorage,
} from '../storage/settings';
import {
  checkForUpdates,
  dismissUpdate,
  getVisibleUpdate,
  sanitizeUpdateState,
  updateStateStorage,
  type UpdateState,
} from '../storage/updates';
import { syncUploadedFontFace, uploadedFontCssFamily } from '../styles/fonts';
import { deriveFullSurfacePalette } from '../styles/theme';
import { DEFAULT_SETTINGS, type FolioSettings, type UploadedFontRecord } from '../types/settings';
import {
  createBrandIcon,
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
  return `"Folio Specimen ${fontName}", var(--font-sans)`;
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

  let lastColorKey = '';
  let lastTypoKey = '';

  const update = (settings: FolioSettings, uploadedFonts: UploadedFontRecord[]) => {
    const useCustom = settings.colors.useCustomColors;
    const fontFamily = resolveSpecimenFontFamily(settings, uploadedFonts);
    const previewSize = Math.min(22, Math.max(12, settings.typography.fontSizePx));
    const previewLineHeight = Math.min(2.1, Math.max(1.2, settings.typography.lineHeight));

    const activeFontLabel =
      settings.typography.fontSource === 'os' && settings.typography.customOsFont
        ? settings.typography.customOsFont
        : settings.typography.fontSource === 'google' && settings.typography.googleFontName
          ? settings.typography.googleFontName
          : settings.typography.fontName;

    const nextTypoKey = `${settings.enabled}|${fontFamily}|${settings.typography.fontSizePx}|${settings.typography.fontWeight}|${previewLineHeight}|${settings.typography.letterSpacingEm}|${activeFontLabel}`;
    if (nextTypoKey !== lastTypoKey) {
      lastTypoKey = nextTypoKey;
      root.classList.toggle('is-paused', !settings.enabled);
      root.style.setProperty('--spec-font', fontFamily);
      root.style.setProperty('--spec-size', `${previewSize}px`);
      root.style.setProperty('--spec-weight', String(settings.typography.fontWeight));
      root.style.setProperty('--spec-lh', String(previewLineHeight));
      root.style.setProperty('--spec-ls', `${settings.typography.letterSpacingEm}em`);
      fontEl.textContent = activeFontLabel;
      sizeEl.textContent = `${settings.typography.fontSizePx} px`;
    }

    const nextColorKey = `${settings.enabled}|${useCustom}|${settings.colors.backgroundColor}|${settings.colors.textColor}`;
    if (nextColorKey === lastColorKey) return;
    lastColorKey = nextColorKey;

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
  };

  return { root, update };
}

function openExternalUrl(url: string): void {
  try {
    if (browser.tabs?.create) {
      void browser.tabs.create({ url });
      return;
    }
  } catch {
    // Fallback to window.open in test or restricted environments
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

function createUpdateBannerController(): {
  root: HTMLElement;
  update: (state: UpdateState) => void;
} {
  const titleEl = el('strong', { class: 'ui-update-title' });
  const hintEl = el('p', { class: 'ui-update-hint' });
  let currentUrl = '';
  let currentVersion = '';

  const downloadBtn = createButton({
    label: 'Download',
    variant: 'primary',
    icon: 'download',
    onClick: () => {
      if (currentUrl) openExternalUrl(currentUrl);
    },
  });

  const dismissBtn = createButton({
    label: 'Dismiss',
    variant: 'text',
    onClick: () => {
      if (currentVersion) {
        void dismissUpdate(currentVersion);
      }
    },
  });

  const root = el(
    'aside',
    { class: 'ui-update-banner', role: 'region', 'aria-label': 'Update available', hidden: true },
    el('div', { class: 'ui-update-copy' }, titleEl, hintEl),
    el('div', { class: 'ui-update-actions' }, downloadBtn, dismissBtn),
  );

  const isFirefox = Boolean(
    (import.meta as unknown as { env?: { FIREFOX?: boolean } }).env?.FIREFOX,
  );

  const update = (state: UpdateState) => {
    const visible = getVisibleUpdate(state);
    if (!visible) {
      currentUrl = '';
      currentVersion = '';
      root.hidden = true;
      return;
    }
    currentUrl = visible.releaseUrl;
    currentVersion = visible.version;
    titleEl.textContent = `Folio v${visible.version} is available`;
    hintEl.textContent = isFirefox
      ? 'Download the latest release from GitHub. Your settings stay intact when updating.'
      : 'Extract over your existing Folio folder and click Reload — your settings stay intact.';
    root.hidden = false;
  };

  return { root, update };
}

export async function mountFolioUi(
  container: HTMLElement,
  options: MountFolioUiOptions,
): Promise<() => void> {
  document.documentElement.classList.add(`mode-${options.mode}`);
  document.body.classList.add(`mode-${options.mode}`);

  const [rawSettings, rawFonts, rawUpdateState] = await Promise.all([
    folioSettingsStorage.getValue(),
    uploadedFontsStorage.getValue(),
    updateStateStorage.getValue(),
  ]);
  let settings = migrateAndSanitizeSettings(rawSettings);
  let uploadedFonts = Array.isArray(rawFonts) ? rawFonts : [];
  let updateState = sanitizeUpdateState(rawUpdateState);
  let activeTab: TabId = 'presets';
  let editingPresetId: string | null = null;
  let resetConfirmArmed = false;
  let writeTimer: ReturnType<typeof setTimeout> | null = null;
  let pendingSettingsWrite: FolioSettings | null = null;
  let noticeTimer: ReturnType<typeof setTimeout> | null = null;
  let previewRafId: number | null = null;
  let pendingFrameCallback: (() => void) | null = null;
  let pendingWriteCount = 0;
  let popupPresetSelect: HTMLSelectElement | null = null;
  let lastSyncedFontKey: string | null = null;

  const syncSpecimen = () => {
    const match =
      settings.typography.fontSource === 'uploaded' && settings.typography.uploadedFontId
        ? uploadedFonts.find((f) => f.id === settings.typography.uploadedFontId) ?? null
        : null;
    const fontKey = match ? `${match.id}:${match.createdAt}` : '';
    if (fontKey !== lastSyncedFontKey) {
      lastSyncedFontKey = fontKey;
      syncUploadedFontFace(document, match);
    }
    specimen.update(settings, uploadedFonts);
    if (popupPresetSelect) {
      popupPresetSelect.value = settings.activePresetId ?? '';
    }
  };

  const writeSettingsNow = (next: FolioSettings) => {
    pendingWriteCount += 1;
    void folioSettingsStorage
      .setValue(migrateAndSanitizeSettings(next))
      .finally(() => {
        pendingWriteCount = Math.max(0, pendingWriteCount - 1);
      });
  };

  const flushPendingWrite = () => {
    if (writeTimer !== null) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    if (pendingSettingsWrite) {
      const next = pendingSettingsWrite;
      pendingSettingsWrite = null;
      writeSettingsNow(next);
    }
  };

  const scheduleStorageWrite = (next: FolioSettings, immediate: boolean) => {
    if (writeTimer !== null) {
      clearTimeout(writeTimer);
      writeTimer = null;
    }
    if (immediate) {
      pendingSettingsWrite = null;
      writeSettingsNow(next);
    } else {
      // Debounce rapid slider drags to stay within chrome.storage.sync write rate limits
      pendingSettingsWrite = next;
      writeTimer = setTimeout(() => {
        writeTimer = null;
        const latest = pendingSettingsWrite;
        pendingSettingsWrite = null;
        if (latest) {
          writeSettingsNow(latest);
        }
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
    syncSpecimen();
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
      settings = mutator(settings);
      if (popupPresetSelect) {
        popupPresetSelect.value = settings.activePresetId ?? '';
      }
      requestPreviewFrame(onFrame);
      scheduleStorageWrite(settings, false);
    },
    commitUpdate: (mutator, opts?: CommitOptions) => {
      settings = migrateAndSanitizeSettings(mutator(settings));
      resetConfirmArmed = false;
      masterSwitch.setChecked(settings.enabled);
      syncSpecimen();
      if (!opts?.skipPanelRender) {
        renderActiveView();
      }
      scheduleStorageWrite(settings, true);
    },
    saveUploadedFont: async (record) => {
      const next = [...uploadedFonts.filter((f) => f.id !== record.id), record];
      uploadedFonts = next;
      await uploadedFontsStorage.setValue(next);
      syncSpecimen();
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
      syncSpecimen();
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
        createBrandIcon(),
        el(
          'div',
          { class: 'ui-wordmark-text' },
          el('h1', { class: 'ui-wordmark-title' }, 'Folio'),
          el('span', { class: 'ui-wordmark-sub' }, 'for Gemini'),
        ),
      ),
      masterSwitch.root,
    ),
    specimen.root,
  );

  const updateBanner = createUpdateBannerController();
  const main = el('main', { class: 'ui-main' });
  const shell = el('div', { class: 'ui-shell' }, createIconSprite(), header, updateBanner.root, main);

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

    const createQuickSlider = (opts: {
      id: string;
      label: string;
      min: number;
      max: number;
      step: number;
      value: number;
      formatValue: (v: number) => string;
      patch: (curr: FolioSettings, value: number) => FolioSettings;
    }) =>
      createSliderRow({
        id: opts.id,
        label: opts.label,
        min: opts.min,
        max: opts.max,
        step: opts.step,
        value: opts.value,
        formatValue: opts.formatValue,
        onLiveInput: (v) =>
          tabContext.previewUpdate((curr) => ({ ...opts.patch(curr, v), activePresetId: null })),
        onCommit: (v) =>
          tabContext.commitUpdate((curr) => ({ ...opts.patch(curr, v), activePresetId: null }), {
            skipPanelRender: true,
          }),
      });

    renderActiveView = () => {
      const allPresets = getAllPresets(settings);
      const quickGroup = createGroup(
        'Quick adjustments',
        null,
        createQuickSlider({
          id: 'popup-font-size',
          label: 'Font size',
          min: 12,
          max: 26,
          step: 0.5,
          value: settings.typography.fontSizePx,
          formatValue: (v) => `${v} px`,
          patch: (curr, v) => ({ ...curr, typography: { ...curr.typography, fontSizePx: v } }),
        }),
        createQuickSlider({
          id: 'popup-chat-width',
          label: 'Conversation width',
          min: 45,
          max: 98,
          step: 1,
          value: settings.layout.chatMaxWidthPercent,
          formatValue: (v) => `${v}%`,
          patch: (curr, v) => ({ ...curr, layout: { ...curr.layout, chatMaxWidthPercent: v } }),
        }),
        createQuickSlider({
          id: 'popup-brightness',
          label: 'Brightness',
          min: 60,
          max: 140,
          step: 1,
          value: settings.filters.brightness,
          formatValue: (v) => `${v}%`,
          patch: (curr, v) => ({ ...curr, filters: { ...curr.filters, brightness: v } }),
        }),
      );

      const presetSelect = createSelect({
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
      });
      popupPresetSelect = presetSelect.select;

      popupPanel.replaceChildren(
        el(
          'div',
          { class: 'ui-popup-preset' },
          el('label', { class: 'ui-label', for: 'popup-preset-select' }, 'Preset'),
          presetSelect.wrap,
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
  syncSpecimen();
  updateBanner.update(updateState);
  renderActiveView();
  container.replaceChildren(shell);

  const isTestEnv =
    (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE === 'test';
  if (!isTestEnv) {
    void checkForUpdates();
  }

  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      flushPendingWrite();
    }
  };
  window.addEventListener('pagehide', flushPendingWrite);
  document.addEventListener('visibilitychange', onVisibilityChange);

  const unwatchSettings = folioSettingsStorage.watch((next) => {
    if (pendingWriteCount > 0 || writeTimer !== null) return;
    settings = migrateAndSanitizeSettings(next ?? DEFAULT_SETTINGS);
    masterSwitch.setChecked(settings.enabled);
    syncSpecimen();
    renderActiveView();
  });

  const unwatchFonts = uploadedFontsStorage.watch((nextFonts) => {
    uploadedFonts = Array.isArray(nextFonts) ? nextFonts : [];
    syncSpecimen();
    renderActiveView();
  });

  const unwatchUpdates = updateStateStorage.watch((nextState) => {
    updateState = sanitizeUpdateState(nextState);
    updateBanner.update(updateState);
  });

  return () => {
    flushPendingWrite();
    window.removeEventListener('pagehide', flushPendingWrite);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    if (noticeTimer !== null) clearTimeout(noticeTimer);
    if (previewRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(previewRafId);
    }
    unwatchSettings();
    unwatchFonts();
    unwatchUpdates();
  };
}
