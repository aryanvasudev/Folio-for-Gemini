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
import { createSection, createSliderRow, createToggleRow, el } from './components';

export type TabId = 'presets' | 'type' | 'colors' | 'layout' | 'clean' | 'backup';

export interface UiTabContext {
  settings: FolioSettings;
  uploadedFonts: UploadedFontRecord[];
  previewUpdate: (mutator: (draft: FolioSettings) => FolioSettings) => void;
  commitUpdate: (mutator: (draft: FolioSettings) => FolioSettings) => void;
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
  const swatch = el(
    'span',
    {
      class: 'folio-preset-swatch',
      style: `background:${preset.snapshot.colors.backgroundColor};color:${preset.snapshot.colors.textColor}`,
    },
    'Aa',
  );

  const pickBtn = el(
    'button',
    {
      type: 'button',
      class: 'folio-preset-pick',
      title: `Apply ${preset.name}`,
    },
    swatch,
    el('span', { class: 'folio-preset-name' }, preset.name),
  );
  pickBtn.addEventListener('click', () => {
    ctx.commitUpdate((curr) => applyPresetById(curr, preset.id));
    ctx.setNotice('ok', `Applied "${preset.name}".`);
  });

  if (preset.builtIn) {
    return el(
      'div',
      { class: `folio-preset-item${isActive ? ' is-active' : ''}` },
      pickBtn,
      el('span', { class: 'folio-toggle-hint' }, 'Built-in'),
    );
  }

  if (editingIdState.id === preset.id) {
    const renameInput = el('input', {
      type: 'text',
      class: 'folio-input',
      value: preset.name,
      maxlength: '48',
      'aria-label': 'Preset name',
    }) as HTMLInputElement;
    const saveBtn = el('button', { type: 'button', class: 'folio-btn is-primary' }, 'Save');
    const cancelBtn = el('button', { type: 'button', class: 'folio-btn' }, 'Cancel');

    const commitRename = () => {
      const nextName = renameInput.value.trim();
      if (nextName) {
        ctx.commitUpdate((curr) => renameUserPreset(curr, preset.id, nextName));
      }
      editingIdState.set(null);
    };

    saveBtn.addEventListener('click', commitRename);
    cancelBtn.addEventListener('click', () => editingIdState.set(null));
    renameInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') commitRename();
      if (e.key === 'Escape') editingIdState.set(null);
    });

    return el(
      'div',
      { class: `folio-preset-item${isActive ? ' is-active' : ''}` },
      renameInput,
      saveBtn,
      cancelBtn,
    );
  }

  const updateBtn = el(
    'button',
    {
      type: 'button',
      class: 'folio-icon-btn',
      title: 'Overwrite this preset with current settings',
    },
    'Update',
  );
  updateBtn.addEventListener('click', () => {
    ctx.commitUpdate((curr) => saveUserPreset(curr, preset.name, preset.id));
    ctx.setNotice('ok', `Updated "${preset.name}".`);
  });

  const renameBtn = el(
    'button',
    { type: 'button', class: 'folio-icon-btn', title: 'Rename preset' },
    'Rename',
  );
  renameBtn.addEventListener('click', () => editingIdState.set(preset.id));

  const deleteBtn = el(
    'button',
    { type: 'button', class: 'folio-icon-btn', title: 'Delete preset' },
    'Delete',
  );
  deleteBtn.addEventListener('click', () => {
    ctx.commitUpdate((curr) => deleteUserPreset(curr, preset.id));
    ctx.setNotice('ok', `Deleted "${preset.name}".`);
  });

  return el(
    'div',
    { class: `folio-preset-item${isActive ? ' is-active' : ''}` },
    pickBtn,
    el('div', { class: 'folio-inline-row' }, updateBtn, renameBtn, deleteBtn),
  );
}

