import { SIDEBAR_ITEMS } from '../selectors/gemini';
import {
  applyPresetById,
  deleteUserPreset,
  exportSettingsJson,
  parseImportedSettingsJson,
  renameUserPreset,
  saveUserPreset,
} from '../storage/settings';
import { BUNDLED_FONTS } from '../styles/fonts';
import { deriveFullSurfacePalette, normalizeHex } from '../styles/theme';
import {
  BUILTIN_PRESETS,
  CODE_FONT_OPTIONS,
  DEFAULT_SETTINGS,
  type FolioSettings,
  type FontSource,
  type PresetRecord,
  type UploadedFontRecord,
} from '../types/settings';
import {
  createButton,
  createColorField,
  createEmptyState,
  createFileTrigger,
  createGroup,
  createSegmentedControl,
  createSelect,
  createSelectableRow,
  createSliderRow,
  createSwitchRow,
  createTextInput,
  createTextarea,
  el,
} from './components';

export type TabId = 'presets' | 'type' | 'colors' | 'layout' | 'clean' | 'backup';

export interface CommitOptions {
  skipPanelRender?: boolean;
}

export interface UiTabContext {
  settings: FolioSettings;
  uploadedFonts: UploadedFontRecord[];
  previewUpdate: (mutator: (draft: FolioSettings) => FolioSettings, onFrame?: () => void) => void;
  commitUpdate: (mutator: (draft: FolioSettings) => FolioSettings, opts?: CommitOptions) => void;
  saveUploadedFont: (record: UploadedFontRecord) => Promise<void>;
  deleteUploadedFont: (id: string) => Promise<void>;
  setNotice: (kind: 'ok' | 'warn' | 'error', text: string) => void;
}

function renderPresetRow(
  preset: PresetRecord,
  isActive: boolean,
  ctx: UiTabContext,
  editingIdState: { id: string | null; set: (id: string | null) => void },
): HTMLElement {
  const swatch = {
    bg: preset.snapshot.colors.backgroundColor,
    fg: preset.snapshot.colors.textColor,
  };

  if (preset.builtIn) {
    return createSelectableRow({
      selected: isActive,
      title: preset.name,
      meta: 'Built-in',
      swatch,
      pickTitle: `Apply ${preset.name}`,
      onSelect: () => {
        ctx.commitUpdate((curr) => applyPresetById(curr, preset.id));
        ctx.setNotice('ok', `Preset applied: ${preset.name}`);
      },
    });
  }

  if (editingIdState.id === preset.id) {
    const renameInput = createTextInput({
      value: preset.name,
      ariaLabel: 'Preset name',
      maxLength: 48,
    });

    const commitRename = () => {
      const nextName = renameInput.value.trim();
      if (nextName) {
        ctx.commitUpdate((curr) => renameUserPreset(curr, preset.id, nextName));
        ctx.setNotice('ok', `Preset renamed to ${nextName}`);
      }
      editingIdState.set(null);
    };

    renameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commitRename();
      if (e.key === 'Escape') editingIdState.set(null);
    });

    return el(
      'div',
      { class: `ui-list-row${isActive ? ' is-selected' : ''}` },
      el(
        'div',
        { class: 'ui-inline-row', style: 'flex:1;min-width:0' },
        renameInput,
        createButton({ label: 'Save', variant: 'secondary', onClick: commitRename }),
        createButton({ label: 'Cancel', variant: 'text', onClick: () => editingIdState.set(null) }),
      ),
    );
  }

  return createSelectableRow({
    selected: isActive,
    title: preset.name,
    swatch,
    pickTitle: `Apply ${preset.name}`,
    onSelect: () => {
      ctx.commitUpdate((curr) => applyPresetById(curr, preset.id));
      ctx.setNotice('ok', `Preset applied: ${preset.name}`);
    },
    actions: [
      createButton({
        label: 'Update preset',
        variant: 'icon',
        icon: 'refresh',
        title: 'Overwrite with current settings',
        onClick: () => {
          ctx.commitUpdate((curr) => saveUserPreset(curr, preset.name, preset.id));
          ctx.setNotice('ok', `Preset updated: ${preset.name}`);
        },
      }),
      createButton({
        label: 'Rename preset',
        variant: 'icon',
        icon: 'edit',
        title: 'Rename preset',
        onClick: () => editingIdState.set(preset.id),
      }),
      createButton({
        label: 'Delete preset',
        variant: 'icon',
        icon: 'trash',
        title: 'Delete preset',
        onClick: () => {
          ctx.commitUpdate((curr) => deleteUserPreset(curr, preset.id));
          ctx.setNotice('ok', `Preset deleted: ${preset.name}`);
        },
      }),
    ],
  });
}

