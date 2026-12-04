import { browser } from 'wxt/browser';
import { mountFolioUi } from '../../src/ui/app';

const root = document.getElementById('app');
if (root) {
  void mountFolioUi(root, {
    mode: 'popup',
    onOpenSidePanel: async () => {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      const windowId = tab?.windowId;
      const sidePanelApi = (browser as unknown as {
        sidePanel?: { open: (options: { windowId?: number; tabId?: number }) => Promise<void> };
      }).sidePanel;

      if (sidePanelApi?.open && typeof windowId === 'number') {
        await sidePanelApi.open({ windowId });
      } else {
        await browser.runtime.sendMessage({ type: 'folio:open-sidepanel', windowId });
      }
      window.close();
    },
  });
}
