# Власний сервер на Cloudflare (безкоштовний тариф)

У вашому акаунті Cloudflare працюватимуть дві речі:

1. **Сервер синхронізації**: Worker із базою D1. Зберігає нотатки кожного профілю й обробляє вхід через Google.
2. **Веб-застосунок**: статичний PWA, який віддає інший Worker. Встановіть його на телефон або відкрийте в будь-якому браузері.

Для особистого чи невеликого командного використання все вміщається в безкоштовний тариф (див. [Обмеження](#обмеження)).

## Що потрібно

- Безкоштовний [акаунт Cloudflare](https://dash.cloudflare.com/sign-up)
- Node.js 20 або новіший і git
- Акаунт Google (для ідентифікатора входу; платити не треба)

## 1. Отримати код

```bash
git clone https://github.com/EvilTwinHL/mnemos-note.git
cd mnemos-note
npm install
npx wrangler login        # відкриє браузер для дозволу
```

## 2. Створити базу даних

```bash
npx wrangler d1 create mynote
```

Скопіюйте виведений `database_id`. Створіть конфіг сервера з прикладу:

```bash
cp worker/wrangler.example.jsonc worker/wrangler.jsonc     # Windows: copy worker\wrangler.example.jsonc worker\wrangler.jsonc
```

Відкрийте `worker/wrangler.jsonc` і вставте id у `database_id`. Створіть таблиці:

```bash
npx wrangler d1 execute mynote --remote --file=worker/schema.sql
```

## 3. Спочатку розгорніть веб-застосунок (щоб дізнатись його адресу)

```bash
npm run deploy:web
```

Wrangler виведе адресу, наприклад `https://mynote.<ваш-субдомен>.workers.dev`. Збережіть її.

## 4. Створити ідентифікатор входу Google

1. Відкрийте <https://console.cloud.google.com/> і створіть (або виберіть) проєкт.
2. **APIs & Services → OAuth consent screen**: тип *External*, назва `Mnemos Note`, ваша пошта як контактна. Для особистого використання достатньо статусу «Testing»; додайте свою пошту в **Test users**.
3. **Credentials → Create credentials → OAuth client ID → Web application**.
   - **Authorized JavaScript origins**: адреса веб-застосунку з кроку 3 (і `http://localhost:5173`, якщо розробляєте).
   - Redirect URIs залиште порожніми.
4. Скопіюйте **Client ID** (на кшталт `1234…apps.googleusercontent.com`). Він публічний, не секрет; секрет клієнта не потрібен.

Впишіть його в `worker/wrangler.jsonc`:

```jsonc
"vars": { "GOOGLE_CLIENT_ID": "1234567890-abc.apps.googleusercontent.com" }
```

## 5. Вказати адміністратора

```bash
cd worker
npx wrangler secret put ALLOWED_EMAILS     # введіть пошту Google; кілька: a@x.com,b@y.com
cd ..
```

Адміністратори входять, додають інші дозволені адреси й вмикають вільну реєстрацію в **Налаштування → Адміністрування**.

## 6. Розгорнути сервер і вказати застосунку його адресу

```bash
npm run deploy:sync
```

Буде виведено адресу сервера, наприклад `https://mynote-sync.<ваш-субдомен>.workers.dev`.
Скажіть застосунку, де сервер: створіть у корені проєкту файл `.env.production`:

```
VITE_SYNC_URL=https://mynote-sync.<ваш-субдомен>.workers.dev
```

Перезберіть і розгорніть веб-застосунок, щоб він підхопив адресу:

```bash
npm run deploy:web
```

## 7. Перший вхід

Відкрийте адресу веб-застосунку, далі **Налаштування → Профіль → Увійти через Google**. Використайте той самий акаунт, що вказали в `ALLOWED_EMAILS`.
Встановлення PWA: на iPhone «Поділитися» → *На початковий екран*; у Chrome/Edge на комп'ютері значок встановлення в адресному рядку.

## Офіс, команда

- Кілька адміністраторів: перелічіть їх у `ALLOWED_EMAILS`.
- Решту має додати адміністратор (Адміністрування → дозволені адреси) або можна ввімкнути **вільну реєстрацію**, щоб заходив будь-який акаунт Google.
- Профілі ізольовані: користувачі не бачать чужих нотаток.

## Застосунок для Windows (і Linux)

Готові інсталятори публікуються в розділі *Releases* репозиторію. Щоб зібрати власну копію, яка працює з **вашим** сервером і оновлюється з **вашого** хоста:

1. Створіть ключ підпису оновлень: `npx tauri signer generate -w ~/.tauri/mynote.key`, а відкритий ключ вставте в `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
2. У тому ж файлі вкажіть `plugins.updater.endpoints`: `https://<адреса-вашого-веб>/updates/latest.json`.
3. Зберіть із заданим `VITE_SYNC_URL`, як вище: `npm run build:win`.

## Оновлення

```bash
git pull
npm install
npx wrangler d1 execute mynote --remote --file=worker/schema.sql   # безпечно повторювати: створює лише відсутні таблиці
npm run deploy:sync
npm run deploy:web
```

Читайте примітки до випуску: деякі файли з `worker/migrations/` треба один раз застосувати по порядку (`001-profiles`, `002-push`, `003-e2e`, `004-share-files`, `005-ai`, `006-share-edit`), якщо базу створено раніше за них.

## Ліміти місця
`vars` у `worker/wrangler.jsonc` задають ліміти кожного профілю в МБ (`LIMIT_NOTES_MB`, `LIMIT_IMAGES_MB`, `LIMIT_FILES_MB`, `LIMIT_AUDIO_MB`; без рядка чи 0 означає без обмеження) та `DB_LIMIT_MB`: розмір усієї бази, який бачить адміністратор (500 на безкоштовному тарифі D1). Ліміти профілю адміністратор може змінити в застосунку.

## Резервна копія

```bash
npx wrangler d1 export mynote --remote --output backup.sql
```

Зберігайте файл у надійному місці: він містить усі нотатки відкритим текстом, крім нотаток профілів з [наскрізним шифруванням](ENCRYPTION.uk.md).
Push-нагадування вмикаються за бажанням, див. [PUSH.md](PUSH.md).

## Обмеження

Ліміти безкоштовного тарифу Cloudflare (актуальні цифри на сторінці цін): близько 100 000 запитів Worker на добу, 5 ГБ у D1, 100 000 записів у D1 на добу.
Одне відкрите вікно опитує сервер приблизно кожні 8 секунд, тож кільком пристроям і людям вистачає з запасом. Нотатка більша за ~1,8 МБ не синхронізується. Для більшої команди платний тариф Workers (близько $5 на місяць) знімає ці ліміти.

## Якщо щось не працює

- *Кнопка Google каже, що джерело не дозволене*: адреса веб-застосунку має бути точно в **Authorized JavaScript origins** (без косої риски в кінці); зміни інколи діють кілька хвилин.
- *Вхід проходить, але доступ заборонено*: вашої пошти немає в `ALLOWED_EMAILS` і в списку дозволених.
- *Застосунок показує «не синхронізується»*: перевірте, що `VITE_SYNC_URL` було задано до `npm run deploy:web`.
