# Shorts kit

Vertical video-essay shorts (TikTok, Reels, Shorts) made from a plain-text script. Claude Code writes the script and builds the video with the `/make-short` skill (11.8); you can edit everything yourself.

## Commands

```bash
pnpm --filter @trailerforge/shorts short check my.short            # errors, warnings and the beat sheet
pnpm --filter @trailerforge/shorts short kinds                     # every tag and its settings
pnpm --filter @trailerforge/shorts render my.short [out.mp4]       # the video (--style plain to try another look)
pnpm --filter @trailerforge/shorts render my.short f.png --still 330   # one frame
pnpm --filter @trailerforge/shorts frames my.short                 # a contact sheet: every screen and overlay
pnpm --filter @trailerforge/shorts studio my.short                 # live preview, updates when you save
pnpm --filter @trailerforge/shorts short new /abs/path/my-video    # a new video folder from a template
pnpm --filter @trailerforge/shorts short grab <url> --find "a sentence on the page" --out /abs/path/images/page.png
pnpm --filter @trailerforge/shorts short read my.short             # the lines to read for the voiceover
```

`grab` screenshots the page as a phone shows it, scrolled to the sentence, and prints the `[screenshot … mark=…]` tag with it highlighted. Run commands from anywhere with `pnpm -C <trailerforge folder> --filter @trailerforge/shorts …`; paths are relative to where you run them (the trailerforge and game repos can live anywhere).

**Claude Code**: `/make-short` (`.claude/skills/make-short/SKILL.md`) runs the whole process: brief, sourced facts, script, material, self-checked frames, draft, voice, final. The pilot is `Majulah3D/TrailerShots/Shorts/kusu-turtle/`.

In the Studio, open the **Studio** composition (its `grid` is on): a grid in tenths, the position under the pointer as `x,y` (a click copies it), and **handles on whatever overlay is showing**. Drag them to place things: a cut-out, label, date stamp or zoom point moves; a cut-out's corner resizes it and its top knob tilts it; a circle's white knob sets its radius; an arrow's tip and tail; a box and its corner. Letting go writes the numbers into your `.short` file (only that tag's settings change) and the preview reloads. The writing is done by a small helper the `studio` command starts on this computer only (127.0.0.1).

## Files

Names in tags are looked up next to the script, in `footage/` and `images/` beside it, and in every `@source` folder (`cards/kusu.png` = `kusu.png` in the folder `@source cards = …` names). Extensions are optional. A take code (`TF-5PD62`) or shot spec name finds its newest take (`TF-5PD62_take03.mp4`, or `.mov`, or a `Previews/` copy). A missing file draws as a striped placeholder with its name, so drafts render before every asset exists.

## Styles

`@style scrapbook` (default) or `@style plain` picks the look; `[style plain]` switches from that word on. Every tag works in every style; a style only decides how it looks and moves.

- **scrapbook**: editorial infographic: footage and photos full-bleed under a serif title; pages, stats, screenshots and prints on cream paper with red ribbons; hand-drawn circles, loop arrows and oval asides (`[label]`).
- **plain**: quiet, real material: full-bleed footage and photos with slow moves, pages with a highlighter, a thin red circle, sentence-case captions.

Tweak one video without a new style: `@colour accent=#e4002b paper=#ffffff` (scrapbook names: paper, green, accent, highlight, text, callout; plain: accent, highlight, callout) and `@font title="DM Serif Display" text=Poppins` (bundled: Montserrat, Anton, Poppins, DM Serif Display). `[end title=Majulah logo=logo.png | Play free / on Steam]` makes the end card.

A style is a folder in `src/styles/<name>/` that overrides parts of the base kit (`src/styles/base.tsx`). **New styles from screenshots**: the `/new-style` skill (`.claude/skills/new-style/`) builds one from 2–5 reference pictures, with these tools:

````bash
pnpm --filter @trailerforge/shorts short palette ref1.png ref2.jpg            # colours measured, roles suggested
pnpm --filter @trailerforge/shorts short fontmatch /abs/title-crop.png --text "Mandai"   # installed open fonts ranked
pnpm --filter @trailerforge/shorts short new-style heritage-poster            # a pack from the template, registered
pnpm --filter @trailerforge/shorts short compare /abs/sheet.png ref1.png ref2.jpg --out /abs/compare.png
``` `examples/every-tag.short` uses every tag once: `frames examples/every-tag.short --style <name>` must look right before a style is used.

Rendering uses `TFORGE_CHROMIUM` (Chrome's path) when set, else the Playwright Chromium.

## The script (`*.short`)

One spoken line per line; the captions are the lines word for word. Tags in `[...]` land on the word after them.

````

# comment

@title Kusu Island
@voiceover vo/kusu.wav your take (times everything once it's recorded)
@music title-theme.mp3
@source cards = ../../../Assets/Art/Sprites/Cards images from a folder, relative to the script: cards/badang.png
@shot skyline = footage TF-5PD62 start=0.3 a name for a tag you reuse: [skyline]

[skyline | Singapore has / a turtle island] Singapore has an island that used to be a _turtle_.
one [cutout cards/malay.png tilt=-6] Malay, one Chinese.
^[map singapore to=kusu] It turned itself into an island.
[end for=4]

````

- `| text` on a screen tag: big text at the top (`/` breaks the line).
- `*word*`: emphasised in the captions (also across words: `*square kilometres*`).
- `^` at the start of a line: the music's drop lands there.
- A line with only tags is a silent beat (`for=` seconds, default 1).
- Positions are fractions of the frame: `0.4,0.6` is a point, `0.1,0.2,0.5,0.3` a box (x, y, width, height).
- Screens (`footage`, `image`, `screenshot`, `split`, `montage`, `map`, `stat`, `bars`, `colour`, `end`) replace what's on screen; overlays (`cutout`, `zoom`, `circle`, `arrow`, `box`, `label`, `freeze`) sit on top until the end of their line or `for=`; `sfx` plays a sound. Any tag can take `sfx=whoosh`.

Until the voiceover is recorded, timing is estimated at `@wps` words a second (default 2.8) with `@gap` seconds between lines (0.35).

## Timing from your voiceover

Record the script into the file `@voiceover` names (any format FFmpeg reads), then:

```bash
pnpm --filter @trailerforge/shorts short get-model        # once: Whisper base.en (148 MB, MIT), asks first
pnpm --filter @trailerforge/shorts short time my.short    # times the take, prints a line-by-line report
````

