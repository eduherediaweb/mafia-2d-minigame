// Same asset root for portraits, the game and the Pages/Windows payload.
export function assetUrl(path) {
  const base = typeof document !== 'undefined' && document.querySelector('meta[name="asset-base"]');
  const root = base?.content
    ? new URL(base.content, document.baseURI)
    : new URL('../../docs/assets/', import.meta.url);
  return new URL(path, root).href;
}

const sheets = [
  'materials', 'frontages', 'waterfront', 'street', 'trim', 'transport', 'landmarks',
  'bosses-1', 'bosses-2', 'crew-1', 'crew-2', 'extras',
];
const images = new Map();
let loading;

// Decode compressed pixels before the first canvas draw, including when a
// sheet is reused by several offscreen canvases for roofs or crew colours.
async function loadSheet(url) {
  if (typeof createImageBitmap === 'function') {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Missing artwork');
    return createImageBitmap(await response.blob());
  }
  const sprite = new Image();
  sprite.src = url;
  await sprite.decode();
  return sprite;
}

/** Start during setup. Each sheet replaces its canvas fallback as it becomes available. */
export function preloadArt() {
  if (typeof Image === 'undefined') return Promise.resolve(false);
  if (!loading) {
    loading = Promise.all(sheets.map(async name => {
      try {
        images.set(name, await loadSheet(assetUrl(`noir/${name}.webp`)));
        return true;
      } catch {
        // A missing file or unsupported format must never prevent a match.
        return false;
      }
    })).then(results => results.every(Boolean));
  }
  return loading;
}

export function art(name) {
  return images.get(name);
}
