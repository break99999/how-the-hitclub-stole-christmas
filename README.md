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
| Audio previews | put files in `audio/` and set each track's `src` in `TRACKS` at the top of `script.js`, e.g. `'audio/01-healer.mp3'` |
| BUY / STREAM links | `index.html`, the two `href="#"` links in the player (marked `TODO`) |
| Contact e-mail | `index.html`, `mailto:[EMAIL]` in the footer |

## Hosting

GitHub Pages serves the site from the `main` branch of
[break99999/how-the-hitclub-stole-christmas](https://github.com/break99999/how-the-hitclub-stole-christmas)
at https://howthehitclubstolechristmas.com. The `CNAME` file holds the domain, so don't delete it.
Anything pushed to `main` goes live within a minute or two.

DNS is managed at Squarespace Domains:

| Type | Host | Value |
| --- | --- | --- |
| A | @ | 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153 |
| AAAA | @ | 2606:50c0:8000::153, 2606:50c0:8001::153, 2606:50c0:8002::153, 2606:50c0:8003::153 |
| CNAME | www | break99999.github.io |

Tracks without a `src` show "NO PREVIEW YET — OUT 12.18" when played.
Track titles and artist names appear exactly as written in `TRACKS` (no forced capitals), so copy them carefully.
The rest of the design (headings, menu, buttons) is in capitals on purpose.
The countdown under the title switches to "OUT NOW" at midnight on December 18 in each visitor's time zone.

## Files

- `assets/cover.webp`: full-size cover. `cover-720.webp` is shown on the page. `cover.jpg` is for link previews.
- `assets/favicon.png` and `apple-touch-icon.png` are cropped from the cover's gold star.
