import { beforeEach, describe, expect, it, vi } from 'vitest';
import { folioSettingsStorage, uploadedFontsStorage } from '../src/storage/settings';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { mountFolioUi } from '../src/ui/app';

describe('shared Popup and Side Panel UI', () => {
  beforeEach(async () => {
    document.body.innerHTML = '<div id="app"></div>';
    document.body.className = '';
    await folioSettingsStorage.setValue(structuredClone(DEFAULT_SETTINGS));
    await uploadedFontsStorage.setValue([]);
  });

  it('mounts popup mode with Master Toggle, Focus Mode, quick sliders, and Side Panel trigger', async () => {
    const onOpenSidePanel = vi.fn();
    const container = document.getElementById('app')!;
    const unmount = await mountFolioUi(container, { mode: 'popup', onOpenSidePanel });

    expect(document.body.classList.contains('mode-popup')).toBe(true);
    expect(container.textContent).toContain('Folio');
    expect(container.textContent).toContain('Active');
    expect(container.textContent).toContain('Focus');
    expect(container.textContent).toContain('Font size');
    expect(container.textContent).toContain('Conversation width');
    expect(container.textContent).toContain('Brightness');

    const openBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Open side panel'),
    );
    expect(openBtn).toBeTruthy();
    openBtn!.click();
    expect(onOpenSidePanel).toHaveBeenCalledTimes(1);

    unmount();
  });

  it('mounts sidepanel mode and switches across tabs while persisting changes', async () => {
    const container = document.getElementById('app')!;
    const unmount = await mountFolioUi(container, { mode: 'sidepanel' });

    expect(document.body.classList.contains('mode-sidepanel')).toBe(true);
    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Presets',
      'Type',
      'Colors',
      'Layout',
      'Clean',
      'Backup',
    ]);

    // Save a new preset snapshot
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
    expect(gemsCheck).toBeTruthy();
    gemsCheck.checked = true;
    gemsCheck.dispatchEvent(new Event('change'));

    const storedAfterClean = await folioSettingsStorage.getValue();
    expect(storedAfterClean.declutter.hiddenSidebarItems.gems).toBe(true);

    unmount();
  });
});
