---
name: make-short
description: Make a vertical video-essay short (TikTok, Reels, Shorts) for a game, end to end with the Shorts kit (apps/shorts) - brief, verified facts, script with beat tags, real sources and game footage, self-checked frames, voiceover timing, music, final render. Use when asked to make, script, draft or finish a TikTok, short, reel or marketing video.
---

# Make a short

The Shorts kit (`apps/shorts`, guide in `apps/shorts/README.md`) turns a plain-text script into a 1080×1920 video. You write the script and gather the material; the kit draws, times, mixes and renders it. Work in this order and do not skip the checks: they are how a draft gets to the user without obvious mistakes.

Commands are `pnpm -C <trailerforge> --filter @trailerforge/shorts <command>`, run from anywhere (the video's folder is handiest): paths are taken relative to where you run it, and absolute paths always work. The two repos can live anywhere: never assume one sits next to the other. Find the trailerforge checkout from `TFORGE_REPO` if set, else this skill's own location; find the game repo from `TFORGE_GAME_REPO` if set, else the current working directory if it is one, else ask the user once. Below, `S` means `pnpm -C <trailerforge> --filter @trailerforge/shorts`.

## 0. Where things live

- A video is a folder: `<game repo>/TrailerShots/Shorts/<slug>/` with `<slug>.short`, `credits.md`, `images/`, `sfx/`, `music/`, `vo/`. Make it with `S short new <abs folder>`.
- For Majulah the game repo is the `Majulah3D` checkout (anywhere; see above). Game art: `Assets/Art/Sprites` (Cabinet Member cards in `Cards/`, menu art in `UI/MainMenu/`, `TutorialScreenshots/`); point a `@source game = …` at it rather than copying files.
- Game footage comes from Trailer Mode: shot specs in `TrailerShots/Specs/<name>.json` (format in `TrailerShots/README.md`), recorded by Unity into the takes folder as `<code>_takeNN.mp4|mov`. The kit finds takes by code.

## 1. Brief

Get, asking only for what is missing: the topic and angle (what the viewer learns, why it is surprising), the **audience** (`singapore`, `global`, or `both`; ask if unclear, default `both` for marketing pieces), the game tie-in, length (default 35–50 s), style (`scrapbook` default, `plain` for footage-heavy pieces), call to action (default for Majulah: "Play the Prologue free on Steam"). If the user gave a topic, propose the angle and the hook yourself and move on.

**Audience.** One research pass (facts, sources, pictures, `credits.md`) serves every version; each version is its own script in the same folder sharing `images/`: `<slug>.short` for Singapore, `<slug>-global.short` for global. Write the header comment of each saying which it is.

- **singapore**: local knowledge is assumed (places, the Malay Annals, Singlish asides are welcome), the hook is the surprise _within_ what locals know ("you've walked past it…"), hashtags #Singapore #SGhistory #sgtiktok plus the topic.
- **global**: assume the viewer has never heard of Singapore or the subject. Hook on something they already know (a familiar myth, a world-famous comparison: "Greece had Hercules. Singapore had Badang."), place it in one line with a map that flies in from the region, swap insider terms for plain ones ("a centuries-old royal chronicle", not "the Malay Annals"), lead with the universal hooks (a mystery, a destruction, a record, a national treasure), pitch the game by genre ("a city-builder where Singapore's legends join your cabinet"), keep English simple for non-native viewers. A comparison is framing, never a claim; every fact stays sourced. Hashtags #history #mythology #folklore #didyouknow #citybuilder #indiegame plus the topic. Expect it to run 5–10 s longer: trim the least important line if it passes 55 s.

## 2. Facts (every claim sourced)

- **Game facts only from the game's data**: for Majulah, a Cabinet Member's effect is its `ItemEffect` in `Assets/ScriptableObjects/Shop/CabinetMember/**/<Name>ShopInfo.asset`; buildings and climates have their own ScriptableObjects. Never describe a mechanic you have not read there. Do not say what is in the Prologue or demo unless the user confirms it.
- **Real-world facts from real sources** (Wikipedia, NLB Infopedia, official sites). Read the page; take the number or sentence as it is written. Legends are told as legends ("legend says…").
- Write each fact with its source in `credits.md` as you go. A fact you cannot source is cut, not softened.

## 3. Script

`<slug>.short`: one spoken line per line; captions are the lines word for word. `S short kinds` lists every tag; the README has the syntax. Rules that make it work on TikTok:

- **Hook in the first line** (under 2 s): the surprising claim, not a greeting. Put a `| title` on the first screen.
- **110–150 words** for 40–50 s. One idea per line, 4–14 words, plain spoken English. Read it aloud in your head: if a line has a comma pause, it is probably two lines.
- **A new picture every 2–4 s**: a new screen tag, or an overlay (`zoom`, `circle`, `cutout`, `label`) on the same screen. Never more than ~5 s on one static picture.
- **Footage first**: game footage should hold at least a third of the video, more for gameplay pieces. Real photos and pages prove the real-world facts; infographics (`facts`, `timeline`, `stat`, `bars`, `map`) at most once each.
- **One callout at a time**, where the voice points at something. `*emphasis*` on 1–2 words in the whole video, not per line.
- **Asides** (`[label "…"]`) carry the warm, local humour: one or two per video.
- `^` on the line where the payoff lands (usually the game reveal) so the music's drop hits there.
- End with `[end for=3 title=… | call to action]`.

**Polish (what separates an edit from a slideshow):**

- **No picture sits still for more than ~3 s.** The kit already starts every shot with a small settle and adds jump zooms on words to photos and footage held over 3.5 s; for anything else (paper pages, maps, screenshots), change the screen, add an overlay, or split the line.
- **Frame for the subject.** A `move=in` or zoom must not slice text or a face in half; point `focus=` at the subject (a person, the inscription) and keep `by=` modest (1.2–1.4).
- **Fill the frame.** Wide or small pictures (drawings, documents) look lost as a small print on an empty page: use them full-bleed with a pan (`move=right focus=…`) unless the print look is the point.
- **Titles are punctuation, not wallpaper.** A `| title` on the hook, on a chapter change and on the game reveal; not on every screen (a highlighted page or a labelled map already says what it is).
- **Words never fight words.** Captions must not sit on text-heavy screens' text (the kit keeps screenshots clear; check the frames), and an aside must not land on a title.
- **Vary the beats.** Mix photo, footage, page, map and infographic; never three screens of the same kind in a row.

## 4. Material

- **Pages**: `S short grab <url> --find "exact sentence" --out <abs folder>/images/<name>.png` screenshots the page as a phone shows it and prints the `[screenshot … mark=…]` tag with the sentence highlighted. Use the sentence the voice says.
- **Photos**: Wikimedia Commons, preferring public domain, CC0 and CC BY. CC BY-SA is allowed with a note to the user (share-alike). Download the 1280 px thumbnail (Wikimedia refuses scripted downloads of originals), record author and licence in `credits.md`, and put `credit="Photo: Author, Licence"` on the tag. Never press photos, never stock without a licence, never an AI image presented as real.
- **Maps**: `[map …]` with places from `apps/shorts/src/maps/places.ts` (add any missing place with its real coordinates). Islands need `data/maps/detail.json` (`S build:maps` once).
- **Game footage**: for each shot write a spec in `TrailerShots/Specs/short-<slug>-<shot>.json` using existing Trailer Sets and views (`TrailerShots/Views`, `TrailerSets/`). When a shot needs a camera angle or a city state that does not exist yet, ask the user to save the view or Trailer Set in Trailer Mode (F2) and name it. In the script use `[footage <spec code> still=<a game picture>]`: the still stands in until the take is recorded. Queue recording by writing `TrailerShots/Queue/<spec>.json` with `{ "spec": "<spec>" }` while the user's Unity is open, or tell them to use Tools > Trailer Mode > Record.
- **Music**: a track the user owns or has licensed (for Majulah: the game's own soundtrack). Find the second of its drop and write `@music music/<file> drop=<s>`.

## 5. Check, look, fix (before the user sees anything)

1. `S short check <abs .short>`: no errors; deal with every warning (short screens, cut-short overlays, late music, unknown places).
2. `S frames <abs .short>`: open the contact sheet image and look at every frame. Then render and look at **motion**: `ffmpeg -i <draft.mp4> -vf "fps=1,scale=180:-1,tile=14x4" -frames:v 1 <sheet.png>` (one frame a second) shows holds, empty map flights and repeated framing the midpoint sheet misses. Fix and repeat (up to three rounds) until:
   - all text is readable and inside the safe area (nothing in the right 160 px or bottom 480 px except captions);
   - labels, pins and stickers do not cover each other or the subject;
   - no striped "missing" placeholders unless the user knows that take is still to be recorded;
   - each screen shows what its line says.
3. `S render <abs .short>`: the draft MP4 (draft timing). Send it to the user with two or three things to look at.

## 6. Voice and final

1. `S short read <abs .short>` prints the lines to read. The user records into `vo/<slug>.wav` (a phone in a quiet room is fine; pause half a second between lines).
2. `S short time <abs .short>` times every word (Whisper, once installed with `S short get-model`; otherwise the pauses). Lines marked "listen again" were hard to hear: ask the user to check them.
3. Render again, run `frames` again (timing moves things), and send the final with the loudness line from the render output.

## 7. Deliver

- The MP4 path, `credits.md`, and a post caption: one or two lines in the video's voice, the call to action, 3–5 hashtags (#Singapore plus the topic, #indiegame, the game's name).
- Commit the script, `credits.md`, specs and small images (screenshots, photos at 1280 px). Do not commit renders, takes, voice recordings or music.
- Tell the user plainly what you could not check: you cannot listen, so the mix (voice over music) and the read are theirs to judge.
