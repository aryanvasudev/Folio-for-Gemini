# Folio for Gemini — Design Document & Implementation Plan (Phase 1)

## 1. Intent & Why

Users who spend long sessions reading, researching, coding, or studying on `gemini.google.com` face four recurring UX issues:

1. **Uncomfortable typography:** The default font feels thin and visually congested, with awkward line and letter spacing for dense reading.
2. **High-contrast eye strain:** Harsh white-on-near-black contrast causes fatigue during extended sessions.
3. **Cramped chat width:** The conversation column sits in a narrow centered strip, wasting screen space and forcing workarounds like browser zoom (which clips tables and bloats UI chrome).
4. **UI clutter:** Unused sidebar options, "Upgrade to Pro / AI Ultra" upsells across the UI, a floating scroll-to-bottom (`↓`) button overlapping formulas/tables, and noisy footer/action chrome clutter the workspace.

Currently, users have to stack separate extensions (e.g., *Gemini Font* + *Dark Reader*) that still don't fix chat width or decluttering. **Folio for Gemini** replaces those workarounds with one fast, lightweight, dedicated Manifest V3 Chrome extension.

### Product Positioning
- Positioned broadly as a **comfort, readability, and decluttering extension for anyone using Gemini** (writers, developers, researchers, students), avoiding narrow student-only branding.
- Heavy reading and study workflows are highlighted naturally through built-in presets (*Warm Charcoal*, *Soft Slate*, *Paper Sepia*) and Chrome Web Store description examples.

---

## 2. Scope: Goals, Non-Goals, and Anti-Goals

### Goals (Phase 1)
1. **Typography Controls**
   - Curated list of ~6–8 open-source `.woff2` fonts bundled offline inside the extension.
   - Custom user font options: any locally installed OS font name, importing a local `.woff2`/`.ttf` font file, plus optional online Google Font loading *only* if Gemini's CSP allows it without extra host permissions.
   - Controls for **font size**, **font weight**, **line spacing**, **letter spacing**, **paragraph spacing**, and **text color**.
   - **Code & Table scaling:** Tables and code blocks expand cleanly with the widened chat column; optional separate monospace font family and font size for code blocks.
2. **Full-Surface Eye-Comfort Retheming, Filters & Presets**
   - True **background color** and **text color** pickers plus curated built-in themes.
   - **Full-surface derivation:** Automatically computes cohesive secondary surfaces (sidebar, `Ask Gemini` composer, user prompt bubbles, code blocks, dropdowns, borders, and icon contrast) from the user's background and text colors so any theme works cleanly regardless of Gemini's native Light/Dark setting.
   - Adjustable **brightness**, **contrast**, **sepia**, and **grayscale** filters.
   - **Full-snapshot Presets:** Save, switch, rename, and delete presets that snapshot **all settings** (typography, colors, filters, layout/width, declutter toggles, and Focus Mode).
   - **Export / Import** settings and presets as JSON.
3. **Layout & Focus Mode**
   - **Chat width** slider adjustable up to near-100% viewport width.
   - **Focus Mode** toggle + keyboard shortcut: collapses Gemini's sidebar to its **slim icon rail** (keeping New Chat, chat switching, and top controls accessible), hides the footer disclaimer, and keeps the `Ask Gemini` composer visible and usable.
   - Reposition the floating `↓` scroll-to-bottom button to a corner so it never overlaps formulas or tables.
   - Option to compact/quiet inline PDF and file attachment pills.
4. **Sidebar & UI Decluttering**
   - Individual toggles to hide unused sidebar navigation items (affecting both the expanded sidebar and collapsed icon rail).
   - Remove **Upgrade to Pro / Ultra** upsell buttons, badges, and banners across the header, sidebar, and model selector.
   - Toggles to hide the *"Gemini is AI and can make mistakes"* footer disclaimer, hide/quiet new-chat greeting suggestion cards, and fade message action rows (`👍 👎 copy`) until hovered.
5. **Controls & Ergonomics**
   - **Toolbar Popup:** Compact quick-access controls (Master Switch, Focus Mode, Preset switcher, key quick sliders, and "Open Side Panel" button).
   - **Chrome Side Panel:** Full live-tuning panel docked beside `gemini.google.com` so sliders can be adjusted without closing on page click.
   - **Master On/Off Switch** and Chrome **keyboard shortcuts** (`commands`) for Master Toggle and Focus Mode.

