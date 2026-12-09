# Sage Arcade · deploy to Cloudflare Pages

No build step is needed. This folder is the site.

## Option A: drag and drop
1. Cloudflare dashboard → Workers & Pages → Create → Pages → Upload assets.
2. Name it (for example `sage-arcade`) and drop this whole folder in. Leave out `src/` if you like; it is only the generator.
3. Deploy. The site is live at `https://<name>.pages.dev`.

## Option B: Wrangler
```
npx wrangler pages deploy . --project-name sage-arcade
```

## Editing games
1. Edit `games.json` (title, url, thumb, cat, featured, score).
2. Run `python3 src/build.py` to regenerate `index.html` (it inlines the data, JSON-LD and the no-script list).
3. Redeploy.

Categories: shooter, royale, roguelite, survival, defense, story, archive. The first six games with `"featured": true` fill the pinned cabinet.

## Notes
- Play opens each game inside the page (iframe) on `*.pages.dev`, `*.workers.dev` or your own domain, with Exit, Full screen and New tab buttons. Add `?noframe` to the URL to force plain new-tab links instead.
- While a game's iframe has focus, the browser may send the controller and keyboard to the game, not the arcade. Exit is always on screen; on a pad, B or View + Menu exits when the arcade still has focus.
- If a game sends `X-Frame-Options: DENY` or a strict `frame-ancestors` CSP, it will show blank in the frame. Use New tab for that one, or allow your arcade domain in that game's headers.
- Once you pick a custom domain, add `<link rel="canonical" href="https://your-domain/">` and absolute `og:image` / `twitter:image` URLs in `src/template.html`, then rebuild. Social previews need absolute image URLs.
- Fonts load from Google Fonts. Everything else is local in `assets/`.

## v2 notes
- Covers live in `assets/covers/` (1040x650 webp). A game with `"thumb": null` gets a poster tile; set `"poster": {"a","b","c","ink","font"}` to color it.
- `"models": {"code","assets"}` drives the "built with" line. Edit it in games.json.
- Nu Light Labs is self-hosted at `games/nu-light-labs/index.html` (16 MB, under the Pages 25 MB per-file limit). A relative `url` always plays in the in-page player.
