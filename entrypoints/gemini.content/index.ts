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
import { startGeminiDomObserver } from './observer';
import './styles.css';

const BOOT_CACHE_KEY = '__folio_boot_v1';

let currentSettings: FolioSettings | null = null;
let currentUploadedFonts: UploadedFontRecord[] = [];
let loadedUploadedFonts = false;
let lastBootCacheJson: string | null = null;
let lastVisualSig: string | null = null;

function resolveFontAssetUrl(path: string): string {
  const clean = path.replace(/^\/+/, '');
  return browser.runtime.getURL(`/${clean}` as Parameters<typeof browser.runtime.getURL>[0]);
}

function readBootCache(): FolioSettings | null {
  try {
    const raw = window.localStorage.getItem(BOOT_CACHE_KEY);
    if (!raw) return null;
    lastBootCacheJson = raw;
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
      typography: settings.typography,
      colors: settings.colors,
      filters: settings.filters,
      layout: settings.layout,
      declutter: settings.declutter,
    };
    const nextJson = JSON.stringify(minimal);
    if (nextJson === lastBootCacheJson) return;
    lastBootCacheJson = nextJson;
    window.localStorage.setItem(BOOT_CACHE_KEY, nextJson);
  } catch {
    // Ignore restricted storage environments
  }
}

function getDeclutterSignature(settings: FolioSettings): string {
  return JSON.stringify({
    enabled: settings.enabled,
    compactAttachmentPills: settings.layout.compactAttachmentPills,
    hideUpgradePrompts: settings.declutter.hideUpgradePrompts,
    hiddenSidebarItems: settings.declutter.hiddenSidebarItems,
  });
}

function getVisualSignature(
  settings: FolioSettings,
  activeUploadedFont: UploadedFontRecord | null,
): string {
  return JSON.stringify({
    enabled: settings.enabled,
    typography: settings.typography,
    colors: settings.colors,
    filters: settings.filters,
    layout: settings.layout,
    declutter: {
      hideFooterDisclaimer: settings.declutter.hideFooterDisclaimer,
      hideNewChatCards: settings.declutter.hideNewChatCards,
      hoverOnlyMessageActions: settings.declutter.hoverOnlyMessageActions,
    },
    uploadedFontKey: activeUploadedFont
      ? `${activeUploadedFont.id}:${activeUploadedFont.createdAt}:${activeUploadedFont.dataUrl.length}`
      : null,
  });
}

function applyVisualSettings(
  settings: FolioSettings,
  uploadedFonts: UploadedFontRecord[],
): void {
  const root = document.documentElement;
  if (!root) return;

  const activeUploadedFont =
    settings.enabled && settings.typography.fontSource === 'uploaded' && settings.typography.uploadedFontId
      ? uploadedFonts.find((font) => font.id === settings.typography.uploadedFontId) ?? null
      : null;

  const nextVisualSig = getVisualSignature(settings, activeUploadedFont);
  if (nextVisualSig === lastVisualSig) return;
  lastVisualSig = nextVisualSig;

  if (
    settings.enabled &&
    (settings.typography.fontSource === 'bundled' ||
      settings.typography.codeFontName === 'JetBrains Mono')
  ) {
    ensureBundledFontFaces(document, resolveFontAssetUrl);
  }

  syncUploadedFontFace(document, settings.enabled ? activeUploadedFont : null);
  syncGoogleFontLink(
    document,
    settings.enabled && settings.typography.fontSource === 'google',
    settings.typography.googleFontName,
  );

  const bodyStack = resolveBodyFontStack(settings.typography, activeUploadedFont);
  const codeStack = resolveCodeFontStack(settings.typography.codeFontName);
  applyRootThemeAndTypography(root, settings, { bodyStack, codeStack });
}

async function ensureUploadedFontsLoaded(): Promise<UploadedFontRecord[]> {
  if (loadedUploadedFonts) return currentUploadedFonts;
  const storedFonts = await uploadedFontsStorage.getValue();
  currentUploadedFonts = Array.isArray(storedFonts) ? storedFonts : [];
  loadedUploadedFonts = true;
  return currentUploadedFonts;
}

export default defineContentScript({
  matches: ['https://gemini.google.com/*'],
  runAt: 'document_start',

  async main(ctx) {
    // 1. Synchronous pre-paint hydration to eliminate FOUC
    const bootCached = readBootCache();
    if (bootCached) {
      currentSettings = bootCached;
      applyVisualSettings(bootCached, []);
    }

    // 2. Authoritative hydration from extension storage (fetch uploaded font blobs only when needed)
    const storedSettings = await folioSettingsStorage.getValue();
    currentSettings = migrateAndSanitizeSettings(storedSettings);
    if (currentSettings.typography.fontSource === 'uploaded') {
      await ensureUploadedFontsLoaded();
    }

    writeBootCache(currentSettings);
    applyVisualSettings(currentSettings, currentUploadedFonts);
    let lastDeclutterSig = getDeclutterSignature(currentSettings);

    let isInvalidated = false;
    const observerHandle = startGeminiDomObserver(document, window, () => currentSettings);
    ctx.onInvalidated(() => {
      isInvalidated = true;
      observerHandle.destroy();
    });

    // 3. Live synchronization across Popup, Side Panel, and Keyboard Commands
    const unwatchSettings = folioSettingsStorage.watch(async (next) => {
      const sanitized = migrateAndSanitizeSettings(next);
      currentSettings = sanitized;
      if (sanitized.typography.fontSource === 'uploaded' && !loadedUploadedFonts) {
        await ensureUploadedFontsLoaded();
        if (isInvalidated || currentSettings !== sanitized) return;
      }
      writeBootCache(sanitized);
      applyVisualSettings(sanitized, currentUploadedFonts);

      const nextDeclutterSig = getDeclutterSignature(sanitized);
      if (nextDeclutterSig !== lastDeclutterSig) {
        lastDeclutterSig = nextDeclutterSig;
        observerHandle.reconcileNow();
      }
    });

    const unwatchFonts = uploadedFontsStorage.watch((nextFonts) => {
      currentUploadedFonts = Array.isArray(nextFonts) ? nextFonts : [];
      loadedUploadedFonts = true;
      if (currentSettings?.enabled && currentSettings.typography.fontSource === 'uploaded') {
        applyVisualSettings(currentSettings, currentUploadedFonts);
      }
    });

    ctx.onInvalidated(() => {
      unwatchSettings();
      unwatchFonts();
    });
  },
});
