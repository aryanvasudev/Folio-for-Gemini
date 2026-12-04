/**
 * Verified DOM selectors and CSS custom property tokens for gemini.google.com.
 * Collected during Phase 0 live DOM & CSP reconnaissance (lr26 / Luminous theme).
 *
 * Anti-goal: Avoid brittle Angular view-encapsulation / ng-tns-* class hashes.
 * Prefer custom element tags, data-test-id, aria-label, role, and href patterns.
 */

export type SidebarItemKey =
  | 'search'
  | 'library'
  | 'gems'
  | 'scheduled'
  | 'students'
  | 'notebooks'
  | 'settings';

export interface SidebarItemDescriptor {
  key: SidebarItemKey;
  label: string;
  selectors: readonly string[];
  ariaLabels: readonly string[];
  hrefPrefixes: readonly string[];
}

export const GEMINI_SELECTORS = {
  root: {
    html: 'html',
    body: 'body',
    appRoot: 'chat-app-orchestrator#app-root, chat-app',
    lightThemeClass: 'light-theme',
    darkThemeClass: 'dark-theme',
  },

  canvas: {
    sidenavContainer: 'mat-sidenav-container, bard-sidenav-container',
    sidenavContent: 'mat-sidenav-content, bard-sidenav-content',
    contentWrapper: '.content-wrapper, .main-content, .content-container',
    chatWindow: 'chat-window',
    chatWindowContent: 'chat-window-content',
    chatScrollContainer: '#chat-history, .chat-history-scroll-container',
    chatHistoryScroller: 'infinite-scroller[data-test-id="chat-history-container"], infinite-scroller.chat-history',
    conversationTurn: '.conversation-container',
  },

  widthConstrained: [
    'user-query',
    'response-element',
    'thinking-overlay',
    'model-response-disclaimers',
    'table-block table',
    '.input-area-container',
    'prompt-flow-bar',
    'hallucination-disclaimer',
    '.conversation-container',
  ],

  messages: {
    userQuery: 'user-query',
    userQueryContent: 'user-query-content, .user-query-container',
    modelResponse: 'model-response',
    responseContainer: 'response-container',
    modelResponseContent: 'model-response-content, structured-content-container.model-response-text, message-content',
    markdownProse: '.markdown.markdown-main-panel, .markdown.md-content, .markdown',
    mathWrapper: '.math-block, .katex-display, .katex',
    katexElements: '.katex, .katex *',
    codeBlock: 'code-block, pre',
    codeInline: ':not(pre) > code',
    tableBlock: 'table-block, .table-block-component, .table-block, .table-content',
    table: 'table-block table, .markdown table',
  },

  composer: {
    container: 'input-container',
    areaWrapper: '.input-area-container',
    inputArea: 'input-area-v2',
    editor: 'rich-textarea.text-input-field_textarea, rich-textarea, [contenteditable="true"]',
    promptFlowBar: 'prompt-flow-bar',
  },

  sidebar: {
    drawer: 'mat-sidenav[aria-label="Side navigation"], mat-sidenav',
    navV2: 'side-navigation-v2',
    navContent: 'side-navigation-content',
    railClass: 'rail',
    drawerOpenedClass: 'mat-drawer-opened',
    mainNavList: 'mat-nav-list[aria-label="Main actions menu"], mat-nav-list.gds-sidenav-list',
    pinnedNavList: 'mat-nav-list[aria-label="Additional actions menu"], mat-nav-list.top-action-list-pinned',
    chatsSection: 'expandable-section[data-test-id="chats-expandable-section"]',
    conversationsList: 'conversations-list[data-test-id="all-conversations"]',
    toggleButtons: [
      'button[aria-label="Close sidebar"]',
      'button[data-test-id="side-nav-sparkle-button"][aria-label="Open sidebar"]',
      'gem-icon-button[data-test-id="side-nav-menu-button"] button',
      'gem-icon-button[data-test-id="side-nav-menu-button"]',
      'button[aria-label="Main menu"]',
    ],
    openSidebarButtons: [
      'button[data-test-id="side-nav-sparkle-button"][aria-label="Open sidebar"]',
      'button[aria-label="Open sidebar"]',
      'button[aria-label="Main menu"]',
    ],
    closeSidebarButtons: [
      'button[aria-label="Close sidebar"]',
      'button[aria-label="Main menu"]',
    ],
    newChatButton: 'gem-nav-list-item[data-test-id="new-chat-button"], a[href="/app"][aria-label="New chat"], a[data-test-id="side-nav-sparkle-button"]',
  },

  declutter: {
    upsellBanner: 'chat-app-banners.app-upsell-banner, chat-app-banners, .app-upsell-banner',
    upsellLinkHrefPatterns: ['one.google.com', '/upgrade', 'subscriptions'],
    upsellTextPatterns: ['upgrade to', 'get google ai', 'gemini advanced', 'ai pro', 'ai ultra'],
    scrollToBottomFab: 'back-to-bottom-fab, button.back-to-bottom-fab[aria-label="Scroll to bottom"]',
    footerDisclaimer: 'hallucination-disclaimer, .capabilities-disclaimer, model-response-disclaimers, freemium-rag-disclaimer',
    attachmentPills: [
      'user-query [class*="file-preview"]',
      'user-query [class*="attachment"]',
      'input-area-v2 [class*="file-preview"]',
      'input-area-v2 [class*="attachment"]',
      'file-drop-indicator ~ * [class*="chip"]',
    ],
    newChatCards: [
      '[class*="zero-state"]',
      '[class*="suggestion-chip"]',
      '[class*="suggestion-card"]',
      'prompt-flow-bar:not(.in-conversation)',
    ],
    messageActionsBoundary: '.conversation-container.message-actions-hover-boundary, .conversation-container',
    messageActions: 'message-actions',
  },
} as const;

