# Вхід через Google: одноразове налаштування

🇬🇧 [English version](GOOGLE-SETUP.md)

Після цього на всіх пристроях досить натиснути «Увійти через Google». Паролі, коди й ключі вводити не треба.
Секрет клієнта Google **не потрібен**: сервер перевіряє підпис токена відкритими ключами Google.

## 1. Створити ідентифікатор клієнта (Client ID)

1. Відкрийте <https://console.cloud.google.com/> і виберіть проєкт. Підійде той самий, що стоїть за вашим акаунтом Firebase, або створіть новий.
2. **APIs & Services → OAuth consent screen** (або «Google Auth Platform → Branding»).
   - Тип: **External**, назва застосунку: `Mnemos Note`, ваша пошта як контактна.
   - Статус «Testing» достатньо. У розділі **Test users** додайте **свою пошту Google**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
   - Application type: **Web application**, назва: `Mnemos Note web`.
   - **Authorized JavaScript origins** (додайте обидва):
     - `https://mynote.mvoron.workers.dev`
     - `http://localhost:5173` (для розробки, за бажанням)
   - Redirect URIs залиште порожніми.
4. Скопіюйте **Client ID**. Він схожий на `1234567890-abc...apps.googleusercontent.com` і не є секретом.

## 2. Підказати серверу

У папці `worker` (замініть значення на свої):

```bash
npx wrangler secret put ALLOWED_EMAILS
```

На запит введіть вашу пошту (кілька пошт через кому). Лише вони зможуть увійти.

Client ID впишіть у `worker/wrangler.jsonc`:

```jsonc
"vars": { "GOOGLE_CLIENT_ID": "1234567890-abc.apps.googleusercontent.com" }
```

Потім із кореня проєкту:

```bash
npm run deploy:sync
```

## 3. Перевірка

Відкрийте свою веб-версію (наприклад, <https://mynote.mvoron.workers.dev/>), меню профілю → «Увійти через Google».
У Windows-застосунку: «Увійти через браузер», підтвердьте вхід у відкритій сторінці.

## Як це захищено

- Сервер приймає токен лише з вашим `aud` (Client ID), чинним підписом Google, підтвердженою поштою зі списку `ALLOWED_EMAILS`.
- Пристрій отримує власний ключ, який можна відключити в списку пристроїв.
- Вхід Windows-застосунку: застосунок отримує одноразовий запит, ви підтверджуєте його через Google, ключ видається один раз; запит живе 10 хвилин.