export function renderPresetsTab(
  ctx: UiTabContext,
  editingIdState: { id: string | null; set: (id: string | null) => void },
): HTMLElement {
  const wrap = el('div', { class: 'folio-body' });

  const builtInList = el(
    'div',
    { class: 'folio-preset-list' },
    ...BUILTIN_PRESETS.map((preset) =>
      renderPresetRow(preset, ctx.settings.activePresetId === preset.id, ctx, editingIdState),
    ),
  );
  wrap.append(createSection('Curated themes', null, builtInList));

  const nameInput = el('input', {
    type: 'text',
    class: 'folio-input',
    placeholder: 'New preset name (e.g. Late Reading)',
    maxlength: '48',
    'aria-label': 'New preset name',
  }) as HTMLInputElement;
  const saveNewBtn = el('button', { type: 'button', class: 'folio-btn is-primary' }, 'Save preset');

  const handleSaveNew = () => {
    const clean = nameInput.value.trim();
    if (!clean) {
      ctx.setNotice('warn', 'Enter a preset name first.');
      nameInput.focus();
      return;
    }
    ctx.commitUpdate((curr) => saveUserPreset(curr, clean));
    nameInput.value = '';
    ctx.setNotice('ok', `Saved preset "${clean}".`);
  };

  saveNewBtn.addEventListener('click', handleSaveNew);
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') handleSaveNew();
  });

  const userList = el('div', { class: 'folio-preset-list' });
  if (ctx.settings.presets.length === 0) {
    userList.append(
      el(
        'p',
        { class: 'folio-muted-note' },
        'No saved presets yet. Save your current typography, palette, width, and declutter choices.',
      ),
    );
  } else {
    for (const preset of ctx.settings.presets) {
      userList.append(
        renderPresetRow(preset, ctx.settings.activePresetId === preset.id, ctx, editingIdState),
      );
    }
  }

  wrap.append(
    createSection(
      'Your snapshots',
      null,
      el('div', { class: 'folio-inline-row' }, nameInput, saveNewBtn),
      userList,
    ),
  );

  return wrap;
}

