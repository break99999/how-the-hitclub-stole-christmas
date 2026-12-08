# How the Hitclub Stole Christmas — site

A static one-page site for the Hitclub Records Christmas compilation (out December 18, 2026).
There's no build step: `index.html`, `styles.css` and `script.js` are the whole site.

## Run it locally

```
python -m http.server 8080
```

Then open http://localhost:8080.

## Still to fill in

| What | Where |
| --- | --- |
| Track titles | `TRACKS` at the top of `script.js` (`title: ''`) |
| Audio previews | put files in `audio/` and set each track's `src`, e.g. `'audio/01-a-clean-break.mp3'` |
| BUY / STREAM links | `index.html`, the two `href="#"` links in the player (marked `TODO`) |
| Contact e-mail | `index.html`, `mailto:[EMAIL]` in the footer |
| Link-preview image | once there's a domain, make `og:image` in `index.html` an absolute URL |

Tracks without a `src` show "NO PREVIEW YET — OUT 12.18" when played.
The countdown under the title switches to "OUT NOW" at midnight on December 18 in each visitor's time zone.

## Files

- `assets/cover.webp`: full-size cover. `cover-720.webp` is shown on the page. `cover.jpg` is for link previews.
- `assets/favicon.png` and `apple-touch-icon.png` are cropped from the cover's gold star.
