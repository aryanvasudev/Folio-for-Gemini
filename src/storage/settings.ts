import { storage } from 'wxt/utils/storage';
import { SIDEBAR_ITEMS, type SidebarItemKey } from '../selectors/gemini';
import { normalizeHex } from '../styles/theme';
import {
  BUILTIN_PRESETS,
  DEFAULT_HIDDEN_SIDEBAR_ITEMS,
  DEFAULT_SETTINGS,
  DEFAULT_SNAPSHOT,
  type FolioExportPayload,
  type FolioSettings,
  type FontSource,
  type PresetRecord,
  type SettingsSnapshot,
  type UploadedFontRecord,
} from '../types/settings';

const SETTINGS_STORAGE_KEY = 'sync:folioSettingsV1' as const;
const UPLOADED_FONTS_STORAGE_KEY = 'local:folioUploadedFontsV1' as const;

export const folioSettingsStorage = storage.defineItem<FolioSettings>(SETTINGS_STORAGE_KEY, {
  fallback: structuredClone(DEFAULT_SETTINGS),
});

export const uploadedFontsStorage = storage.defineItem<UploadedFontRecord[]>(
  UPLOADED_FONTS_STORAGE_KEY,
  {
    fallback: [],
  },
);

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asString(value: unknown, fallback: string, maxLen = 120): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function sanitizeFontSource(value: unknown): FontSource {
  if (value === 'bundled' || value === 'os' || value === 'uploaded' || value === 'google') {
    return value;
  }
  return DEFAULT_SNAPSHOT.typography.fontSource;
}

function sanitizeHiddenSidebarItems(raw: unknown): Record<SidebarItemKey, boolean> {
  const result = { ...DEFAULT_HIDDEN_SIDEBAR_ITEMS };
  if (!raw || typeof raw !== 'object') return result;
  const record = raw as Record<string, unknown>;
  for (const item of SIDEBAR_ITEMS) {
    result[item.key] = asBoolean(record[item.key], false);
  }
  return result;
}

