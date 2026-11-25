# Google sign-in: one-time setup

🇺🇦 [Українська версія](GOOGLE-SETUP.uk.md)

After this, “Sign in with Google” is all it takes on any device. No client secret is needed: the server checks the token signature with Google's public keys.

## 1. Create a client id
1. Open <https://console.cloud.google.com/> and pick or create a project.
2. **APIs & Services → OAuth consent screen** (or “Google Auth Platform → Branding”): type **External**, app name `Mnemos Note`, your e-mail as contact. “Testing” status is enough; add your e-mail under **Test users**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID**: type **Web application**; under **Authorized JavaScript origins** add your web address (for example `https://mynote.mvoron.workers.dev`) and, for development, `http://localhost:5173`. Leave redirect URIs empty.
4. Copy the **Client ID** (`1234567890-abc…apps.googleusercontent.com`). It is not a secret.

## 2. Tell the server
In the `worker` folder:

```bash
npx wrangler secret put ALLOWED_EMAILS
```

Type your e-mail (several, separated by commas). These are the administrators.

Put the client id into `worker/wrangler.jsonc`:

```jsonc
"vars": { "GOOGLE_CLIENT_ID": "1234567890-abc.apps.googleusercontent.com" }
```

Then, from the project root: `npm run deploy:sync`.

## 3. Check
Open your web app, profile menu → “Sign in with Google”. In the Windows app: “Sign in with the browser” and confirm on the page that opens.

## How it is protected
- The server accepts only a token with your `aud` (client id), a valid Google signature and a verified e-mail from `ALLOWED_EMAILS` or the allowed list.
- A device gets its own key, which you can disconnect in the device list.
- Windows app sign-in: the app gets a one-time request, you confirm it with Google, the key is issued once; the request lives 10 minutes.
