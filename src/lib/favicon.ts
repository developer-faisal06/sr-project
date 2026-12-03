// Favicon set handling for the admin-uploaded site favicon.
//
// The value stored in system_settings.favicon_url is a JSON object of
// optimized PNG data-URIs generated in the browser at upload time:
// { "512": "...", "192": "...", "180": "...", "32": "...", "16": "..." }
// A plain string (URL or single data-URI) is also accepted and treated
// as the master image. applyFaviconToDocument swaps the <link> icons
// in the live document head, so a save in System Config (or a realtime
// settings update from another admin session) changes the browser-tab
// icon immediately, with no reload.

import { faviconRouteUrl } from './branding';

export interface FaviconSet {
  '512'?: string;
  '192'?: string;
  '180'?: string;
  '32'?: string;
  '16'?: string;
}

export const FAVICON_SIZES = [512, 192, 180, 32, 16] as const;

export function parseFaviconSet(value: any): FaviconSet | null {
  if (!value) return null;
  if (typeof value === 'object') return value as FaviconSet;
  const str = String(value).trim();
  if (!str) return null;
  if (str.startsWith('{')) {
    try {
      const parsed = JSON.parse(str);
      if (parsed && typeof parsed === 'object' && (parsed['512'] || parsed['192'] || parsed['32'])) return parsed;
    } catch { /* fall through */ }
    return null;
  }
  // Plain URL / data-URI: use it for every slot.
  return { '512': str, '192': str, '180': str, '32': str, '16': str };
}

export function faviconPreviewSrc(value: any, size: keyof FaviconSet = '512'): string {
  const set = parseFaviconSet(value);
  if (!set) return '';
  return set[size] || set['512'] || set['192'] || set['32'] || '';
}

const MANAGED_ATTR = 'data-sr-favicon';

export function applyFaviconToDocument(value: any): void {
  if (typeof document === 'undefined') return;
  try {
    document.querySelectorAll(`link[${MANAGED_ATTR}]`).forEach((el) => el.remove());
    const set = parseFaviconSet(value);
    const head = document.head;
    const add = (rel: string, href: string, sizes?: string) => {
      const link = document.createElement('link');
      link.rel = rel;
      link.href = href;
      if (sizes) link.setAttribute('sizes', sizes);
      if (href.startsWith('data:image/png')) link.type = 'image/png';
      link.setAttribute(MANAGED_ATTR, '1');
      head.appendChild(link);
    };
    if (!set) {
      // No custom favicon: restore the shipped defaults.
      add('icon', '/favicon.svg');
      add('apple-touch-icon', '/icons/apple-touch-icon.png');
      return;
    }
    // Hide the static defaults while custom ones are managed here:
    // browsers use the LAST matching link, and ours are appended last.
    // Hrefs are the cached /branding/favicon route URLs (the stored
    // data-URIs are ~384 KB and must not be inlined anywhere).
    if (set['32']) add('icon', faviconRouteUrl(value, 32), '32x32');
    if (set['16']) add('icon', faviconRouteUrl(value, 16), '16x16');
    if (set['192']) add('icon', faviconRouteUrl(value, 192), '192x192');
    if (set['512']) add('icon', faviconRouteUrl(value, 512), '512x512');
    if (set['180'] || set['192']) add('apple-touch-icon', faviconRouteUrl(value, 180), '180x180');
  } catch {}
}

// Turn an uploaded image File into the stored favicon JSON: the image
// is center-cropped to a square, then rendered onto canvases at every
// size browsers/PWAs ask for, and encoded as PNG data-URIs.
export function processFaviconImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        const out: Record<string, string> = {};
        for (const size of FAVICON_SIZES) {
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          out[String(size)] = canvas.toDataURL('image/png');
        }
        URL.revokeObjectURL(url);
        if (!out['512']) { reject(new Error('Could not process the image.')); return; }
        resolve(JSON.stringify(out));
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read the image.')); };
    img.src = url;
  });
}