export const SIDEBAR_ITEMS: readonly SidebarItemDescriptor[] = [
  {
    key: 'search',
    label: 'Search chats',
    selectors: ['gem-nav-list-item[data-test-id="search-chats-button"]', 'a[href="/search"]', 'button[aria-label="Search chats"]'],
    ariaLabels: ['search chats'],
    hrefPrefixes: ['/search'],
  },
  {
    key: 'library',
    label: 'Library / My Stuff',
    selectors: ['a[href="/library"]', 'a[href="/mystuff"]', '[aria-label="Library"]', '[aria-label="My Stuff"]'],
    ariaLabels: ['library', 'my stuff'],
    hrefPrefixes: ['/library', '/mystuff'],
  },
  {
    key: 'gems',
    label: 'Gems',
    selectors: [
      'a[href^="/gems"]',
      'gem-nav-list-item[data-test-id*="gems"]',
      'gem-nav-list-item[data-test-id*="gem-manager"]',
      '[aria-label="Gems"]',
    ],
    ariaLabels: ['gems', 'gem manager', 'explore gems'],
    hrefPrefixes: ['/gems'],
  },
  {
    key: 'scheduled',
    label: 'Scheduled actions',
    selectors: ['a[href="/scheduled"]', '[aria-label="Scheduled"]'],
    ariaLabels: ['scheduled', 'scheduled actions'],
    hrefPrefixes: ['/scheduled'],
  },
  {
    key: 'students',
    label: 'Students',
    selectors: ['a[href="/students"]', '[aria-label="Students"]'],
    ariaLabels: ['students'],
    hrefPrefixes: ['/students'],
  },
  {
    key: 'notebooks',
    label: 'Notebooks',
    selectors: [
      'gem-nav-list-item[data-test-id="projects-side-nav-entry-button"]',
      'button[aria-label="Notebooks"]',
      'a[href^="/notebooks"]',
      'a[href^="/projects"]',
      '[data-test-id*="projects-expandable"]',
      'projects-list',
    ],
    ariaLabels: ['notebooks', 'toggle notebooks'],
    hrefPrefixes: ['/notebooks', '/projects'],
  },
  {
    key: 'settings',
    label: 'Settings & help',
    selectors: ['button[aria-label="Settings"]', 'button[aria-label="Settings and help"]'],
    ariaLabels: ['settings', 'settings and help'],
    hrefPrefixes: ['/settings'],
  },
];

/**
 * Gemini CSS custom properties observed in Phase 0 stylesheet inspection.
 * Used to keep Gemini's Material/Luminous/Bard components aligned with Folio's derived palette.
 */
export const GEMINI_CSS_TOKENS = {
  chatContentWidthDefault: '--bard-chat-window-content-width-default',
  lumiSurfaceBright: '--lumi-sys-color--surface-bright',
  lumiOnSurface: '--lumi-sys-color--on-surface',
  lumiOnSurfaceLow: '--lumi-sys-color--on-surface-low',
  gemSurfaceContainer: '--gem-sys-color--surface-container',
  gemSurfaceBright: '--gem-sys-color--surface-bright',
  matOnSurface: '--mat-sys-on-surface',
  bardSidenavDesktopBg: '--bard-color-sidenav-background-desktop',
  bardSidenavMobileBg: '--bard-color-sidenav-background-mobile',
  bardFooterBg: '--bard-color-footer-background',
  bardResponseFlippedBg: '--bard-color-response-container-flipped-background',
  bardModeSwitcherContainer: '--bard-color-mode-switcher-container',
  bardModeSwitcherSlider: '--bard-color-mode-switcher-slider',
  bardNewConversationBtn: '--bard-color-new-conversation-button',
  bardOnNewConversationBtn: '--bard-color-on-new-conversation-button',
} as const;

/**
 * Phase 0 CSP result: fonts.googleapis.com stylesheet loaded cleanly with 0 violations.
 */
export const GEMINI_CSP_CAPABILITIES = {
  allowsGoogleFontsStylesheet: true,
} as const;