### Non-Goals (Phase 1)
- **Chat Folders** above the sidebar chat list — explicitly deferred to Phase 2 (storage schema versioning reserves space for it cleanly).
- Any backend server, telemetry, analytics, or user accounts.
- Sites other than `https://gemini.google.com/*`.

### Anti-Goals
- **Breaking KaTeX math rendering:** Overriding `font-family` on `.katex` math elements breaks mathematical symbols and layout. Math glyphs keep KaTeX fonts while inheriting comfortable color/filter values.
- **Bright flash on page load (FOUC):** Theme, surface colors, and width overrides apply at `document_start` before first paint.
- **Global CSS collisions:** No global CSS resets injected into Gemini's DOM.
- **Fragile class-hash selectors:** Target elements via stable `aria-label`, `role`, `href` patterns, semantic custom tags, and `data-*` attributes verified in Phase 0.

---

## 3. Approaches Considered & Chosen Stack

1. **Approach 1 (Chosen): WXT + TypeScript + Vite (Lean TS/CSS Content Script + Shared TS UI)**
   - WXT provides zero-boilerplate MV3 manifest generation, `document_start` CSS/JS injection, typed `wxt/storage` wrappers with live cross-context watchers, automatic `sidepanel` permission handling, live reload during development, and `wxt zip` packaging for the Chrome Web Store.
   - Keeping the content script in lean TypeScript + CSS variables (no heavy frontend framework injected into Gemini) keeps runtime fast and avoids CSS conflicts, while keeping Shadow DOM support ready for Phase 2 Chat Folders.
2. **Approach 2 (Rejected): Vite + CRXJS + TypeScript** — Leaves typed storage wrappers, store zipping, and Phase 2 Shadow DOM mounting manual.
3. **Approach 3 (Rejected): Raw Vite Multi-Entry Build** — Lacks extension HMR/auto-reload and adds boilerplate for manifest, storage, and packaging.

---

## 4. Technical Architecture & Design Calls

### 4.1 Entrypoints (WXT)
- `entrypoints/gemini.content/index.ts` + `styles.css` (`matches: ['https://gemini.google.com/*']`, `runAt: 'document_start'`)
  - Applies base `--folio-*` CSS variables and `data-folio-*` attributes on `<html>` before DOM construction.
  - Hydrates from `wxt/storage` and subscribes to live updates (`storage.watch`) from Popup, Side Panel, and keyboard shortcuts.
  - Runs a debounced, idempotent `MutationObserver` + SPA navigation listener to tag/hide dynamic sidebar items, Upgrade upsells, and new-chat cards, and manage Focus Mode rail collapse.
- `entrypoints/background.ts`
  - Handles `chrome.commands.onCommand` (Master Toggle, Focus Mode) by updating storage directly.
  - Handles Side Panel opening from Popup action button (`chrome.sidePanel.open()`).
- `entrypoints/popup/` & `entrypoints/sidepanel/`
  - Both mount a shared modular TypeScript UI (`src/ui/`), avoiding duplicated state/control logic:
    - **Popup:** Quick bar (Master Switch, Focus Mode, Preset dropdown, "Open Side Panel", width & contrast quick sliders).
    - **Side Panel:** Full tabbed controls (*Presets*, *Typography*, *Colors & Filters*, *Layout & Focus*, *Declutter*, *Backup*).

### 4.2 Manifest & Permissions (Minimal Footprint)
- **Permissions:** `storage` (explicit), `sidePanel` (auto-added by WXT for `sidepanel` entrypoint).
- **Host Scope:** Content script runs strictly on `https://gemini.google.com/*`—no `<all_urls>` or external font host permissions.
- **Web Accessible Resources:** Bundled `.woff2` fonts in `public/fonts/` exposed to `https://gemini.google.com/*`.
- **Keyboard Shortcuts (`commands`):** Default bindings for `toggle-enabled` and `toggle-focus-mode` (user-customizable in `chrome://extensions/shortcuts`).

### 4.3 Full-Surface Color Derivation Engine (`src/styles/theme.ts`)
*(Builder Call: Automatic surface derivation from 2 core colors rather than 10+ manual color pickers.)*
- From `backgroundColor` and `textColor`, compute relative luminance (`isLightTheme`) and derive a complete palette of CSS variables:
  - `--folio-bg-base` (main canvas)
  - `--folio-bg-surface` (sidebar, cards, dropdown menus — slightly elevated/shifted from base)
  - `--folio-bg-composer` (`Ask Gemini` input container)
  - `--folio-bg-user-bubble` (user prompt bubble)
  - `--folio-bg-code` (code blocks & inline code surface)
  - `--folio-border-subtle` (dividers, table rules, composer border)
  - `--folio-text-primary`, `--folio-text-muted`, `--folio-icon-color`, `--folio-accent-subtle`
