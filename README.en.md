# 🎧 Sincro

[Español](README.md) · [English](README.en.md) · [MIT License](LICENSE)

A **free, account-less, bot-less** web app to listen to **the same thing at the same time** with your friends (YouTube / YouTube Music) while you chat on Discord — no screen sharing. Think Spotify Jam, but with YouTube.

**How it works:** no audio is streamed. The server only keeps the room *state* (which video, at which second, playing/paused) and every person plays it in their own browser with the official YouTube player. That's why it's free, and everyone uses their own account (with Premium logged in, you normally see no ads). Technical details: [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md) (Spanish).

> **Each group self-hosts its own copy** (on a PC or a VPS). Nobody pays for a central server and nobody depends on anyone.

## Quick start (5 minutes)

1. Install [Node.js](https://nodejs.org) 18+.
2. Download this repo (*Code → Download ZIP*) or `git clone https://github.com/Santiago64/Sincro-Music`.
3. In the project folder:
   ```bash
   npm install
   npm start
   ```
4. Open <http://localhost:3000>, pick a nickname and create a room.
5. **To let friends in** without opening router ports, use a free Cloudflare tunnel (no account):
   ```bash
   winget install Cloudflare.cloudflared      # Windows, once
   ```
   - **Windows, one double-click:** run **`iniciar-todo.bat`**. It starts the server and the tunnel, shows the `https://something.trycloudflare.com` URL and **copies it to your clipboard**. Share it plus the room code.
   - **Manually (any OS):** `cloudflared tunnel --url http://localhost:3000` in another terminal and copy the URL it prints.

   The quick-tunnel URL changes every time you restart it.

## Features

- **Private** (code/link) and **public** (listed) rooms. No sign-up, just a nickname.
- Host controls everything; can promote **admins** ⭐, kick/ban, and optionally let everyone add songs.
- **Shared queue** (paste youtube.com / youtu.be / music.youtube.com links), drag to reorder, play next, **playlists** (first 50 videos), room **history**.
- Optional **search by name** (needs a free YouTube Data API key + access codes so strangers can't burn your quota).
- **Captions/quality** via native YouTube controls (CC · HD button) for yourself; host/admins also get YouTube's keyboard (forward jumps propagate to the room).
- **Fullscreen** with the room chat on the side.
- **Chat** with separate nickname and text colors, **reactions** and **custom emotes** (`:name:`, PNG, 25 per room).
- Customizable **dark theme** with readability protection; **Spanish and English** UI.
- Reconnects automatically (20 s grace keeps your role). Rooms live in memory (no database) and disappear when everyone leaves.

## Configuration

Everything is optional. Copy `.env.example` to `.env`:

| Variable | Purpose |
|---|---|
| `PORT` | Server port (default 3000) |
| `YOUTUBE_API_KEY` | Enables name search (YouTube Data API v3, free quota ≈100 searches/day) |
| `SEARCH_ACCESS_CODES` | `name:code,...` (min. 8 chars). Search only works with a code |
| `SEARCH_PUBLIC=1` | Open search to everyone (quota runs out fast) |
| `SEARCH_DAILY_MAX` | Own daily cap (default 90) |
| `DISCORD_PRESENCE=1` | Enables Discord Rich Presence using the built-in "Sincro" app (see below) |
| `DISCORD_CLIENT_ID` | Optional: use your own Discord application instead |
| `DISCORD_LANG` / `DISCORD_JOIN_PRIVATE=1` | Activity language (`es`/`en`) / show the Join button for private rooms too |
| `LOCAL_OWNER_SEARCH=0` | By default, opening the app from the host PC via `http://localhost:PORT` needs no search code; set 0 to disable |

`.env` and `iniciar.bat` are in `.gitignore`: your secrets never reach the repo. **Never commit your API key.**

## Discord Rich Presence (optional)

Shows on **your Discord profile** that you are on Sincro and what you are listening to (title, thumbnail, elapsed time, room size), with a button to join your room and one to this repo.

The server talks to the **Discord desktop app on the same PC** over its local IPC channel (no login or token). So Discord desktop must be running on the machine hosting the server, and only the person opening Sincro via `http://localhost:PORT` is tracked (guests coming through the tunnel never change your status).

Setup: open Sincro via `http://localhost:3000`, join a room, click **⚙️ Sala** (room settings) and tick **"Show what I listen to on my Discord profile"**. It is saved in `data/settings.json` (git-ignored). Nothing to create: it uses the existing "Sincro" Discord app (override with `DISCORD_CLIENT_ID`; or skip the button with `DISCORD_PRESENCE=1`). Make sure *Settings → Activity Privacy → Share my detected activity* is on. The activity text follows the language selected in the app (ES/EN). Buttons are visible to other people, not to you. Discord rate-limits updates (~1 per 15 s).

See [Terms](docs/TERMINOS.md) and [Privacy Policy](docs/PRIVACIDAD.md).

## Emotes, GIFs and the emote folder

- Emotes can be **PNG** (auto-resized) or **animated GIF** (up to 300 KB and 512 px per side). Use them in chat as `:name:` and as reactions over the video.
- **`packs/` folder:** drop your files there and they load in **every room** with no per-file uploads (no restart needed). `packs/emotes` (PNG/GIF), `packs/sounds` (🔊 soundboard for the whole room), `packs/backgrounds` and `packs/fonts` (picked in **Style**). Your files are not pushed to GitHub. Details and limits in `packs/LEEME.txt`.
- **Mentions:** type `@nick` (or `@todos`/`@all`) in chat: it is highlighted and the mentioned person hears a ping. Typing `@` suggests room names (Tab completes).
- **Room "Link" button:** from `localhost` it copies the public tunnel address (reported by `tunel.ps1`, or set `PUBLIC_URL` in `.env`) instead of `localhost`.
- **Playlists** are read server-side (YouTube API if a key is set, otherwise the public playlist page). Automatic Mixes (`RD...`) and private playlists can't be read.

## Hosting

Needs a Node-capable host with HTTPS (not GitHub Pages). Options: your PC + Cloudflare tunnel (free), a cheap VPS, or Docker (`docker build -t sincro . && docker run -p 3000:3000 --env-file .env sincro`). Free tiers like Render may sleep after ~15 min idle and lose in-memory rooms on restart.

## Tests

```bash
npm test          # WebSocket protocol, real clients (97 checks)
npm run test:ui   # UI with jsdom (136 checks)
```

## Limits

Desktop only (mobile browsers pause YouTube when the screen locks). Some videos block embedding. Without Premium, ads can desync you for a few seconds (it resyncs by itself).

## Legal

Not affiliated with or endorsed by YouTube/Google. Uses the official embedded player and your own API key; hosts are responsible for complying with [YouTube's terms](https://www.youtube.com/t/terms). Software provided "as is" (see [LICENSE](LICENSE)).

## 💬 Feedback, bugs and ideas

Everything happens **right here on GitHub** (free account needed): open an [Issue](../../issues) for a bug or a feature idea, use [Discussions](../../discussions) for questions and chat, or send a Pull Request (see [CONTRIBUTING.md](CONTRIBUTING.md)). The donation pages are only for support, not for bug reports.

## ☕ Support

Free and open source. If it's useful and you'd like to buy me a coffee (totally optional): [Cafecito](https://cafecito.app/firewrathness) · [Ko-fi](https://ko-fi.com/firewrathness). A ⭐ also helps!
