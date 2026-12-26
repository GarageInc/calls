# Calls

Windows-style desk for a video call. The site UI is in Russian. Type a name and press **Создать звонок**. The create screen then disappears and the call opens at once. Copy the link inside the call with **Скопировать ссылку**. One person or a group of up to 6 can join. The call has a chat that is not saved. The desktop photo is the same as in the moms cabinet: Marco Rosanova, Xp Reloaded, license CC BY 3.0.

Site: https://zvonki.pages.dev/

Repository: https://github.com/GarageInc/calls

Russian README: [README.md](README.md)

This is a separate project from the moms cabinet and from the CV site. The cabinet stays at https://mamin-kabinet.pages.dev/.

Spec: [docs/spec.md](docs/spec.md).

## How to use

1. The site opens the desktop. On a computer, click **Звонок**.
2. Type a name and press **Создать звонок**.
3. Copy the link and send it.
4. A guest opens the link, types a name, checks the camera, and joins. A full invite URL can be pasted into **Ссылка или код**.
5. Open **Чат** on the call if you need to write. After **Завершить**, the messages are gone.

The name is remembered in the browser. On a computer the **Сменить камеру** button is hidden. On a phone it stays.

## Run

```bash
cd /private/var/www/rinat/calls
bun install
bun run dev
```

Local: http://localhost:5175/

Tests: `bun run test`. Camera, PeerJS, and the network are mocked.

## Server

Keep Cloudflare TURN keys on the server: `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`. See `.env.example`. Do not put them in the client build. The browser loads ICE from `/api/ice`. STUN and the public PeerJS TURN stay on. Cloudflare TURN is added when the server issues a short-lived key.

Each visit is sent to `@mamin_kabinet_bot`. The server needs `NOTIFY_SECRET` and `NOTIFY_URL` for that. The room code is not put on the visit card. Do not put tokens or secrets in git.

Publish on Cloudflare Pages: `bun run build`, then `npx wrangler pages deploy dist --project-name zvonki`.