export function sanitizeSnapshot(raw: unknown): SettingsSnapshot {
  const input = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawTypo =
    input.typography && typeof input.typography === 'object'
      ? (input.typography as Record<string, unknown>)
      : {};
  const rawColors =
    input.colors && typeof input.colors === 'object'
      ? (input.colors as Record<string, unknown>)
      : {};
  const rawFilters =
    input.filters && typeof input.filters === 'object'
      ? (input.filters as Record<string, unknown>)
      : {};
  const rawLayout =
    input.layout && typeof input.layout === 'object'
      ? (input.layout as Record<string, unknown>)
      : {};
  const rawDeclutter =
    input.declutter && typeof input.declutter === 'object'
      ? (input.declutter as Record<string, unknown>)
      : {};

  return {
    focusMode: asBoolean(input.focusMode, DEFAULT_SNAPSHOT.focusMode),
    typography: {
      fontSource: sanitizeFontSource(rawTypo.fontSource),
      fontName:
        asString(rawTypo.fontName, DEFAULT_SNAPSHOT.typography.fontName) ||
        DEFAULT_SNAPSHOT.typography.fontName,
      customOsFont: asString(rawTypo.customOsFont, DEFAULT_SNAPSHOT.typography.customOsFont),
      uploadedFontId:
        typeof rawTypo.uploadedFontId === 'string' && rawTypo.uploadedFontId.trim().length > 0
          ? rawTypo.uploadedFontId.trim().slice(0, 80)
          : null,
      googleFontName: asString(
        rawTypo.googleFontName,
        DEFAULT_SNAPSHOT.typography.googleFontName,
      ),
      fontSizePx: Number(clamp(rawTypo.fontSizePx, 12, 26, DEFAULT_SNAPSHOT.typography.fontSizePx).toFixed(1)),
      fontWeight: Math.round(clamp(rawTypo.fontWeight, 300, 700, DEFAULT_SNAPSHOT.typography.fontWeight) / 50) * 50,
      lineHeight: Number(clamp(rawTypo.lineHeight, 1.2, 2.4, DEFAULT_SNAPSHOT.typography.lineHeight).toFixed(2)),
      letterSpacingEm: Number(
        clamp(rawTypo.letterSpacingEm, -0.04, 0.12, DEFAULT_SNAPSHOT.typography.letterSpacingEm).toFixed(3),
      ),
      paragraphGapEm: Number(
        clamp(rawTypo.paragraphGapEm, 0.3, 2.2, DEFAULT_SNAPSHOT.typography.paragraphGapEm).toFixed(2),
      ),
      codeFontName:
        asString(rawTypo.codeFontName, DEFAULT_SNAPSHOT.typography.codeFontName) ||
        DEFAULT_SNAPSHOT.typography.codeFontName,
      codeFontSizePx: Number(
        clamp(rawTypo.codeFontSizePx, 11, 22, DEFAULT_SNAPSHOT.typography.codeFontSizePx).toFixed(1),
      ),
    },
    colors: {
      useCustomColors: asBoolean(rawColors.useCustomColors, DEFAULT_SNAPSHOT.colors.useCustomColors),
      textColor: normalizeHex(
        typeof rawColors.textColor === 'string' ? rawColors.textColor : '',
        DEFAULT_SNAPSHOT.colors.textColor,
      ),
      backgroundColor: normalizeHex(
        typeof rawColors.backgroundColor === 'string' ? rawColors.backgroundColor : '',
        DEFAULT_SNAPSHOT.colors.backgroundColor,
      ),
    },
    filters: {
      brightness: Math.round(clamp(rawFilters.brightness, 60, 140, DEFAULT_SNAPSHOT.filters.brightness)),
      contrast: Math.round(clamp(rawFilters.contrast, 60, 150, DEFAULT_SNAPSHOT.filters.contrast)),
      sepia: Math.round(clamp(rawFilters.sepia, 0, 100, DEFAULT_SNAPSHOT.filters.sepia)),
      grayscale: Math.round(clamp(rawFilters.grayscale, 0, 100, DEFAULT_SNAPSHOT.filters.grayscale)),
    },
    layout: {
      chatMaxWidthPercent: Math.round(
        clamp(rawLayout.chatMaxWidthPercent, 45, 98, DEFAULT_SNAPSHOT.layout.chatMaxWidthPercent),
      ),
      moveScrollButtonToCorner: asBoolean(
        rawLayout.moveScrollButtonToCorner,
        DEFAULT_SNAPSHOT.layout.moveScrollButtonToCorner,
      ),
      compactAttachmentPills: asBoolean(
        rawLayout.compactAttachmentPills,
        DEFAULT_SNAPSHOT.layout.compactAttachmentPills,
      ),
    },
    declutter: {
      hideUpgradePrompts: asBoolean(
        rawDeclutter.hideUpgradePrompts,
        DEFAULT_SNAPSHOT.declutter.hideUpgradePrompts,
      ),
      hideFooterDisclaimer: asBoolean(
        rawDeclutter.hideFooterDisclaimer,
        DEFAULT_SNAPSHOT.declutter.hideFooterDisclaimer,
      ),
      hideNewChatCards: asBoolean(
        rawDeclutter.hideNewChatCards,
        DEFAULT_SNAPSHOT.declutter.hideNewChatCards,
      ),
      hoverOnlyMessageActions: asBoolean(
        rawDeclutter.hoverOnlyMessageActions,
        DEFAULT_SNAPSHOT.declutter.hoverOnlyMessageActions,
      ),
      hiddenSidebarItems: sanitizeHiddenSidebarItems(rawDeclutter.hiddenSidebarItems),
    },
  };
}

function sanitizeUserPresets(raw: unknown): PresetRecord[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const presets: PresetRecord[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = asString(obj.id, '', 64);
    const name = asString(obj.name, '', 48);
    if (!id || !name || id.startsWith('builtin:') || seenIds.has(id)) continue;
    seenIds.add(id);
    presets.push({
      id,
      name,
      snapshot: sanitizeSnapshot(obj.snapshot),
    });
    if (presets.length >= 30) break;
  }
  return presets;
}

/**
 * Migrates and normalizes raw persisted settings into a valid FolioSettings v1 object.
 */
export function migrateAndSanitizeSettings(raw: unknown): FolioSettings {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_SETTINGS);
  }
  const input = raw as Record<string, unknown>;
  const snapshot = sanitizeSnapshot(input);
  const presets = sanitizeUserPresets(input.presets);
  const rawActiveId =
    typeof input.activePresetId === 'string' && input.activePresetId.trim().length > 0
      ? input.activePresetId.trim().slice(0, 64)
      : null;

  const validPresetIds = new Set<string>([
    ...BUILTIN_PRESETS.map((p) => p.id),
    ...presets.map((p) => p.id),
  ]);

  return {
    version: 1,
    enabled: asBoolean(input.enabled, DEFAULT_SETTINGS.enabled),
    activePresetId: rawActiveId && validPresetIds.has(rawActiveId) ? rawActiveId : null,
    ...snapshot,
    presets,
  };
}

