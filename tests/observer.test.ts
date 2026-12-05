import { describe, expect, it, vi } from 'vitest';
import {
  applyAttachmentPillTags,
  applySidebarVisibility,
  applyUpgradeDeclutter,
} from '../entrypoints/gemini.content/observer';
import { applyRootThemeAndTypography } from '../src/styles/theme';
import { DEFAULT_SETTINGS, type FolioSettings } from '../src/types/settings';

function createFixtureSettings(overrides: Partial<FolioSettings> = {}): FolioSettings {
  return {
    ...structuredClone(DEFAULT_SETTINGS),
    ...overrides,
  };
}

describe('Phase 3 decluttering and layout observer', () => {
  it('hides selected sidebar items across expanded and collapsed rail lists and restores cleanly', () => {
    document.body.innerHTML = `
      <mat-sidenav aria-label="Side navigation" class="mat-drawer-opened">
        <side-navigation-content>
          <gem-nav-list-item data-test-id="new-chat-button">
            <a href="/app" aria-label="New chat">New chat</a>
          </gem-nav-list-item>
          <a href="/library" aria-label="Library">Library</a>
          <a href="/gems" aria-label="Gems">Gems</a>
          <button aria-label="Settings">Settings</button>
        </side-navigation-content>
      </mat-sidenav>
    `;

    const hiddenSettings = createFixtureSettings({
      declutter: {
        ...DEFAULT_SETTINGS.declutter,
        hiddenSidebarItems: {
          ...DEFAULT_SETTINGS.declutter.hiddenSidebarItems,
          library: true,
          gems: true,
        },
      },
    });

    applySidebarVisibility(document, hiddenSettings);
    expect(document.querySelector('a[href="/app"]')?.hasAttribute('data-folio-hidden')).toBe(false);
    expect(document.querySelector('a[href="/library"]')?.getAttribute('data-folio-hidden')).toBe('true');
    expect(document.querySelector('a[href="/gems"]')?.getAttribute('data-folio-hidden')).toBe('true');
    expect(document.querySelector('button[aria-label="Settings"]')?.hasAttribute('data-folio-hidden')).toBe(false);

    applySidebarVisibility(document, createFixtureSettings({ enabled: false }));
    expect(document.querySelector('a[href="/library"]')?.hasAttribute('data-folio-hidden')).toBe(false);
    expect(document.querySelector('a[href="/gems"]')?.hasAttribute('data-folio-hidden')).toBe(false);
  });

  it('hides Notebooks without cross-matching Gems and vice versa', () => {
    document.body.innerHTML = `
      <mat-sidenav aria-label="Side navigation" class="mat-drawer-opened">
        <side-navigation-content>
          <gem-nav-list-item data-test-id="projects-side-nav-entry-button">
            <button aria-label="Notebooks">Notebooks</button>
          </gem-nav-list-item>
          <expandable-section>
            <button class="expandable-section-header" aria-label="Toggle Notebooks">
              <span class="expandable-section-title">Notebooks</span>
            </button>
          </expandable-section>
          <a href="/gems" aria-label="Gems">Gems</a>
        </side-navigation-content>
      </mat-sidenav>
    `;

    // Hiding Gems must NOT hide Notebooks
    applySidebarVisibility(
      document,
      createFixtureSettings({
        declutter: {
          ...DEFAULT_SETTINGS.declutter,
          hiddenSidebarItems: { ...DEFAULT_SETTINGS.declutter.hiddenSidebarItems, gems: true },
        },
      }),
    );
    expect(document.querySelector('a[href="/gems"]')?.getAttribute('data-folio-hidden')).toBe('true');
    expect(
      document.querySelector('[data-test-id="projects-side-nav-entry-button"]')?.hasAttribute('data-folio-hidden'),
    ).toBe(false);
    expect(document.querySelector('expandable-section')?.hasAttribute('data-folio-hidden')).toBe(false);

    // Hiding Notebooks hides both rail entry and desktop expandable section without touching Gems
    applySidebarVisibility(
      document,
      createFixtureSettings({
        declutter: {
          ...DEFAULT_SETTINGS.declutter,
          hiddenSidebarItems: { ...DEFAULT_SETTINGS.declutter.hiddenSidebarItems, notebooks: true },
        },
      }),
    );
    expect(document.querySelector('a[href="/gems"]')?.hasAttribute('data-folio-hidden')).toBe(false);
    expect(
      document.querySelector('[data-test-id="projects-side-nav-entry-button"]')?.getAttribute('data-folio-hidden'),
    ).toBe('true');
    expect(document.querySelector('expandable-section')?.getAttribute('data-folio-hidden')).toBe('true');
  });

  it('removes Upgrade upsells while protecting model switcher and chat prose', () => {
    document.body.innerHTML = `
      <chat-app-banners class="app-upsell-banner">Try Google AI Pro</chat-app-banners>
      <bard-mode-switcher>
        <gem-button data-test-id="bard-mode-menu-button">
          <button>Gemini 2.5 Pro</button>
        </gem-button>
      </bard-mode-switcher>
      <a href="https://one.google.com/ai-upgrade">Upgrade to AI Ultra</a>
      <conversations-list data-test-id="all-conversations">
        <a href="/app/abc123">Upgrade to TypeScript 5</a>
        <button>AI Pro vs Plus</button>
      </conversations-list>
      <model-response>
        <div class="markdown">
          <a href="/upgrade">Upgrade guide mentioned in chat</a>
        </div>
      </model-response>
    `;

    applyUpgradeDeclutter(document, createFixtureSettings());

    expect(document.querySelector('chat-app-banners')?.getAttribute('data-folio-hidden')).toBe('true');
    expect(document.querySelector('a[href*="one.google.com"]')?.getAttribute('data-folio-hidden')).toBe('true');
    expect(
      document.querySelector('gem-button[data-test-id="bard-mode-menu-button"]')?.hasAttribute('data-folio-hidden'),
    ).toBe(false);
    expect(
      document.querySelector('conversations-list a')?.hasAttribute('data-folio-hidden'),
    ).toBe(false);
    expect(
      document.querySelector('conversations-list button')?.hasAttribute('data-folio-hidden'),
    ).toBe(false);
    expect(
      document.querySelector('model-response a')?.hasAttribute('data-folio-hidden'),
    ).toBe(false);
  });

  it('tags attachment pills only when compactAttachmentPills is active', () => {
    document.body.innerHTML = `
      <user-query>
        <div class="file-preview-chip">notes.pdf</div>
      </user-query>
    `;

    applyAttachmentPillTags(
      document,
      createFixtureSettings({
        layout: { ...DEFAULT_SETTINGS.layout, compactAttachmentPills: true },
      }),
    );
    expect(document.querySelector('.file-preview-chip')?.getAttribute('data-folio-attachment-pill')).toBe('true');

    applyAttachmentPillTags(document, createFixtureSettings());
    expect(document.querySelector('.file-preview-chip')?.hasAttribute('data-folio-attachment-pill')).toBe(false);
  });

  it('sets layout and declutter data attributes on documentElement', () => {
    const root = document.createElement('html');
    applyRootThemeAndTypography(
      root,
      createFixtureSettings({
        layout: {
          chatMaxWidthPercent: 90,
          moveScrollButtonToCorner: true,
          compactAttachmentPills: true,
        },
        declutter: {
          ...DEFAULT_SETTINGS.declutter,
          hideFooterDisclaimer: true,
          hideNewChatCards: true,
          hoverOnlyMessageActions: true,
        },
      }),
      { bodyStack: 'sans-serif', codeStack: 'monospace' },
    );

    expect(root.hasAttribute('data-folio-focus')).toBe(false);
    expect(root.getAttribute('data-folio-scroll-corner')).toBe('true');
    expect(root.getAttribute('data-folio-compact-pills')).toBe('true');
    expect(root.getAttribute('data-folio-hide-disclaimer')).toBe('true');
    expect(root.getAttribute('data-folio-hide-new-chat-cards')).toBe('true');
    expect(root.getAttribute('data-folio-hover-actions')).toBe('true');
    expect(root.style.getPropertyValue('--folio-chat-max-width')).toBe('90%');
  });
});
