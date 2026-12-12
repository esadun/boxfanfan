# OnlyBoxFan.com

Exclusive box fan content for one very specific subscriber: Jim.

A static, no-build website:

- **Box fan sound machine**: three speeds of synthesized box fan noise, each a seamless 60-second loop. It plays through a plain `<audio>` element with Media Session metadata, so it **keeps playing when a phone is locked** (iOS Safari and Android Chrome) and shows lock-screen controls. On the lock screen, *next* or *previous* changes the fan speed.
- An animated SVG box fan that spins up and coasts down
- A "Fan Death Safety Timer™" (an optional sleep timer)
- Box fan facts, a Korean Fan Death explainer with a risk "calculator"
- An Emergency Box Fan Locator (geolocation, then Google Maps) plus store links
- A packing list where you can't uncheck the box fan

## Files

| Path | What |
| --- | --- |
| `index.html`, `style.css`, `app.js` | The site |
| `audio/fan-{low,medium,high}.wav` | Fan audio (22 kHz mono, about 2.6 MB each, loaded only when that speed is used) |
| `tools/make_fan_audio.py` | Regenerates the audio (`python3 tools/make_fan_audio.py`, needs numpy) |
| `img/` | Favicon, home-screen icons, social share image |
| `manifest.webmanifest` | Lets the site be added to a home screen like an app |

## Run locally

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy to onlyboxfan.com

Any static host works. With **GitHub Pages**:

1. Repo Settings → Pages → Deploy from branch → pick the branch, `/ (root)`.
2. Add a file named `CNAME` containing `onlyboxfan.com`, or set the custom domain in the Pages settings.
3. At your domain registrar, point the apex domain to GitHub Pages (A records `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) and add a `www` CNAME to `<username>.github.io`.
4. Tick "Enforce HTTPS" once the certificate is issued. (Geolocation for the fan locator needs HTTPS.)

Netlify and Cloudflare Pages also work: drag and drop the folder, then add the custom domain.

## Mobile playback notes

- Playback has to start from a tap; browsers don't allow autoplay with sound.
- iOS doesn't let web pages change volume, so use the phone's volume buttons.
- On iOS, "Add to Home Screen" gives the best app-like experience.
