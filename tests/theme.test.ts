import { describe, expect, it } from 'vitest';
import {
  deriveFullSurfacePalette,
  getContrastRatio,
  getRelativeLuminance,
  normalizeHex,
  paletteToCssVars,
} from '../src/styles/theme';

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
  });

  it('derives light surfaces coherently for Paper Sepia', () => {
    const palette = deriveFullSurfacePalette('#F3ECE0', '#2B241B');
    expect(palette.isLightTheme).toBe(true);
    expect(palette.contrastRatio).toBeGreaterThan(9);
    expect(getRelativeLuminance(palette.bgComposer)).toBeGreaterThan(
      getRelativeLuminance(palette.bgBase),
    );
    expect(getRelativeLuminance(palette.bgSurface)).toBeLessThan(
      getRelativeLuminance(palette.bgBase),
    );
  });
});
