# Shorts kit

Vertical video-essay shorts (TikTok, Reels, Shorts) made from a plain-text script. Claude Code writes the script and builds the video with the `/make-short` skill (11.8); you can edit everything yourself.

## Commands

```bash
pnpm --filter @trailerforge/shorts short check examples/kusu.short     # errors, warnings and the beat sheet
pnpm --filter @trailerforge/shorts short kinds                         # every tag and its settings
pnpm --filter @trailerforge/shorts render Short out/kusu.mp4 --script examples/kusu.short
pnpm --filter @trailerforge/shorts render Short out/f.png --script examples/kusu.short --still 330   # one frame
pnpm --filter @trailerforge/shorts studio                              # preview in the browser
```

Rendering uses `TFORGE_CHROMIUM` (Chrome's path) when set, else the Playwright Chromium.

## The script (`*.short`)

One spoken line per line; the captions are the lines word for word. Tags in `[...]` land on the word after them.

```
# comment
@title Kusu Island
@voiceover vo/kusu.wav                 your take (times everything once it's recorded)
@music title-theme.mp3
@source cards = ../Majulah3D/Assets/Art/Sprites/Cards   images from a folder: cards/badang.png
@shot skyline = footage TF-5PD62 start=0.3              a name for a tag you reuse: [skyline]

[skyline | Singapore has / a turtle island] Singapore has an island that used to be a *turtle*.
one [cutout cards/malay.png tilt=-6] Malay, one Chinese.
^[map singapore to=kusu] It turned itself into an island.
[end for=4]
```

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
```

- With the model, every word is timed (the script is the text, Whisper only says when): ums, ad-libs and misheard names don't matter, and a line said twice uses the last take. Lines it could hardly hear are marked "listen again".
- Without the model (or with `--pauses`), the pauses between lines are used: read a line, pause, read the next. `VO_MIN_PAUSE` (default 0.3 s) and `VO_NOISE` (-35dB) tune it.
- Pauses longer than `@gap` are cut down to it, so dead air and fluffed takes disappear; shorter ones play as recorded.
- The result is saved as `my.short.timing.json` and used by `check`, `timeline` and `render` while the recording is unchanged. Re-record, run `short time` again.
- Nothing leaves your computer: the model runs locally (the one-time download goes through TrailerForge's logged downloader).