- Overrides Gemini's internal CSS theme tokens (mapped in Phase 0) and surface elements explicitly so Light and Dark custom themes render coherently regardless of Gemini's native Light/Dark setting, while keeping code syntax colors legible.

### 4.4 Custom Font Strategy (`src/styles/fonts.ts`)
*(Builder Call: Store uploaded local font files in `chrome.storage.local` so `chrome.storage.sync` stays well under its 8 KB/item quota.)*
1. **Bundled Fonts (Offline):** ~6–8 curated SIL OFL / Apache 2.0 `.woff2` fonts in `public/fonts/`, loaded via `@font-face` using `chrome.runtime.getURL`.
2. **OS Installed Font (Offline):** User types any locally installed font family name, inserted ahead of fallback fonts in `--folio-font-family`.
3. **Imported Local Font File (Offline):** User can upload a `.woff2`/`.ttf` file; stored as a data URL in `chrome.storage.local` and registered dynamically via `FontFace` / `@font-face`.
4. **Online Google Fonts (Opportunistic):** Only attempted if Phase 0 confirms `gemini.google.com` CSP permits `fonts.googleapis.com` stylesheets; otherwise hidden/disabled cleanly in favor of options 1–3, keeping permissions minimal (`gemini.google.com` only).

### 4.5 Focus Mode & Sidebar Collapse Behavior
*(Builder Call: Track pre-Focus sidebar state so exiting Focus Mode restores the user's prior sidebar state cleanly.)*
- Turning **Focus Mode** on:
  - Checks whether Gemini's sidebar is currently expanded; if expanded, clicks Gemini's native sidebar toggle (verified in Phase 0) to collapse it to the **slim icon rail** and records `wasExpandedBeforeFocus = true` in session memory.
  - Hides footer disclaimer and applies user's Focus clutter preferences while keeping the slim icon rail, top model bar, and `Ask Gemini` composer visible and usable.
- Turning **Focus Mode** off:
  - Restores previous declutter visibility and, if `wasExpandedBeforeFocus` was true (and the user didn't manually toggle it while in Focus Mode), restores the expanded sidebar.

### 4.6 KaTeX & Filter Safety
- **KaTeX Math:** CSS typography rules exclude `.katex, .katex *` from `font-family` and `font-weight` overrides; math inherits readable `--folio-text-primary` color cleanly.
- **Conditional Filters:** `filter: brightness(...) contrast(...) sepia(...) grayscale(...)` is applied only when any filter differs from neutral (`100%, 100%, 0%, 0%`) so neutral mode creates no unnecessary root stacking context.

### 4.7 Versioned Storage & Full-Snapshot Presets (`src/types/settings.ts`)
*(Builder Call: Built-in presets are immutable templates that can be duplicated/customized as user presets; user presets store full snapshots.)*
- `FolioSettings` (`version: 1`) stored in `chrome.storage.sync`:
  - `enabled: boolean`
  - `activePresetId: string | null`
  - `focusMode: boolean`
  - `typography`: `{ fontSource, fontName, customOsFont, uploadedFontId, googleFontName, fontSizePx, fontWeight, lineHeight, letterSpacingEm, paragraphGapEm, codeFontName, codeFontSizePx }`
  - `colors`: `{ useCustomColors, textColor, backgroundColor }`
  - `filters`: `{ brightness, contrast, sepia, grayscale }`
  - `layout`: `{ chatMaxWidthPercent, moveScrollButtonToCorner, compactAttachmentPills }`
  - `declutter`: `{ hideUpgradePrompts, hideFooterDisclaimer, hideNewChatCards, hoverOnlyMessageActions, hiddenSidebarItems: Record<SidebarItemKey, boolean> }`
  - `presets`: `Array<{ id: string; name: string; snapshot: SettingsSnapshot }>` (each `snapshot` captures the full `focusMode`, `typography`, `colors`, `filters`, `layout`, and `declutter` objects).
- JSON Export/Import validates schema version and sanitizes values with safe bounds before applying (Note: uploaded font binaries in `storage.local` are referenced by ID/name and omitted from small `sync` JSON exports unless explicitly bundled, with a clear UI note if a referenced local font file isn't present on a new device).

---

## 5. Phased Implementation Plan

### Phase 0: Live DOM & CSP Reconnaissance (Pre-Code)
1. Give the user a safe, read-only Chrome DevTools snippet to run on their signed-in `gemini.google.com` tab that prints tag structures, `aria-label`, `role`, `data-*`, `href` patterns, CSS custom property tokens on `html`/`body`, and CSP behavior for fonts (without capturing any chat text or personal info).
2. Map and document verified selectors in `src/selectors/gemini.ts` for:
   - Gemini CSS color tokens, main canvas, sidebar surface, user message bubble, `Ask Gemini` composer, code blocks (`pre`, `code`), syntax spans, and tables
   - Prose container & `.katex` math wrappers
   - Expanded sidebar & collapsed icon rail items + native sidebar toggle button
   - `Upgrade to Pro` / AI Ultra elements (header, sidebar, model selector)
   - `↓` scroll-to-bottom button, footer disclaimer, attachment pills, new-chat greeting cards, and message action row (`👍 👎 copy`)

### Phase 1: WXT Project Scaffold & Settings Core
1. Initialize WXT + TypeScript + Vite project in `x:\Aryan\Projects\Folio for Gemini` (`package.json`, `wxt.config.ts`, `tsconfig.json`, Vitest config) with extension display name **Folio for Gemini**.
2. Implement `src/types/settings.ts`, defaults, built-in presets (*Warm Charcoal*, *Soft Slate*, *Paper Sepia*), full-snapshot preset helpers, migration logic, and JSON import/export validator.
3. Implement `entrypoints/background.ts` for `chrome.commands` shortcuts and Side Panel opening.
4. Write unit tests for settings defaults, preset snapshotting, color derivation math, and JSON import/export validation.

### Phase 2: Full-Surface Retheming, Typography & Filter Engine
1. Bundle ~6–8 license-verified open-source `.woff2` fonts in `public/fonts/` and wire `@font-face` declarations.
2. Implement `src/styles/theme.ts` (full-surface color derivation) and `entrypoints/gemini.content/styles.css` (`document_start` anti-flicker CSS variables, KaTeX exclusions, code/table scaling).
3. Implement custom OS font stack, local `.woff2`/`.ttf` file loader (`chrome.storage.local`), conditional readability filters, and (if Phase 0 CSP permits) optional online Google Fonts loader.

### Phase 3: Layout, Focus Mode & Decluttering Observer
1. Implement chat width expansion, `↓` scroll button corner positioning, and compact attachment pills.
2. Implement debounced `MutationObserver` + SPA navigation watcher in `entrypoints/gemini.content/observer.ts` for:
   - Sidebar item hiding (expanded + collapsed rail)
   - `Upgrade to Pro` / Ultra upsell removal
   - Focus Mode slim-rail collapse & prior-state restoration
   - Footer disclaimer, new-chat card hiding, and hover-only message action fade.

### Phase 4: Shared Popup & Side Panel UI
1. Build shared modular TypeScript UI (`src/ui/`) with live-updating sliders, numeric readouts, color pickers, preset manager (save/apply/delete full snapshots), font selector + local font upload, sidebar toggle checkboxes, and JSON export/import.
2. Wire `entrypoints/popup/` (quick view + Side Panel launcher) and `entrypoints/sidepanel/` (full docked view).

### Phase 5: Verification & Chrome Web Store Build
1. Run all Vitest unit tests (settings, color derivation, JSON validation, preset snapshots).
2. Build production bundle and test unpacked in Chrome against live `gemini.google.com`:
   - Verify zero bright flicker on load and instant Master Toggle bypass.
   - Verify full-surface retheming across both Gemini Light and Dark modes.
   - Verify KaTeX math rendering, widened tables/code blocks, Focus Mode slim-rail collapse, sidebar item hiding, and Upgrade removal.
   - Verify Popup, Side Panel live sync, and keyboard shortcuts.
3. Run `wxt zip` and verify the generated Chrome Web Store archive structure and minimal manifest permissions.

---

## 6. Left to the Builder
- Exact selection of the 6–8 bundled open-source `.woff2` fonts (SIL OFL / Apache 2.0).
- Exact default hex values for built-in presets (*Warm Charcoal*, *Soft Slate*, *Paper Sepia*).
- Visual styling and layout details of the shared Popup / Side Panel UI (`src/ui/`).
- Exact selector fallback ordering in `src/selectors/gemini.ts` after Phase 0 DOM recon.
