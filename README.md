# Звонки / Calls

[Русский](#русский) | [English](#english)

Сайт: https://zvonki.pages.dev/

Репозиторий: https://github.com/GarageInc/calls

---

## Русский

Windows-стол для видеозвонка. Напишите имя и нажмите **Создать звонок**. После создания экран создания пропадает, человек сразу на звонке. Ссылку копируют уже внутри, кнопкой **Скопировать ссылку**. Можно позвонить одному человеку или группе до 6. На звонке есть чат без сохранения. Фон стола тот же, что у кабинета мам: фото Marco Rosanova, Xp Reloaded, лицензия CC BY 3.0.

Отдельный проект: не кабинет мам и не резюме. Кабинет остаётся на https://mamin-kabinet.pages.dev/.

Спецификация: [docs/spec.md](docs/spec.md).

### Как пользоваться

1. Сайт открывает рабочий стол. На компьютере нажмите **Звонок**.
2. Напишите имя и нажмите **Создать звонок**.
3. Скопируйте ссылку и отправьте её.
4. Гость открывает ссылку, пишет имя, проверяет камеру и входит. Целую ссылку можно вставить в поле **Ссылка или код**.
5. На звонке откройте **Чат**, если нужно написать. После **Завершить** сообщения пропадают.

Имя запоминается в браузере. На компьютере кнопку **Сменить камеру** не показывают. На телефоне её оставляют.

### Запуск

```bash
cd /private/var/www/rinat/calls
bun install
bun run dev
```

Локально: http://localhost:5175/

Тесты: `bun run test`. Камеру, PeerJS и сеть в тестах мокают.

### Сервер

Ключи Cloudflare TURN держите на сервере: `TURN_KEY_ID` и `TURN_KEY_API_TOKEN`. Образец в `.env.example`. В сборку клиента их не кладите. Браузер берёт ICE с `/api/ice`. STUN и публичный TURN PeerJS остаются всегда. Cloudflare TURN добавляется, если сервер выдал короткий ключ.

Заход на сайт уходит в бот `@mamin_kabinet_bot`. На сервере для этого нужны `NOTIFY_SECRET` и `NOTIFY_URL`. Код комнаты в карточку захода не кладут. Токен и секреты в git не кладут.

Публикация на Cloudflare Pages: `bun run build`, затем `npx wrangler pages deploy dist --project-name zvonki`.

---

## English

Windows-style desk for a video call. The site UI is in Russian. Type a name and press **Создать звонок**. The create screen then disappears and the call opens at once. Copy the link inside the call with **Скопировать ссылку**. One person or a group of up to 6 can join. The call has a chat that is not saved. The desktop photo is the same as in the moms cabinet: Marco Rosanova, Xp Reloaded, license CC BY 3.0.

This is a separate project from the moms cabinet and from the CV site. The cabinet stays at https://mamin-kabinet.pages.dev/.

Spec: [docs/spec.md](docs/spec.md).

### How to use

1. The site opens the desktop. On a computer, click **Звонок**.
2. Type a name and press **Создать звонок**.
3. Copy the link and send it.
4. A guest opens the link, types a name, checks the camera, and joins. A full invite URL can be pasted into **Ссылка или код**.
5. Open **Чат** on the call if you need to write. After **Завершить**, the messages are gone.

The name is remembered in the browser. On a computer the **Сменить камеру** button is hidden. On a phone it stays.

### Run

```bash
cd /private/var/www/rinat/calls
bun install
bun run dev
```

Local: http://localhost:5175/

Tests: `bun run test`. Camera, PeerJS, and the network are mocked.

### Server

Keep Cloudflare TURN keys on the server: `TURN_KEY_ID` and `TURN_KEY_API_TOKEN`. See `.env.example`. Do not put them in the client build. The browser loads ICE from `/api/ice`. STUN and the public PeerJS TURN stay on. Cloudflare TURN is added when the server issues a short-lived key.

Each visit is sent to `@mamin_kabinet_bot`. The server needs `NOTIFY_SECRET` and `NOTIFY_URL` for that. The room code is not put on the visit card. Do not put tokens or secrets in git.

Publish on Cloudflare Pages: `bun run build`, then `npx wrangler pages deploy dist --project-name zvonki`.
