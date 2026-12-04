import { describe, expect, it } from 'vitest';
import {
  applyPresetById,
  deleteUserPreset,
  exportSettingsJson,
  extractSnapshot,
  migrateAndSanitizeSettings,
  parseImportedSettingsJson,
  renameUserPreset,
  saveUserPreset,
} from '../src/storage/settings';
import { BUILTIN_PRESETS, DEFAULT_SETTINGS } from '../src/types/settings';

describe('settings defaults, snapshots, and validation', () => {
  it('provides clean default settings with three built-in presets', () => {
    expect(DEFAULT_SETTINGS.version).toBe(1);
    expect(DEFAULT_SETTINGS.enabled).toBe(true);
    expect(DEFAULT_SETTINGS.activePresetId).toBe('builtin:warm-charcoal');
    expect(BUILTIN_PRESETS.map((p) => p.name)).toEqual([
      'Warm Charcoal',
      'Soft Slate',
      'Paper Sepia',
    ]);
  });

  it('applies a built-in preset and captures full snapshots for user presets', () => {
    const paper = applyPresetById(DEFAULT_SETTINGS, 'builtin:paper-sepia');
    expect(paper.activePresetId).toBe('builtin:paper-sepia');
    expect(paper.colors.backgroundColor).toBe('#F3ECE0');
    expect(paper.typography.fontName).toBe('Literata');
    expect(paper.filters.sepia).toBe(8);

    const modified = {
      ...paper,
      focusMode: true,
      layout: { ...paper.layout, chatMaxWidthPercent: 88 },
      declutter: {
        ...paper.declutter,
        hideFooterDisclaimer: true,
        hiddenSidebarItems: { ...paper.declutter.hiddenSidebarItems, gems: true },
      },
    };

    const withSaved = saveUserPreset(modified, 'Study Full Width');
    expect(withSaved.presets).toHaveLength(1);
    const savedId = withSaved.presets[0]!.id;
    expect(withSaved.activePresetId).toBe(savedId);

    const switchedBack = applyPresetById(withSaved, 'builtin:warm-charcoal');
    expect(switchedBack.focusMode).toBe(false);
    expect(switchedBack.layout.chatMaxWidthPercent).toBe(76);

    const reapplied = applyPresetById(switchedBack, savedId);
    expect(reapplied.focusMode).toBe(true);
    expect(reapplied.layout.chatMaxWidthPercent).toBe(88);
    expect(reapplied.declutter.hideFooterDisclaimer).toBe(true);
    expect(reapplied.declutter.hiddenSidebarItems.gems).toBe(true);
    expect(reapplied.colors.backgroundColor).toBe('#F3ECE0');
  });

  it('renames and deletes user presets while protecting built-in presets', () => {
    const saved = saveUserPreset(DEFAULT_SETTINGS, 'Night Focus');
    const id = saved.presets[0]!.id;

    const renamed = renameUserPreset(saved, id, 'Late Night');
    expect(renamed.presets[0]?.name).toBe('Late Night');

    const protectedBuiltIn = deleteUserPreset(renamed, 'builtin:warm-charcoal');
    expect(protectedBuiltIn.presets).toHaveLength(1);

    const deleted = deleteUserPreset(renamed, id);
    expect(deleted.presets).toHaveLength(0);
    expect(deleted.activePresetId).toBeNull();
  });

  it('clamps out-of-range values and sanitizes corrupted input', () => {
    const sanitized = migrateAndSanitizeSettings({
      enabled: 'nope',
      activePresetId: 'non-existent',
      typography: {
        fontSource: 'evil-source',
        fontSizePx: 999,
        fontWeight: 423,
        lineHeight: 0.4,
        letterSpacingEm: 5,
        paragraphGapEm: -3,
        codeFontSizePx: 2,
      },
      colors: {
        useCustomColors: true,
        backgroundColor: 'not-a-color',
        textColor: '#abc',
      },
      filters: {
        brightness: 999,
        contrast: 10,
        sepia: -5,
        grayscale: 250,
      },
      layout: {
        chatMaxWidthPercent: 200,
      },
    });

    expect(sanitized.enabled).toBe(true);
    expect(sanitized.activePresetId).toBeNull();
    expect(sanitized.typography.fontSource).toBe('bundled');
    expect(sanitized.typography.fontSizePx).toBe(26);
    expect(sanitized.typography.fontWeight).toBe(400);
    expect(sanitized.typography.lineHeight).toBe(1.2);
    expect(sanitized.typography.letterSpacingEm).toBe(0.12);
    expect(sanitized.typography.paragraphGapEm).toBe(0.3);
    expect(sanitized.typography.codeFontSizePx).toBe(11);
    expect(sanitized.colors.backgroundColor).toBe('#1A1917');
    expect(sanitized.colors.textColor).toBe('#AABBCC');
    expect(sanitized.filters).toEqual({
      brightness: 140,
      contrast: 60,
      sepia: 0,
      grayscale: 100,
    });
    expect(sanitized.layout.chatMaxWidthPercent).toBe(98);
  });

  it('round-trips JSON export/import and flags missing uploaded font references', () => {
    const withUploadedFont = {
      ...DEFAULT_SETTINGS,
      typography: {
        ...DEFAULT_SETTINGS.typography,
        fontSource: 'uploaded' as const,
        uploadedFontId: 'font-123',
        fontName: 'Custom Mono',
      },
    };
    const json = exportSettingsJson(withUploadedFont);
    const parsed = parseImportedSettingsJson(json);

    expect(parsed.settings.typography.fontSource).toBe('uploaded');
    expect(parsed.settings.typography.uploadedFontId).toBe('font-123');
    expect(parsed.missingLocalFontRef).toBe('Custom Mono');

    const snapshot = extractSnapshot(parsed.settings);
    expect(snapshot.typography.fontName).toBe('Custom Mono');
  });

  it('rejects malformed or incompatible JSON imports', () => {
    expect(() => parseImportedSettingsJson('{bad json')).toThrow(/Invalid JSON/);
    expect(() =>
      parseImportedSettingsJson(JSON.stringify({ app: 'other-ext', schemaVersion: 1, settings: {} })),
    ).toThrow(/Unrecognized backup/);
    expect(() =>
      parseImportedSettingsJson(
        JSON.stringify({ app: 'folio-for-gemini', schemaVersion: 99, settings: {} }),
      ),
    ).toThrow(/Unsupported backup schema/);
  });
});
