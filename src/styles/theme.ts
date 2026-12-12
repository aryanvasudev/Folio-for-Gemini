import type { FilterSettings, FolioSettings } from '../types/settings';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface DerivedPalette {
  isLightTheme: boolean;
  contrastRatio: number;
  bgBase: string;
  bgSurface: string;
  bgComposer: string;
  bgUserBubble: string;
  bgCode: string;
  borderSubtle: string;
  textPrimary: string;
  textMuted: string;
  iconColor: string;
  accentSubtle: string;
  accentSolid: string;
  primaryBg: string;
  primaryFg: string;
  hoverSurface: string;
}

export function normalizeHex(input: string, fallback = '#1A1917'): string {
  const trimmed = input.trim();
  const shortMatch = /^#?([0-9a-f]{3})$/i.exec(trimmed);
  if (shortMatch?.[1]) {
    const [r, g, b] = shortMatch[1];
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  const fullMatch = /^#?([0-9a-f]{6})$/i.exec(trimmed);
  if (fullMatch?.[1]) {
    return `#${fullMatch[1].toUpperCase()}`;
  }
  return fallback.toUpperCase();
}

export function hexToRgb(hex: string): RgbColor {
  const normalized = normalizeHex(hex);
  const int = Number.parseInt(normalized.slice(1), 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255,
  };
}

export function rgbToHex({ r, g, b }: RgbColor): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const t = Math.max(0, Math.min(1, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex({
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  });
}

export function hexToRgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  const clamped = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${Number(clamped.toFixed(3))})`;
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const linearize = (channel: number) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Derives a cohesive full-surface palette from backgroundColor and textColor.
 * Automatically adapts surface elevation direction for light vs. dark themes.
 */
export function deriveFullSurfacePalette(backgroundColor: string, textColor: string): DerivedPalette {
  const bgBase = normalizeHex(backgroundColor, '#1A1917');
  const textPrimary = normalizeHex(textColor, '#E6DFD3');
  const bgLum = getRelativeLuminance(bgBase);
  const textLum = getRelativeLuminance(textPrimary);
  const isLightTheme = bgLum > 0.42 || (bgLum > 0.22 && bgLum > textLum);

  const bgSurface = mixHex(bgBase, textPrimary, isLightTheme ? 0.045 : 0.055);

  const bgComposer = isLightTheme
    ? mixHex(bgBase, '#FFFFFF', 0.58)
    : mixHex(bgBase, textPrimary, 0.085);

  const bgUserBubble = mixHex(bgBase, textPrimary, isLightTheme ? 0.085 : 0.115);

  const bgCode = isLightTheme
    ? mixHex(bgBase, '#0F172A', 0.065)
    : mixHex(bgBase, '#000000', 0.34);

  const borderSubtle = hexToRgba(textPrimary, isLightTheme ? 0.14 : 0.15);
  const textMuted = mixHex(textPrimary, bgBase, 0.34);
  const iconColor = mixHex(textPrimary, bgBase, 0.2);

  const accentBase = isLightTheme ? '#1D4ED8' : '#8AB4F8';
  const accentSubtle = mixHex(bgBase, accentBase, isLightTheme ? 0.13 : 0.2);
  const accentSolid = mixHex(accentBase, textPrimary, isLightTheme ? 0.08 : 0.15);
  const primaryBg = mixHex(textPrimary, bgBase, isLightTheme ? 0.06 : 0.08);
  const primaryFg = bgBase;
  const hoverSurface = hexToRgba(textPrimary, isLightTheme ? 0.06 : 0.08);

  return {
    isLightTheme,
    contrastRatio: getContrastRatio(bgBase, textPrimary),
    bgBase,
    bgSurface,
    bgComposer,
    bgUserBubble,
    bgCode,
    borderSubtle,
    textPrimary,
    textMuted,
    iconColor,
    accentSubtle,
    accentSolid,
    primaryBg,
    primaryFg,
    hoverSurface,
  };
}

export function paletteToCssVars(palette: DerivedPalette): Record<string, string> {
  return {
    '--folio-bg-base': palette.bgBase,
    '--folio-bg-surface': palette.bgSurface,
    '--folio-bg-composer': palette.bgComposer,
    '--folio-bg-user-bubble': palette.bgUserBubble,
    '--folio-bg-code': palette.bgCode,
    '--folio-border-subtle': palette.borderSubtle,
    '--folio-text-primary': palette.textPrimary,
    '--folio-text-muted': palette.textMuted,
    '--folio-icon-color': palette.iconColor,
    '--folio-accent-subtle': palette.accentSubtle,
    '--folio-accent-solid': palette.accentSolid,
    '--folio-primary-bg': palette.primaryBg,
    '--folio-primary-fg': palette.primaryFg,
    '--folio-hover-surface': palette.hoverSurface,
    '--folio-color-scheme': palette.isLightTheme ? 'light' : 'dark',
  };
}

export function buildFilterCss(filters: FilterSettings): string | null {
  const { brightness, contrast, sepia, grayscale } = filters;
  if (brightness === 100 && contrast === 100 && sepia === 0 && grayscale === 0) {
    return null;
  }
  const parts: string[] = [];
  if (brightness !== 100) parts.push(`brightness(${brightness}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast}%)`);
  if (sepia !== 0) parts.push(`sepia(${sepia}%)`);
  if (grayscale !== 0) parts.push(`grayscale(${grayscale}%)`);
  return parts.join(' ');
}

const PALETTE_CSS_VARS = [
  '--folio-bg-base',
  '--folio-bg-surface',
  '--folio-bg-composer',
  '--folio-bg-user-bubble',
  '--folio-bg-code',
  '--folio-border-subtle',
  '--folio-text-primary',
  '--folio-text-muted',
  '--folio-icon-color',
  '--folio-accent-subtle',
  '--folio-accent-solid',
  '--folio-primary-bg',
  '--folio-primary-fg',
  '--folio-hover-surface',
  '--folio-color-scheme',
] as const;

const FOLIO_CSS_VARS = [
  ...PALETTE_CSS_VARS,
  '--folio-font-family',
  '--folio-font-size',
  '--folio-font-weight',
  '--folio-line-height',
  '--folio-letter-spacing',
  '--folio-paragraph-gap',
  '--folio-code-font-family',
  '--folio-code-font-size',
  '--folio-chat-max-width',
  '--folio-filter',
] as const;

function setAttrIfChanged(el: HTMLElement, name: string, value: string): void {
  if (el.getAttribute(name) !== value) {
    el.setAttribute(name, value);
  }
}

function removeAttrIfPresent(el: HTMLElement, name: string): void {
  if (el.hasAttribute(name)) {
    el.removeAttribute(name);
  }
}

function setPropIfChanged(style: CSSStyleDeclaration, prop: string, value: string): void {
  if (style.getPropertyValue(prop) !== value) {
    style.setProperty(prop, value);
  }
}

function removePropIfPresent(style: CSSStyleDeclaration, prop: string): void {
  if (style.getPropertyValue(prop) !== '') {
    style.removeProperty(prop);
  }
}

export function applyRootThemeAndTypography(
  root: HTMLElement,
  settings: FolioSettings,
  resolvedFonts: { bodyStack: string; codeStack: string },
): void {
  if (!settings.enabled) {
    removeAttrIfPresent(root, 'data-folio-enabled');
    removeAttrIfPresent(root, 'data-folio-theme');
    removeAttrIfPresent(root, 'data-folio-custom-colors');
    removeAttrIfPresent(root, 'data-folio-has-filter');
    removeAttrIfPresent(root, 'data-folio-scroll-corner');
    removeAttrIfPresent(root, 'data-folio-compact-pills');
    removeAttrIfPresent(root, 'data-folio-hide-disclaimer');
    removeAttrIfPresent(root, 'data-folio-hide-new-chat-cards');
    removeAttrIfPresent(root, 'data-folio-hover-actions');
    for (const prop of FOLIO_CSS_VARS) {
      removePropIfPresent(root.style, prop);
    }
    return;
  }

  setAttrIfChanged(root, 'data-folio-enabled', 'true');

  if (settings.colors.useCustomColors) {
    const palette = deriveFullSurfacePalette(
      settings.colors.backgroundColor,
      settings.colors.textColor,
    );
    const vars = paletteToCssVars(palette);
    setAttrIfChanged(root, 'data-folio-custom-colors', 'true');
    setAttrIfChanged(root, 'data-folio-theme', palette.isLightTheme ? 'light' : 'dark');
    for (const [key, value] of Object.entries(vars)) {
      setPropIfChanged(root.style, key, value);
    }
  } else {
    setAttrIfChanged(root, 'data-folio-custom-colors', 'false');
    removeAttrIfPresent(root, 'data-folio-theme');
    for (const key of PALETTE_CSS_VARS) {
      removePropIfPresent(root.style, key);
    }
  }

  setPropIfChanged(root.style, '--folio-font-family', resolvedFonts.bodyStack);
  setPropIfChanged(root.style, '--folio-font-size', `${settings.typography.fontSizePx}px`);
  setPropIfChanged(root.style, '--folio-font-weight', `${settings.typography.fontWeight}`);
  setPropIfChanged(root.style, '--folio-line-height', `${settings.typography.lineHeight}`);
  setPropIfChanged(root.style, '--folio-letter-spacing', `${settings.typography.letterSpacingEm}em`);
  setPropIfChanged(root.style, '--folio-paragraph-gap', `${settings.typography.paragraphGapEm}em`);
  setPropIfChanged(root.style, '--folio-code-font-family', resolvedFonts.codeStack);
  setPropIfChanged(root.style, '--folio-code-font-size', `${settings.typography.codeFontSizePx}px`);
  setPropIfChanged(root.style, '--folio-chat-max-width', `${settings.layout.chatMaxWidthPercent}%`);

  const setToggleAttr = (name: string, active: boolean) => {
    if (active) {
      setAttrIfChanged(root, name, 'true');
    } else {
      removeAttrIfPresent(root, name);
    }
  };

  setToggleAttr('data-folio-scroll-corner', settings.layout.moveScrollButtonToCorner);
  setToggleAttr('data-folio-compact-pills', settings.layout.compactAttachmentPills);
  setToggleAttr('data-folio-hide-disclaimer', settings.declutter.hideFooterDisclaimer);
  setToggleAttr('data-folio-hide-new-chat-cards', settings.declutter.hideNewChatCards);
  setToggleAttr('data-folio-hover-actions', settings.declutter.hoverOnlyMessageActions);

  const filterCss = buildFilterCss(settings.filters);
  if (filterCss) {
    setAttrIfChanged(root, 'data-folio-has-filter', 'true');
    setPropIfChanged(root.style, '--folio-filter', filterCss);
  } else {
    removeAttrIfPresent(root, 'data-folio-has-filter');
    removePropIfPresent(root.style, '--folio-filter');
  }
}
