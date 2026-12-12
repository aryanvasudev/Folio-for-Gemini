import {
  GEMINI_SELECTORS,
  SIDEBAR_ITEMS,
  type SidebarItemDescriptor,
  type SidebarItemKey,
} from '../../src/selectors/gemini';
import type { FolioSettings } from '../../src/types/settings';

const HIDDEN_ATTR = 'data-folio-hidden';
const HIDDEN_REASON_ATTR = 'data-folio-hidden-reason';
const ATTACHMENT_ATTR = 'data-folio-attachment-pill';

const SIDEBAR_ROOT_SELECTOR = `${GEMINI_SELECTORS.sidebar.drawer}, ${GEMINI_SELECTORS.sidebar.navV2}, ${GEMINI_SELECTORS.sidebar.navContent}`;
const INTERACTIVE_UPSELL_SELECTOR = 'a, button, [role="button"], gem-button';
const SIDEBAR_INTERACTIVE_SELECTOR = 'a, button, [role="button"], gem-nav-list-item';
const PROTECTED_CONTAINERS_SELECTOR =
  'user-query, model-response, message-content, .markdown, conversations-list, input-area-v2, rich-textarea';
const NON_SIDEBAR_CONTAINERS_SELECTOR =
  'user-query, model-response, message-content, .markdown, input-area-v2, rich-textarea';
const STREAMING_OR_CHAT_PROSE_SELECTOR = 'model-response, .markdown, rich-textarea, conversations-list';
const ATTACHMENT_PILLS_SELECTOR = GEMINI_SELECTORS.declutter.attachmentPills.join(', ');
const LEAF_CANDIDATE_SELECTOR = `${INTERACTIVE_UPSELL_SELECTOR}, ${GEMINI_SELECTORS.declutter.upsellBanner}, gem-nav-list-item, expandable-section, projects-list, [data-test-id*="projects-expandable"], [class*="file-preview"], [class*="attachment"], [class*="chip"]`;

const DEBOUNCE_MS = 120;
const IDLE_TIMEOUT_MS = 250;
const MAX_PENDING_ROOTS = 200;

interface ObserverReconcileState {
  didHideSidebar: boolean;
  didHideUpgrades: boolean;
  didTagPills: boolean;
}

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

/**
 * Keeps only connected elements that do not have an ancestor also present in `roots`.
 * Eliminates redundant traversals on nested structures like mat-sidenav > side-navigation-v2.
 */
function dedupeOutermostRoots(roots: Iterable<Element>): Element[] {
  const rootSet = new Set<Element>();
  for (const root of roots) {
    if (root.isConnected) {
      rootSet.add(root);
    }
  }
  if (rootSet.size <= 1) {
    return Array.from(rootSet);
  }

  const outermost: Element[] = [];
  for (const root of rootSet) {
    let hasSelectedAncestor = false;
    for (let parent = root.parentElement; parent; parent = parent.parentElement) {
      if (rootSet.has(parent)) {
        hasSelectedAncestor = true;
        break;
      }
    }
    if (!hasSelectedAncestor) {
      outermost.push(root);
    }
  }
  return outermost;
}

function forEachMatchingInRoots(
  roots: readonly Element[],
  selector: string,
  visitor: (el: Element) => void,
): void {
  for (const root of roots) {
    if (root.matches(selector)) {
      visitor(root);
    }
    if (root.childElementCount > 0) {
      root.querySelectorAll(selector).forEach(visitor);
    }
  }
}

function matchesSidebarDescriptor(
  aria: string,
  hrefPath: string | null,
  item: SidebarItemDescriptor,
): boolean {
  if (aria && item.ariaLabels.some((label) => aria === label || aria.startsWith(`${label} `))) {
    return true;
  }

  if (hrefPath && item.hrefPrefixes.some((prefix) => hrefPath === prefix || hrefPath.startsWith(`${prefix}/`))) {
    return true;
  }

  return false;
}

function parseHrefPathname(href: string | null): string | null {
  if (!href) return null;
  try {
    return new URL(href, 'https://gemini.google.com').pathname.toLowerCase();
  } catch {
    return null;
  }
}

