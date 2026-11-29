// Збирає статичний двомовний сайт у site/dist (Українська й English) із шаблону й словників нижче.
// Запуск: node site/build.mjs   Перегляд: npx wrangler dev --config site/wrangler.jsonc  (або будь-який статичний сервер)
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(fileURLToPath(import.meta.url))
const out = join(root, 'dist')

// ---- Налаштування, які треба змінювати в одному місці ----
const CFG = {
  name: 'Mnemos Note',
  appUrl: 'https://mnemos-note-app.mvoron.workers.dev', // публічна веб-версія (кнопка «Спробувати»)
  githubUrl: 'https://github.com/EvilTwinHL/mnemos-note', // коли з'явиться репозиторій, вкажіть адресу: з'являться кнопки GitHub
  winUrl: 'https://mnemos-note-app.mvoron.workers.dev/updates/Mnemos-Note-setup.exe', // інсталятор Windows: стала адреса, її оновлює scripts/publish-update.mjs
  siteUrl: '', // адреса сайту для канонічних посилань, коли буде відома
  // true, поки репозиторій на GitHub недоступний стороннім: замість посилань на нього сайт роздає архів коду
  // (вимога AGPL). Коли GitHub знову відкритий, поставте false і опублікуйте сайт ще раз.
  sourceZip: false,
  contactEmail: 'ij.tichy@proton.me', // пошта проєкту для запитів на сторінці приватності
}

const VERSION = JSON.parse(readFileSync(join(root, '..', 'package.json'), 'utf8')).version
const SOURCE_FILE = `mnemos-note-${VERSION}-source.zip`