export function renderTypeTab(ctx: UiTabContext): HTMLElement {
  const wrap = el('div', { class: 'folio-body' });
  const { typography } = ctx.settings;

  const sources: Array<{ id: FontSource; label: string }> = [
    { id: 'bundled', label: 'Bundled' },
    { id: 'os', label: 'OS font' },
    { id: 'uploaded', label: 'Upload' },
    { id: 'google', label: 'Google' },
  ];

  const sourceBar = el(
    'div',
    { class: 'folio-segmented', role: 'group', 'aria-label': 'Font source' },
    ...sources.map((src) => {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'folio-seg-btn',
          'aria-pressed': typography.fontSource === src.id ? 'true' : 'false',
        },
        src.label,
      );
      btn.addEventListener('click', () => {
        ctx.commitUpdate((curr) => ({
          ...curr,
          activePresetId: null,
          typography: { ...curr.typography, fontSource: src.id },
        }));
      });
      return btn;
    }),
  );

  let sourceDetail: HTMLElement;
  if (typography.fontSource === 'bundled') {
    const select = el(
      'select',
      { class: 'folio-select', 'aria-label': 'Bundled font family' },
      ...BUNDLED_FONTS.map((f) =>
        el(
          'option',
          { value: f.name, selected: typography.fontName === f.name },
          `${f.name} (${f.category})`,
        ),
      ),
    ) as HTMLSelectElement;
    select.addEventListener('change', () => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, fontName: select.value },
      }));
    });
    sourceDetail = select;
  } else if (typography.fontSource === 'os') {
    const input = el('input', {
      type: 'text',
      class: 'folio-input',
      value: typography.customOsFont,
      placeholder: 'Installed OS font (e.g. Georgia, Charter)',
      'aria-label': 'Installed OS font name',
    }) as HTMLInputElement;
    input.addEventListener('change', () => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, customOsFont: input.value.trim() },
      }));
    });
    sourceDetail = el(
      'div',
      { class: 'folio-slider-row' },
      input,
      el('p', { class: 'folio-muted-note' }, 'Uses fonts installed locally on your computer.'),
    );
  } else if (typography.fontSource === 'uploaded') {
    const fileInput = el('input', {
      type: 'file',
      accept: '.woff2,.ttf,.otf',
      class: 'folio-input',
      'aria-label': 'Upload local font file',
    }) as HTMLInputElement;

    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      if (file.size > 1_500_000) {
        ctx.setNotice('error', 'Font file exceeds 1.5 MB limit.');
        return;
      }
      const extMatch = /\.(woff2|ttf|otf)$/i.exec(file.name);
      if (!extMatch?.[1]) {
        ctx.setNotice('error', 'Choose a .woff2, .ttf, or .otf font file.');
        return;
      }
      const format = extMatch[1].toLowerCase() as UploadedFontRecord['format'];
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read font file.'));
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
      ctx.setNotice('ok', `Loaded local font "${name}".`);
    });

    const list = el('div', { class: 'folio-preset-list' });
    for (const font of ctx.uploadedFonts) {
      const active = typography.uploadedFontId === font.id;
      const pick = el(
        'button',
        { type: 'button', class: 'folio-preset-pick' },
        el('span', { class: 'folio-preset-name' }, `${font.name} (.${font.format})`),
      );
      pick.addEventListener('click', () => {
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
      });
      const del = el('button', { type: 'button', class: 'folio-icon-btn' }, 'Delete');
      del.addEventListener('click', () => void ctx.deleteUploadedFont(font.id));
      list.append(
        el('div', { class: `folio-preset-item${active ? ' is-active' : ''}` }, pick, del),
      );
    }

    sourceDetail = el(
      'div',
      { class: 'folio-slider-row' },
      fileInput,
      list,
      el('p', { class: 'folio-muted-note' }, 'Stored offline in local browser storage.'),
    );
  } else {
    const input = el('input', {
      type: 'text',
      class: 'folio-input',
      value: typography.googleFontName,
      placeholder: 'Google Font name (e.g. IBM Plex Sans)',
      'aria-label': 'Google Font family name',
    }) as HTMLInputElement;
    input.addEventListener('change', () => {
      ctx.commitUpdate((curr) => ({
        ...curr,
        activePresetId: null,
        typography: { ...curr.typography, googleFontName: input.value.trim() },
      }));
    });
    sourceDetail = el(
      'div',
      { class: 'folio-slider-row' },
      input,
      el('p', { class: 'folio-muted-note' }, 'Loaded on gemini.google.com via Google Fonts CSS.'),
    );
  }

  wrap.append(createSection('Reading typeface', null, sourceBar, sourceDetail));

  const updateTypo = (patch: Partial<FolioSettings['typography']>, commit: boolean) => {
    const fn = commit ? ctx.commitUpdate : ctx.previewUpdate;
    fn((curr) => ({
      ...curr,
      activePresetId: null,
      typography: { ...curr.typography, ...patch },
    }));
  };

  wrap.append(
    createSection(
      'Prose metrics',
      null,
      createSliderRow({
        id: 'folio-font-size',
        label: 'Font size',
        min: 12,
        max: 26,
        step: 0.5,
        value: typography.fontSizePx,
        formatValue: (v) => `${v}px`,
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
        formatValue: (v) => `${v >= 0 ? '+' : ''}${v.toFixed(3)}em`,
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
        formatValue: (v) => `${v.toFixed(2)}em`,
        onLiveInput: (v) => updateTypo({ paragraphGapEm: v }, false),
        onCommit: (v) => updateTypo({ paragraphGapEm: v }, true),
      }),
    ),
  );

  const codeSelect = el(
    'select',
    { class: 'folio-select', 'aria-label': 'Code block font' },
    ...CODE_FONT_OPTIONS.map((name) =>
      el('option', { value: name, selected: typography.codeFontName === name }, name),
    ),
  ) as HTMLSelectElement;
  codeSelect.addEventListener('change', () => {
    updateTypo({ codeFontName: codeSelect.value }, true);
  });

  wrap.append(
    createSection(
      'Code blocks',
      null,
      codeSelect,
      createSliderRow({
        id: 'folio-code-size',
        label: 'Code font size',
        min: 11,
        max: 22,
        step: 0.5,
        value: typography.codeFontSizePx,
        formatValue: (v) => `${v}px`,
        onLiveInput: (v) => updateTypo({ codeFontSizePx: v }, false),
        onCommit: (v) => updateTypo({ codeFontSizePx: v }, true),
      }),
    ),
  );

  return wrap;
}

