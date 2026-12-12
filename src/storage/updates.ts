import { browser } from 'wxt/browser';
import { storage } from 'wxt/utils/storage';

export const GITHUB_OWNER = 'aryanvasudev';
export const GITHUB_REPO = 'Folio-for-Gemini';
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
export const GITHUB_LATEST_RELEASE_API_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
export const GITHUB_LATEST_RELEASE_PAGE_URL = `${GITHUB_REPO_URL}/releases/latest`;

/** Minimum interval between GitHub API update checks (12 hours). */
export const UPDATE_CHECK_INTERVAL_MS = 12 * 60 * 60 * 1000;
const UPDATE_FETCH_TIMEOUT_MS = 8000;

const UPDATE_STATE_STORAGE_KEY = 'local:folioUpdateStateV1' as const;

export interface UpdateState {
  lastCheckedAt: number | null;
  latestVersion: string | null;
  releaseUrl: string | null;
  releaseName: string | null;
  dismissedVersion: string | null;
}

export interface VisibleUpdateInfo {
  version: string;
  releaseUrl: string;
  releaseName: string | null;
}

export const DEFAULT_UPDATE_STATE: UpdateState = {
  lastCheckedAt: null,
  latestVersion: null,
  releaseUrl: null,
  releaseName: null,
  dismissedVersion: null,
};

export const updateStateStorage = storage.defineItem<UpdateState>(UPDATE_STATE_STORAGE_KEY, {
  fallback: structuredClone(DEFAULT_UPDATE_STATE),
});

let inFlightCheck: Promise<UpdateState> | null = null;

/**
 * Normalizes a release tag or manifest version (e.g., "v1.2.0" or "1.2") into "major.minor.patch".
 * Rejects pre-release tags and malformed strings.
 */
export function normalizeSemver(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(trimmed);
  if (!match) return null;
  const major = Number.parseInt(match[1] ?? '0', 10);
  const minor = Number.parseInt(match[2] ?? '0', 10);
  const patch = Number.parseInt(match[3] ?? '0', 10);
  if (!Number.isSafeInteger(major) || !Number.isSafeInteger(minor) || !Number.isSafeInteger(patch)) {
    return null;
  }
  return `${major}.${minor}.${patch}`;
}

/**
 * Compares two semver strings. Returns 1 if a > b, -1 if a < b, and 0 if equal or invalid.
 */
export function compareVersions(a: string, b: string): number {
  const normA = normalizeSemver(a);
  const normB = normalizeSemver(b);
  if (!normA || !normB) return 0;
  const partsA = normA.split('.').map((n) => Number.parseInt(n, 10));
  const partsB = normB.split('.').map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < 3; i += 1) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
}

function sanitizeReleaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed.startsWith(`${GITHUB_REPO_URL}/`)) {
    return trimmed.slice(0, 300);
  }
  return null;
}

export function sanitizeUpdateState(raw: unknown): UpdateState {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_UPDATE_STATE);
  }
  const obj = raw as Record<string, unknown>;
  const lastCheckedAt =
    typeof obj.lastCheckedAt === 'number' && Number.isFinite(obj.lastCheckedAt) && obj.lastCheckedAt >= 0
      ? obj.lastCheckedAt
      : null;
  const latestVersion = normalizeSemver(obj.latestVersion);
  const releaseUrl = latestVersion ? sanitizeReleaseUrl(obj.releaseUrl) ?? GITHUB_LATEST_RELEASE_PAGE_URL : null;
  const releaseName =
    latestVersion && typeof obj.releaseName === 'string' && obj.releaseName.trim().length > 0
      ? obj.releaseName.trim().slice(0, 80)
      : null;
  const dismissedVersion = normalizeSemver(obj.dismissedVersion);

  return {
    lastCheckedAt,
    latestVersion,
    releaseUrl,
    releaseName,
    dismissedVersion,
  };
}