const T = {
  uk: {
    lang: 'uk',
    title: 'Mnemos Note: нотатки, що працюють усюди й без інтернету',
    desc: 'Швидкі нотатки з Markdown, щоденником і синхронізацією на власному сервері. Windows, iPhone, браузер. Відкритий код.',
    nav: { features: 'Можливості', screens: 'Вигляд', selfhost: 'Власний сервер', platforms: 'Платформи', github: 'GitHub' },
    hero: {
      badge: 'Відкритий код · AGPL-3.0',
      h1: 'Нотатки, що завжди <em>з вами</em>',
      p: 'Швидкий редактор, щоденник і теки. Усе зберігається на вашому пристрої та працює без інтернету, а синхронізація йде через ваш власний безкоштовний сервер.',
      open: 'Відкрити веб-версію',
      gh: 'Код на GitHub',
      zip: 'Завантажити код (.zip)',
      zipGuide: 'Покрокова інструкція є в архіві з кодом: docs/SELF-HOSTING.uk.md.',
      win: 'Завантажити для Windows',
      note: 'Встановлюється на iPhone й Android як застосунок, є версія для Windows.',
    },
    screens: { h2: 'Спокійний інтерфейс, однаковий усюди', p: 'Світла й темна теми, компактний вигляд на комп\'ютері та зручний мобільний.', cap1: 'Комп\'ютер', cap2: 'Телефон' },
    features: {
      h2: 'Усе потрібне, <em>нічого зайвого</em>',
      items: [
        ['Працює без інтернету', 'Кожен пристрій має повну локальну копію. Зміни зливаються автоматично, коли з\'являється мережа.'],
        ['Редактор Markdown', 'Заголовки, чекліст, таблиці, картинки, код і посилання між нотатками. Видно одразу, як у документі.'],
        ['Теки, теги, улюблені', 'Вкладені теки з емодзі та кольорами, теги, закріплені нотатки, миттєвий пошук із фільтрами.'],
        ['Щоденник', 'Сторінка на кожен день, події, повтори, нагадування, державні свята й читання календарів Apple та Google.'],
        ['Профілі та вхід через Google', 'Нотатки, налаштування й фото йдуть за вами на всі пристрої. Дані профілів ізольовані.'],
        ['Модулі', 'Щоденник, дошка, шаблони. Вмикайте тільки те, чим користуєтесь.'],
        ['Приватність', 'Ваш сервер і ваша база. Можна захистити окрему нотатку паролем. Ніякої реклами й стеження.'],
        ['Відкритий код', 'Ліцензія AGPL-3.0. Читайте, змінюйте, розгортайте у себе й допомагайте розвивати.'],
      ],
    },
    selfhost: {
      h2: 'Власний сервер за <em>15 хвилин</em>, безкоштовно',
      p: 'Сервер синхронізації це невеликий Worker із базою на Cloudflare. Для себе, родини чи офісу вистачає безкоштовного тарифу. Покрокова інструкція є в репозиторії.',
      steps: ['Створіть безкоштовний акаунт Cloudflare', 'Клонуйте репозиторій і виконайте кілька команд', 'Увійдіть через Google, і нотатки на всіх пристроях'],
      cta: 'Інструкція',
    },
    platforms: {
      h2: 'Де працює',
      items: [
        ['Windows', 'Застосунок з автооновленням', 'ok'],
        ['iPhone та Android', 'Встановлення з браузера (PWA)', 'ok'],
        ['Браузер', 'Будь-який сучасний браузер', 'ok'],
        ['Linux', 'AppImage, deb, rpm', 'soon'],
      ],
      have: 'Є',
      soon: 'Скоро',
      get: 'Завантажити .exe',
      smart: 'Інсталятор поки без платного сертифіката розробника, тому Windows може показати «Windows захистила ваш ПК». Натисніть «Докладніше», потім «Все одно запустити». Застосунок оновлюватиметься сам.',
    },
    roadmap: { h2: 'Далі', items: ['Застосунок для Linux', 'Google Play (Android)', 'App Store (iPhone)'] },
    foot: { license: 'Ліцензія AGPL-3.0', made: 'Зроблено в Україні', build: 'Сайт у розробці: скріншоти показують інтерфейс українською.' },
  },
  en: {
    lang: 'en',
    title: 'Mnemos Note: notes that work everywhere, even offline',
    desc: 'Fast Markdown notes with a diary and sync through your own server. Windows, iPhone, browser. Open source.',
    nav: { features: 'Features', screens: 'Look', selfhost: 'Self-host', platforms: 'Platforms', github: 'GitHub' },
    hero: {
      badge: 'Open source · AGPL-3.0',
      h1: 'Notes that are always <em>with you</em>',
      p: 'A fast editor, a diary and folders. Everything lives on your device and works offline, while sync runs through your own free server.',
      open: 'Open the web app',
      gh: 'Code on GitHub',
      zip: 'Download source code (.zip)',
      zipGuide: 'A step-by-step guide is in the source archive: docs/SELF-HOSTING.md.',
      win: 'Download for Windows',
      note: 'Installs on iPhone and Android as an app; a Windows version is available.',
    },
    screens: { h2: 'A calm interface, the same everywhere', p: 'Light and dark themes, a compact desktop layout and a comfortable mobile one.', cap1: 'Desktop', cap2: 'Phone' },
    features: {
      h2: 'Everything you need, <em>nothing you don\'t</em>',
      items: [
        ['Works offline', 'Every device keeps a full local copy. Changes merge automatically when the network returns.'],
        ['Markdown editor', 'Headings, checklists, tables, images, code and links between notes. Formatted as you type, like a document.'],
        ['Folders, tags, favorites', 'Nested folders with emoji and colors, tags, pinned notes, instant search with filters.'],
        ['Diary', 'A page for every day, events, repeats, reminders, public holidays and reading Apple and Google calendars.'],
        ['Profiles and Google sign-in', 'Notes, settings and photo follow you to every device. Profile data is isolated.'],
        ['Modules', 'Diary, board, templates. Switch on only what you use.'],
        ['Privacy', 'Your server and your database. Protect a single note with a password. No ads, no tracking.'],
        ['Open source', 'AGPL-3.0 license. Read it, change it, run it yourself and help improve it.'],
      ],
    },
    selfhost: {
      h2: 'Your own server in <em>15 minutes</em>, for free',
      p: 'The sync server is a small Worker with a database on Cloudflare. The free plan is enough for you, your family or an office. A step-by-step guide lives in the repository.',
      steps: ['Create a free Cloudflare account', 'Clone the repository and run a few commands', 'Sign in with Google and your notes appear on every device'],
      cta: 'Read the guide',
    },
    platforms: {
      h2: 'Where it runs',
      items: [
        ['Windows', 'App with automatic updates', 'ok'],
        ['iPhone and Android', 'Install from the browser (PWA)', 'ok'],
        ['Browser', 'Any modern browser', 'ok'],
        ['Linux', 'AppImage, deb, rpm', 'soon'],
      ],
      have: 'Available',
      soon: 'Soon',
      get: 'Download .exe',
      smart: 'The installer does not have a paid developer certificate yet, so Windows may show “Windows protected your PC”. Click “More info”, then “Run anyway”. The app updates itself afterwards.',
    },
    roadmap: { h2: 'Coming next', items: ['Linux app', 'Google Play (Android)', 'App Store (iPhone)'] },
    foot: { license: 'AGPL-3.0 license', made: 'Made in Ukraine', build: 'Work in progress: screenshots show the Ukrainian interface for now.' },
  },
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function page(l) {
  const t = T[l]
  const other = l === 'uk' ? 'en' : 'uk'
  const gh = CFG.sourceZip ? '' : CFG.githubUrl
  const zip = CFG.sourceZip ? `../source/${SOURCE_FILE}` : ''
  // Остання фраза опису посилається на репозиторій: з архівом замінюємо її
  const hostText = zip ? `${t.selfhost.p.slice(0, t.selfhost.p.lastIndexOf('. ', t.selfhost.p.length - 2) + 2)}${t.hero.zipGuide}` : t.selfhost.p
  const sfx = l === 'en' ? '-en' : ''
  const guide = gh ? `${gh}/blob/main/docs/SELF-HOSTING${l === 'uk' ? '.uk' : ''}.md` : ''
  const canon = CFG.siteUrl ? `<link rel="canonical" href="${CFG.siteUrl}/${l}/">` : ''
  return `<!doctype html>
<html lang="${t.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(t.title)}</title>
<meta name="description" content="${esc(t.desc)}">
<meta property="og:title" content="${esc(t.title)}">
<meta property="og:description" content="${esc(t.desc)}">
<meta property="og:image" content="${CFG.siteUrl}/assets/desktop-light.jpg">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="../assets/favicon.svg" type="image/svg+xml">
<link rel="alternate" hreflang="uk" href="${CFG.siteUrl}/uk/">
<link rel="alternate" hreflang="en" href="${CFG.siteUrl}/en/">
${canon}
<link rel="stylesheet" href="../assets/site.css">
</head>
<body>
<header class="nav">
  <a class="brand" href="./"><img src="../assets/favicon.svg" alt="" width="28" height="28"><span>${CFG.name}</span></a>
  <nav>
    <a href="#features">${t.nav.features}</a>
    <a href="#screens">${t.nav.screens}</a>
    <a href="#selfhost">${t.nav.selfhost}</a>
    <a href="#platforms">${t.nav.platforms}</a>
    ${gh ? `<a href="${gh}">${t.nav.github}</a>` : ''}
    <a class="lang" href="../${other}/" hreflang="${other}" aria-label="${other === 'uk' ? 'Українська' : 'English'}">${other.toUpperCase()}</a>
  </nav>
</header>

<main>
<section class="hero">
  <span class="badge">${t.hero.badge}</span>
  <h1>${t.hero.h1}</h1>
  <p class="lead">${t.hero.p}</p>
  <div class="cta">
    <a class="btn primary" href="${CFG.appUrl}">${t.hero.open}</a>
    <a class="btn" href="${CFG.winUrl}">${t.hero.win}</a>
    ${gh ? `<a class="btn" href="${gh}">${t.hero.gh}</a>` : ''}
    ${zip ? `<a class="btn" href="${zip}" download>${t.hero.zip}</a>` : ''}
  </div>
  <p class="small">${t.hero.note}</p>
  <div class="shot hero-shot">
    <img class="only-light" src="../assets/desktop-light${sfx}.jpg" alt="${CFG.name}: desktop, light theme" width="1280" height="810">
    <img class="only-dark" src="../assets/desktop-dark${sfx}.jpg" alt="${CFG.name}: desktop, dark theme" width="1280" height="810">
  </div>
</section>

<section id="screens" class="band">
  <h2>${t.screens.h2}</h2>
  <p class="sub">${t.screens.p}</p>
  <div class="phones">
    <figure><div class="phone"><img src="../assets/phone-folders${sfx}.jpg" alt="" loading="lazy" width="562" height="1218"></div></figure>
    <figure><div class="phone"><img src="../assets/phone-notes${sfx}.jpg" alt="" loading="lazy" width="562" height="1218"></div></figure>
  </div>
  <p class="small center">${t.foot.build}</p>
</section>

<section id="features">
  <h2>${t.features.h2}</h2>
  <div class="grid feat">
    ${t.features.items.map(([h, p]) => `<article class="card"><h3>${esc(h)}</h3><p>${esc(p)}</p></article>`).join('\n    ')}
  </div>
</section>

<section id="selfhost">
  <div class="darkbox">
  <h2>${t.selfhost.h2}</h2>
  <p class="sub">${hostText}</p>
  <ol class="steps">${t.selfhost.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
  ${guide ? `<div class="cta center"><a class="btn primary" href="${guide}">${t.selfhost.cta}</a></div>` : ''}
  </div>
</section>

<section id="platforms">
  <h2>${t.platforms.h2}</h2>
  <div class="grid plat">
    ${t.platforms.items
      .map(([n, d, s]) => `<article class="card"><h3>${esc(n)}</h3><p>${esc(d)}</p><span class="tag ${s === 'soon' ? 'soon' : 'ok'}">${s === 'soon' ? t.platforms.soon : t.platforms.have}</span>${n === 'Windows' ? ` <a class="tag dl" href="${CFG.winUrl}">${t.platforms.get}</a>` : ''}</article>`)
      .join('\n    ')}
  </div>
  <p class="small">${t.platforms.smart}</p>
</section>

<section class="band">
  <h2>${t.roadmap.h2}</h2>
  <ul class="road">${t.roadmap.items.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
</section>
</main>

<footer>
  <span>${CFG.name} · ${t.foot.license}</span>
  <span>${t.foot.made} 🇺🇦</span>
  ${zip ? `<a href="${zip}" download>${t.hero.zip}</a>` : ''}
  <a href="privacy/">${l === 'uk' ? 'Політика приватності' : 'Privacy policy'}</a>
  <a href="../${other}/">${other === 'uk' ? 'Українська' : 'English'}</a>
</footer>
</body>
</html>
`
}

const css = `
@font-face{font-family:'Inter';font-weight:100 900;font-display:swap;src:url(inter-cyrillic.woff2) format('woff2');unicode-range:U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116}
@font-face{font-family:'Inter';font-weight:100 900;font-display:swap;src:url(inter-latin.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+2074,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
:root{--bg:#f4f2ec;--fl:#fff;--fl2:#ecE9e1;--ink:#17181c;--ink2:#5d5f66;--bd:#e0ddd4;--inv:#17181c;--oninv:#fff;--blue:#2f7bf6;--ok:#2e9e5b;--sh:0 10px 40px rgba(20,20,30,.12)}
@media (prefers-color-scheme:dark){:root{--bg:#1c1c1a;--fl:#262624;--fl2:#2e2e2b;--ink:#efede6;--ink2:#a4a29a;--bd:#3a3a36;--inv:#efede6;--oninv:#17181c;--sh:0 10px 40px rgba(0,0,0,.5)}}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Inter,system-ui,-apple-system,'Segoe UI',sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
img{max-width:100%;height:auto;display:block}
.nav{position:sticky;top:12px;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:16px;margin:12px max(12px,calc(50% - 570px)) 0;padding:9px 12px 9px 16px;background:color-mix(in srgb,var(--bg) 62%,transparent);-webkit-backdrop-filter:blur(18px) saturate(1.5);backdrop-filter:blur(18px) saturate(1.5);border:1px solid var(--bd);border-radius:18px;box-shadow:var(--sh)}
.brand{display:flex;align-items:center;gap:10px;font-weight:700;font-size:18px;text-decoration:none}
.nav nav{display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.nav nav a{padding:6px 12px;border-radius:10px;text-decoration:none;color:var(--ink2);font-size:14px}
.nav nav a:hover{background:var(--fl2);color:var(--ink)}
.nav nav a.lang{border:1px solid var(--bd);color:var(--ink);font-weight:600}
main{overflow:hidden}
section{padding:72px max(20px,calc(50% - 560px))}
.band{background:var(--fl);border-block:1px solid var(--bd)}
h1{font-size:clamp(38px,7.2vw,78px);line-height:1.03;letter-spacing:-.035em;font-weight:800;margin:20px auto 18px;max-width:20ch;text-wrap:balance}
h1 em,h2 em{font-family:Georgia,'Times New Roman',serif;font-style:italic;font-weight:400;letter-spacing:-.01em}
h2{font-size:clamp(26px,4vw,38px);letter-spacing:-.015em;line-height:1.15;margin:0 0 10px}
h3{margin:0 0 6px;font-size:17px}
.hero{padding-top:56px;text-align:center}
.hero h1{margin-inline:auto}
.badge::before{content:'';display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:var(--ok)}
.badge{display:inline-block;padding:4px 12px;border:1px solid var(--bd);border-radius:999px;background:var(--fl);font-size:13px;color:var(--ink2)}
.lead{font-size:clamp(17px,2.2vw,20px);color:var(--ink2);max-width:60ch;margin:0 auto 26px}
.sub{color:var(--ink2);max-width:62ch;margin:0 0 28px}
.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
.center{text-align:center;justify-content:center}
.btn{display:inline-flex;align-items:center;height:46px;padding:0 22px;border-radius:14px;border:1px solid var(--bd);background:var(--fl);text-decoration:none;font-weight:600}
.btn{transition:transform .15s,border-color .15s}
.btn:hover{border-color:var(--ink2);transform:translateY(-1px)}
.cta .btn.primary::after{content:'→';margin-left:8px}
.btn.primary{background:var(--inv);color:var(--oninv);border-color:var(--inv)}
.small{font-size:13px;color:var(--ink2);margin:14px 0 0}
.shot{margin:44px auto 0;max-width:960px;padding:8px;border-radius:20px;border:1px solid var(--bd);box-shadow:var(--sh);background:var(--fl2)}
.shot img{width:100%;border-radius:13px}
.only-dark{display:none}
@media (prefers-color-scheme:dark){.only-light{display:none}.only-dark{display:block}}
.band h2,.band .sub{text-align:center;margin-inline:auto}
.phones{display:flex;gap:28px;justify-content:center;flex-wrap:wrap;margin-top:32px}
.phones figure{margin:0}
.phone{width:260px;border-radius:20px;padding:8px;background:var(--fl2);border:1px solid var(--bd);box-shadow:var(--sh)}
.phone img{border-radius:13px;width:100%}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px;margin-top:28px}
.card{background:var(--fl);border:1px solid var(--bd);border-radius:18px;padding:20px;transition:transform .2s}
.card:hover{transform:translateY(-3px)}
.feat{grid-auto-flow:dense}
.feat .card:first-child{background:#17181c;color:#efede6;border-color:#17181c}
@media (prefers-color-scheme:dark){.feat .card:first-child{background:var(--fl2);color:var(--ink);border-color:var(--bd)}}
.feat .card:first-child p{color:inherit;opacity:.75}
.darkbox{background:#17181c;color:#efede6;border:1px solid #17181c;border-radius:28px;padding:clamp(28px,5vw,56px);text-align:center;box-shadow:var(--sh)}
.darkbox .sub{color:inherit;opacity:.75;margin-inline:auto}
.darkbox .steps li{background:rgba(127,127,127,.2);border-color:transparent;text-align:left}
.darkbox .btn.primary{background:#efede6;color:#17181c;border-color:#efede6}
@media (prefers-color-scheme:dark){.darkbox{background:var(--fl);border-color:var(--bd);color:var(--ink)}}
.card p{margin:0;color:var(--ink2);font-size:15px}
.band .card{background:var(--bg)}
.steps{max-width:640px;margin:0 auto 28px;padding:0;list-style:none;counter-reset:s;display:grid;gap:12px}
.steps li{counter-increment:s;background:var(--bg);border:1px solid var(--bd);border-radius:14px;padding:14px 18px 14px 56px;position:relative}
.steps li::before{content:counter(s);position:absolute;left:16px;top:50%;transform:translateY(-50%);width:28px;height:28px;border-radius:50%;background:var(--blue);color:#fff;display:grid;place-items:center;font-weight:700;font-size:14px}
.plat .card{position:relative}
.tag{display:inline-block;margin-top:12px;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:600}
.tag.ok{background:color-mix(in srgb,var(--ok) 18%,transparent);color:var(--ok)}
.tag.soon{background:var(--fl2);color:var(--ink2)}
.tag.dl{background:var(--inv);color:var(--oninv);text-decoration:none}
.tag.dl:hover{opacity:.85}
.road{list-style:none;display:flex;gap:12px;flex-wrap:wrap;justify-content:center;padding:0;margin:24px 0 0}
.road li{background:var(--bg);border:1px solid var(--bd);border-radius:999px;padding:8px 18px}
footer{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:28px max(20px,calc(50% - 560px));color:var(--ink2);font-size:14px}
@media (max-width:640px){section{padding-block:52px}.nav nav a:not(.lang){display:none}.phone{width:230px}}
`


const PRIVACY = {
  uk: {
    title: 'Політика приватності: Mnemos Note',
    h1: 'Політика приватності',
    body: [
      ['Що це', 'Mnemos Note це застосунок для нотаток з відкритим кодом. Публічний сервер https://mnemos-note-app.mvoron.workers.dev надається безкоштовно, без гарантій, і може змінюватись.'],
      ['Які дані ми отримуємо', 'Під час входу через Google ми отримуємо лише ім\'я, адресу електронної пошти й фото профілю вашого акаунта Google. Пароль Google нам не передається. Також зберігається все, що ви самі додаєте: нотатки, теки, картинки, налаштування, записи щоденника, прикріплені файли й аудіозаписи.'],
      ['Навіщо', 'Лише для роботи застосунку: щоб відрізнити ваш профіль від інших і синхронізувати нотатки між вашими пристроями. Ми не показуємо рекламу, не продаємо дані й не передаємо їх третім особам, крім хмарної платформи Cloudflare, на якій працює сервер, і ШІ-програми, яку ви самі підключите (див. нижче).'],
      ['Де зберігаються', 'Нотатки лежать у базі Cloudflare D1 і в самому вашому пристрої. За замовчуванням вони зберігаються на сервері у відкритому вигляді, але ви можете ввімкнути наскрізне шифрування (Налаштування → Профіль → Шифрування): тоді на сервері лежить лише шифртекст, а ключ є тільки на ваших пристроях. Окремі нотатки можна захистити паролем: тоді на сервері лежить лише шифртекст.'],
      ['Конектор ШІ', 'За замовчуванням вимкнений. Якщо ви його ввімкнете й підключите програму (наприклад, Claude чи ChatGPT), вона зможе читати теки й нотатки, які ви їй відкрили, і робити лише те, що ви дозволили. Усе прочитане нею передається компанії, чий це ШІ, і далі діють її правила приватності. Ми зберігаємо перелік підключених програм, хеші їхніх ключів і журнал дій (яка програма, коли, що зробила; серед іншого пошукові слова та назву створеної нотатки), без текстів нотаток. Програму можна відключити будь-коли. Нотатки під паролем і в кошику ШІ не бачить; із наскрізним шифруванням конектор не працює.'],
      ['Ліміти', 'Для кожного профілю: нотатки 20 МБ, картинки 20 МБ, прикріплені файли 5 МБ, аудіозаписи 5 МБ, до 5000 нотаток.'],
      ['Видалення', `Ви можете в будь-який час вилучити свої нотатки в застосунку або видалити профіль, написавши на ${CFG.contactEmail} з адреси, під якою входите. Профіль і всі його дані буде видалено з сервера.`],
      ['Власний сервер', 'Якщо ви розгорнули власний сервер за інструкцією, ваші дані лежать лише у вашому акаунті Cloudflare, і ми їх не бачимо.'],
      ['Зв\'язок', `Питання та запити: ${CFG.contactEmail}${CFG.sourceZip ? '' : ' або розділ Issues репозиторію проєкту'}.`],
    ],
  },
  en: {
    title: 'Privacy policy: Mnemos Note',
    h1: 'Privacy policy',
    body: [
      ['What this is', 'Mnemos Note is an open-source notes app. The public server at https://mnemos-note-app.mvoron.workers.dev is provided for free, without guarantees, and may change.'],
      ['What data we receive', 'When you sign in with Google we receive only the name, e-mail address and profile photo of your Google account. We do not receive your Google password. We also store everything you add yourself: notes, folders, images, settings, diary entries, attached files and voice recordings.'],
      ['Why', 'Only to run the app: to tell your profile apart from others and to sync notes between your devices. We show no ads, do not sell data and do not share it with third parties, except the Cloudflare platform that the server runs on and an AI program that you connect yourself (see below).'],
      ['Where it is stored', 'Notes are kept in a Cloudflare D1 database and on your own device. By default they are stored on the server in readable form, but you can turn on end-to-end encryption (Settings → Profile → Encryption): then the server holds only ciphertext and the key exists only on your devices. You can protect individual notes with a password: then the server keeps only ciphertext.'],
      ['AI connector', 'Off by default. If you turn it on and connect a program (for example Claude or ChatGPT), it can read the folders and notes you opened to it and do only what you allowed. Everything it reads is passed to the company that runs that AI, and its privacy terms apply from there. We store the list of connected programs, hashes of their keys and an activity log (which program, when, what it did; including search words and the title of a created note), without note texts. You can disconnect a program at any time. The AI cannot see password-protected or trashed notes; the connector does not work with end-to-end encryption.'],
      ['Limits', 'Per profile: notes 20 MB, pictures 20 MB, attached files 5 MB, voice recordings 5 MB, up to 5000 notes.'],
      ['Deletion', `You can remove your notes in the app at any time, or have your profile deleted by writing to ${CFG.contactEmail} from the address you sign in with. The profile and all its data will be removed from the server.`],
      ['Your own server', 'If you deployed your own server using the guide, your data lives only in your Cloudflare account and we cannot see it.'],
      ['Contact', `Questions and requests: ${CFG.contactEmail}${CFG.sourceZip ? '' : ' or the Issues section of the project repository'}.`],
    ],
  },
}

function privacyPage(l) {
  const p = PRIVACY[l]
  const gh = CFG.githubUrl && !CFG.sourceZip ? `<p class="small"><a href="${CFG.githubUrl}/issues">${CFG.githubUrl}/issues</a></p>` : ''
  return `<!doctype html>
<html lang="${l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(p.title)}</title>
<meta name="color-scheme" content="light dark"><link rel="icon" href="../assets/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="../assets/site.css"></head>
<body><header class="nav"><a class="brand" href="./"><img src="../assets/favicon.svg" alt="" width="28" height="28"><span>${CFG.name}</span></a></header>
<main><section style="max-width:760px;margin:0 auto"><h1 style="max-width:none">${esc(p.h1)}</h1>
${p.body.map(([h, t]) => `<h3>${esc(h)}</h3><p>${esc(t).replaceAll(CFG.contactEmail, `<a href="mailto:${CFG.contactEmail}">${CFG.contactEmail}</a>`)}</p>`).join('\n')}${gh}</section></main></body></html>
`
}
rmSync(out, { recursive: true, force: true })
mkdirSync(join(out, 'assets'), { recursive: true })
mkdirSync(join(out, 'uk'), { recursive: true })
mkdirSync(join(out, 'en'), { recursive: true })
cpSync(join(root, 'assets'), join(out, 'assets'), { recursive: true })
const fonts = join(root, '..', 'node_modules', '@fontsource-variable', 'inter', 'files')
if (existsSync(fonts)) {
  cpSync(join(fonts, 'inter-cyrillic-wght-normal.woff2'), join(out, 'assets', 'inter-cyrillic.woff2'))
  cpSync(join(fonts, 'inter-latin-wght-normal.woff2'), join(out, 'assets', 'inter-latin.woff2'))
}
cpSync(join(root, '..', 'public', 'favicon.svg'), join(out, 'assets', 'favicon.svg'))
writeFileSync(join(out, 'assets', 'site.css'), css)
if (CFG.sourceZip) {
  // Лише те, що є в git (HEAD): ключі, .dev.vars і local/ сюди не потрапляють. Незафіксовані зміни теж.
  mkdirSync(join(out, 'source'), { recursive: true })
  execFileSync('git', ['archive', '--format=zip', `--prefix=mnemos-note-${VERSION}/`, '-o', join(out, 'source', SOURCE_FILE), 'HEAD'], { cwd: join(root, '..') })
}
mkdirSync(join(out, 'uk', 'privacy'), { recursive: true })
mkdirSync(join(out, 'en', 'privacy'), { recursive: true })
writeFileSync(join(out, 'uk', 'privacy', 'index.html'), privacyPage('uk').replaceAll('../assets', '../../assets').replace('href="./"', 'href="../"'))
writeFileSync(join(out, 'en', 'privacy', 'index.html'), privacyPage('en').replaceAll('../assets', '../../assets').replace('href="./"', 'href="../"'))
writeFileSync(join(out, 'uk', 'index.html'), page('uk'))
writeFileSync(join(out, 'en', 'index.html'), page('en'))
// Корінь: за мовою браузера веде на /uk/ або /en/ (без JS лишається посилання)
writeFileSync(
  join(out, 'index.html'),
  `<!doctype html><html lang="uk"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${CFG.name}</title>
<link rel="alternate" hreflang="uk" href="uk/"><link rel="alternate" hreflang="en" href="en/">
<script>var l=(navigator.language||'en').toLowerCase().indexOf('uk')===0?'uk':'en';location.replace(l+'/')</script>
<noscript><p><a href="uk/">Українська</a> · <a href="en/">English</a></p></noscript></html>`,
)
console.log('Сайт зібрано в site/dist: /uk/ і /en/')
