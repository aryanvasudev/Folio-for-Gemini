import { browser } from 'wxt/browser';
import {
  folioSettingsStorage,
  migrateAndSanitizeSettings,
  uploadedFontsStorage,
} from '../../src/storage/settings';
import {
  ensureBundledFontFaces,
  resolveBodyFontStack,
  resolveCodeFontStack,
  syncGoogleFontLink,
  syncUploadedFontFace,
} from '../../src/styles/fonts';
import { applyRootThemeAndTypography } from '../../src/styles/theme';
import type { FolioSettings, UploadedFontRecord } from '../../src/types/settings';
import { FocusModeController, reconcileDeclutterDom, startGeminiDomObserver } from './observer';
import './styles.css';

const BOOT_CACHE_KEY = '__folio_boot_v1';

let currentSettings: FolioSettings | null = null;
let currentUploadedFonts: UploadedFontRecord[] = [];

function resolveFontAssetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return browser.runtime.getURL(`/${clean}` as Parameters<typeof browser.runtime.getURL>[0]);
}

function readBootCache(): FolioSettings | null {
  try {
    const raw = window.localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    return migrateAndSanitizeSettings(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeBootCache(settings: FolioSettings): void {
  try {
    // Store only lightweight non-PII theme/font tokens for zero-FOUC synchronous boot
    const minimal = {
      version: settings.version,
      enabled: settings.enabled,
      focusMode: settings.focusMode,
      typography: settings.typography,
      colors: settings.colors,
      filters: settings.filters,
      layout: settings.layout,
    };
    window.localStorage.setItem(BOOT_CACHE_KEY, JSON.stringify(minimal));
  } catch {
    // Ignore restricted storage environments
  }
}

function applyAll(
  settings: FolioSettings,
  uploadedFonts: UploadedFontRecord[],
  focusController?: FocusModeController,
): void {
  const root = document.documentElement;
  if (!root) return;

  ensureBundledFontFaces(document, resolveFontAssetUrl);

  const activeUploadedFont =
    settings.typography.fontSource === 'uploaded' && settings.typography.uploadedFontId
      ? uploadedFonts.find((font) => font.id === settings.typography.uploadedFontId) ?? null
      : null;

  syncUploadedFontFace(document, settings.enabled ? activeUploadedFont : null);
  syncGoogleFontLink(
    document,
    settings.enabled && settings.typography.fontSource === 'google',
    settings.typography.googleFontName,
  );

  const bodyStack = resolveBodyFontStack(settings.typography, activeUploadedFont);
  const codeStack = resolveCodeFontStack(settings.typography.codeFontName);
  applyRootThemeAndTypography(root, settings, { bodyStack, codeStack });

  if (document.body) {
    reconcileDeclutterDom(document, settings);
    focusController?.sync(settings);
  }
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  runAt: 'document_start',

  async main(ctx) {
    const focusController = new FocusModeController(document);

    // 1. Synchronous pre-paint hydration to eliminate FOUC
    const bootCached = readBootCache();
    if (bootCached) {
      currentSettings = bootCached;
      applyAll(bootCached, []);
    }

    // 2. Authoritative hydration from extension storage
    const [storedSettings, storedFonts] = await Promise.all([
      folioSettingsStorage.getValue(),
      uploadedFontsStorage.getValue(),
    ]);

    currentSettings = migrateAndSanitizeSettings(storedSettings);
    currentUploadedFonts = Array.isArray(storedFonts) ? storedFonts : [];
    writeBootCache(currentSettings);
    applyAll(currentSettings, currentUploadedFonts, focusController);

    const observerHandle = startGeminiDomObserver(document, window, () => currentSettings);
    ctx.onInvalidated(() => {
      observerHandle.destroy();
      focusController.destroy();
    });

    // 3. Live synchronization across Popup, Side Panel, and Keyboard Commands
    const unwatchSettings = folioSettingsStorage.watch((next) => {
      currentSettings = migrateAndSanitizeSettings(next);
      writeBootCache(currentSettings);
      applyAll(currentSettings, currentUploadedFonts, focusController);
      observerHandle.reconcileNow();
    });

    const unwatchFonts = uploadedFontsStorage.watch((nextFonts) => {
      currentUploadedFonts = Array.isArray(nextFonts) ? nextFonts : [];
      if (currentSettings) {
        applyAll(currentSettings, currentUploadedFonts, focusController);
      }
    });

    ctx.onInvalidated(() => {
      unwatchSettings();
      unwatchFonts();
    });
  },
});
