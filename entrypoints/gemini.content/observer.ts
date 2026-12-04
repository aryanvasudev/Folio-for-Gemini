import {
  GEMINI_SELECTORS,
  SIDEBAR_ITEMS,
  type SidebarItemDescriptor,
} from '../../src/selectors/gemini';
import type { FolioSettings } from '../../src/types/settings';

const HIDDEN_ATTR = 'data-folio-hidden';
const HIDDEN_REASON_ATTR = 'data-folio-hidden-reason';
const ATTACHMENT_ATTR = 'data-folio-attachment-pill';

function setFolioHidden(el: Element, reason: string, hide: boolean): void {
  if (hide) {
    if (el.getAttribute(HIDDEN_ATTR) !== 'true') {
      el.setAttribute(HIDDEN_ATTR, 'true');
    }
    if (el.getAttribute(HIDDEN_REASON_ATTR) !== reason) {
      el.setAttribute(HIDDEN_REASON_ATTR, reason);
    }
    return;
  }

  if (el.getAttribute(HIDDEN_REASON_ATTR) === reason) {
    el.removeAttribute(HIDDEN_ATTR);
    el.removeAttribute(HIDDEN_REASON_ATTR);
  }
}

function clearHiddenByPrefix(doc: Document, prefix: string): void {
  doc.querySelectorAll(`[${HIDDEN_REASON_ATTR}^="${prefix}"]`).forEach((el) => {
    el.removeAttribute(HIDDEN_ATTR);
    el.removeAttribute(HIDDEN_REASON_ATTR);
  });
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
}