function resolveSidebarRowElement(el: Element): Element {
  return el.closest('gem-nav-list-item') ?? el;
}

function collectAffectedSidebarRoots(doc: Document, scanRoots?: readonly Element[]): Element[] {
  if (!scanRoots) {
    return dedupeOutermostRoots(doc.querySelectorAll(SIDEBAR_ROOT_SELECTOR));
  }

  const matched = new Set<Element>();
  for (const root of scanRoots) {
    if (!root.isConnected) continue;
    const ancestorRoot = root.closest(SIDEBAR_ROOT_SELECTOR);
    if (ancestorRoot) {
      matched.add(ancestorRoot);
      continue;
    }
    if (root.closest(NON_SIDEBAR_CONTAINERS_SELECTOR)) {
      continue;
    }
    if (root.childElementCount > 0) {
      root.querySelectorAll(SIDEBAR_ROOT_SELECTOR).forEach((el) => matched.add(el));
    }
  }
  return dedupeOutermostRoots(matched);
}

function applySidebarVisibilityInternal(
  doc: Document,
  settings: FolioSettings,
  scanRoots?: readonly Element[],
  state?: ObserverReconcileState,
): void {
  if (!settings.enabled) {
    if (!state || state.didHideSidebar) {
      clearHiddenByPrefix(doc, 'sidebar:');
      if (state) state.didHideSidebar = false;
    }
    return;
  }

  const hiddenItems = SIDEBAR_ITEMS.filter((item) => Boolean(settings.declutter.hiddenSidebarItems[item.key]));
  const hiddenKeys = new Set<SidebarItemKey>(hiddenItems.map((item) => item.key));

  // Un-hide previously hidden items that are now visible (only on full passes or when state indicates prior hides)
  if (!scanRoots && (!state || state.didHideSidebar)) {
    doc.querySelectorAll(`[${HIDDEN_REASON_ATTR}^="sidebar:"]`).forEach((el) => {
      const reason = el.getAttribute(HIDDEN_REASON_ATTR) ?? '';
      const key = reason.slice('sidebar:'.length) as SidebarItemKey;
      if (!hiddenKeys.has(key)) {
        setFolioHidden(el, reason, false);
      }
    });
    if (state && hiddenItems.length === 0) {
      state.didHideSidebar = false;
    }
  }

  if (hiddenItems.length === 0) return;

  const sidebarRoots = collectAffectedSidebarRoots(doc, scanRoots);
  if (sidebarRoots.length === 0) return;

  const targetsByKey = new Map<SidebarItemKey, Set<Element>>();
  for (const item of hiddenItems) {
    targetsByKey.set(item.key, new Set<Element>());
  }

  for (const root of sidebarRoots) {
    for (const item of hiddenItems) {
      const targets = targetsByKey.get(item.key)!;
      const combinedSelector = item.selectors.join(', ');
      if (root.matches(combinedSelector)) {
        targets.add(resolveSidebarRowElement(root));
      }
      root.querySelectorAll(combinedSelector).forEach((el) => {
        targets.add(resolveSidebarRowElement(el));
      });
    }

    // Single pass across interactive sidebar elements for all active hidden items
    root.querySelectorAll(SIDEBAR_INTERACTIVE_SELECTOR).forEach((el) => {
      const aria = normalizeText(el.getAttribute('aria-label'));
      const hrefPath = parseHrefPathname(el.getAttribute('href'));
      if (!aria && !hrefPath) return;

      for (const item of hiddenItems) {
        if (matchesSidebarDescriptor(aria, hrefPath, item)) {
          targetsByKey.get(item.key)!.add(resolveSidebarRowElement(el));
        }
      }
    });

    // Single pass across expandable sections for all active hidden items
    root.querySelectorAll('expandable-section').forEach((section) => {
      if (section.getAttribute('data-test-id') === 'chats-expandable-section') return;
      const header = section.querySelector('.expandable-section-header, .expandable-section-title');
      if (!header) return;
      const headerAria = normalizeText(header.getAttribute('aria-label'));
      const headerText = normalizeText(header.textContent);

      for (const item of hiddenItems) {
        if (
          item.ariaLabels.some(
            (label) =>
              headerAria === label ||
              headerAria === `toggle ${label}` ||
              headerText === label,
          )
        ) {
          targetsByKey.get(item.key)!.add(section);
        }
      }
    });
  }

  for (const [key, targets] of targetsByKey) {
    const reason = `sidebar:${key}`;
    for (const target of targets) {
      setFolioHidden(target, reason, true);
      if (state) state.didHideSidebar = true;
    }
  }
}