export function renderPresetsTab(
  ctx: UiTabContext,
  editingIdState: { id: string | null; set: (id: string | null) => void },
): HTMLElement {
  const frag = document.createDocumentFragment();

  const builtInList = el(
    'div',
    { class: 'ui-list' },
    ...BUILTIN_PRESETS.map((preset) =>
      renderPresetRow(preset, ctx.settings.activePresetId === preset.id, ctx, editingIdState),
    ),
  );
  frag.append(createGroup('Curated themes', null, builtInList));

  const nameInput = createTextInput({
    placeholder: 'Preset name',
    ariaLabel: 'New preset name',
    maxLength: 48,
  });

  const handleSaveNew = () => {
    const clean = nameInput.value.trim();
    if (!clean) {
      ctx.setNotice('warn', 'Enter a preset name before saving.');
      nameInput.focus();
      return;
    }
    ctx.commitUpdate((curr) => saveUserPreset(curr, clean));
    nameInput.value = '';
    ctx.setNotice('ok', `Preset saved: ${clean}`);
  };

  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSaveNew();
  });

  const saveNewBtn = createButton({
    label: 'Save preset',
    variant: 'primary',
    onClick: handleSaveNew,
  });

  const userList = el('div', { class: 'ui-list' });
  if (ctx.settings.presets.length === 0) {
    userList.append(
      createEmptyState(
        'No saved presets yet. Enter a name above and choose Save preset to store your current settings.',
      ),
    );
  } else {
    for (const preset of ctx.settings.presets) {
      userList.append(
        renderPresetRow(preset, ctx.settings.activePresetId === preset.id, ctx, editingIdState),
      );
    }
  }

  frag.append(
    createGroup(
      'Saved presets',
      null,
      el('div', { class: 'ui-inline-row' }, nameInput, saveNewBtn),
      userList,
    ),
  );

  const container = el('div', { class: 'ui-group-stack' });
  container.style.display = 'contents';
  container.append(frag);
  return container;
}

