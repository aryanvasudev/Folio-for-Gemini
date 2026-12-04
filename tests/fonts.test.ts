// @vitest-environment-options { "settings": { "disableCSSFileLoading": true } }
import { describe, expect, it } from 'vitest';
import {
  buildGoogleFontsHref,
  ensureBundledFontFaces,
  resolveBodyFontStack,
  resolveCodeFontStack,
  sanitizeCssFontName,
  syncGoogleFontLink,
  syncUploadedFontFace,
} from '../src/styles/fonts';
import { DEFAULT_SNAPSHOT, type UploadedFontRecord } from '../src/types/settings';

describe('font resolution and dynamic font injection', () => {
  it('resolves bundled, OS, uploaded, and Google font stacks safely', () => {
    const bundled = resolveBodyFontStack(DEFAULT_SNAPSHOT.typography, null);
    expect(bundled).toContain('Folio Atkinson Hyperlegible Next');

    const os = resolveBodyFontStack(
      { ...DEFAULT_SNAPSHOT.typography, fontSource: 'os', customOsFont: 'Georgia; evil()' },
      null,
    );
    expect(os).toContain('"Georgia evil"');

    const uploadedRecord: UploadedFontRecord = {
      id: 'my-font-1',
      name: 'Custom Sans',
      dataUrl: 'data:font/woff2;base64,AAAA',
      format: 'woff2',
      createdAt: 1,
    };
    const uploaded = resolveBodyFontStack(
      { ...DEFAULT_SNAPSHOT.typography, fontSource: 'uploaded', uploadedFontId: 'my-font-1' },
      uploadedRecord,
    );
    expect(uploaded).toContain('FolioUploaded_my-font-1');

    const google = resolveBodyFontStack(
      { ...DEFAULT_SNAPSHOT.typography, fontSource: 'google', googleFontName: 'IBM Plex Sans' },
      null,
    );
    expect(google).toContain('"IBM Plex Sans"');
  });

  it('resolves code font stack and sanitizes CSS font names', () => {
    expect(sanitizeCssFontName('Fira Code<script>')).toBe('Fira Codescript');
    expect(resolveCodeFontStack('JetBrains Mono')).toContain('Folio JetBrains Mono');
    expect(resolveCodeFontStack('Inherit')).toContain('ui-monospace');
  });

  it('builds safe Google Fonts URLs and mounts/unmounts style tags cleanly', () => {
    expect(buildGoogleFontsHref('IBM Plex Sans')).toBe(
      'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@300;400;500;600;700&display=swap',
    );
    expect(buildGoogleFontsHref('   ')).toBeNull();

    document.head.innerHTML = '';
    ensureBundledFontFaces(document, (p) => `chrome-extension://abc/${p}`);
    const bundledEl = document.getElementById('folio-bundled-fonts-style');
    expect(bundledEl?.textContent).toContain('Atkinson Hyperlegible Next');
    expect(bundledEl?.textContent).toContain('chrome-extension://abc/fonts/literata.woff2');

    syncUploadedFontFace(document, {
      id: 'u1',
      name: 'Test',
      dataUrl: 'data:font/ttf;base64,AA',
      format: 'ttf',
      createdAt: 1,
    });
    expect(document.getElementById('folio-uploaded-font-style')?.textContent).toContain('truetype');
    syncUploadedFontFace(document, null);
    expect(document.getElementById('folio-uploaded-font-style')).toBeNull();

    syncGoogleFontLink(document, true, 'Crimson Pro');
    expect((document.getElementById('folio-google-font-link') as HTMLLinkElement)?.href).toContain(
      'Crimson+Pro',
    );
    syncGoogleFontLink(document, false, 'Crimson Pro');
    expect(document.getElementById('folio-google-font-link')).toBeNull();
  });
});