export function applySidebarVisibility(doc: Document, settings: FolioSettings): void {
  applySidebarVisibilityInternal(doc, settings);
}

function isProtectedModelSwitcher(el: Element): boolean {
  return Boolean(
    el.closest('bard-mode-switcher') ||
      el.matches('[data-test-id="bard-mode-menu-button"]') ||
      el.closest('[data-test-id="bard-mode-menu-button"]'),
  );
}

function isProtectedConversationOrComposer(el: Element): boolean {
  return Boolean(el.closest(PROTECTED_CONTAINERS_SELECTOR));
}

function applyUpgradeDeclutterInternal(
  doc: Document,
  settings: FolioSettings,
  scanRoots?: readonly Element[],
  state?: ObserverReconcileState,
): void {
  const shouldHide = settings.enabled && settings.declutter.hideUpgradePrompts;
  const reason = 'upgrade';

  if (!shouldHide) {
    if (!state || state.didHideUpgrades) {
      clearHiddenByPrefix(doc, reason);
      if (state) state.didHideUpgrades = false;
    }
    return;
  }

  const docRoot = doc.body ?? doc.documentElement;
  if (!docRoot) return;
  const rootsToScan = scanRoots ?? [docRoot];

  const markHidden = (target: Element) => {
    setFolioHidden(target, reason, true);
    if (state) state.didHideUpgrades = true;
  };

  for (const root of rootsToScan) {
    if (!root.isConnected) continue;

    // Skip an entire inserted subtree in one check when it sits inside protected content
    if (root !== docRoot) {
      if (isProtectedConversationOrComposer(root) || isProtectedModelSwitcher(root)) {
        continue;
      }
      if (
        root.childElementCount === 0 &&
        !root.matches(`${INTERACTIVE_UPSELL_SELECTOR}, ${GEMINI_SELECTORS.declutter.upsellBanner}`)
      ) {
        continue;
      }
    }

    forEachMatchingInRoots([root], GEMINI_SELECTORS.declutter.upsellBanner, (el) => {
      if (el.getAttribute(HIDDEN_REASON_ATTR) === reason) return;
      const text = normalizeText(el.textContent);
      if (
        el.classList.contains('app-upsell-banner') ||
        GEMINI_SELECTORS.declutter.upsellTextPatterns.some((p) => text.includes(p))
      ) {
        markHidden(el);
      }
    });

    forEachMatchingInRoots([root], INTERACTIVE_UPSELL_SELECTOR, (el) => {
      if (el.getAttribute(HIDDEN_REASON_ATTR) === reason) return;
      if (isProtectedConversationOrComposer(el) || isProtectedModelSwitcher(el)) return;

      const href = (el.getAttribute('href') ?? '').toLowerCase();
      if (
        href &&
        GEMINI_SELECTORS.declutter.upsellLinkHrefPatterns.some((pattern) => href.includes(pattern))
      ) {
        markHidden(el.closest('gem-button') ?? el);
        return;
      }

      const aria = normalizeText(el.getAttribute('aria-label'));
      if (
        aria === 'upgrade' ||
        (aria &&
          GEMINI_SELECTORS.declutter.upsellTextPatterns.some((pattern) => aria.includes(pattern)))
      ) {
        markHidden(el.closest('gem-button') ?? el);
        return;
      }

      // Only walk subtree textContent if href and aria-label didn't match
      const text = normalizeText(el.textContent);
      const matchesShortText =
        text.length > 0 &&
        text.length <= 56 &&
        (text === 'upgrade' ||
          GEMINI_SELECTORS.declutter.upsellTextPatterns.some((pattern) => text.includes(pattern)));

      if (matchesShortText) {
        markHidden(el.closest('gem-button') ?? el);
      }
    });
  }
}

