import type { SidebarItemKey } from '../selectors/gemini';

export type FontSource = 'bundled' | 'os' | 'uploaded' | 'google';

export interface TypographySettings {
  fontSource: FontSource;
  fontName: string;
  customOsFont: string;
  uploadedFontId: string | null;
  googleFontName: string;
  fontSizePx: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacingEm: number;
  paragraphGapEm: number;
  codeFontName: string;
  codeFontSizePx: number;
}

export interface ColorSettings {
  useCustomColors: boolean;
  textColor: string;
  backgroundColor: string;
}

export interface FilterSettings {
  brightness: number;
  contrast: number;
  sepia: number;
  grayscale: number;
}

export interface LayoutSettings {
  chatMaxWidthPercent: number;
  moveScrollButtonToCorner: boolean;
  compactAttachmentPills: boolean;
}

export interface DeclutterSettings {
  hideUpgradePrompts: boolean;
  hideFooterDisclaimer: boolean;
  hideNewChatCards: boolean;
  hoverOnlyMessageActions: boolean;
  hiddenSidebarItems: Record<SidebarItemKey, boolean>;
}

export interface SettingsSnapshot {
  focusMode: boolean;
  typography: TypographySettings;
  colors: ColorSettings;
  filters: FilterSettings;
  layout: LayoutSettings;
  declutter: DeclutterSettings;
}

export interface PresetRecord {
  id: string;
  name: string;
  builtIn?: boolean;
  snapshot: SettingsSnapshot;
}

export interface UploadedFontRecord {
  id: string;
  name: string;
  dataUrl: string;
  format: 'woff2' | 'ttf' | 'otf';
  createdAt: number;
}

export interface FolioSettings extends SettingsSnapshot {
  version: 1;
  enabled: boolean;
  activePresetId: string | null;
  presets: PresetRecord[];
}

export interface FolioExportPayload {
  app: 'folio-for-gemini';
  schemaVersion: 1;
  exportedAt: string;
  settings: FolioSettings;
}

export const BUNDLED_FONT_NAMES = [
  'Atkinson Hyperlegible Next',
  'Inter',
  'Literata',
  'Newsreader',
  'Source Serif 4',
  'Plus Jakarta Sans',
  'JetBrains Mono',
] as const;

export const CODE_FONT_OPTIONS = [
  'Inherit',
  'JetBrains Mono',
  'Fira Code',
  'Cascadia Code',
  'Consolas',
  'ui-monospace',
] as const;

export const DEFAULT_HIDDEN_SIDEBAR_ITEMS: Record<SidebarItemKey, boolean> = {
  search: false,
  library: false,
  gems: false,
  scheduled: false,
  students: false,
  notebooks: false,
  settings: false,
};

export const DEFAULT_SNAPSHOT: SettingsSnapshot = {
  focusMode: false,
  typography: {
    fontSource: 'bundled',
    fontName: 'Atkinson Hyperlegible Next',
    customOsFont: '',
    uploadedFontId: null,
    googleFontName: 'IBM Plex Sans',
    fontSizePx: 17,
    fontWeight: 400,
    lineHeight: 1.65,
    letterSpacingEm: 0.005,
    paragraphGapEm: 0.85,
    codeFontName: 'JetBrains Mono',
    codeFontSizePx: 14.5,
  },
  colors: {
    useCustomColors: true,
    textColor: '#E6DFD3',
    backgroundColor: '#1A1917',
  },
  filters: {
    brightness: 100,
    contrast: 100,
    sepia: 0,
    grayscale: 0,
  },
  layout: {
    chatMaxWidthPercent: 76,
    moveScrollButtonToCorner: true,
    compactAttachmentPills: false,
  },
  declutter: {
    hideUpgradePrompts: true,
    hideFooterDisclaimer: false,
    hideNewChatCards: false,
    hoverOnlyMessageActions: false,
    hiddenSidebarItems: { ...DEFAULT_HIDDEN_SIDEBAR_ITEMS },
  },
};

export const BUILTIN_PRESETS: readonly PresetRecord[] = [
  {
    id: 'builtin:warm-charcoal',
    name: 'Warm Charcoal',
    builtIn: true,
    snapshot: {
      ...DEFAULT_SNAPSHOT,
      typography: { ...DEFAULT_SNAPSHOT.typography },
      colors: {
        useCustomColors: true,
        backgroundColor: '#1A1917',
        textColor: '#E6DFD3',
      },
      filters: { brightness: 100, contrast: 100, sepia: 0, grayscale: 0 },
      layout: { ...DEFAULT_SNAPSHOT.layout, chatMaxWidthPercent: 76 },
      declutter: {
        ...DEFAULT_SNAPSHOT.declutter,
        hiddenSidebarItems: { ...DEFAULT_HIDDEN_SIDEBAR_ITEMS },
      },
    },
  },
  {
    id: 'builtin:soft-slate',
    name: 'Soft Slate',
    builtIn: true,
    snapshot: {
      ...DEFAULT_SNAPSHOT,
      typography: {
        ...DEFAULT_SNAPSHOT.typography,
        fontSource: 'bundled',
        fontName: 'Inter',
        fontSizePx: 16.5,
        lineHeight: 1.64,
        letterSpacingEm: 0,
      },
      colors: {
        useCustomColors: true,
        backgroundColor: '#1C222B',
        textColor: '#D8E0EB',
      },
      filters: { brightness: 100, contrast: 100, sepia: 0, grayscale: 0 },
      layout: { ...DEFAULT_SNAPSHOT.layout, chatMaxWidthPercent: 78 },
      declutter: {
        ...DEFAULT_SNAPSHOT.declutter,
        hiddenSidebarItems: { ...DEFAULT_HIDDEN_SIDEBAR_ITEMS },
      },
    },
  },
  {
    id: 'builtin:paper-sepia',
    name: 'Paper Sepia',
    builtIn: true,
    snapshot: {
      ...DEFAULT_SNAPSHOT,
      typography: {
        ...DEFAULT_SNAPSHOT.typography,
        fontSource: 'bundled',
        fontName: 'Literata',
        fontSizePx: 17.5,
        lineHeight: 1.72,
        letterSpacingEm: 0.004,
        paragraphGapEm: 0.95,
      },
      colors: {
        useCustomColors: true,
        backgroundColor: '#F3ECE0',
        textColor: '#2B241B',
      },
      filters: { brightness: 98, contrast: 98, sepia: 8, grayscale: 0 },
      layout: { ...DEFAULT_SNAPSHOT.layout, chatMaxWidthPercent: 72 },
      declutter: {
        ...DEFAULT_SNAPSHOT.declutter,
        hiddenSidebarItems: { ...DEFAULT_HIDDEN_SIDEBAR_ITEMS },
      },
    },
  },
];

export const DEFAULT_SETTINGS: FolioSettings = {
  version: 1,
  enabled: true,
  activePresetId: 'builtin:warm-charcoal',
  ...structuredClone(DEFAULT_SNAPSHOT),
  presets: [],
};
