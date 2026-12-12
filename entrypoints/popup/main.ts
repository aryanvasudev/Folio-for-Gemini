import { browser } from 'wxt/browser';
import { mountFolioUi } from '../../src/ui/app';

const root = document.getElementById('app');
if (root) {
  void mountFolioUi(root, {
    mode: 'popup',
    onOpenSidePanel: async () => {
      // Firefox requires sidebarAction.open() to run directly in the user input handler before any await.
      const sidebarActionApi = (browser as unknown as {
        sidebarAction?: { open: () => Promise<void> };
      }).sidebarAction;

      if (sidebarActionApi?.open) {
        try {
          await sidebarActionApi.open();
          window.close();
          return;
        } catch {
          // Fall through if sidebarAction.open() is unsupported or rejected
        }
      }

      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      const windowId = tab?.windowId;
      const sidePanelApi = (browser as unknown as {
        sidePanel?: { open: (options: { windowId?: number; tabId?: number }) => Promise<void> };
      }).sidePanel;

      try {
        if (sidePanelApi?.open && typeof windowId === 'number') {
          await sidePanelApi.open({ windowId });
        } else {
          await browser.runtime.sendMessage({ type: 'folio:open-sidepanel', windowId });
        }
      } catch {
        if (typeof windowId === 'number' || typeof tab?.id === 'number') {
          await browser.runtime
            .sendMessage({ type: 'folio:open-sidepanel', windowId })
            .catch(() => undefined);
        }
      }
      window.close();
    },
  });
}
