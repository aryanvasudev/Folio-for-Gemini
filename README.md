<p align="center">
  <img src="public/icon-128.png" alt="Folio for Gemini icon" width="72" height="72" />
</p>

<h1 align="center">Folio for Gemini</h1>

<p align="center">
  Editorial typography, full-surface eye-comfort themes, layout scaling, and interface decluttering for <code>gemini.google.com</code>.
</p>

---

Folio for Gemini is a Manifest V3 browser extension built with [WXT](https://wxt.dev/) and TypeScript. It injects at `document_start` with a lightweight boot cache to prevent flashes of unstyled content, giving Google Gemini customizable reading typography, cohesive custom color palettes, readability filters, and a quieter workspace.

## Features

- **Flexible Typography**
  - **7 bundled offline `.woff2` fonts**: Atkinson Hyperlegible Next, Inter, Plus Jakarta Sans, Literata, Newsreader, Source Serif 4, and JetBrains Mono.
  - **System, Upload, or Google Fonts**: Use any locally installed OS font, upload `.woff2` / `.ttf` / `.otf` font files (stored locally, up to 1.5 MB), or load a family from Google Fonts.
  - **Fine-grained controls**: Adjust prose font size (`12–26 px`), weight (`300–700`), line spacing (`1.2–2.4`), letter spacing, paragraph gap, and dedicated code block font & size while keeping KaTeX math rendering intact.
- **Full-Surface Eye-Comfort Themes & Filters**
  - Choose a background and text color (with live WCAG contrast ratio and rating) to automatically derive matching canvas, sidebar, composer, user bubble, code block, border, and syntax-highlighting tokens—or disable custom colors to keep Gemini's native theme.
  - Built-in presets: **Warm Charcoal**, **Soft Slate**, and **Paper Sepia**, plus custom user presets.
  - Real-time display filters: **Brightness**, **Contrast**, **Sepia warmth**, and **Grayscale**.
- **Layout & Interface Decluttering**
  - Scale conversation column width (`45%–98%`), dock the scroll-to-bottom button to the corner, and compact file attachment chips.
  - Hide upgrade/upsell prompts (while preserving the model switcher), footer disclaimers, new-chat suggestion cards, and individual sidebar items (*Search chats*, *Library / My Stuff*, *Gems*, *Scheduled actions*, *Students*, *Notebooks*, *Settings & help*).
  - Optionally reveal message action buttons only on hover or keyboard focus.
- **Popup, Side Panel & Synced Backups**
  - Quick toggle, preset switcher, and core sliders in the toolbar **Popup**; full 6-tab studio (**Presets**, **Type**, **Colors**, **Layout**, **Clean**, **Backup**) in the **Side Panel**.
  - Settings sync across devices via `chrome.storage.sync` and can be exported/imported as JSON.

## Installation (Chromium: Chrome, Edge, Brave, Arc)

> [!IMPORTANT]
> Cloning the repository alone is not enough to load the extension—the TypeScript and CSS sources must be compiled into `.output/chrome-mv3` first.

### Prerequisites

- [Node.js](https://nodejs.org/) (v18 or newer) and `npm`

### Build and Load Unpacked

1. **Clone the repository and install dependencies:**

   ```bash
   git clone https://github.com/aryanvasudev/Folio-for-Gemini.git
   cd Folio-for-Gemini
   npm install
   ```

2. **Build the production extension bundle:**

   ```bash
   npm run build
   ```

   This compiles the extension into `.output/chrome-mv3/`.

3. **Load it in your browser:**
   - Open `chrome://extensions` (or `edge://extensions` / `brave://extensions`).
   - Enable **Developer mode** in the top-right corner.
   - Click **Load unpacked** and select the `.output/chrome-mv3` folder inside the cloned repository.
   - Open (or reload) [gemini.google.com](https://gemini.google.com).

> [!TIP]
> To create a distributable `.zip` archive in `.output/` for sharing or release uploads, run `npm run zip`. For Firefox, run `npm run build:firefox` and load the generated manifest from `.output/firefox-mv2/` in `about:debugging` → **This Firefox** → **Load Temporary Add-on**.

## Usage

- **Toolbar Popup**: Click the Folio icon to toggle the extension on/off, switch presets, adjust font size, conversation width, and brightness, or open the full Side Panel.
- **Side Panel**: Access all typography, color, filter, layout, decluttering, and JSON backup/reset controls with a live specimen preview.
- **Keyboard Shortcut**: Press `Alt+Shift+F` anywhere to toggle Folio on or off (customizable at `chrome://extensions/shortcuts`).

## Development

### Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start WXT dev server with live-reloading Chromium profile |
| `npm run dev:firefox` | Start WXT dev server targeting Firefox |
| `npm run build` | Build production Chrome MV3 bundle into `.output/chrome-mv3` |
| `npm run build:firefox` | Build production Firefox bundle |
| `npm run zip` | Build and package a release `.zip` archive |
| `npm run typecheck` | Run `tsc --noEmit` across the codebase |
| `npm test` | Run the Vitest unit and DOM test suite |

### Project Structure

```text
entrypoints/
  background.ts            # Shortcut command & side panel message handler
  gemini.content/          # document_start hydration, CSS overrides & DOM observer
  popup/                   # Toolbar popup entry
  sidepanel/               # Browser side panel entry
src/
  selectors/gemini.ts      # Resilient Gemini DOM selectors & sidebar descriptors
  storage/settings.ts      # WXT storage items, validation, presets & JSON backup
  styles/fonts.ts          # Bundled, OS, uploaded & Google Font loaders
  styles/theme.ts          # Color math, full-surface palette derivation & root vars
  types/settings.ts        # Settings schema, defaults & built-in presets
  ui/                      # Shared Popup & Side Panel UI, components & design tokens
tests/                     # Vitest test suite (theme, fonts, settings, observer, UI)
public/
  fonts/                   # Bundled variable .woff2 fonts & SIL OFL licenses
  icon-*.png               # Extension icons
```

## Privacy & Permissions

- **Permissions**: Uses only `storage` (for synced preferences and local uploaded font files) and runs exclusively on `https://gemini.google.com/*`.
- **Network requests**: Bundled and uploaded fonts work completely offline. External requests occur only if you select the **Google** font source, which loads the chosen stylesheet from `https://fonts.googleapis.com`.
