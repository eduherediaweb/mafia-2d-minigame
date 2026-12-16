// Same asset root for portraits, the game and the Pages/Windows payload.
export function assetUrl(path) {
  const base = typeof document !== 'undefined' && document.querySelector('meta[name="asset-base"]');
  const root = base?.content
    ? new URL(base.content, document.baseURI)
    : new URL('../../docs/assets/', import.meta.url);
  return new URL(path, root).href;
}
