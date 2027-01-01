# Phish Rings

Pick a Phish show, get its setlist back as 3D clay rings, ready to save as a poster or wallpaper.
Based on the 2/26/2003 Worcester poster (`phish_worcester_1.png`).

## Status: phase 4, any show by date

Pick a date and the app draws that show from `/api/show/:date`. The date entry and messages are plain stand-ins until the design phase.

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # layout, links, color scale and the show API
```

`npm run dev` and `npm run preview` get shows from the live site's API, so they need no key.

Every pushed branch is published to `https://djnolan.github.io/phish-rings/<branch>/` (slashes become dashes) by `.github/workflows/pages-preview.yml`. Stopgap from before Netlify:
those copies have no show API, so use the Netlify preview on each pull request instead.

| URL | Shows |
| --- | --- |
| `/` | The 2/26/2003 poster, with the original alongside if you tick the box |
| `/?date=1997-11-22` | Any other show |
| `/?date=1989-12-30` | The message for a show with a missing song length |
| `/?view=spike` | Phase 1's tuning page: one ring and one linked pair against poster crops |

![Original and render](docs/show/compare.jpg)

To refresh the screenshots, start the dev server, then run `NODE_PATH=$(npm root -g) node scripts/shoot-show.cjs`
(full poster) or `scripts/shoot.cjs` and `python3 scripts/compare.py` (spike crops).

## How a show becomes a poster (`src/show/`)

| Piece | File | Notes |
| --- | --- | --- |
| Show object | `types.ts` | The normalized show the renderer receives. `seconds` is `null` when Phish.in has no length. |
| Loading | `loadShow.ts`, `useShow.ts` | Fetches the show for the date in the URL. A date without a show and an outage get different messages. |
| Missing lengths | `Poster.tsx` | If any song has no length, the page says so and draws no rings. Lengths are never estimated. |
| Smallest ring | `../look/constants.ts` | Songs under 2:30 get the 2:30 ring. Any smaller, and a ring in the middle of a segue chain can't fit both neighbors. |
| Layout | `layout.ts` | One column per set, encore in the right column above the title. `->` links rings, `>` leaves them nearly touching, a full stop leaves a gap. A very long set, such as a Halloween album, is split into two close columns, the second starting a bit lower. The sheet grows, keeping its shape, when a show needs more room. |
| Colors | `colors.ts` | Debut-year ramp sampled from the poster. Stretched to each show's oldest and newest debuts. |

**Data for 2/26/2003.** Lengths are Phish.in's track durations, rounded to the second. Debut years are each song's first
performance in Phish.in, ignoring soundchecks (Guyute's 1993 entry is one). Segues and covers follow the spec's Phish.net check.
Phish.in marks Clone, Drifting and Final Flight as originals, so covers come from Phish.net.

## Shows by date: `/api/show/:date`

A Netlify function that returns the show object in `src/show/types.ts` for any date.
It needs the Phish.net key in the `PHISHNET_API_KEY` environment variable. To run it locally: `npx netlify-cli dev`.

| Piece | File | Notes |
| --- | --- | --- |
| Endpoint | `netlify/functions/show.mts`, `server/showResponse.ts` | Shows are cached for a day (10 minutes for the first two weeks after a show), Phish.net's song list for a day. |
| API calls | `server/sources.ts` | An outage at either API is an error, never a show with missing lengths. |
| Joining | `server/buildShow.ts` | Sets, segues, covers and debut years from Phish.net. A one-off song missing from Phish.net's song list counts as a cover that debuted that night. |
| Lengths | `server/lengths.ts` | Matches setlist to Phish.in tracks by title, in play order. Songs that share a track become one song. |

Songs recorded as one track (usually `HYHU > Bike > HYHU` and the like) become one song with the track's length, and so one ring.
It takes its debut year and shape from the first song. `seconds` is `null` when Phish.in has no audio for a song or its recording is cut.
Errors look like `{ "error": { "code", "message" } }`, with code
`bad_date` (400), `no_show` (404), `source_unavailable` (502) or `not_configured` (500).

**How often lengths are missing** (all Phish shows with a setlist on Phish.net, Jan 1 2027):

| Years | Shows | Every length known |
| --- | --- | --- |
| 1983-89 | 185 | 86 (46%) |
| 1990-92 | 370 | 268 (72%) |
| 1993-99 | 593 | 561 (95%) |
| 2000-09 | 166 | 163 (98%) |
| 2010-26 | 655 | 630 (96%) |
| All | 1969 | 1708 (87%) |

## How the look is built (`src/look/`)

| Piece | File | Notes |
| --- | --- | --- |
| Measurements | `constants.ts` | 139 poster px = 1 world unit. Tube radius 38 px on every ring. |
| Ring curve | `ringGeometry.ts` | Circle or rounded diamond, low-frequency wobble seeded by song title, a slightly lumpy tube. |
| 3D tilt | `ringGeometry.ts` | Rings are tipped out of the paper plane, as on the poster. Unlinked rings get a seeded tilt of about 13 to 39 degrees, to either side of a roughly upright axis. |
| Interlock | `ringGeometry.ts` | Linked rings tilt around the link direction (the y axis for a vertical chain, jittered per song), partners in opposite directions, so each is over at one crossing and under at the other. The ring that passes through takes most of the tilt; the one it hangs from stays nearly flat and adds a small local wave. Works down a chain of any length (alternate `linkSide`). `linkOverlapFor` spaces each pair so the tubes pass without cutting into each other, and small linked diamonds get rounder corners to make room. |
| Clay | `textures.ts`, `Ring.tsx` | Physical material, procedural tileable crease normal map. Each song gets its own patch of it. |
| Dents | `dents.ts`, `ringGeometry.ts` | Seeded displacement that pushes the tube in and out, so edges and shadows change too. `dents` in the tuning sets the amount. |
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
- **Shadows vary with each ring's tilt.** Where the far shadow is narrow (Stash), the near one is wide, and the other way round
  (Roggae). That fits rings about 1.8 units above the paper (`shadowLift`). The far shadow also points further up near the top of
  the sheet, as if from a nearby light (`spread`). Average offsets: near (-0.62, -0.6), far (1.55, 0.8) units.
