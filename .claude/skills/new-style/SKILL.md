---
name: new-style
description: Make a new look (style pack) for the Shorts kit from 2-5 reference screenshots - palette measured from the pixels, open-licence fonts matched by rendering, kit parts restyled, checked against the references on the every-tag script. Use when asked to make a new style, vibe or look for shorts/TikToks from example images.
---

# A new style from screenshots

A style pack (`apps/shorts/src/styles/<name>/`) decides how every tag in a short looks and moves; scripts pick it with `@style <name>`. You make one from the user's reference pictures: measure what can be measured, read the rest by eye, build, then check against the references until it holds up. `apps/shorts/README.md` (Styles) and the `scrapbook` pack (`src/styles/scrapbook/`) are the worked example. `S` = `pnpm --filter @trailerforge/shorts`; it runs inside `apps/shorts`, so pass absolute paths.

## Rules

- Copy the **look, never the content**: no logos, artwork, photos, mascots or text from the references go into the pack or its assets.
- Fonts only under OFL, Apache 2.0 or MIT (installed as `@fontsource/<name>`; `fontmatch` refuses others), or font files the user supplies with their licence.
- The pack must draw every tag: `src/styles/styles.test.ts` fails otherwise, and the every-tag contact sheet has to look right.

## 1. Read the references

Ask for 2–5 pictures (screenshots of posts, infographics, video frames) and a line on what they like about them, if not given. Look at each and write down, in a few words each: background (flat, paper, photo, gradient), how titles sit (ribbon, box, plain, serif over photo), label/value styling, how photos are framed (full-bleed, prints, rounded, cut-outs), callouts and doodles (hand-drawn, geometric, none), dividers and edges (torn paper, lines, none), caption style, the overall density, and the motion it implies (pop, slide, still).

## 2. Measure

- `S short palette <ref1> <ref2> …`: colours with their shares and suggested roles (background, text, accents). Photos inside a reference add shades of one hue; trust your reading of what is the design's colour over raw share.
- Fonts: crop a clean line of each typeface (title, body) with `ffmpeg -i ref.png -vf "crop=w:h:x:y" title.png` (look at the crop), install a handful of likely candidates (`S add @fontsource/<name>@5`; serifs: playfair-display, dm-serif-display, lora, merriweather, abril-fatface; sans: poppins, montserrat, inter, nunito, work-sans; display: anton, bebas-neue, oswald), then `S short fontmatch <abs crop.png> --text "the exact words in it"`. Take the best-ranked that also looks right; remove the candidates you did not pick (`S remove …`) and keep the lock file clean.
- Add each chosen font: import its weights in `src/fonts.ts`, add the family to `FONT_FAMILIES` in `src/styles/names.ts`.

## 3. Build

1. `S short new-style <name>` creates `src/styles/<name>/index.tsx` from the template and registers it.
2. Set the theme tokens (colours from the palette, fonts from the match). The base kit reads `accent`, `highlight`, `callout`, `title`, `text`; add your own token names for parts you write.
3. Override only the parts that must look different. Start with what carries the look (usually the screen title, the caption, `facts`, `stat`, the photo framing, the callouts), reuse the base parts and helpers (`base.tsx`: `useEnter`, `Zoomable`, `ScreenshotCard`, `BarsChart`, `mapArgs`, `MediaFill`) and the scrapbook pieces where they fit. Small custom pieces (a divider, a badge) go in the pack's folder. Keep text inside the safe area (`src/format.ts`).
4. `S typecheck` and `S test` must pass.

## 4. Check against the references (up to three rounds)

1. `S frames <abs path>/apps/shorts/examples/every-tag.short --style <name>` (and `examples/infographics.short`, `examples/maps.short`).
2. `S short compare <abs sheet.png> <ref1> <ref2> --out <scratch>/compare-<name>.png` and look at it: does a frame of the new style sit naturally next to the references? Name what is off (colour weight, type size, too busy or too plain, framing) and fix it.
3. Also check: readable captions on photos and on flat backgrounds, no overlap of labels and pins, nothing under TikTok's buttons (right 160 px, bottom 480 px).

## 5. Hand over

Show the user the comparison image and one rendered sample (`S render` of a short script in the new style), say what you matched and what you interpreted, and take their notes. Commit the pack, the font packages and the lock file once they are happy; put the references' source (not the images) in the pack's header comment.
