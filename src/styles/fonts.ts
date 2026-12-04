import type { FontSource, TypographySettings, UploadedFontRecord } from '../types/settings';

export interface BundledFontMeta {
  name: string;
  file: string;
  cssFamily: string;
  fallbackStack: string;
  category: 'sans' | 'serif' | 'mono';
}

export const BUNDLED_FONTS: readonly BundledFontMeta[] = [
  {
    name: 'Atkinson Hyperlegible Next',
    file: 'fonts/atkinson-hyperlegible-next.woff2',
    cssFamily: 'Folio Atkinson Hyperlegible Next',
    fallbackStack: '"Atkinson Hyperlegible Next", system-ui, -apple-system, sans-serif',
    category: 'sans',
  },
  {
    name: 'Inter',
    file: 'fonts/inter.woff2',
    cssFamily: 'Folio Inter',
    fallbackStack: '"Inter", system-ui, -apple-system, sans-serif',
    category: 'sans',
  },
  {
    name: 'Plus Jakarta Sans',
    file: 'fonts/plus-jakarta-sans.woff2',
    cssFamily: 'Folio Plus Jakarta Sans',
    fallbackStack: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
    category: 'sans',
  },
  {
    name: 'Literata',
    file: 'fonts/literata.woff2',
    cssFamily: 'Folio Literata',
    fallbackStack: '"Literata", Georgia, Cambria, serif',
    category: 'serif',
  },
  {
    name: 'Newsreader',
    file: 'fonts/newsreader.woff2',
    cssFamily: 'Folio Newsreader',
    fallbackStack: '"Newsreader", Georgia, Cambria, serif',
    category: 'serif',
  },
  {
    name: 'Source Serif 4',
    file: 'fonts/source-serif-4.woff2',
    cssFamily: 'Folio Source Serif 4',
    fallbackStack: '"Source Serif 4", Georgia, Cambria, serif',
    category: 'serif',
  },
  {
    name: 'JetBrains Mono',
    file: 'fonts/jetbrains-mono.woff2',
    cssFamily: 'Folio JetBrains Mono',
    fallbackStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    category: 'mono',
  },
];

const BUNDLED_STYLE_ID = 'folio-bundled-fonts-style';
const UPLOADED_STYLE_ID = 'folio-uploaded-font-style';
const GOOGLE_LINK_ID = 'folio-google-font-link';

export function findBundledFont(name: string): BundledFontMeta {
  return BUNDLED_FONTS.find((f) => f.name === name) ?? BUNDLED_FONTS[0]!;
}

export function sanitizeCssFontName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9 _\-+.,]/g, '').trim().slice(0, 80);
}

export function uploadedFontCssFamily(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return `FolioUploaded_${safeId}`;
}

export function resolveBodyFontStack(
  typography: TypographySettings,
  uploadedFont: UploadedFontRecord | null,
): string {
  const source: FontSource = typography.fontSource;

  if (source === 'os') {
    const safe = sanitizeCssFontName(typography.customOsFont);
    if (safe) {
      return `"${safe}", system-ui, -apple-system, sans-serif`;
    }
  }

  if (source === 'uploaded' && uploadedFont) {
    return `"${uploadedFontCssFamily(uploadedFont.id)}", system-ui, -apple-system, sans-serif`;
  }

  if (source === 'google') {
    const safe = sanitizeCssFontName(typography.googleFontName);
    if (safe) {
      return `"${safe}", system-ui, -apple-system, sans-serif`;
    }
  }

  const meta = findBundledFont(typography.fontName);
  return `"${meta.cssFamily}", ${meta.fallbackStack}`;
}

export function resolveCodeFontStack(codeFontName: string): string {
  if (!codeFontName || codeFontName === 'Inherit') {
    return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  }
  if (codeFontName === 'JetBrains Mono') {
    return `"Folio JetBrains Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  }
  const safe = sanitizeCssFontName(codeFontName);
  if (!safe || safe === 'ui-monospace') {
    return 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  }
  return `"${safe}", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
}

function getStyleMountTarget(doc: Document): HTMLElement {
  return doc.head ?? doc.documentElement;
}

export function ensureBundledFontFaces(
  doc: Document,
  resolveExtensionUrl: (assetPath: string) => string,
): void {
  if (doc.getElementById(BUNDLED_STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = BUNDLED_STYLE_ID;
  style.textContent = BUNDLED_FONTS.map(
    (font) => `@font-face {
  font-family: "${font.cssFamily}";
  src: url("${resolveExtensionUrl(font.file)}") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}`,
  ).join('\n');
  getStyleMountTarget(doc).appendChild(style);
}

export function syncUploadedFontFace(doc: Document, record: UploadedFontRecord | null): void {
  const existing = doc.getElementById(UPLOADED_STYLE_ID);
  if (!record) {
    existing?.remove();
    return;
  }

  const formatToken =
    record.format === 'ttf' ? 'truetype' : record.format === 'otf' ? 'opentype' : 'woff2';
  const css = `@font-face {
  font-family: "${uploadedFontCssFamily(record.id)}";
  src: url("${record.dataUrl}") format("${formatToken}");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}`;

  if (existing) {
    if (existing.textContent !== css) {
      existing.textContent = css;
    }
    return;
  }

  const style = doc.createElement('style');
  style.id = UPLOADED_STYLE_ID;
  style.textContent = css;
  getStyleMountTarget(doc).appendChild(style);
}

export function buildGoogleFontsHref(fontName: string): string | null {
  const safe = sanitizeCssFontName(fontName).replace(/\s+/g, ' ');
  if (!safe) return null;
  const encoded = encodeURIComponent(safe).replace(/%20/g, '+');
  return `https://fonts.googleapis.com/css2?family=${encoded}:wght@300;400;500;600;700&display=swap`;
}

export function syncGoogleFontLink(doc: Document, enabled: boolean, fontName: string): void {
  const existing = doc.getElementById(GOOGLE_LINK_ID) as HTMLLinkElement | null;
  const href = enabled ? buildGoogleFontsHref(fontName) : null;

  if (!href) {
    existing?.remove();
    return;
  }

  if (existing) {
    if (existing.href !== href) {
      existing.href = href;
    }
    return;
  }

  const link = doc.createElement('link');
  link.id = GOOGLE_LINK_ID;
  link.rel = 'stylesheet';
  link.href = href;
  getStyleMountTarget(doc).appendChild(link);
}