export function applyUpgradeDeclutter(doc: Document, settings: FolioSettings): void {
  applyUpgradeDeclutterInternal(doc, settings);
}

function applyAttachmentPillTagsInternal(
  doc: Document,
  settings: FolioSettings,
  scanRoots?: readonly Element[],
  state?: ObserverReconcileState,
): void {
  const active = settings.enabled && settings.layout.compactAttachmentPills;

  if (!active) {
    if (!state || state.didTagPills) {
      doc.querySelectorAll(`[${ATTACHMENT_ATTR}]`).forEach((el) => {
        el.removeAttribute(ATTACHMENT_ATTR);
      });
      if (state) state.didTagPills = false;
    }
    return;
  }

  const docRoot = doc.body ?? doc.documentElement;
  if (!docRoot) return;
  const rootsToScan = scanRoots ?? [docRoot];

  for (const root of rootsToScan) {
    if (!root.isConnected) continue;
    if (root !== docRoot) {
      if (root.closest('model-response, .markdown')) {
        continue;
      }
      if (
        root.childElementCount === 0 &&
        !root.matches('[class*="file-preview"], [class*="attachment"], [class*="chip"]')
      ) {
        continue;
      }
    }

    forEachMatchingInRoots([root], ATTACHMENT_PILLS_SELECTOR, (el) => {
      if (el.getAttribute(ATTACHMENT_ATTR) !== 'true') {
        el.setAttribute(ATTACHMENT_ATTR, 'true');
      }
      if (state) state.didTagPills = true;
    });
  }
}

