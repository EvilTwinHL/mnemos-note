# Як долучитись до розробки

🇬🇧 [English version](CONTRIBUTING.md)

Дякуємо, що хочете допомогти! Mnemos Note — невеликий безкоштовний некомерційний проєкт, і **писати код не обов'язково**: тестування, переклади, документація, дизайн, перевірка безпеки й допомога з публікацією так само важливі.

> **Чесно.** Автор проєкту не програміст. Більшу частину коду написав ШІ (Claude) за вказівками автора. Застосунок працює й використовується щодня, але досвідчені інженери його ще не переглядали. Рев'ю, критика й пропозиції з рефакторингу — саме те, що ми шукаємо.

## Чим можна допомогти

| Ви вмієте | Що можна зробити |
|---|---|
| Читати код | Переглянути архітектуру, `src/core/sync.svelte.ts`, `worker/src/index.ts`; вказати, що крихке |
| Безпека / криптографія | Перевірити наскрізне шифрування ([docs/ENCRYPTION.uk.md](docs/ENCRYPTION.uk.md)). Незалежного аудиту **не було** |
| Linux | Зібрати й протестувати застосунок, виправити пакування |
| Мобільні | Опублікувати PWA в Google Play (TWA) і App Store; тестувати на справжніх пристроях |
| Дизайн / UX | Переглянути інтерфейс, доступність, сайт |
| Писати / мови | Перекладати інтерфейс і документацію, покращувати формулювання |
| Тестувати | Пройти [інструкцію зі встановлення сервера](docs/SELF-HOSTING.uk.md) і написати, що було незрозуміло; перевірити на телефоні |
| Інфраструктура | Допомогти з власним доменом, CI, автоматизацією релізів |

З чого почати: задачі з позначками [`good first issue`](https://github.com/EvilTwinHL/mnemos-note/labels/good%20first%20issue) і [`help wanted`](https://github.com/EvilTwinHL/mnemos-note/labels/help%20wanted). Якщо не знаєте, з чого, створіть issue й напишіть, у чому ви сильні.

## Запуск

Потрібні Node.js 20 або новіший і git.

```bash
git clone https://github.com/EvilTwinHL/mnemos-note.git
cd mnemos-note
npm install
npm run dev            # застосунок на http://localhost:5173
```

Без сервера застосунок повністю працює офлайн на одному пристрої, тож більшість можливостей можна розробляти без жодних акаунтів.

Перед pull request:

```bash
npm run check          # перевірка типів (svelte-check + tsc); кілька відомих помилок є, див. issues: нових не додавайте
npm run build          # збірка (має проходити)
```

### Тести

Тести — прості скрипти в `worker/test/`. Ті, що не потребують сервера:

```bash
npx tsx worker/test/merge-test.ts
npx tsx worker/test/client-crdt-test.ts
npx tsx worker/test/e2e-test.ts
npx tsx worker/test/lock-test.ts
npx tsx worker/test/repeat-test.ts
npx tsx worker/test/ics-test.ts
npx tsx worker/test/search-test.ts
npx tsx worker/test/md-render-test.ts
npx tsx worker/test/md5-test.ts
npx tsx worker/test/webpush-test.ts
```

Кожен виводить рядки `ok` і завершується повідомленням про успіх (або падає). Тести, що звертаються до локального сервера (`sync-test.ts`, `profiles-test.mjs`, `auth-test.mjs`), потребують `wrangler dev --local`; як запускаються тести профілів у Windows, видно в `worker/test/run-profiles.ps1`. Додаєте поведінку — додайте тест поряд з наявними.

### Власний сервер

Щоб спробувати синхронізацію, потрібен акаунт Cloudflare (вистачить безкоштовного тарифу). Дивіться [docs/SELF-HOSTING.uk.md](docs/SELF-HOSTING.uk.md).

## Де що лежить

| Шлях | Що |
|---|---|
| `src/core/` | Сховище (`store.svelte.ts`), синхронізація (`sync.svelte.ts`), наскрізне шифрування (`e2e*.ts`), CRDT (`crdt*.ts`), редактор, пошук, переклад |
| `src/ui/` | Компоненти Svelte: `Desktop*` і `Phone*` — два макети, діалоги, меню |
| `src/modules/` | Додаткові модулі (щоденник, дошка, шаблони, …). API: [docs/MODULES.md](docs/MODULES.md) |
| `src/i18n/en.json` | Англійські рядки; ключ — український текст у коді |
| `worker/src/` | Сервер синхронізації (Cloudflare Worker + D1); `worker/migrations/` — міграції бази |
| `src-tauri/` | Оболонка для Windows/Linux (Tauri 2) |
| `site/` | Генератор сайту (`site/build.mjs`, українською й англійською) |
| `docs/` | Нотатки з дизайну, синхронізації, шифрування, push, версіонування, журнали змін |

Корисно прочитати: [docs/CORE.md](docs/CORE.md) (ядро), [docs/SYNC.md](docs/SYNC.md) (синхронізація), [docs/DESIGN.md](docs/DESIGN.md) (принципи дизайну).

## Як ми працюємо

- Невеликі зосереджені pull request з коротким описом проблеми й виправлення.
- **Текст інтерфейсу** пишеться українською всередині `tt('…')` і перекладається через `src/i18n/en.json`. Додаючи рядок, додайте його англійський переклад у `scripts/i18n/en-extra.json` і запустіть `node scripts/i18n/merge.mjs` (`en.json` вручну не редагуємо). Не складайте речення з частин.
- Необов'язкові можливості роблять **модулем** (`src/modules/`), а не частиною ядра.
- Принципи дизайну в [docs/DESIGN.md](docs/DESIGN.md): компактно, спокійно, як рідний застосунок, однаково на всіх платформах.
- Для всього, що помітять користувачі, додайте рядок у `docs/CHANGELOG-web.md` (і `.en.md`). Сервер і застосунок для Windows мають власні журнали та версії ([docs/VERSIONING.md](docs/VERSIONING.md)).
- Не додавайте в репозиторій секрети (`.dev.vars`, токени, ключі). Проблеми безпеки: [SECURITY.md](SECURITY.md).

## Випуски (для супровідника)

Випуски робить супровідник партіями. Тег `vX.Y.Z` запускає збірку інсталяторів Windows і Linux у GitHub Actions. Потрібні секрети репозиторію: `TAURI_SIGNING_PRIVATE_KEY` і `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` (ключ підпису оновлень з `npx tauri signer generate`).

## Ліцензія

Долучаючись, ви погоджуєтесь, що ваша робота розповсюджується за [AGPL-3.0](LICENSE).
