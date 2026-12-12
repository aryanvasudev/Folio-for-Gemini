import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { folioSettingsStorage, uploadedFontsStorage } from '../src/storage/settings';
import { DEFAULT_UPDATE_STATE, updateStateStorage } from '../src/storage/updates';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { mountFolioUi } from '../src/ui/app';

describe('shared Popup and Side Panel UI', () => {
  beforeEach(async () => {
    vi.restoreAllMocks();
    document.body.innerHTML = '<div id="app"></div>';
    document.body.className = '';
    await folioSettingsStorage.setValue(structuredClone(DEFAULT_SETTINGS));
    await uploadedFontsStorage.setValue([]);
    await updateStateStorage.setValue(structuredClone(DEFAULT_UPDATE_STATE));
  });

  it('mounts popup mode with master switch, quick sliders, and Side Panel trigger', async () => {
    const onOpenSidePanel = vi.fn();
    const container = document.getElementById('app')!;
    const unmount = await mountFolioUi(container, { mode: 'popup', onOpenSidePanel });

    expect(document.body.classList.contains('mode-popup')).toBe(true);
    expect(container.querySelector('.ui-brand-icon')).toBeTruthy();
    expect(container.textContent).toContain('Folio');
    expect(container.textContent).toContain('On');
    expect(container.textContent).toContain('Font size');
    expect(container.textContent).toContain('Conversation width');
    expect(container.textContent).toContain('Brightness');

    const masterSwitch = container.querySelector('#folio-master-switch') as HTMLInputElement;
    expect(masterSwitch?.getAttribute('role')).toBe('switch');
    expect(masterSwitch.checked).toBe(true);
    masterSwitch.checked = false;
    masterSwitch.dispatchEvent(new Event('change'));
    expect(container.textContent).toContain('Off');
    expect((await folioSettingsStorage.getValue()).enabled).toBe(false);

    const openBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Open side panel'),
    );
    expect(openBtn).toBeTruthy();
    openBtn!.click();
    expect(onOpenSidePanel).toHaveBeenCalledTimes(1);

    unmount();
  });

  it('mounts sidepanel mode, navigates tabs, keeps inactive panels hidden, and persists changes', async () => {
    const container = document.getElementById('app')!;
    const unmount = await mountFolioUi(container, { mode: 'sidepanel' });

    expect(document.body.classList.contains('mode-sidepanel')).toBe(true);
    const tabs = [...container.querySelectorAll('[role="tab"]')] as HTMLButtonElement[];
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Presets',
      'Type',
      'Colors',
      'Layout',
      'Clean',
      'Backup',
    ]);

    const panels = [...container.querySelectorAll('[role="tabpanel"]')] as HTMLElement[];
    expect(panels.filter((p) => !p.hidden)).toHaveLength(1);
    expect(panels.filter((p) => p.hidden)).toHaveLength(5);

    // Arrow-key navigation
    const tablist = container.querySelector('[role="tablist"]') as HTMLElement;
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(tabs[1]?.getAttribute('aria-selected')).toBe('true');

    // Update slider fill and readout without tearing down panel DOM
    const sizeSlider = container.querySelector('#folio-font-size') as HTMLInputElement;
    sizeSlider.value = '20';
    sizeSlider.dispatchEvent(new Event('input'));
    expect(sizeSlider.style.getPropertyValue('--fill')).toBe('57.14%');
    expect(container.contains(sizeSlider)).toBe(true);

    // Return to Presets via Home key and save a preset snapshot
    tablist.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    const presetInput = container.querySelector('input[aria-label="New preset name"]') as HTMLInputElement;
    presetInput.value = 'Deep Study';
    const savePresetBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Save preset',
    )!;
    savePresetBtn.click();

    const storedAfterSave = await folioSettingsStorage.getValue();
    expect(storedAfterSave.presets.some((p) => p.name === 'Deep Study')).toBe(true);

    // Switch to Clean tab and toggle a sidebar item
    const cleanTab = tabs.find((t) => t.textContent === 'Clean') as HTMLButtonElement;
    cleanTab.click();
    const gemsCheck = container.querySelector('#folio-sb-gems') as HTMLInputElement;
    expect(gemsCheck?.getAttribute('role')).toBe('switch');
    gemsCheck.checked = true;
    gemsCheck.dispatchEvent(new Event('change'));

    const storedAfterClean = await folioSettingsStorage.getValue();
    expect(storedAfterClean.declutter.hiddenSidebarItems.gems).toBe(true);

    // Google Font input commits on Enter without tearing down the panel
    const typeTab = tabs.find((t) => t.textContent === 'Type') as HTMLButtonElement;
    typeTab.click();
    const googleBtn = [...container.querySelectorAll('.ui-seg-btn')].find(
      (b) => b.textContent === 'Google',
    ) as HTMLButtonElement;
    googleBtn.click();
    const googleInput = container.querySelector('input[aria-label="Google Font family name"]') as HTMLInputElement;
    googleInput.value = 'Merriweather';
    googleInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect((await folioSettingsStorage.getValue()).typography.googleFontName).toBe('Merriweather');

    unmount();
  });

  it('syncs popup preset dropdown to Custom on slider change and flushes debounced writes on unmount', async () => {
    const container = document.getElementById('app')!;
    const unmount = await mountFolioUi(container, { mode: 'popup' });

    const presetSelect = container.querySelector('#popup-preset-select') as HTMLSelectElement;
    expect(presetSelect.value).toBe('builtin:warm-charcoal');

    const sizeSlider = container.querySelector('#popup-font-size') as HTMLInputElement;
    sizeSlider.value = '21';
    sizeSlider.dispatchEvent(new Event('input'));

    // Unmount before 180ms debounce expires — pending change should flush to storage
    unmount();
    await new Promise((r) => setTimeout(r, 0));

    const stored = await folioSettingsStorage.getValue();
    expect(stored.typography.fontSizePx).toBe(21);
    expect(stored.activePresetId).toBeNull();
    expect(presetSelect.value).toBe('');
  });

  it('renders and dismisses cached GitHub release banner without exposing a check-for-updates button', async () => {
    vi.spyOn(fakeBrowser.runtime, 'getManifest').mockReturnValue({
      manifest_version: 3,
      name: 'Folio for Gemini',
      version: '1.0.0',
    } as ReturnType<typeof fakeBrowser.runtime.getManifest>);

    await updateStateStorage.setValue({
      lastCheckedAt: Date.now(),
      latestVersion: '1.2.0',
      releaseUrl: 'https://github.com/aryanvasudev/Folio-for-Gemini/releases/tag/v1.2.0',
      releaseName: 'Folio 1.2.0',
      dismissedVersion: null,
    });

    const container = document.getElementById('app')!;
    const unmount = await mountFolioUi(container, { mode: 'sidepanel' });

    const banner = container.querySelector('.ui-update-banner') as HTMLElement;
    expect(banner).toBeTruthy();
    expect(banner.hidden).toBe(false);
    expect(banner.textContent).toContain('Folio v1.2.0 is available');
    expect(container.textContent?.toLowerCase()).not.toContain('check for updates');

    const dismissBtn = [...banner.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Dismiss'),
    ) as HTMLButtonElement;
    expect(dismissBtn).toBeTruthy();
    dismissBtn.click();

    await new Promise((r) => setTimeout(r, 0));
    expect(banner.hidden).toBe(true);
    expect((await updateStateStorage.getValue()).dismissedVersion).toBe('1.2.0');

    unmount();
  });
});
