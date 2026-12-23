# Phish Rings

Pick a Phish show, get its setlist back as 3D clay rings, ready to save as a poster or wallpaper.
Based on the 2/26/2003 Worcester poster (`phish_worcester_1.png`).

## Status: phase 2, one full show

The whole 2/26/2003 Worcester show, drawn from a local file (`src/show/2003-02-26.json`).

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # layout, links and color scale
```

Every pushed branch is published to `https://djnolan.github.io/phish-rings/<branch>/` (slashes become dashes) by `.github/workflows/pages-preview.yml`. Stopgap until Netlify.

| URL | Shows |
| --- | --- |
| `/` | The poster, with a switch for the color scale and the original poster alongside |
| `/?scale=show` | Colors stretched to this show's debut years |
| `/?lengths=missing` | The message for a show with a missing song length |
| `/?view=spike` | Phase 1's tuning page: one ring and one linked pair against poster crops |

![Original, this show's years, 1983 to today](docs/show/compare.jpg)

To refresh the screenshots, start the dev server, then run `NODE_PATH=$(npm root -g) node scripts/shoot-show.cjs`
(full poster) or `scripts/shoot.cjs` and `python3 scripts/compare.py` (spike crops).

## How a show becomes a poster (`src/show/`)

| Piece | File | Notes |
| --- | --- | --- |
| Show object | `types.ts` | The normalized show the renderer receives. `seconds` is `null` when Phish.in has no length. |
| Missing lengths | `Poster.tsx` | If any song has no length, the page says so and draws no rings. Lengths are never estimated and have no minimum. |
| Layout | `layout.ts` | One column per set, encore in the right column above the title. `->` links rings, `>` leaves them nearly touching, a full stop leaves a gap. The sheet grows, keeping its shape, when a show needs more room. |
| Colors | `colors.ts` | Debut-year ramp sampled from the poster. Fixed (1983 to today) or stretched to the show. |

**Data for 2/26/2003.** Lengths are Phish.in's track durations, rounded to the second. Debut years are each song's first
performance in Phish.in, ignoring soundchecks (Guyute's 1993 entry is one). Segues and covers follow the spec's Phish.net check.
Phish.in marks Clone, Drifting and Final Flight as originals, so the API phase should take covers from Phish.net.

## How the look is built (`src/look/`)

| Piece | File | Notes |
| --- | --- | --- |
| Measurements | `constants.ts` | 139 poster px = 1 world unit. Tube radius 38 px on every ring. |
| Ring curve | `ringGeometry.ts` | Circle or rounded diamond, low-frequency wobble seeded by song title, a slightly lumpy tube. |
| 3D tilt | `ringGeometry.ts` | Rings are tipped out of the paper plane, as on the poster. Unlinked rings get a small seeded tilt around a random in-paper axis. |
| Interlock | `ringGeometry.ts` | Linked rings tilt around the link direction (the y axis for a vertical chain, jittered per song), partners in opposite directions, so each is over at one crossing and under at the other. The ring that passes through takes most of the tilt; the one it hangs from stays nearly flat and adds a small local wave. Works down a chain of any length (alternate `linkSide`). |
| Clay | `textures.ts`, `Ring.tsx` | Physical material, procedural tileable crease normal map. |
| Paper and shadows | `PaperGround.tsx` | Paper grain, violet flecks, vignette. Shadows are projected silhouettes, see below. |
| Values | `tuning.ts` | Every tuned number in one place. |

### Shadows

The poster has **two** shadows per ring, not one: a short darker shadow down-left, and a long pale one up-right.
Instead of shadow maps, each shadow is the rings' silhouette projected onto the paper along its light direction
(a shear), then Gaussian-blurred. That gives direct control over offset, softness and tone, and it costs the same in
preview and export. A regular shadow map from the key light still handles ring-on-ring shading where links cross.

## Findings from measuring the poster

- **Size is by area.** Centerline diameters: YEM (24:06) 728 px, Stash (19:24) 672 px, Moma Dance (14:26) 554 px.
  Those ratios follow the square root of length, not length. Diameter ~ 19.2 px x sqrt(seconds).
- **Rings are tilted in 3D, not stretched.** Diamonds look taller or skewed because they're tipped out of the paper:
  Frankenstein's and Ya Mar's diagonals are equal length but cross at 71 and 63 degrees (a square tilted around a side),
  while Loving Cup and Drifting have perpendicular diagonals with one shortened (tilted around a diagonal).
- **Tube thickness is constant**: ~76 px on every ring.
- **Shadow offsets vary across the sheet**, as if from a nearby light. The spike uses one average direction per shadow.
