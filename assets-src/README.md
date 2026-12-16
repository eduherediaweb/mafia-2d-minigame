# assets-src/ — source art masters

Originals for shipped art. This directory is **not** part of the game payload and is never
referenced by `src/`. Only the normalized copies under `docs/assets/` are fetched at runtime.

`tools/build-pages.ps1` copies `src/`, `index.html`, `styles.css`, `favicon.ico` and
`.nojekyll` into `docs/`; nothing here is copied. Verified 2026-12-12.

```
assets-src/
  noir/         PNG masters for world materials and sprites
  portraits/    1254x1254 PNG masters, transparent background, country names
    american.png
    russian.png
    japanese.png
    chinese.png
    italian.png
    mexican.png
    nigerian.png
  prompts/      the exact generation specs, per asset family
    noir.md
    portraits.md
    crests.md
  README.md     this file
```

## City and character sheets

The [generation prompts](prompts/noir.md) describe the art direction. The twelve
PNG masters here correspond to WebP files in `docs/assets/noir/`. All coordinates
in `src/render/` refer to the **WebP** sizes. Keep the full sheet framing when
exporting so the feet, window bays and trim line up. The renderer adds cast shadows,
lights and labels, and recolors the olive fabric for the selected team.

| Sheet | PNG | WebP | Alpha |
|---|---:|---:|---|
| `bosses-1` | 1448 × 1086 | 720 × 540 | yes |
| `bosses-2` | 1448 × 1086 | 720 × 540 | yes |
| `crew-1` | 1448 × 1086 | 720 × 540 | yes |
| `crew-2` | 1448 × 1086 | 720 × 540 | yes |
| `extras` | 1448 × 1086 | 720 × 540 | yes |
| `materials` | 1254 × 1254 | 1056 × 1056 | no |
| `frontages` | 1536 × 1024 | 1536 × 1024 | no |
| `street` | 1254 × 1254 | 768 × 768 | yes |
| `waterfront` | 1254 × 1254 | 1254 × 1254 | no |
| `transport` | 1254 × 1254 | 1254 × 1254 | yes |
| `trim` | 1536 × 1024 | 1536 × 1024 | yes |
| `landmarks` | 1254 × 1254 | 640 × 640 | no |

For an art update, encode only the changed master with `cwebp` using
`-m 6 -q 91 -alpha_q 100`. Add `-resize WIDTH HEIGHT` when the export size differs.
The WebP sheets ship as static assets. Building or playing the game requires
no encoder. After changing a sheet, run the browser render tests and check
the city with the seed in `tests/SMOKE.md` on both pages.

## Why the portrait masters are committed

Image generation is not deterministic. A regenerated "Bratva Boss" will not be the same
character — different face, different fur, different proportions. The committed master is
therefore the **only** copy of that character, and every future export (larger banner, store
art, a crest matching the portrait) has to come from it. Losing it means the set can never be
extended consistently.

Sizes are small enough to keep in git: 7 masters ≈ 8.7 MB, the full 8-org set ≈ 10 MB. Git's
limits are 100 MB per file and ~1 GB per repo; this is nowhere near.

If the set ever grows past ~30 MB (rank variants, alternates), re-export the masters to 512×512
before committing new ones and keep the 1254² originals outside the repo. 512 is still 1.6×
the largest on-screen use, so it loses nothing that ships.

## Portrait measurements (2026-12-14)

| File | Bytes | Dimensions | Format |
|---|---:|---|---|
| `portraits/american.png` | 1,174,209 | 1254 × 1254 | PNG, RGBA |
| `portraits/russian.png` | 1,459,451 | 1254 × 1254 | PNG, RGBA |
| `portraits/japanese.png` | 1,114,105 | 1254 × 1254 | PNG, RGBA |
| `portraits/chinese.png` | 988,316 | 1254 × 1254 | PNG, RGBA |
| `portraits/italian.png` | 1,202,460 | 1254 × 1254 | PNG, RGBA |
| `portraits/mexican.png` | 1,434,515 | 1254 × 1254 | PNG, RGBA |
| `portraits/nigerian.png` | 1,288,529 | 1254 × 1254 | PNG, RGBA |

All seven: square, genuinely transparent background (alpha 0 at the top corners), opaque
content starting at 3.2–8.8 % of canvas height (original four 5.2–7.2 %), shoulders bleeding
off the left, right and bottom edges. Silhouette scale is consistent within ~15 %; the spread
is headwear width.

**The batch is already normalized — no trim, crop, re-centre or head-height rescale is
required.** Do not "fix" the framing of future masters either; match it.

Masters use **country names** (the pending Mocro Maffia master is `moroccan.png`). Keep the
org id → country filename mapping in `src/ui/factionArt.js` (`PORTRAIT_FILES`) in sync.

## Portrait export pipeline

1. Drop the master in `assets-src/portraits/<country>.png` (`american.png`, `russian.png`,
   `japanese.png`, `chinese.png`, `italian.png`, `mexican.png`, `nigerian.png`,
   `moroccan.png`).
2. Run `tools/normalize-portraits.ps1` (uses built-in `System.Drawing`; no installs, no npm).
   It downscales to **320 × 320** PNG with alpha into `docs/assets/portraits/`.
3. Add the org id → country filename entry to `PORTRAIT_FILES` in `src/ui/factionArt.js`.
   Orgs absent from that map fall back to the inline SVG bust, with no 404.
4. Rebuild the Pages artifact: `tools/build-pages.ps1`, then smoke `http://localhost:8123/docs/`.

320 is the export size because the largest use is a 160 px banner tile at 2× device pixel
ratio. Output cost: 86–129 KB per file, ~830 KB for all eight.

## Do not

- Do not reference `assets-src/` from `src/` — the runtime only reads `docs/assets/`.
- Do not hand-edit `docs/assets/portraits/`; regenerate from the master plus the script.
- Do not commit intermediate exports, contact sheets or generated variants.

## Provenance

Prompts, style contract and per-org notes live in `prompts/`. The table in
`prompts/portraits.md` records which orgs are generated and which are still procedural, so the
next session can continue without guessing.