- With the model, every word is timed (the script is the text, Whisper only says when): ums, ad-libs and misheard names don't matter, and a line said twice uses the last take. Lines it could hardly hear are marked "listen again".
- Without the model (or with `--pauses`), the pauses between lines are used: read a line, pause, read the next. `VO_MIN_PAUSE` (default 0.3 s) and `VO_NOISE` (-35dB) tune it.
- Pauses longer than `@gap` are cut down to it, so dead air and fluffed takes disappear; shorter ones play as recorded.
- The result is saved as `my.short.timing.json` and used by `check`, `timeline` and `render` while the recording is unchanged. Re-record, run `short time` again.
- Nothing leaves your computer: the model runs locally (the one-time download goes through TrailerForge's logged downloader).

## Maps

`[map place to=place pins=a,b route=a,b,c fill=a,b | Title]`: starts on `place`, flies to `to`, fills countries or islands, draws a route and drops pins (the view widens to show them all). Places are listed in `src/maps/places.ts` (Singapore and its islands, the river mouth, Redhill, nearby cities, countries); a name not there is an error with suggestions. Add a place there to use it.

Land comes from Natural Earth. For proper island outlines around Singapore (Sentosa, Pulau Ubin, Jurong Island…), run once and commit the result:

```bash
pnpm --filter @trailerforge/shorts build:maps    # OpenStreetMap via the Overpass API → data/maps/detail.json
```

With it, the maps show "© OpenStreetMap contributors" (required by its licence). Islets too small for the data (Kusu, the Sisters') are dots of land at their real size.

For a real 3D flyover, make it in Google Earth Studio, export an MP4 and use it as footage with its credit: `[footage kusu-flyover.mp4 credit="Google Earth"]`.

## Credits

Any tag takes `credit="…"`: a small source line in the top corner while it is on screen, eg. `[image aerial.jpg credit="Photo: Bob Tan, CC BY-SA 4.0"]`.

## Infographics

- `[facts "Also known as: Pulau Tembakul; Area: 0.085 km²; Find it: 5.6 km south of the city" photo=aerial.jpg photo2=turtle.jpg | Kusu Island]`: a profile page; facts come in one by one as they are said (entries are split by `;`, so values may hold commas).
- `[timeline "1923: The temple is built; 2022: A fire and rebuilding"]`: dated events lighting up in turn.
- `[date "1923"]`: a date stamped on the screen (a rubber stamp in scrapbook).
- `[stat 18 unit=stalls | Hawker centre]` counts up; `[bars "Singapore: 735; Kusu: 0.085" unit=km²]` compares.
- `[end title=Majulah logo=logo.png | Play the Prologue free / on Steam]` closes.
- `[footage TT-KUSU-SCORE still=game/screenshot.png]`: until the take is recorded, the still stands in.

## Sound

- **Music**: `@music theme.mp3 drop=14.2 under=-22 up=-10`. `drop` is the second in the file where its drop happens; the music is placed so that lands on your `^` line (a warning appears if that would start the music later than 2 s in). `under` is its level while someone is talking, `up` its level in the gaps and on the drop (dB; defaults -22 and -10). It fades in over 0.5 s and out over 1.5 s. Without `drop` it just starts at the beginning. Tracks are found like pictures: next to the script, in `music/`, `sfx/`, `audio/` or a `@source` folder.
- **Ducking**: the music dips just before each word and comes back after the last one, from the caption timing, so it follows the voice (and the draft timing before you record).
- **Sound effects**: `sfx=whoosh` on any tag, or a line `[sfx whoosh gain=-3]`. Built in (generated here, no download): `whoosh`, `riser`, `impact`, `sub-drop`, `pop`, `ding`, `stamp`, `click`. A file of the same name in `sfx/` replaces it. Each sound starts early enough for its loudest moment to land on the word. A `[date]` stamp thumps on its own (`sfx=none` silences it).
- **Loudness**: every render ends with a gain and a limiter that bring the sound to about -14 LUFS with the true peak under -1.5 dB (printed when it finishes), the level TikTok, Reels and Shorts play at without turning it down. The picture is copied untouched.
