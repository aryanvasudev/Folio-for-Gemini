<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/folio-logo-for-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/folio-logo-for-light.svg" />
    <img src="assets/folio-logo-for-dark.svg" alt="Folio for Gemini" width="330" height="96" />
  </picture>
</p>

<p align="center">
  Custom typography, full-surface eye-comfort themes, layout scaling, and UI decluttering for <code>gemini.google.com</code>.
</p>

---

## Features

- **Typography:** 7 bundled offline fonts, local OS fonts, custom font uploads (`.woff2`/`.ttf`/`.otf`), or Google Fonts, with controls for size, weight, line spacing, tracking, paragraph gap, and code font while preserving KaTeX math.
- **Themes & Filters:** Pick background and text colors to retheme the entire Gemini interface (canvas, sidebar, composer, bubbles, code blocks) with WCAG contrast ratings, choose from 3 built-in presets (*Warm Charcoal*, *Soft Slate*, *Paper Sepia*), and adjust brightness, contrast, sepia, or grayscale.
- **Layout & Decluttering:** Adjust conversation width, dock the scroll-to-bottom button to the corner, slim attachment chips, reveal message actions on hover, and hide upsells, disclaimers, prompt cards, or individual sidebar items.
- **Popup, Side Panel & Backups:** Quick controls in the popup, full settings in the Side Panel, JSON export/import, and `Alt+Shift+F` to toggle on or off.

## Installation

### Option 1: Download ZIP (Recommended)

> [!TIP]
> No Node.js or terminal required.

1. Download the `.zip` archive from the [Releases](https://github.com/aryanvasudev/Folio-for-Gemini/releases) page and extract it.
2. Open `chrome://extensions` (also works on Edge, Brave, and Arc) and enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the extracted folder.
4. Open or reload [gemini.google.com](https://gemini.google.com).

### Option 2: Build from Source

Requires [Node.js](https://nodejs.org/) (v18+) and `npm`.

1. Clone the repository and build the extension:

   ```bash
   git clone https://github.com/aryanvasudev/Folio-for-Gemini.git
   cd Folio-for-Gemini
   npm install
   npm run build
   ```

2. **Chromium (Chrome / Edge / Brave / Arc):** Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the `.output/chrome-mv3` folder.
   **Firefox:** Run `npm run build:firefox` and load `.output/firefox-mv2/manifest.json` temporarily via `about:debugging#/runtime/this-firefox` (or install a packaged `.zip` release).

## Usage & Privacy

- Click the Folio toolbar icon for quick adjustments or to open the full Side Panel / Firefox Sidebar, and press `Alt+Shift+F` anytime to toggle Folio on/off.
- Folio runs only on `https://gemini.google.com/*` and uses only `storage` (to save preferences and locally uploaded fonts) and `alarms` (to check `api.github.com` at most once every 12 hours for new sideloaded GitHub releases; store-managed builds skip this check). External requests occur only for those release checks and if you choose a Google Font.
