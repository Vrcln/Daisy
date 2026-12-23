# 143 • A daisy for you

A 28-second, 1080 × 1920, 30 fps vertical film of one daisy written entirely in "I love you" in 143 languages.
HTML + Canvas 2D + JavaScript + WebGL 2. No build step, no network needed.

## Run
Open `index.html` in Chrome, Edge, Safari or Firefox (double-click works from `file://`).
The 28-second film plays once and **stays on the finished daisy**; then you can explore it:
- **drag** orbit · **wheel / pinch** zoom · **right-drag, Shift-drag or two fingers** move · **double-tap / double-click** (or N) fly to the gold name, again to return · arrows orbit, +/- zoom, 0 resets
- **Space / Enter / R** replay the film. During the film, tap / Space / Enter pauses and resumes.
- **Music**: the score plays with the film and an ambient loop of it carries on while you explore. Browsers only allow sound after a first tap, key press or scroll, so the first gesture starts it; the "sound" pill (top right, or **M**) mutes.
`?t=23` freezes the film on a given second, `?explore` starts straight in explore mode. `prefers-reduced-motion` opens in explore mode on the finished daisy with no automatic motion.
Without WebGL 2 a Canvas-2D still cover (same typography, with the gold name) is shown.

## Files
- `index.html`, `main.js`, `overlay.js` (title, bloom, still cover), `atlas.js` (4096×2304 atlas, 8×18 cells, stroke sampling), `scene.js` (daisy, camera, focal tracking), `gl.js` (WebGL 2), `phrases.js` (the 143 pairs, in supplied order)
- `fonts/` bundled Noto Sans per script + Instrument Serif (OFL licensed, via Fontsource)
- `audio/daisy-143.wav` original 28 s score; `audio/daisy-143-ambient.wav` seamless background loop (regenerate: `node tools/make-score.js` and `node tools/make-score.js --ambient`)
- `tools/` check-phrases.js, verify.py and explore.py (in-browser checks), render-reel.py (exports the 30 fps MP4 with the score), build-fonts.py, make-score.js

## Make the Reel MP4
`python3 tools/render-reel.py daisy-143-reel.mp4` (needs playwright + ffmpeg; software GL is slow, a GPU is much faster).

## Verify
`node tools/check-phrases.js path/to/brief.txt` and `python3 tools/verify.py`

The gold name **Pragati** sits at the heart of the bloom (atlas cell 143); the close-up glides in from petal 21 and lands on it at ~23 s. To change the name edit `NAME` at the top of `atlas.js`.