export function getCurrentExtensionVersion(): string {
  try {
    const manifest = browser.runtime.getManifest();
    return normalizeSemver(manifest?.version) ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

/**
 * Returns true when browser store / self-hosted manifest update_url manages extension updates.
 */
export function isStoreManagedUpdates(): boolean {
  try {
    const manifest = browser.runtime.getManifest() as {
      update_url?: unknown;
      browser_specific_settings?: { gecko?: { update_url?: unknown } };
    };
    if (typeof manifest?.update_url === 'string' && manifest.update_url.trim().length > 0) {
      return true;
    }
    const geckoUpdateUrl = manifest?.browser_specific_settings?.gecko?.update_url;
    return typeof geckoUpdateUrl === 'string' && geckoUpdateUrl.trim().length > 0;
  } catch {
    return false;
  }
}

export function parseGitHubReleasePayload(raw: unknown): VisibleUpdateInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.draft === true || obj.prerelease === true) return null;

  const version = normalizeSemver(obj.tag_name);
  if (!version) return null;

  const releaseUrl = sanitizeReleaseUrl(obj.html_url) ?? GITHUB_LATEST_RELEASE_PAGE_URL;
  const releaseName =
    typeof obj.name === 'string' && obj.name.trim().length > 0 ? obj.name.trim().slice(0, 80) : null;

  return { version, releaseUrl, releaseName };
}

export function getVisibleUpdate(
  state: UpdateState,
  currentVersion = getCurrentExtensionVersion(),
): VisibleUpdateInfo | null {
  if (isStoreManagedUpdates()) return null;
  if (!state.latestVersion) return null;
  if (compareVersions(state.latestVersion, currentVersion) <= 0) return null;
  if (state.dismissedVersion && compareVersions(state.dismissedVersion, state.latestVersion) >= 0) {
    return null;
  }
  return {
    version: state.latestVersion,
    releaseUrl: state.releaseUrl ?? GITHUB_LATEST_RELEASE_PAGE_URL,
    releaseName: state.releaseName,
  };
}

async function runUpdateCheck(options?: {
  now?: number;
  fetchImpl?: typeof fetch;
}): Promise<UpdateState> {
  const current = sanitizeUpdateState(await updateStateStorage.getValue());
  if (isStoreManagedUpdates()) return current;

  const now = options?.now ?? Date.now();
  if (
    current.lastCheckedAt !== null &&
    now >= current.lastCheckedAt &&
    now - current.lastCheckedAt < UPDATE_CHECK_INTERVAL_MS
  ) {
    return current;
  }

  // Persist attempt timestamp first so offline / 403 / 429 responses still respect the 12h cooldown.
  const attemptedState: UpdateState = { ...current, lastCheckedAt: now };
  await updateStateStorage.setValue(attemptedState);

  const fetchImpl = options?.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    return attemptedState;
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timeoutId = controller ? setTimeout(() => controller.abort(), UPDATE_FETCH_TIMEOUT_MS) : null;

  try {
    const response = await fetchImpl(GITHUB_LATEST_RELEASE_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
      },
      signal: controller?.signal,
    });

    if (!response.ok) {
      return attemptedState;
    }

    const payload: unknown = await response.json();
    const parsed = parseGitHubReleasePayload(payload);
    if (!parsed) {
      return attemptedState;
    }

    const nextState: UpdateState = {
      ...attemptedState,
      latestVersion: parsed.version,
      releaseUrl: parsed.releaseUrl,
      releaseName: parsed.releaseName,
    };
    await updateStateStorage.setValue(nextState);
    return nextState;
  } catch {
    // Fail silently on offline mode, timeouts, CORS, or GitHub API rate limits (403/429).
    return attemptedState;
  } finally {
    if (timeoutId !== null) clearTimeout(timeoutId);
  }
}

/**
 * Checks GitHub Releases at most once per 12h cooldown. Fails silently and caches results locally.
 */
export async function checkForUpdates(options?: {
  now?: number;
  fetchImpl?: typeof fetch;
}): Promise<UpdateState> {
  if (options?.fetchImpl || options?.now !== undefined) {
    return runUpdateCheck(options);
  }
  if (!inFlightCheck) {
    inFlightCheck = runUpdateCheck().finally(() => {
      inFlightCheck = null;
    });
  }
  return inFlightCheck;
}

export async function dismissUpdate(version: string): Promise<UpdateState> {
  const current = sanitizeUpdateState(await updateStateStorage.getValue());
  const normalized = normalizeSemver(version);
  if (!normalized) return current;
  const next: UpdateState = {
    ...current,
    dismissedVersion: normalized,
  };
  await updateStateStorage.setValue(next);
  return next;
}
