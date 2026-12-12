import { describe, expect, it, vi } from 'vitest';
import {
  applyRootThemeAndTypography,
  buildFilterCss,
  deriveFullSurfacePalette,
  getContrastRatio,
  getRelativeLuminance,
  normalizeHex,
  paletteToCssVars,
} from '../src/styles/theme';
import { DEFAULT_SETTINGS } from '../src/types/settings';

describe('full-surface color derivation engine', () => {
  it('normalizes short and unprefixed hex codes', () => {
    expect(normalizeHex('abc')).toBe('#AABBCC');
    expect(normalizeHex('#1a1917')).toBe('#1A1917');
    expect(normalizeHex('invalid', '#222222')).toBe('#222222');
  });

  it('computes relative luminance and WCAG contrast ratio', () => {
    expect(getRelativeLuminance('#000000')).toBe(0);
    expect(getRelativeLuminance('#FFFFFF')).toBe(1);
    expect(getContrastRatio('#000000', '#FFFFFF')).toBe(21);
  });

  it('derives dark surfaces coherently for Warm Charcoal', () => {
    const palette = deriveFullSurfacePalette('#1A1917', '#E6DFD3');
    expect(palette.isLightTheme).toBe(false);
    expect(palette.contrastRatio).toBeGreaterThan(10);
    expect(palette.bgBase).toBe('#1A1917');
    expect(palette.textPrimary).toBe('#E6DFD3');
    expect(palette.bgSurface).not.toBe(palette.bgBase);
    expect(palette.bgComposer).not.toBe(palette.bgBase);
    expect(palette.bgCode).not.toBe(palette.bgComposer);

    const vars = paletteToCssVars(palette);
    expect(vars['--folio-bg-base']).toBe('#1A1917');
    expect(vars['--folio-text-primary']).toBe('#E6DFD3');
    expect(vars['--folio-primary-fg']).toBe('#1A1917');
    expect(getContrastRatio(palette.primaryBg, palette.primaryFg)).toBeGreaterThan(8);
  });

  it('derives light surfaces coherently for Paper Sepia', () => {
    const palette = deriveFullSurfacePalette('#F3ECE0', '#2B241B');
    expect(palette.isLightTheme).toBe(true);
    expect(palette.contrastRatio).toBeGreaterThan(9);
    expect(getContrastRatio(palette.primaryBg, palette.primaryFg)).toBeGreaterThan(8);
    expect(getRelativeLuminance(palette.bgComposer)).toBeGreaterThan(
      getRelativeLuminance(palette.bgBase),
    );
    expect(getRelativeLuminance(palette.bgSurface)).toBeLessThan(
      getRelativeLuminance(palette.bgBase),
    );
  });

  it('omits filter CSS when neutral and builds filter string when active', () => {
    expect(buildFilterCss({ brightness: 100, contrast: 100, sepia: 0, grayscale: 0 })).toBeNull();
    expect(buildFilterCss({ brightness: 95, contrast: 105, sepia: 12, grayscale: 0 })).toBe(
      'brightness(95%) contrast(105%) sepia(12%)',
    );
  });

  it('applies and cleanly clears root attributes and CSS variables on toggle', () => {
    const root = document.createElement('html');
    const customSettings = {
      ...DEFAULT_SETTINGS,
      filters: { brightness: 96, contrast: 100, sepia: 10, grayscale: 0 },
    };

    applyRootThemeAndTypography(root, customSettings, {
      bodyStack: '"Folio Inter", sans-serif',
      codeStack: '"Folio JetBrains Mono", monospace',
    });

    expect(root.getAttribute('data-folio-enabled')).toBe('true');
    expect(root.getAttribute('data-folio-theme')).toBe('dark');
    expect(root.getAttribute('data-folio-has-filter')).toBe('true');
    expect(root.style.getPropertyValue('--folio-bg-base')).toBe('#1A1917');
    expect(root.style.getPropertyValue('--folio-font-size')).toBe('17px');
    expect(root.style.getPropertyValue('--folio-filter')).toBe('brightness(96%) sepia(10%)');

    applyRootThemeAndTypography(
      root,
      { ...customSettings, enabled: false },
      { bodyStack: '"Folio Inter", sans-serif', codeStack: '"Folio JetBrains Mono", monospace' },
    );

    expect(root.hasAttribute('data-folio-enabled')).toBe(false);
    expect(root.hasAttribute('data-folio-theme')).toBe(false);
    expect(root.hasAttribute('data-folio-has-filter')).toBe(false);
    expect(root.style.getPropertyValue('--folio-bg-base')).toBe('');
  });

  it('skips redundant DOM attribute and CSS property writes when settings are unchanged', () => {
    const root = document.createElement('html');
    const fonts = { bodyStack: '"Folio Inter", sans-serif', codeStack: '"Folio JetBrains Mono", monospace' };

    applyRootThemeAndTypography(root, DEFAULT_SETTINGS, fonts);

    const setAttrSpy = vi.spyOn(root, 'setAttribute');
    const removeAttrSpy = vi.spyOn(root, 'removeAttribute');
    const setPropSpy = vi.spyOn(root.style, 'setProperty');
    const removePropSpy = vi.spyOn(root.style, 'removeProperty');

    applyRootThemeAndTypography(root, DEFAULT_SETTINGS, fonts);

    expect(setAttrSpy).not.toHaveBeenCalled();
    expect(removeAttrSpy).not.toHaveBeenCalled();
    expect(setPropSpy).not.toHaveBeenCalled();
    expect(removePropSpy).not.toHaveBeenCalled();
  });
});