export function extractSnapshot(settings: FolioSettings): SettingsSnapshot {
  return sanitizeSnapshot({
    focusMode: settings.focusMode,
    typography: settings.typography,
    colors: settings.colors,
    filters: settings.filters,
    layout: settings.layout,
    declutter: settings.declutter,
  });
}

export function getAllPresets(settings: FolioSettings): PresetRecord[] {
  return [...BUILTIN_PRESETS, ...settings.presets];
}

export function applyPresetById(settings: FolioSettings, presetId: string): FolioSettings {
  const target = getAllPresets(settings).find((preset) => preset.id === presetId);
  if (!target) return settings;
  return {
    ...settings,
    activePresetId: target.id,
    ...structuredClone(target.snapshot),
  };
}

export function saveUserPreset(
  settings: FolioSettings,
  name: string,
  overwriteId?: string,
): FolioSettings {
  const cleanName = name.trim().slice(0, 48);
  if (!cleanName) {
    throw new Error('Preset name cannot be empty.');
  }
  const snapshot = extractSnapshot(settings);

  if (overwriteId && !overwriteId.startsWith('builtin:')) {
    const existing = settings.presets.find((p) => p.id === overwriteId);
    if (existing) {
      const updated = settings.presets.map((p) =>
        p.id === overwriteId ? { ...p, name: cleanName, snapshot } : p,
      );
      return {
        ...settings,
        activePresetId: overwriteId,
        presets: updated,
      };
    }
  }

  const newId = `user:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    ...settings,
    activePresetId: newId,
    presets: [...settings.presets, { id: newId, name: cleanName, snapshot }],
  };
}

export function renameUserPreset(
  settings: FolioSettings,
  presetId: string,
  newName: string,
): FolioSettings {
  if (presetId.startsWith('builtin:')) return settings;
  const cleanName = newName.trim().slice(0, 48);
  if (!cleanName) return settings;
  return {
    ...settings,
    presets: settings.presets.map((p) => (p.id === presetId ? { ...p, name: cleanName } : p)),
  };
}

export function deleteUserPreset(settings: FolioSettings, presetId: string): FolioSettings {
  if (presetId.startsWith('builtin:')) return settings;
  const nextPresets = settings.presets.filter((p) => p.id !== presetId);
  return {
    ...settings,
    activePresetId: settings.activePresetId === presetId ? null : settings.activePresetId,
    presets: nextPresets,
  };
}

export function exportSettingsJson(settings: FolioSettings): string {
  const payload: FolioExportPayload = {
    app: 'folio-for-gemini',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    settings: migrateAndSanitizeSettings(settings),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImportedSettingsJson(rawJson: string): {
  settings: FolioSettings;
  missingLocalFontRef: string | null;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Invalid JSON file. Check syntax and try again.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Imported file must contain a JSON object.');
  }

  const obj = parsed as Record<string, unknown>;
  let candidate: unknown = parsed;

  if ('app' in obj) {
    if (obj.app !== 'folio-for-gemini') {
      throw new Error('Unrecognized backup file (expected Folio for Gemini export).');
    }
    if (obj.schemaVersion !== 1) {
      throw new Error(`Unsupported backup schema version: ${String(obj.schemaVersion)}.`);
    }
    candidate = obj.settings;
  } else if ('version' in obj && obj.version !== 1) {
    throw new Error(`Unsupported settings version: ${String(obj.version)}.`);
  }

  const sanitized = migrateAndSanitizeSettings(candidate);
  const missingLocalFontRef =
    sanitized.typography.fontSource === 'uploaded' && sanitized.typography.uploadedFontId
      ? sanitized.typography.fontName || sanitized.typography.uploadedFontId
      : null;

  return {
    settings: sanitized,
    missingLocalFontRef,
  };
}

export async function getSettings(): Promise<FolioSettings> {
  const stored = await folioSettingsStorage.getValue();
  return migrateAndSanitizeSettings(stored);
}

export async function updateSettings(
  updater: FolioSettings | ((current: FolioSettings) => FolioSettings),
): Promise<FolioSettings> {
  const current = await getSettings();
  const next = typeof updater === 'function' ? updater(current) : updater;
  const sanitized = migrateAndSanitizeSettings(next);
  await folioSettingsStorage.setValue(sanitized);
  return sanitized;
}
