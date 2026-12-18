# How the Hitclub Stole Christmas — site

A static one-page site for the Hitclub Records Christmas compilation (out December 18, 2026).
There's no build step: `index.html`, `styles.css`, `script.js` and `comments.js` are the whole site.
The comments are stored by a separate small API in `comments-api/` (see [Comments](#comments)).

## Run it locally

```
python -m http.server 8080
```

Then open http://localhost:8080.

## Still to fill in

| What | Where |
| --- | --- |
| Audio previews | put files in `audio/` and set each track's `src` in `TRACKS` at the top of `script.js`, e.g. `'audio/01-healer.mp3'` |
| BUY / STREAM links | `index.html`, the two `href="#"` links in the player. The buttons are hidden until then: once the links are in, delete `hidden` from `<div class="buy" id="buy" hidden>` |

The footer's contact link goes to HQ@hitclubrecords.com (a Proton mailbox).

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

Each track's `src` in `TRACKS` is its 15-second preview in `audio/` (MP3, 160 kb/s, levelled to -14 LUFS
with a 1.5 s fade-out; picked by ear from the masters on 2026-12-17). hitclubrecords.com's player plays the
same files from here, so keep their names. Tracks without a `src` show "NO PREVIEW YET — OUT 12.18" when played.
Track titles and artist names appear exactly as written in `TRACKS` (no forced capitals), so copy them carefully.
The rest of the design (headings, menu, buttons) is in capitals on purpose.
At midnight EST on December 18 (`RELEASE` in `script.js`) the page switches itself to its "out now" version,
the same moment for every visitor, with no deploy: the countdown hides, the release line says "OUT NOW",
PRESALE becomes LISTEN NOW, the BUY (CD) and STREAM buttons appear in the player, and the sign-up line
drops "the moment the comp is out". The after-release wording is in `index.html` (`data-after="…"` holds
an element's text after release; `data-after-only` elements stay hidden until then).
Add `?outnow` to the address to see the after-release page early.

## Newsletter sign-up

The "GET ON THE NICE LIST" box adds people to the Contacts in the hitclubrecords EmailOctopus account (free plan).
EmailOctopus's own form loads hidden at the bottom of that section (the `<script>` in `#eo-engine`, from Grow → Add to your website),
because it brings the reCAPTCHA spam check. `script.js` copies the address into it, submits it,
and shows EmailOctopus's answer in the site's style.
If you rebuild the form in EmailOctopus, paste the new `<script>` into `#eo-engine` in place of the old one.

To email everyone on release day, make a campaign under Campaigns and schedule it for December 18.

## Comments

The comments at the bottom of the page work like 4chan: everyone posts as "Anonymous",
top-level posts start threads, and replies go one level deep. Lines starting with `>` show as
greentext, and `>>12` links to post No.12.

GitHub Pages can't store anything, so the comments live in a small API in `comments-api/`:
a Cloudflare Worker with a D1 (SQLite) database, both on Cloudflare's free plan. `comments.js`
reads its address from `data-api` on `<section id="comments">` in `index.html`.

The same API also runs the guestbook on hitclubrecords.com (the `Hitclub Records` folder next
to this one). Posts are kept apart by board: `album` for these comments (everyone Anonymous),
`guestbook` for the label site (people sign with a name, no replies), and one `artist-SLUG`
board per artist page on the label site (works like the guestbook; the slugs are in
`ARTIST_SLUGS`, so a new artist needs a line there and a deploy). The rules for each
board are in `BOARDS` at the top of `comments-api/src/index.js`; `ALLOWED_ORIGINS` in
`comments-api/wrangler.jsonc` lists both sites. One admin key deletes posts on both.

Built-in spam limits: one post per visitor every 15 seconds and 20 an hour, 300 an hour for the
whole site, no links, no repeating the same post, 2000 characters max, a hidden trap field for bots,
and posts only accepted from the site itself. To enforce these the API keeps a scrambled IP for
24 hours, then erases it.

### Deleting posts

Open https://howthehitclubstolechristmas.com/#admin, enter the admin key and press UNLOCK.
Every post gets a `[DELETE]` button (deleting a thread deletes its replies too). The browser
remembers the key until you press `[LOCK]`.

### Closing comments

Set `"READ_ONLY": "true"` in `comments-api/wrangler.jsonc` and run `npm run deploy` in
`comments-api/`. Old posts stay up; nobody can post. This closes the hitclubrecords.com guestbook too.

### Turning on a bot check (if spam gets through)

In the Cloudflare dashboard, go to Turnstile, add a widget for `howthehitclubstolechristmas.com`
and pick "Invisible". Put its site key in `TURNSTILE_SITE_KEY` in `wrangler.jsonc`, then run
`npx wrangler secret put TURNSTILE_SECRET` and paste its secret key, then `npm run deploy`.
The page picks it up by itself.

### Setting it up the first time

You need Node.js and a free Cloudflare account. In a terminal, in `comments-api/`:

1. `npm install`
2. `npx wrangler login`, then allow access in the browser window that opens.
3. `npx wrangler d1 create hitclub-comments` and copy the `database_id` it prints into `wrangler.jsonc`.
4. `npm run db:remote` to create the tables.
5. `npm run deploy`. It prints the API's address, like `https://hitclub-comments.<name>.workers.dev`.
6. `npx wrangler secret put ADMIN_KEY` and type a long passphrase. It's never stored in this repo.
7. Put the address from step 5 in `data-api` in `index.html` and push to `main`.

### Running it on your computer

In `comments-api/`: copy `.dev.vars.example` to `.dev.vars` and choose a local admin key, then run
`npm run db:local` once and `npm run dev`. The API runs at http://localhost:8787. With the site
running at http://localhost:8080 the page uses the local API automatically.

## Files

- `assets/cover.webp`: full-size cover. `cover.jpg` is for link previews.
- `assets/cover-snow-720.mp4`: the cover with falling snow (8-second loop), shown on the page.
  `cover-720.webp` is its still image, shown until it plays and to visitors who turn off animations.
- `assets/favicon.png` and `apple-touch-icon.png` are cropped from the cover's gold star.
