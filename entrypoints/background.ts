import { browser } from 'wxt/browser';
import { updateSettings } from '../src/storage/settings';
import {
  checkForUpdates,
  getVisibleUpdate,
  isStoreManagedUpdates,
  sanitizeUpdateState,
  updateStateStorage,
  type UpdateState,
} from '../src/storage/updates';

const UPDATE_ALARM_NAME = 'folio:check-updates';
const UPDATE_ALARM_PERIOD_MINUTES = 12 * 60;

interface BadgeApi {
  setBadgeText?: (details: { text: string }) => Promise<void> | void;
  setBadgeBackgroundColor?: (details: { color: string }) => Promise<void> | void;
  setBadgeTextColor?: (details: { color: string }) => Promise<void> | void;
}

async function syncUpdateBadge(state: UpdateState): Promise<void> {
  const b = browser as unknown as { action?: BadgeApi; browserAction?: BadgeApi };
  const actionApi = b.action ?? b.browserAction;
  if (!actionApi?.setBadgeText) return;

  const visible = getVisibleUpdate(state);
  try {
    await actionApi.setBadgeText({ text: visible ? 'NEW' : '' });
    if (visible) {
      await actionApi.setBadgeBackgroundColor?.({ color: '#D2A851' });
      await actionApi.setBadgeTextColor?.({ color: '#1B1708' });
    }
  } catch {
    // Ignore unsupported badge color methods across browser versions
  }
}

async function ensureUpdateAlarm(): Promise<void> {
  if (isStoreManagedUpdates() || !browser.alarms) return;
  try {
    const existing = await browser.alarms.get(UPDATE_ALARM_NAME);
    if (!existing) {
      browser.alarms.create(UPDATE_ALARM_NAME, {
        periodInMinutes: UPDATE_ALARM_PERIOD_MINUTES,
      });
    }
  } catch {
    // Ignore if alarms API is unavailable
  }
}

async function runBackgroundUpdateCheck(): Promise<void> {
  const state = await checkForUpdates();
  await syncUpdateBadge(state);
}

export default defineBackground(() => {
  void ensureUpdateAlarm();
  void updateStateStorage.getValue().then((s) => syncUpdateBadge(sanitizeUpdateState(s)));

  updateStateStorage.watch((next) => {
    void syncUpdateBadge(sanitizeUpdateState(next));
  });

  browser.runtime.onInstalled?.addListener(() => {
    void ensureUpdateAlarm();
    void runBackgroundUpdateCheck();
  });

  browser.runtime.onStartup?.addListener(() => {
    void ensureUpdateAlarm();
    void runBackgroundUpdateCheck();
  });

  browser.alarms?.onAlarm.addListener((alarm) => {
    if (alarm.name === UPDATE_ALARM_NAME) {
      void runBackgroundUpdateCheck();
    }
  });

  browser.commands.onCommand.addListener(async (command) => {
    if (command === 'toggle-enabled') {
      await updateSettings((current) => ({
        ...current,
        enabled: !current.enabled,
      }));
    }
  });

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== 'object') return undefined;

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
