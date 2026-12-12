import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  checkForUpdates,
  compareVersions,
  DEFAULT_UPDATE_STATE,
  dismissUpdate,
  GITHUB_LATEST_RELEASE_PAGE_URL,
  getVisibleUpdate,
  normalizeSemver,
  parseGitHubReleasePayload,
  UPDATE_CHECK_INTERVAL_MS,
  updateStateStorage,
} from '../src/storage/updates';

describe('GitHub release update checker', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    await updateStateStorage.setValue(structuredClone(DEFAULT_UPDATE_STATE));
  });

  it('normalizes and compares semver tags safely while rejecting prereleases', () => {
    expect(normalizeSemver('v1.2.0')).toBe('1.2.0');
    expect(normalizeSemver('1.4')).toBe('1.4.0');
    expect(normalizeSemver('v1.2.0-beta.1')).toBeNull();
    expect(normalizeSemver('not-a-version')).toBeNull();

    expect(compareVersions('v1.10.0', '1.2.0')).toBe(1);
    expect(compareVersions('1.0.0', 'v1.0.0')).toBe(0);
    expect(compareVersions('1.0.0', '1.0.1')).toBe(-1);
  });

  it('validates GitHub release payloads and sanitizes untrusted URLs', () => {
    expect(parseGitHubReleasePayload({ tag_name: 'v1.2.0', draft: true })).toBeNull();
    expect(parseGitHubReleasePayload({ tag_name: 'v1.2.0', prerelease: true })).toBeNull();

    const parsed = parseGitHubReleasePayload({
      tag_name: 'v1.2.0',
      name: 'Release 1.2.0',
      html_url: 'https://evil.example.com/phish',
    });
    expect(parsed).toEqual({
      version: '1.2.0',
      releaseUrl: GITHUB_LATEST_RELEASE_PAGE_URL,
      releaseName: 'Release 1.2.0',
    });
  });

  it('enforces the 12-hour cooldown and caches fetched release info', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v1.2.0',
          name: 'Folio 1.2.0',
          html_url: 'https://github.com/aryanvasudev/Folio-for-Gemini/releases/tag/v1.2.0',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const t0 = 1_700_000_000_000;
    const first = await checkForUpdates({ now: t0, fetchImpl: fetchMock as unknown as typeof fetch });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.latestVersion).toBe('1.2.0');
    expect(first.lastCheckedAt).toBe(t0);

    // Within 12-hour cooldown: must NOT call fetch again
    const withinCooldown = await checkForUpdates({
      now: t0 + UPDATE_CHECK_INTERVAL_MS - 1000,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(withinCooldown.latestVersion).toBe('1.2.0');

    // Past 12-hour cooldown: fetches again
    await checkForUpdates({
      now: t0 + UPDATE_CHECK_INTERVAL_MS + 1,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fails silently on 429/network errors and still enforces cooldown', async () => {
    await updateStateStorage.setValue({
      ...DEFAULT_UPDATE_STATE,
      latestVersion: '1.1.0',
      releaseUrl: 'https://github.com/aryanvasudev/Folio-for-Gemini/releases/tag/v1.1.0',
    });

    const rateLimitedFetch = vi.fn(async () => new Response('Rate limited', { status: 429 }));
    const t0 = 1_700_000_000_000;
    const after429 = await checkForUpdates({
      now: t0,
      fetchImpl: rateLimitedFetch as unknown as typeof fetch,
    });
    expect(after429.latestVersion).toBe('1.1.0');
    expect(after429.lastCheckedAt).toBe(t0);

    const throwingFetch = vi.fn(async () => {
      throw new Error('Network offline');
    });
    // Still inside cooldown from the 429 attempt
    await checkForUpdates({
      now: t0 + 60_000,
      fetchImpl: throwingFetch as unknown as typeof fetch,
    });
    expect(throwingFetch).not.toHaveBeenCalled();

    // After cooldown expires, network error fails silently and preserves cached version
    const afterError = await checkForUpdates({
      now: t0 + UPDATE_CHECK_INTERVAL_MS + 1000,
      fetchImpl: throwingFetch as unknown as typeof fetch,
    });
    expect(throwingFetch).toHaveBeenCalledTimes(1);
    expect(afterError.latestVersion).toBe('1.1.0');
    expect(afterError.lastCheckedAt).toBe(t0 + UPDATE_CHECK_INTERVAL_MS + 1000);
  });

  it('shows updates only when newer and undismissed, and hides for store-managed manifests', async () => {
    await updateStateStorage.setValue({
      ...DEFAULT_UPDATE_STATE,
      latestVersion: '1.2.0',
      releaseUrl: 'https://github.com/aryanvasudev/Folio-for-Gemini/releases/tag/v1.2.0',
    });

    const initial = await updateStateStorage.getValue();
    expect(getVisibleUpdate(initial, '1.0.0')?.version).toBe('1.2.0');
    expect(getVisibleUpdate(initial, '1.2.0')).toBeNull();

    const afterDismiss = await dismissUpdate('1.2.0');
    expect(getVisibleUpdate(afterDismiss, '1.0.0')).toBeNull();

    // Newer version re-triggers notification
    expect(
      getVisibleUpdate({ ...afterDismiss, latestVersion: '1.3.0' }, '1.0.0')?.version,
    ).toBe('1.3.0');

    // Store-managed manifest disables GitHub update banner
    const manifestSpy = vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
      manifest_version: 3,
      name: 'Folio for Gemini',
      version: '1.0.0',
      update_url: 'https://clients2.google.com/service/update2/crx',
    } as ReturnType<typeof fakeBrowser.runtime.getManifest>);

    expect(getVisibleUpdate(initial, '1.0.0')).toBeNull();
    manifestSpy.mockRestore();
  });
});