export function applyAttachmentPillTags(doc: Document, settings: FolioSettings): void {
  applyAttachmentPillTagsInternal(doc, settings);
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

function needsDomObserver(settings: FolioSettings): boolean {
  if (!settings.enabled) return false;
  if (settings.declutter.hideUpgradePrompts || settings.layout.compactAttachmentPills) {
    return true;
  }
  return SIDEBAR_ITEMS.some((item) => Boolean(settings.declutter.hiddenSidebarItems[item.key]));
}

export function startGeminiDomObserver(
  doc: Document,
  win: Window,
  getCurrentSettings: () => FolioSettings | null,
): ObserverHandle {
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let idleHandle: number | null = null;
  let needsFullPass = true;
  let isObserving = false;
  let isDestroyed = false;
  const pendingRoots = new Set<Element>();

  const state: ObserverReconcileState = {
    didHideSidebar: false,
    didHideUpgrades: false,
    didTagPills: false,
  };

  const cancelScheduled = () => {
    if (debounceTimer !== null) {
      clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (idleHandle !== null && typeof win.cancelIdleCallback === 'function') {
      win.cancelIdleCallback(idleHandle);
      idleHandle = null;
    }
  };

  const syncObserverAttachment = (settings: FolioSettings | null) => {
    if (isDestroyed) return;
    const shouldObserve = Boolean(settings && needsDomObserver(settings));
    if (shouldObserve && !isObserving) {
      const target = doc.body ?? doc.documentElement;
      if (!target) return;
      mutationObserver.observe(target, { childList: true, subtree: true });
      isObserving = true;
    } else if (!shouldObserve && isObserving) {
      mutationObserver.disconnect();
      cancelScheduled();
      pendingRoots.clear();
      isObserving = false;
    }
  };

  const flushPass = () => {
    if (isDestroyed) return;
    const settings = getCurrentSettings();
    if (!settings) {
      needsFullPass = false;
      pendingRoots.clear();
      return;
    }

    if (needsFullPass) {
      needsFullPass = false;
      pendingRoots.clear();
      applySidebarVisibilityInternal(doc, settings, undefined, state);
      applyUpgradeDeclutterInternal(doc, settings, undefined, state);
      applyAttachmentPillTagsInternal(doc, settings, undefined, state);
      syncObserverAttachment(settings);
      return;
    }

    if (pendingRoots.size === 0) return;

    const roots = dedupeOutermostRoots(pendingRoots);
    pendingRoots.clear();
    if (roots.length === 0) return;

    applySidebarVisibilityInternal(doc, settings, roots, state);
    applyUpgradeDeclutterInternal(doc, settings, roots, state);
    applyAttachmentPillTagsInternal(doc, settings, roots, state);
    syncObserverAttachment(settings);
  };

  const schedulePass = () => {
    cancelScheduled();
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      if (typeof win.requestIdleCallback === 'function') {
        idleHandle = win.requestIdleCallback(
          () => {
            idleHandle = null;
            flushPass();
          },
          { timeout: IDLE_TIMEOUT_MS },
        );
      } else {
        flushPass();
      }
    }, DEBOUNCE_MS);
  };

  const runFullPassNow = () => {
    if (isDestroyed) return;
    cancelScheduled();
    needsFullPass = true;
    pendingRoots.clear();
    flushPass();
  };

  const mutationObserver = new MutationObserver((records) => {
    if (needsFullPass) {
      schedulePass();
      return;
    }

    const settings = getCurrentSettings();
    if (!settings || !needsDomObserver(settings)) {
      syncObserverAttachment(settings);
      return;
    }

    let queuedAny = false;
    for (const record of records) {
      if (record.addedNodes.length === 0) continue;

      const targetEl = record.target.nodeType === 1 ? (record.target as Element) : null;
      if (targetEl) {
        if (pendingRoots.has(targetEl)) {
          queuedAny = true;
          continue;
        }
        // Mutations inside prose/editor/conversation-list never hold upsells, sidebar items, or pills
        if (targetEl.closest(STREAMING_OR_CHAT_PROSE_SELECTOR)) {
          continue;
        }
        if (!settings.layout.compactAttachmentPills && targetEl.closest('user-query, input-area-v2')) {
          continue;
        }
      }

      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        const el = node as Element;
        if (el.childElementCount === 0 && !el.matches(LEAF_CANDIDATE_SELECTOR)) {
          continue;
        }
        pendingRoots.add(el);
        queuedAny = true;
        if (pendingRoots.size > MAX_PENDING_ROOTS) {
          needsFullPass = true;
          pendingRoots.clear();
          break;
        }
      }

      if (needsFullPass) break;
    }

    if (queuedAny || pendingRoots.size > 0) {
      schedulePass();
    }
  });

  const startObservingRoot = () => {
    const target = doc.body ?? doc.documentElement;
    if (!target) return;
    mutationObserver.disconnect();
    isObserving = false;
    runFullPassNow();
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', startObservingRoot, { once: true });
  } else {
    startObservingRoot();
  }

  const origPushState = win.history.pushState.bind(win.history);
  const origReplaceState = win.history.replaceState.bind(win.history);

  const scheduleFullNavigationPass = () => {
    const settings = getCurrentSettings();
    if (!settings || !needsDomObserver(settings)) return;
    needsFullPass = true;
    pendingRoots.clear();
    schedulePass();
  };

  win.history.pushState = function (...args: Parameters<History['pushState']>) {
    origPushState(...args);
    scheduleFullNavigationPass();
  };

  win.history.replaceState = function (...args: Parameters<History['replaceState']>) {
    origReplaceState(...args);
    scheduleFullNavigationPass();
  };

  const onPopState = () => {
    scheduleFullNavigationPass();
  };
  win.addEventListener('popstate', onPopState);

  return {
    reconcileNow: runFullPassNow,
    destroy: () => {
      isDestroyed = true;
      isObserving = false;
      cancelScheduled();
      pendingRoots.clear();
      doc.removeEventListener('DOMContentLoaded', startObservingRoot);
      mutationObserver.disconnect();
      win.removeEventListener('popstate', onPopState);
      win.history.pushState = origPushState;
      win.history.replaceState = origReplaceState;
    },
  };
}