export function renderColorsTab(ctx: UiTabContext): HTMLElement {
  const wrap = el('div', { class: 'folio-body' });
  const { colors, filters } = ctx.settings;
  const palette = deriveFullSurfacePalette(colors.backgroundColor, colors.textColor);

  const createColorCard = (
    label: string,
    id: string,
    value: string,
    onColorChange: (hex: string, commit: boolean) => void,
  ) => {
    const picker = el('input', {
      id,
      type: 'color',
      class: 'folio-color-swatch',
      value,
      'aria-label': label,
    }) as HTMLInputElement;
    const hexInput = el('input', {
      type: 'text',
      class: 'folio-input folio-hex-input',
      value,
      maxlength: '7',
      'aria-label': `${label} hex code`,
    }) as HTMLInputElement;

    picker.addEventListener('input', () => {
      const hex = normalizeHex(picker.value, value);
      hexInput.value = hex;
      onColorChange(hex, false);
    });
    picker.addEventListener('change', () => {
      const hex = normalizeHex(picker.value, value);
      hexInput.value = hex;
      onColorChange(hex, true);
    });
    hexInput.addEventListener('change', () => {
      const hex = normalizeHex(hexInput.value, value);
      hexInput.value = hex;
      picker.value = hex;
      onColorChange(hex, true);
    });

    return el(
      'div',
      { class: 'folio-color-card' },
      el('label', { class: 'folio-label', for: id }, label),
      el('div', { class: 'folio-color-inputs' }, picker, hexInput),
    );
  };

  const updateColors = (patch: Partial<FolioSettings['colors']>, commit: boolean) => {
    const fn = commit ? ctx.commitUpdate : ctx.previewUpdate;
    fn((curr) => ({
      ...curr,
      activePresetId: null,
      colors: { ...curr.colors, ...patch },
    }));
  };

  const swatchStrip = el(
    'div',
    { class: 'folio-inline-row' },
    ...[
      { label: 'Canvas', color: palette.bgBase },
      { label: 'Sidebar', color: palette.bgSurface },
      { label: 'Composer', color: palette.bgComposer },
      { label: 'Bubble', color: palette.bgUserBubble },
      { label: 'Code', color: palette.bgCode },
    ].map((s) =>
      el('span', {
        class: 'folio-swatch-chip',
        title: `${s.label}: ${s.color}`,
        style: `background:${s.color}`,
      }),
    ),
    el('span', { class: 'folio-readout' }, `${palette.contrastRatio}:1 contrast`),
  );

  wrap.append(
    createSection(
      'Full-surface palette',
      null,
      createToggleRow({
        id: 'folio-use-custom-colors',
        label: 'Enable custom theme colors',
        hint: 'Derives sidebar, composer, bubbles, and code surfaces automatically',
        checked: colors.useCustomColors,
        onChange: (checked) => updateColors({ useCustomColors: checked }, true),
      }),
      el(
        'div',
        { class: `folio-color-grid${colors.useCustomColors ? '' : ' folio-disabled-dim'}` },
        createColorCard('Background', 'folio-bg-color', colors.backgroundColor, (hex, commit) =>
          updateColors({ backgroundColor: hex }, commit),
        ),
        createColorCard('Text', 'folio-text-color', colors.textColor, (hex, commit) =>
          updateColors({ textColor: hex }, commit),
        ),
      ),
      swatchStrip,
    ),
  );

  const updateFilters = (patch: Partial<FolioSettings['filters']>, commit: boolean) => {
    const fn = commit ? ctx.commitUpdate : ctx.previewUpdate;
    fn((curr) => ({
      ...curr,
      activePresetId: null,
      filters: { ...curr.filters, ...patch },
    }));
  };

  const resetFiltersBtn = el(
    'button',
    { type: 'button', class: 'folio-icon-btn' },
    'Reset filters',
  );
  resetFiltersBtn.addEventListener('click', () => {
    updateFilters({ brightness: 100, contrast: 100, sepia: 0, grayscale: 0 }, true);
  });

  wrap.append(
    createSection(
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

  return wrap;
}

export function renderLayoutTab(ctx: UiTabContext): HTMLElement {
  const wrap = el('div', { class: 'folio-body' });
  const { layout, focusMode } = ctx.settings;

  const updateLayout = (patch: Partial<FolioSettings['layout']>, commit: boolean) => {
    const fn = commit ? ctx.commitUpdate : ctx.previewUpdate;
    fn((curr) => ({
      ...curr,
      activePresetId: null,
      layout: { ...curr.layout, ...patch },
    }));
  };

  wrap.append(
    createSection(
      'Reading canvas & focus',
      null,
      createToggleRow({
        id: 'folio-layout-focus',
        label: 'Focus Mode (Alt+Shift+M)',
        hint: 'Collapses sidebar to slim rail and hides footer disclaimer',
        checked: focusMode,
        onChange: (checked) => {
          ctx.commitUpdate((curr) => ({
            ...curr,
            activePresetId: null,
            focusMode: checked,
          }));
        },
      }),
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

  wrap.append(
    createSection(
      'Viewport ergonomics',
      null,
      createToggleRow({
        id: 'folio-scroll-corner',
        label: 'Move scroll-to-bottom button to corner',
        hint: 'Prevents the floating arrow from overlapping formulas or tables',
        checked: layout.moveScrollButtonToCorner,
        onChange: (checked) => updateLayout({ moveScrollButtonToCorner: checked }, true),
      }),
      createToggleRow({
        id: 'folio-compact-pills',
        label: 'Compact file attachment pills',
        hint: 'Slims inline PDF and document chips in prompts and composer',
        checked: layout.compactAttachmentPills,
        onChange: (checked) => updateLayout({ compactAttachmentPills: checked }, true),
      }),
    ),
  );

  return wrap;
}

export function renderCleanTab(ctx: UiTabContext): HTMLElement {
  const wrap = el('div', { class: 'folio-body' });
  const { declutter } = ctx.settings;

  const updateDeclutter = (patch: Partial<FolioSettings['declutter']>) => {
    ctx.commitUpdate((curr) => ({
      ...curr,
      activePresetId: null,
      declutter: { ...curr.declutter, ...patch },
    }));
  };

  wrap.append(
    createSection(
      'Interface decluttering',
      null,
      createToggleRow({
        id: 'folio-hide-upgrades',
        label: 'Hide Upgrade / AI Pro / Ultra prompts',
        hint: 'Removes upsell banners and buttons while keeping model switcher',
        checked: declutter.hideUpgradePrompts,
        onChange: (checked) => updateDeclutter({ hideUpgradePrompts: checked }),
      }),
      createToggleRow({
        id: 'folio-hide-disclaimer',
        label: 'Hide footer disclaimer',
        hint: 'Hides "Gemini can make mistakes" notice below composer',
        checked: declutter.hideFooterDisclaimer,
        onChange: (checked) => updateDeclutter({ hideFooterDisclaimer: checked }),
      }),
      createToggleRow({
        id: 'folio-hide-cards',
        label: 'Hide new-chat suggestion cards',
        hint: 'Keeps the Ask Gemini composer ready without prompt chips',
        checked: declutter.hideNewChatCards,
        onChange: (checked) => updateDeclutter({ hideNewChatCards: checked }),
      }),
      createToggleRow({
        id: 'folio-hover-actions',
        label: 'Fade message action rows until hover',
        hint: 'Reveals copy and feedback controls on hover or keyboard focus',
        checked: declutter.hoverOnlyMessageActions,
        onChange: (checked) => updateDeclutter({ hoverOnlyMessageActions: checked }),
      }),
    ),
  );

  wrap.append(
    createSection(
      'Hide sidebar items',
      null,
      el(
        'p',
        { class: 'folio-muted-note' },
        'Applies to both the expanded sidebar and the collapsed icon rail.',
      ),
      ...SIDEBAR_ITEMS.map((item) =>
        createToggleRow({
          id: `folio-sb-${item.key}`,
          label: `Hide ${item.label}`,
          checked: Boolean(declutter.hiddenSidebarItems[item.key]),
          onChange: (checked) => {
            updateDeclutter({
              hiddenSidebarItems: {
                ...declutter.hiddenSidebarItems,
                [item.key]: checked,
              },
            });
          },
        }),
      ),
    ),
  );

  return wrap;
}

export function renderBackupTab(
  ctx: UiTabContext,
  resetConfirmState: { armed: boolean; set: (v: boolean) => void },
): HTMLElement {
  const wrap = el('div', { class: 'folio-body' });

  const downloadBtn = el('button', { type: 'button', class: 'folio-btn is-primary' }, 'Download JSON');
  downloadBtn.addEventListener('click', () => {
    const json = exportSettingsJson(ctx.settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `folio-for-gemini-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    ctx.setNotice('ok', 'Downloaded backup JSON.');
  });

  const copyBtn = el('button', { type: 'button', class: 'folio-btn' }, 'Copy JSON');
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(exportSettingsJson(ctx.settings));
      ctx.setNotice('ok', 'Copied backup JSON to clipboard.');
    } catch {
      ctx.setNotice('error', 'Clipboard access denied.');
    }
  });

  wrap.append(
    createSection(
      'Export settings & presets',
      null,
      el('div', { class: 'folio-inline-row' }, downloadBtn, copyBtn),
      el(
        'p',
        { class: 'folio-muted-note' },
        'Exports your full configuration and all custom preset snapshots.',
      ),
    ),
  );

  const importTextarea = el('textarea', {
    class: 'folio-textarea',
    placeholder: 'Paste exported Folio JSON here, or choose a .json file below...',
    'aria-label': 'Import settings JSON',
  }) as HTMLTextAreaElement;

  const importFileInput = el('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'folio-input',
    'aria-label': 'Choose JSON backup file',
  }) as HTMLInputElement;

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
          `Imported settings. Re-upload local font "${missingLocalFontRef}" in the Type tab on this device.`,
        );
      } else {
        ctx.setNotice('ok', 'Imported settings and presets.');
      }
      importTextarea.value = '';
    } catch (err: unknown) {
      ctx.setNotice('error', err instanceof Error ? err.message : 'Failed to import JSON.');
    }
  };

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files?.[0];
    if (!file) return;
    const text = await file.text();
    applyImportJson(text);
    importFileInput.value = '';
  });

  const importBtn = el('button', { type: 'button', class: 'folio-btn' }, 'Import pasted JSON');
  importBtn.addEventListener('click', () => applyImportJson(importTextarea.value));

  wrap.append(
    createSection(
      'Import backup',
      null,
      importFileInput,
      importTextarea,
      importBtn,
    ),
  );

  const resetBtn = el(
    'button',
    { type: 'button', class: 'folio-btn is-danger' },
    resetConfirmState.armed ? 'Confirm reset all settings' : 'Reset all settings to default',
  );
  resetBtn.addEventListener('click', () => {
    if (!resetConfirmState.armed) {
      resetConfirmState.set(true);
      return;
    }
    resetConfirmState.set(false);
    ctx.commitUpdate(() => structuredClone(DEFAULT_SETTINGS));
    ctx.setNotice('ok', 'Restored default settings.');
  });

  wrap.append(createSection('Reset', null, resetBtn));

  return wrap;
}