function matchesSidebarDescriptor(el: Element, item: SidebarItemDescriptor): boolean {
  const aria = normalizeText(el.getAttribute('aria-label'));
  if (aria && item.ariaLabels.some((label) => aria === label || aria.startsWith(`${label} `))) {
    return true;
  }

  const href = el.getAttribute('href');
  if (href) {
    try {
      const path = new URL(href, 'https://gemini.google.com').pathname.toLowerCase();
      if (item.hrefPrefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`))) {
        return true;
      }
    } catch {
      // Ignore malformed href values
    }
  }

  return false;
}

function resolveSidebarRowElement(el: Element): Element {
  return el.closest('gem-nav-list-item') ?? el;
}

export function applySidebarVisibility(doc: Document, settings: FolioSettings): void {
  if (!settings.enabled) {
    clearHiddenByPrefix(doc, 'sidebar:');
    return;
  }

  const sidebarRoots = doc.querySelectorAll(
    `${GEMINI_SELECTORS.sidebar.drawer}, ${GEMINI_SELECTORS.sidebar.navV2}, ${GEMINI_SELECTORS.sidebar.navContent}`,
  );
  if (sidebarRoots.length === 0) return;

  for (const item of SIDEBAR_ITEMS) {
    const shouldHide = Boolean(settings.declutter.hiddenSidebarItems[item.key]);
    const reason = `sidebar:${item.key}`;

    if (!shouldHide) {
      doc.querySelectorAll(`[${HIDDEN_REASON_ATTR}="${reason}"]`).forEach((el) => {
        setFolioHidden(el, reason, false);
      });
      continue;
    }

    const targets = new Set<Element>();
    for (const root of sidebarRoots) {
      for (const selector of item.selectors) {
        root.querySelectorAll(selector).forEach((el) => {
          targets.add(resolveSidebarRowElement(el));
        });
      }

      root.querySelectorAll('a, button, [role="button"], gem-nav-list-item').forEach((el) => {
        if (matchesSidebarDescriptor(el, item)) {
          targets.add(resolveSidebarRowElement(el));
        }
      });

      root.querySelectorAll('expandable-section').forEach((section) => {
        if (section.getAttribute('data-test-id') === 'chats-expandable-section') return;
        const header = section.querySelector('.expandable-section-header, .expandable-section-title');
        const headerAria = normalizeText(header?.getAttribute('aria-label'));
        const headerText = normalizeText(header?.textContent);
        if (
          item.ariaLabels.some(
            (label) =>
              headerAria === label ||
              headerAria === `toggle ${label}` ||
              headerText === label,
          )
        ) {
          targets.add(section);
        }
      });
    }

    for (const target of targets) {
      setFolioHidden(target, reason, true);
    }
  }
}

function isProtectedModelSwitcher(el: Element): boolean {
  return Boolean(
    el.closest('bard-mode-switcher') ||
      el.matches('[data-test-id="bard-mode-menu-button"]') ||
      el.closest('[data-test-id="bard-mode-menu-button"]'),
  );
}

function isInsideMessageContent(el: Element): boolean {
  return Boolean(el.closest('user-query, model-response, message-content, .markdown'));
}

export function applyUpgradeDeclutter(doc: Document, settings: FolioSettings): void {
  const shouldHide = settings.enabled && settings.declutter.hideUpgradePrompts;
  const reason = 'upgrade';

  if (!shouldHide) {
    clearHiddenByPrefix(doc, reason);
    return;
  }

  doc.querySelectorAll(GEMINI_SELECTORS.declutter.upsellBanner).forEach((el) => {
    const text = normalizeText(el.textContent);
    if (
      el.classList.contains('app-upsell-banner') ||
      GEMINI_SELECTORS.declutter.upsellTextPatterns.some((p) => text.includes(p))
    ) {
      setFolioHidden(el, reason, true);
    }
  });

  doc.querySelectorAll('a, button, [role="button"], gem-button').forEach((el) => {
    if (isInsideMessageContent(el) || isProtectedModelSwitcher(el)) return;

    const href = (el.getAttribute('href') ?? '').toLowerCase();
    const aria = normalizeText(el.getAttribute('aria-label'));
    const text = normalizeText(el.textContent);

    const matchesHref = GEMINI_SELECTORS.declutter.upsellLinkHrefPatterns.some((pattern) =>
      href.includes(pattern),
    );
    const matchesLabel =
      aria === 'upgrade' ||
      GEMINI_SELECTORS.declutter.upsellTextPatterns.some((pattern) => aria.includes(pattern));
    const matchesShortText =
      text.length > 0 &&
      text.length <= 56 &&
      (text === 'upgrade' ||
        GEMINI_SELECTORS.declutter.upsellTextPatterns.some((pattern) => text.includes(pattern)));

    if (matchesHref || matchesLabel || matchesShortText) {
      const container = el.closest('gem-button') ?? el;
      setFolioHidden(container, reason, true);
    }
  });
}

export function applyAttachmentPillTags(doc: Document, settings: FolioSettings): void {
  const active = settings.enabled && settings.layout.compactAttachmentPills;

  if (!active) {
    doc.querySelectorAll(`[${ATTACHMENT_ATTR}]`).forEach((el) => {
      el.removeAttribute(ATTACHMENT_ATTR);
    });
    return;
  }

  for (const selector of GEMINI_SELECTORS.declutter.attachmentPills) {
    doc.querySelectorAll(selector).forEach((el) => {
      if (el.getAttribute(ATTACHMENT_ATTR) !== 'true') {
        el.setAttribute(ATTACHMENT_ATTR, 'true');
      }
    });
  }
}

export function isSidebarExpanded(doc: Document): boolean {
  const drawer = doc.querySelector(GEMINI_SELECTORS.sidebar.drawer);
  if (drawer?.classList.contains(GEMINI_SELECTORS.sidebar.drawerOpenedClass)) {
    return true;
  }

  const navContent = doc.querySelector(GEMINI_SELECTORS.sidebar.navContent);
  if (navContent && navContent.classList.contains(GEMINI_SELECTORS.sidebar.railClass)) {
    return false;
  }

  const closeBtn = doc.querySelector('button[aria-label="Close sidebar"]') as HTMLElement | null;
  if (closeBtn && !closeBtn.hasAttribute('hidden')) {
    return true;
  }

  return false;
}

function findFirstButton(doc: Document, selectors: readonly string[]): HTMLElement | null {
  for (const selector of selectors) {
    const el = doc.querySelector(selector);
    if (el instanceof HTMLElement) {
      return el;
    }
  }
  return null;
}

export class FocusModeController {
  private wasInFocusMode = false;
  private wasExpandedBeforeFocus = false;
  private userManuallyToggledInFocus = false;
  private programmaticClickUntil = 0;
  private readonly doc: Document;
  private readonly onDocClick: (event: Event) => void;

  constructor(doc: Document) {
    this.doc = doc;
    this.onDocClick = (event: Event) => {
      if (!this.wasInFocusMode || Date.now() <= this.programmaticClickUntil) return;
      const target = event.target;
      if (!(target instanceof Element)) return;

      const matchedToggle = GEMINI_SELECTORS.sidebar.toggleButtons.some((sel) =>
        Boolean(target.closest(sel)),
      );
      if (matchedToggle) {
        this.userManuallyToggledInFocus = true;
      }
    };
    this.doc.addEventListener('click', this.onDocClick, true);
  }

  sync(settings: FolioSettings): void {
    const nextInFocusMode = settings.enabled && settings.focusMode;

    if (!this.wasInFocusMode && nextInFocusMode) {
      const expanded = isSidebarExpanded(this.doc);
      this.wasExpandedBeforeFocus = expanded;
      this.userManuallyToggledInFocus = false;
      this.wasInFocusMode = true;

      if (expanded) {
        const closeBtn = findFirstButton(this.doc, GEMINI_SELECTORS.sidebar.closeSidebarButtons);
        if (closeBtn) {
          this.programmaticClickUntil = Date.now() + 500;
          closeBtn.click();
        }
      }
      return;
    }

    if (this.wasInFocusMode && !nextInFocusMode) {
      const shouldRestore =
        this.wasExpandedBeforeFocus &&
        !this.userManuallyToggledInFocus &&
        !isSidebarExpanded(this.doc);

      this.wasInFocusMode = false;
      this.wasExpandedBeforeFocus = false;
      this.userManuallyToggledInFocus = false;

      if (shouldRestore) {
        const openBtn = findFirstButton(this.doc, GEMINI_SELECTORS.sidebar.openSidebarButtons);
        if (openBtn) {
          this.programmaticClickUntil = Date.now() + 500;
          openBtn.click();
        }
      }
    }
  }

  destroy(): void {
    this.doc.removeEventListener('click', this.onDocClick, true);
  }
}

export function reconcileDeclutterDom(doc: Document, settings: FolioSettings): void {
  applySidebarVisibility(doc, settings);
  applyUpgradeDeclutter(doc, settings);
  applyAttachmentPillTags(doc, settings);
}

export interface ObserverHandle {
  reconcileNow: () => void;
  destroy: () => void;
}

export function startGeminiDomObserver(
  doc: Document,
  win: Window,
  getCurrentSettings: () => FolioSettings | null,
): ObserverHandle {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let lastPath = win.location.pathname;

  const runPass = () => {
    const settings = getCurrentSettings();
    if (!settings) return;
    reconcileDeclutterDom(doc, settings);
  };

  const schedulePass = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      runPass();
    }, 80);
  };

  const mutationObserver = new MutationObserver(() => {
    if (win.location.pathname !== lastPath) {
      lastPath = win.location.pathname;
    }
    schedulePass();
  });

  const startObservingRoot = () => {
    const target = doc.body ?? doc.documentElement;
    if (!target) return;
    mutationObserver.disconnect();
    mutationObserver.observe(target, { childList: true, subtree: true });
    runPass();
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', startObservingRoot, { once: true });
  } else {
    startObservingRoot();
  }

  const origPushState = win.history.pushState.bind(win.history);
  const origReplaceState = win.history.replaceState.bind(win.history);

  win.history.pushState = function (...args: Parameters<History['pushState']>) {
    origPushState(...args);
    lastPath = win.location.pathname;
    schedulePass();
  };

  win.history.replaceState = function (...args: Parameters<History['replaceState']>) {
    origReplaceState(...args);
    lastPath = win.location.pathname;
    schedulePass();
  };

  const onPopState = () => {
    lastPath = win.location.pathname;
    schedulePass();
  };
  win.addEventListener('popstate', onPopState);

  return {
    reconcileNow: runPass,
    destroy: () => {
      if (debounceTimer !== null) {
        clearTimeout(debounceTimer);
      }
      mutationObserver.disconnect();
      win.removeEventListener('popstate', onPopState);
      win.history.pushState = origPushState;
      win.history.replaceState = origReplaceState;
    },
  };
}