export function renderTypeTab(ctx: UiTabContext): HTMLElement {
  const container = el('div');
  container.style.display = 'contents';
  const { typography } = ctx.settings;

  const sources: ReadonlyArray<{ id: FontSource; label: string }> = [
    { id: 'bundled', label: 'Bundled' },
    { id: 'os', label: 'System' },
    { id: 'uploaded', label: 'Upload' },
    { id: 'google', label: 'Google' },
  ];

  const sourceBar = createSegmentedControl({
    ariaLabel: 'Font source',
    items: sources,
    activeId: typography.fontSource,
    onSelect: (id) => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, fontSource: id },
      }));
    },
  });

  let sourceDetail: HTMLElement;
  if (typography.fontSource === 'bundled') {
    const { wrap } = createSelect({
      ariaLabel: 'Bundled font family',
      options: BUNDLED_FONTS.map((f) => ({
        value: f.name,
        label: `${f.name} (${f.category})`,
        selected: typography.fontName === f.name,
      })),
      onChange: (value) => {
        ctx.commitUpdate((curr) => ({
          ...curr,
          activePresetId: null,
          typography: { ...curr.typography, fontName: value },
        }));
      },
    });
    sourceDetail = wrap;
  } else if (typography.fontSource === 'os') {
    const input = createTextInput({
      value: typography.customOsFont,
      placeholder: 'Installed font name (e.g. Georgia, Charter)',
      ariaLabel: 'Installed OS font name',
    });
    input.addEventListener('change', () => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, customOsFont: input.value.trim() },
      }));
    });
    sourceDetail = el(
      'div',
      { class: 'ui-group' },
      input,
      el('p', { class: 'ui-helper' }, 'Uses fonts already installed on your device.'),
    );
  } else if (typography.fontSource === 'uploaded') {
    const fileTrigger = createFileTrigger({
      accept: '.woff2,.ttf,.otf',
      label: 'Choose font file',
      ariaLabel: 'Upload local font file',
      onFile: async (file) => {
        if (file.size > 1_500_000) {
          ctx.setNotice('error', 'Font file exceeds 1.5 MB. Choose a smaller subset.');
          return;
        }
        const extMatch = /\.(woff2|ttf|otf)$/i.exec(file.name);
        if (!extMatch?.[1]) {
          ctx.setNotice('error', 'Unsupported format. Choose a .woff2, .ttf, or .otf file.');
          return;
        }
        const format = extMatch[1].toLowerCase() as UploadedFontRecord['format'];
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error('Could not read the selected font file.'));
          reader.readAsDataURL(file);
        });
        const id = `font-${Date.now().toString(36)}`;
        const name = file.name.replace(/\.(woff2|ttf|otf)$/i, '').slice(0, 48);
        await ctx.saveUploadedFont({ id, name, dataUrl, format, createdAt: Date.now() });
        ctx.commitUpdate((curr) => ({
          ...curr,
          activePresetId: null,
          typography: {
            ...curr.typography,
            fontSource: 'uploaded',
            uploadedFontId: id,
            fontName: name,
          },
        }));
        ctx.setNotice('ok', `Font loaded: ${name}`);
      },
    });

    const list = el('div', { class: 'ui-list' });
    if (ctx.uploadedFonts.length === 0) {
      list.append(createEmptyState('No uploaded fonts yet. Choose a .woff2, .ttf, or .otf file above.'));
    } else {
      for (const font of ctx.uploadedFonts) {
        const active = typography.uploadedFontId === font.id;
        list.append(
          createSelectableRow({
            selected: active,
            title: font.name,
            meta: `.${font.format}`,
            onSelect: () => {
              ctx.commitUpdate((curr) => ({
                ...curr,
                activePresetId: null,
                typography: {
                  ...curr.typography,
                  fontSource: 'uploaded',
                  uploadedFontId: font.id,
                  fontName: font.name,
                },
              }));
            },
            actions: [
              createButton({
                label: 'Delete font',
                variant: 'icon',
                icon: 'trash',
                title: 'Remove uploaded font',
                onClick: () => void ctx.deleteUploadedFont(font.id),
              }),
            ],
          }),
        );
      }
    }

    sourceDetail = el(
      'div',
      { class: 'ui-group' },
      fileTrigger,
      list,
      el('p', { class: 'ui-helper' }, 'Stored locally in your browser for offline use.'),
    );
  } else {
    const input = createTextInput({
      value: typography.googleFontName,
      placeholder: 'Google Font name (e.g. IBM Plex Sans)',
      ariaLabel: 'Google Font family name',
    });
    input.addEventListener('change', () => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, googleFontName: input.value.trim() },
      }));
    });
    sourceDetail = el(
      'div',
      { class: 'ui-group' },
      input,
      el('p', { class: 'ui-helper' }, 'Loaded on gemini.google.com from Google Fonts.'),
    );
  }

  container.append(createGroup('Reading typeface', null, sourceBar, sourceDetail));

  const updateTypo = (patch: Partial<FolioSettings['typography']>, commit: boolean) => {
    if (commit) {
      ctx.commitUpdate(
        (curr) => ({
          ...curr,
          activePresetId: null,
          typography: { ...curr.typography, ...patch },
        }),
        { skipPanelRender: true },
      );
    } else {
      ctx.previewUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, ...patch },
      }));
    }
  };

  container.append(
    createGroup(
      'Prose metrics',
      null,
      createSliderRow({
        id: 'folio-font-size',
        label: 'Font size',
        min: 12,
        max: 26,
        step: 0.5,
        value: typography.fontSizePx,
        formatValue: (v) => `${v} px`,
        onLiveInput: (v) => updateTypo({ fontSizePx: v }, false),
        onCommit: (v) => updateTypo({ fontSizePx: v }, true),
      }),
      createSliderRow({
        id: 'folio-font-weight',
        label: 'Font weight',
        min: 300,
        max: 700,
        step: 50,
        value: typography.fontWeight,
        formatValue: (v) => `${v}`,
        onLiveInput: (v) => updateTypo({ fontWeight: v }, false),
        onCommit: (v) => updateTypo({ fontWeight: v }, true),
      }),
      createSliderRow({
        id: 'folio-line-height',
        label: 'Line spacing',
        min: 1.2,
        max: 2.4,
        step: 0.05,
        value: typography.lineHeight,
        formatValue: (v) => v.toFixed(2),
        onLiveInput: (v) => updateTypo({ lineHeight: v }, false),
        onCommit: (v) => updateTypo({ lineHeight: v }, true),
      }),
      createSliderRow({
        id: 'folio-letter-spacing',
        label: 'Letter spacing',
        min: -0.04,
        max: 0.12,
        step: 0.005,
        value: typography.letterSpacingEm,
        formatValue: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(3)} em`,
        onLiveInput: (v) => updateTypo({ letterSpacingEm: v }, false),
        onCommit: (v) => updateTypo({ letterSpacingEm: v }, true),
      }),
      createSliderRow({
        id: 'folio-paragraph-gap',
        label: 'Paragraph gap',
        min: 0.3,
        max: 2.2,
        step: 0.05,
        value: typography.paragraphGapEm,
        formatValue: (v) => `${v.toFixed(2)} em`,
        onLiveInput: (v) => updateTypo({ paragraphGapEm: v }, false),
        onCommit: (v) => updateTypo({ paragraphGapEm: v }, true),
      }),
    ),
  );

  const { wrap: codeSelectWrap } = createSelect({
    ariaLabel: 'Code block font',
    options: CODE_FONT_OPTIONS.map((name) => ({
      value: name,
      label: name,
      selected: typography.codeFontName === name,
    })),
    onChange: (value) => updateTypo({ codeFontName: value }, true),
  });

  container.append(
    createGroup(
      'Code blocks',
      null,
      codeSelectWrap,
      createSliderRow({
        id: 'folio-code-size',
        label: 'Code font size',
        min: 11,
        max: 22,
        step: 0.5,
        value: typography.codeFontSizePx,
        formatValue: (v) => `${v} px`,
        onLiveInput: (v) => updateTypo({ codeFontSizePx: v }, false),
        onCommit: (v) => updateTypo({ codeFontSizePx: v }, true),
      }),
    ),
  );

  return container;
}

export function renderColorsTab(ctx: UiTabContext): HTMLElement {
  const container = el('div');
  container.style.display = 'contents';
  const { colors, filters } = ctx.settings;
  const initialPalette = deriveFullSurfacePalette(colors.backgroundColor, colors.textColor);

  const swatchDescriptors = [
    { key: 'bgBase' as const, label: 'Canvas' },
    { key: 'bgSurface' as const, label: 'Sidebar' },
    { key: 'bgComposer' as const, label: 'Composer' },
    { key: 'bgUserBubble' as const, label: 'Bubble' },
    { key: 'bgCode' as const, label: 'Code' },
  ];

  const chipEls = swatchDescriptors.map((s) =>
    el('span', {
      class: 'ui-palette-chip',
      title: `${s.label}: ${initialPalette[s.key]}`,
      style: `background:${initialPalette[s.key]}`,
    }),
  );
  const contrastLabel = el(
    'span',
    { class: 'ui-readout' },
    `${initialPalette.contrastRatio}:1 contrast`,
  );

  const syncPaletteStrip = () => {
    const p = deriveFullSurfacePalette(
      ctx.settings.colors.backgroundColor,
      ctx.settings.colors.textColor,
    );
    swatchDescriptors.forEach((s, i) => {
      const chip = chipEls[i];
      if (!chip) return;
      chip.style.background = p[s.key];
      chip.title = `${s.label}: ${p[s.key]}`;
    });
    contrastLabel.textContent = `${p.contrastRatio}:1 contrast`;
  };

  const colorGrid = el('div', {
    class: `ui-color-grid${colors.useCustomColors ? '' : ' is-disabled'}`,
  });

  const updateColors = (patch: Partial<FolioSettings['colors']>, commit: boolean) => {
    if (commit) {
      ctx.commitUpdate(
        (curr) => ({
          ...curr,
          activePresetId: null,
          colors: { ...curr.colors, ...patch },
        }),
        { skipPanelRender: true },
      );
      if (patch.useCustomColors !== undefined) {
        colorGrid.classList.toggle('is-disabled', !patch.useCustomColors);
      }
      syncPaletteStrip();
    } else {
      ctx.previewUpdate(
        (curr) => ({
          ...curr,
          activePresetId: null,
          colors: { ...curr.colors, ...patch },
        }),
        syncPaletteStrip,
      );
    }
  };

  colorGrid.append(
    createColorField({
      id: 'folio-bg-color',
      label: 'Background',
      value: colors.backgroundColor,
      normalize: normalizeHex,
      onLiveInput: (hex) => updateColors({ backgroundColor: hex }, false),
      onCommit: (hex) => updateColors({ backgroundColor: hex }, true),
    }),
    createColorField({
      id: 'folio-text-color',
      label: 'Text',
      value: colors.textColor,
      normalize: normalizeHex,
      onLiveInput: (hex) => updateColors({ textColor: hex }, false),
      onCommit: (hex) => updateColors({ textColor: hex }, true),
    }),
  );

  const paletteRow = el(
    'div',
    { class: 'ui-row' },
    el('div', { class: 'ui-chip-row' }, ...chipEls),
    contrastLabel,
  );

  container.append(
    createGroup(
      'Surface palette',
      null,
      createSwitchRow({
        id: 'folio-use-custom-colors',
        label: 'Use custom theme colors',
        hint: 'Derives sidebar, composer, bubbles, and code surfaces automatically',
        checked: colors.useCustomColors,
        onChange: (checked) => updateColors({ useCustomColors: checked }, true),
      }),
      colorGrid,
      paletteRow,
    ),
  );

  const updateFilters = (patch: Partial<FolioSettings['filters']>, commit: boolean) => {
    if (commit) {
      ctx.commitUpdate(
        (curr) => ({
          ...curr,
          activePresetId: null,
          filters: { ...curr.filters, ...patch },
        }),
        { skipPanelRender: true },
      );
    } else {
      ctx.previewUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        filters: { ...curr.filters, ...patch },
      }));
    }
  };

  const resetFiltersBtn = createButton({
    label: 'Reset filters',
    variant: 'text',
    onClick: () => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        filters: { brightness: 100, contrast: 100, sepia: 0, grayscale: 0 },
      }));
    },
  });

  container.append(
    createGroup(
      'Display filters',
      resetFiltersBtn,
      createSliderRow({
        id: 'folio-filter-brightness',
        label: 'Brightness',
        min: 60,
        max: 140,
        step: 1,
        value: filters.brightness,
        formatValue: (v) => `${v}%`,
        onLiveInput: (v) => updateFilters({ brightness: v }, false),
        onCommit: (v) => updateFilters({ brightness: v }, true),
      }),
      createSliderRow({
        id: 'folio-filter-contrast',
        label: 'Contrast',
        min: 60,
        max: 150,
        step: 1,
        value: filters.contrast,
        formatValue: (v) => `${v}%`,
        onLiveInput: (v) => updateFilters({ contrast: v }, false),
        onCommit: (v) => updateFilters({ contrast: v }, true),
      }),
      createSliderRow({
        id: 'folio-filter-sepia',
        label: 'Sepia warmth',
        min: 0,
        max: 100,
        step: 1,
        value: filters.sepia,
        formatValue: (v) => `${v}%`,
        onLiveInput: (v) => updateFilters({ sepia: v }, false),
        onCommit: (v) => updateFilters({ sepia: v }, true),
      }),
      createSliderRow({
        id: 'folio-filter-grayscale',
        label: 'Grayscale',
        min: 0,
        max: 100,
        step: 1,
        value: filters.grayscale,
        formatValue: (v) => `${v}%`,
        onLiveInput: (v) => updateFilters({ grayscale: v }, false),
        onCommit: (v) => updateFilters({ grayscale: v }, true),
      }),
    ),
  );

  return container;
}

export function renderLayoutTab(ctx: UiTabContext): HTMLElement {
  const container = el('div');
  container.style.display = 'contents';
  const { layout } = ctx.settings;

  const updateLayout = (patch: Partial<FolioSettings['layout']>, commit: boolean) => {
    if (commit) {
      ctx.commitUpdate(
        (curr) => ({
          ...curr,
          activePresetId: null,
          layout: { ...curr.layout, ...patch },
        }),
        { skipPanelRender: true },
      );
    } else {
      ctx.previewUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        layout: { ...curr.layout, ...patch },
      }));
    }
  };

  container.append(
    createGroup(
      'Reading canvas',
      null,
      createSliderRow({
        id: 'folio-chat-width',
        label: 'Conversation width',
        min: 45,
        max: 98,
        step: 1,
        value: layout.chatMaxWidthPercent,
        formatValue: (v) => `${v}%`,
        onLiveInput: (v) => updateLayout({ chatMaxWidthPercent: v }, false),
        onCommit: (v) => updateLayout({ chatMaxWidthPercent: v }, true),
      }),
    ),
  );

  container.append(
    createGroup(
      'Viewport controls',
      null,
      createSwitchRow({
        id: 'folio-scroll-corner',
        label: 'Dock scroll-to-bottom button to corner',
        hint: 'Keeps the floating arrow clear of formulas and tables',
        checked: layout.moveScrollButtonToCorner,
        onChange: (checked) => updateLayout({ moveScrollButtonToCorner: checked }, true),
      }),
      createSwitchRow({
        id: 'folio-compact-pills',
        label: 'Compact file attachment chips',
        hint: 'Slims inline PDF and document chips in prompts',
        checked: layout.compactAttachmentPills,
        onChange: (checked) => updateLayout({ compactAttachmentPills: checked }, true),
      }),
    ),
  );

  return container;
}

export function renderCleanTab(ctx: UiTabContext): HTMLElement {
  const container = el('div');
  container.style.display = 'contents';
  const { declutter } = ctx.settings;

  const updateDeclutter = (patch: Partial<FolioSettings['declutter']>) => {
    ctx.commitUpdate(
      (curr) => ({
        ...curr,
        activePresetId: null,
        declutter: { ...curr.declutter, ...patch },
      }),
      { skipPanelRender: true },
    );
  };

  container.append(
    createGroup(
      'Interface decluttering',
      null,
      createSwitchRow({
        id: 'folio-hide-upgrades',
        label: 'Hide upgrade prompts',
        hint: 'Removes upsell banners and buttons while keeping the model switcher',
        checked: declutter.hideUpgradePrompts,
        onChange: (checked) => updateDeclutter({ hideUpgradePrompts: checked }),
      }),
      createSwitchRow({
        id: 'folio-hide-disclaimer',
        label: 'Hide footer disclaimer',
        hint: 'Hides the notice below the message composer',
        checked: declutter.hideFooterDisclaimer,
        onChange: (checked) => updateDeclutter({ hideFooterDisclaimer: checked }),
      }),
      createSwitchRow({
        id: 'folio-hide-cards',
        label: 'Hide new-chat suggestion cards',
        hint: 'Keeps the composer ready without prompt chips',
        checked: declutter.hideNewChatCards,
        onChange: (checked) => updateDeclutter({ hideNewChatCards: checked }),
      }),
      createSwitchRow({
        id: 'folio-hover-actions',
        label: 'Show message actions on hover',
        hint: 'Reveals copy and feedback controls on hover or keyboard focus',
        checked: declutter.hoverOnlyMessageActions,
        onChange: (checked) => updateDeclutter({ hoverOnlyMessageActions: checked }),
      }),
    ),
  );

  container.append(
    createGroup(
      'Sidebar items',
      null,
      el('p', { class: 'ui-helper' }, 'Applies to both the expanded sidebar and the icon rail.'),
      ...SIDEBAR_ITEMS.map((item) =>
        createSwitchRow({
          id: `folio-sb-${item.key}`,
          label: `Hide ${item.label}`,
          checked: Boolean(declutter.hiddenSidebarItems[item.key]),
          onChange: (checked) => {
            updateDeclutter({
              hiddenSidebarItems: {
                ...ctx.settings.declutter.hiddenSidebarItems,
                [item.key]: checked,
              },
            });
          },
        }),
      ),
    ),
  );

  return container;
}

export function renderBackupTab(
  ctx: UiTabContext,
  resetConfirmState: { armed: boolean; set: (v: boolean) => void },
): HTMLElement {
  const container = el('div');
  container.style.display = 'contents';

  const downloadBtn = createButton({
    label: 'Download JSON',
    variant: 'primary',
    icon: 'download',
    onClick: () => {
      const json = exportSettingsJson(ctx.settings);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `folio-for-gemini-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      ctx.setNotice('ok', 'Backup downloaded.');
    },
  });

  const copyBtn = createButton({
    label: 'Copy JSON',
    variant: 'secondary',
    icon: 'copy',
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(exportSettingsJson(ctx.settings));
        ctx.setNotice('ok', 'Backup copied to clipboard.');
      } catch {
        ctx.setNotice('error', 'Clipboard access was denied. Use Download JSON instead.');
      }
    },
  });

  container.append(
    createGroup(
      'Export settings',
      null,
      el('div', { class: 'ui-inline-row' }, downloadBtn, copyBtn),
      el('p', { class: 'ui-helper' }, 'Exports your active settings and all saved presets.'),
    ),
  );

  const importTextarea = createTextarea({
    placeholder: 'Paste exported Folio JSON here, or choose a .json file below',
    ariaLabel: 'Import settings JSON',
  });

  const applyImportJson = (rawText: string) => {
    try {
      const { settings, missingLocalFontRef } = parseImportedSettingsJson(rawText);
      ctx.commitUpdate(() => settings);

      const missingUpload =
        missingLocalFontRef &&
        !ctx.uploadedFonts.some((f) => f.id === settings.typography.uploadedFontId);

      if (missingUpload) {
        ctx.setNotice(
          'warn',
          `Settings imported. Re-upload "${missingLocalFontRef}" in the Type tab on this device.`,
        );
      } else {
        ctx.setNotice('ok', 'Backup imported.');
      }
      importTextarea.value = '';
    } catch (err: unknown) {
      ctx.setNotice(
        'error',
        err instanceof Error ? err.message : 'Invalid JSON backup. Check the file and try again.',
      );
    }
  };

  const importFileTrigger = createFileTrigger({
    accept: '.json,application/json',
    label: 'Choose JSON file',
    ariaLabel: 'Choose JSON backup file',
    onFile: async (file) => {
      const text = await file.text();
      applyImportJson(text);
    },
  });

  const importBtn = createButton({
    label: 'Import JSON',
    variant: 'secondary',
    onClick: () => applyImportJson(importTextarea.value),
  });

  container.append(
    createGroup(
      'Import backup',
      null,
      importFileTrigger,
      importTextarea,
      el('div', { class: 'ui-inline-row' }, importBtn),
    ),
  );

  const resetBtn = createButton({
    label: resetConfirmState.armed ? 'Confirm reset' : 'Reset all settings',
    variant: resetConfirmState.armed ? 'danger' : 'secondary',
    onClick: () => {
      if (!resetConfirmState.armed) {
        resetConfirmState.set(true);
        return;
      }
      resetConfirmState.set(false);
      ctx.commitUpdate(() => structuredClone(DEFAULT_SETTINGS));
      ctx.setNotice('ok', 'All settings reset to defaults.');
    },
  });

  container.append(
    createGroup(
      'Reset',
      null,
      el('div', { class: 'ui-inline-row' }, resetBtn),
      el(
        'p',
        { class: 'ui-helper' },
        resetConfirmState.armed
          ? 'Select Confirm reset to restore defaults and clear saved presets.'
          : 'Restores default typography, palette, layout, and declutter settings.',
      ),
    ),
  );

  return container;
}
