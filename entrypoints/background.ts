import { browser } from 'wxt/browser';
import { getSettings, updateSettings } from '../src/storage/settings';

export default defineBackground(() => {
  browser.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-enabled') {
      await updateSettings((current) => ({
        ...current,
        enabled: !current.enabled,
      }));
      return;
    }

    if (command === 'toggle-focus-mode') {
      await updateSettings((current) => ({
        ...current,
        enabled: true,
        activePresetId: null,
        focusMode: !current.focusMode,
      }));
    }
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== 'object') return undefined;

    if (message.type === 'folio:get-settings') {
      getSettings()
        .then((settings) => sendResponse({ ok: true, settings }))
        .catch((err: unknown) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    if (message.type === 'folio:open-sidepanel') {
      const windowId =
        typeof message.windowId === 'number' ? message.windowId : sender.tab?.windowId;
      const sidePanelApi = (browser as unknown as {
        sidePanel?: { open: (options: { windowId?: number; tabId?: number }) => Promise<void> };
      }).sidePanel;

      if (!sidePanelApi?.open) {
        sendResponse({ ok: false, error: 'Side panel API unavailable' });
        return false;
      }

      const target =
        typeof windowId === 'number'
          ? { windowId }
          : typeof sender.tab?.id === 'number'
            ? { tabId: sender.tab.id }
            : undefined;

      if (!target) {
        sendResponse({ ok: false, error: 'No target window or tab for side panel' });
        return false;
      }

      sidePanelApi
        .open(target)
        .then(() => sendResponse({ ok: true }))
        .catch((err: unknown) =>
          sendResponse({ ok: false, error: err instanceof Error ? err.message : String(err) }),
        );
      return true;
    }

    return undefined;
  });
});
