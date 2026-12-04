import { defineConfig } from 'wxt';

export default defineConfig({
  manifest: {
    name: 'Folio for Gemini',
    short_name: 'Folio',
    description:
      'Editorial typography, full-surface eye-comfort themes, focus mode, and UI decluttering for Google Gemini.',
    permissions: ['storage'],
    commands: {
      'toggle-enabled': {
        suggested_key: {
          default: 'Alt+Shift+F',
        },
        description: 'Toggle Folio for Gemini on or off',
      },
      'toggle-focus-mode': {
        suggested_key: {
          default: 'Alt+Shift+M',
        },
        description: 'Toggle Focus Mode (slim sidebar rail and minimal chrome)',
      },
    },
    web_accessible_resources: [
      {
        resources: ['fonts/*.woff2'],
        matches: ['https://gemini.google.com/*'],
      },
    ],
  },
});
