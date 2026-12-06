## 0.49.0 «Odyssey» · 07.12.2026
### Changed
- The Planner module is removed from the general app: it is now a separate private edition. Regular notes, the diary, the board and links to notes and task lists work as before.
- The AI connector and its settings no longer include the Planner section.

## 0.48.51 «Perseus» · 06.12.2026
The whole Perseus release (0.48.0–0.48.51).
### Added
- The tool icons on a computer can be reordered by dragging; the order is remembered on that device.
- Weight: “From a screenshot” reads the weight, date, BMI and body fat off a scale screenshot (or a Ctrl+V paste). Recognition runs on the device and the image is not sent anywhere; the site now allows WebAssembly for this.
- “Shared” is now called “Planner”; links, entries and access are unchanged.
- Planner: a Weight tab (moved from WTrack) for both people: an overview with a BMI scale and a goal with a target date, history by week, month and year, charts, a CSV table, and import of the history from a WTrack file. The person behind the link needs server 0.14.0.
- Planner: shopping is linked to finance — the ₺ next to an item records an expense, and the expense shows what was bought; a shopping list can be linked to an expense.
- Diary: “All emoji” with search in the event window; the quick icons are reordered.
- Finance: spending categories “Food delivery” and “Restaurants”.
- “Shared” module: a space with someone close. A day with Tasks, Menu, Shopping and Notes tabs, events above them, a calendar and a recipe book. Needs server 0.13.6; the link is not available with end-to-end encryption.
- A permanent link without sign-in: the person sees only the shared space. Language (Ukrainian, Turkish, English), theme, weather and time for two cities.
- Events as in the diary: types, repeats, reminders to the owner; the time is given for a city and each person sees it in their own time zone.
- Emoji, a second language, details, photos and formatting in dishes, ingredients to shopping; reordering by dragging and moving to another day.
- Under each entry icons show who did what; details with times are in the entry window.
- The page behind links is built separately from the notebook and has its own version: an update with a description is offered only when that page changes. A home-screen icon opens the link itself.
- The AI connector works with Shared (a separate right, off): a menu for the week, shopping, events, translation. The AI cannot delete. Needs server 0.13.7.
- Shared: deleted entries can be restored; unfinished tasks and shopping move with one button; a task, shopping item or dish can be copied to a chosen day or to several days in a row (weekdays only if wanted) as unfinished.
- Event notifications for the person behind the link: “Turn on notifications” in the page settings, and reminders reach their phone even when the page is closed. Needs server 0.13.8.
- “Shared”: a Finance section — account and card (the state is updated on Sunday evenings, the history is kept), month totals and overview, a donut chart of spending with percentages (it can be collapsed), categories including Taxi, a “from the account / from the credit card” choice, spending in red. The person behind the link needs server 0.13.9.
- “Shared”: a Loan tab (several loans in different currencies, for example “Loan from parents”): a “Paid” ring, an editable month-by-month plan (0 means no payment that month), a “Pay” button; the remaining debt and the end of the plan are recalculated.
- An event in Shared can be cancelled for a single day: it is struck through, other repeats stay, and there is no reminder that day.
### Changed
- A new look: neutral colours, one icon set, smooth animations, a clearly visible text selection.
- Planner: “Move” and “Copy” open a separate step with a calendar (several days can be picked); rarely used event fields are tucked under “Place, notes, colour”.
- On a computer the note’s top and bottom bars float over the text; popup menus are translucent.
- Phone: the bottom menu floats, shows icons only and stays in the Diary, Planner and settings; a compact top for folders; editing bars lie over the text.
- Safari on iPhone: the page itself scrolls, so content shows under the status bar and the browser bar.
- Loan on a computer: the chart and totals in their own block, the whole payment plan visible at once in two columns.
- Shared is more compact on a computer: smaller buttons and switches, events under the calendar, Finance and Loan in two columns. Phones are unchanged.
- Pictures in notes: a tap opens a window with the size in the text (25–100%), saving to the device and drawing on top (pencil, colours, eraser, undo). Large screenshots no longer take half the screen.
- Phone: the editing bar scrolls and “More” is always visible; a “Picture” button was added. Emoji no longer open the keyboard by themselves, and emoji missing from the device font are hidden instead of showing a black frame. Menu text is no longer selected after a long press.
- Phone: the bottom bar now has categories. “Aa” opens formatting (bold, italic, headings, lists, checklist, quote, link), and the paperclip opens attachments (picture, file, scan, voice note, link to a note). They are no longer duplicated in “More”.
- On phones the bottom bar has Shared instead of Modules; module tools are reachable from settings.
### Fixed
- Finance: changing a payment's date no longer leaves the entry on the old day, which made the tab freeze.
- iPhone: the line you are typing moves above the editing bar over the keyboard.
- The check marks in menus are no longer stretched.
- Emoji missing from the device font are no longer shown as an empty frame in the picker (iPhone drew it differently; now also checked by glyph width; Emoji 18, which iPhones do not have yet, is hidden on Apple devices).
- The “Details” window on the phone no longer shows a doubled close button.
- Pictures now show in a task list opened by link.
- Dialogs opened over a tool dim the whole background.
- Diary on phones: the scrollbar no longer lies over buttons.

## 0.47.9 «Hyperion» · 30.11.2026
The whole Hyperion release (0.47.0–0.47.9).
### Security
- Showing note text (share links, print, PDF) no longer lets crafted text run code in the app.
- A device pairing link now asks for consent first; the Google sign-in is not passed to third-party servers.
- The web app runs only its own scripts and the Google sign-in.
### Added
- AI connector (a separate module, off): Claude, ChatGPT, Gemini and other MCP clients work with the notes opened to them. A switch for each right, folder choice, “AI access…” on a folder or note, an activity log (downloadable as CSV) and disconnecting programs. Needs server 0.12.0.
- “With media (ZIP)” backup: pictures, recordings and attached files together with the notes, with names and extensions; restore with “Import files…”.
- Server storage: use and limits by kind (Settings → Sync); the administrator sees the size of the whole database and changes limits in Administration. A full kind does not stop the others.
- Web clipper: a bookmark button saves the selected text and the page address to a note (Settings → Data).
- Search inside attached files: PDF, Word (.docx) and text files (.txt, .md, .csv, .json). Files are read on the device; scans without text and password-protected PDFs are not searched.
- Document scanning: photograph a sheet, set its four corners, and a straightened black-and-white or colour picture goes into the note (phone: More → Scan a document…).
- A sign-in reminder: when you have been signed out, settings are not syncing without a profile, or sync is off.
- Share → “Keep the task list”: whoever has the link ticks, adds, edits and deletes tasks without signing in, and the changes sync with your note. Needs server 0.12.5; not available with end-to-end encryption.
### Fixed
- Diary: changes to one page on two devices no longer erase events, habits, mood or attached notes.
- Imported and restored notes with old dates now reach the server and other devices.
- Trash and deletions sync even when the device clock is wrong.
- Board: a card can go back to “No column”, dragging with a filter drops it in the right place, and your columns exist on all devices.
- Dragging a repeating event moves the whole series (after asking) instead of restarting it.
- When the server ran out of space, rejected notes and files were treated as sent and never went again by themselves. They now wait on the device.
- Folders restored from a JSON copy via “Import files…” are kept after a restart.
- The lines at the bottom of the sidebar and the note list are on the same level.
- Dialogs take keyboard focus: Tab stays inside, and focus returns when the dialog closes.
- The note details line in the list is easier to read.
- A device connected with a code or link now signs into the profile, so settings (diary, theme, modules) sync.

## 0.46.21 «Chronos» · 26.11.2026
The whole Chronos release (0.46.0–0.46.21).
### Added
- Attaching any file to a note (up to 1 MB, needs server 0.11.4): paperclip, drag and drop or paste; on a phone “More → Attach file…”. They are not in share links, PDF, TXT or Word.
- Automatic copies of notes on the device, with restoring of chosen notes (Settings → Data).
- Selecting several notes: move to a folder, add a tag, archive or delete together.
- Emptying the trash automatically after 7, 30 or 90 days (off by default).
- Saving a note as PDF: through printing on a computer, as a file with the Share menu on a phone.
- A “Keyboard shortcuts” window.
- Diary: mood and habit trackers, week review, weather forecast, a second city with its time; settings on first opening.
- Deleting a folder: the folder only, or with its contents.
### Changed
- Ctrl+S saves and syncs instead of downloading a file; the button above a note is called “Export”.
- Command palette (Ctrl+K) commands are split into sections.
- Fields and buttons are more visible; confirmations use the app’s own windows.
- Pop-up messages sit above the toolbar without covering it.
- TXT and Word without stray markers; Word has pictures, tables and nested lists. Voice recordings are left out of PDF, print, TXT and Word.
- Windows: saving opens “Save as”; changelogs update without a new installer.
### Fixed
- Diary: time and rates on pages created in advance; two diary folders after signing in from a new device; blank pages no longer overwrite your entries.
- Diary: month name and page date; buttons no longer go off screen on a phone.
- Nested lists in print, PDF and share links.
- Push reminders after a lost subscription; the app icon on iPhone (an already added one must be added again).
- Ctrl+Shift+B makes a quote; the tag colour palette.

## 0.45.1 «Logos» · 25.11.2026
### Fixed
- A “Share” link from an encrypted profile now shows the note’s images and voice recordings (readable copies are uploaded for the link). Links created earlier need to be updated.

## 0.45.0 «Logos» · 25.11.2026
### Added
- Voice recordings in notes: a microphone button in the editor and a player right in the text. Audio is compressed while recording (about 180 KB a minute), up to 5 minutes per recording; it works offline, syncs and is encrypted the same way as images.

## 0.44.0 «Delos» · 24.11.2026
### Added
- End-to-end encryption: Settings → Profile → Encryption. Notes, folders and images are encrypted on your device; the server stores only ciphertext. Passphrase plus a recovery key, other devices unlock with either. Needs server 0.10.0, see docs/ENCRYPTION.md.
- Quick note: Alt+Shift+N, the “Quick note” command, a long press on “+” on the phone, a home-screen shortcut and the Android “Share” menu. One field, the first line becomes the title, the note lands in “No folder”.
- Push for diary events: reminders of events (with repeats) arrive even when the app is closed. Needs server 0.10.0 and push turned on.
### Changed
- Server errors are shown in the selected language.
- Each push notification has its own tag, so two at once no longer replace each other.

## 0.43.0 · 24.11.2026
### Added
- Settings → Profile → “Delete profile and data on the server…”: erases the profile on the server (needs server 0.9.0); notes on the device stay.

## 0.42.0 «Hermes» · 24.11.2026
### Added
- Push reminders: Settings → Notifications → “Turn on push on this device”. A note reminder arrives even when the app is closed (iPhone: the app must be on the Home Screen). Needs server 0.8.0 and VAPID keys set up.
- Storage limit on the public server: a message when the limit is reached.

## 0.41.0 «Athena» · 24.11.2026
### Added
- English interface and a language choice: Settings → Appearance → “Language” (Українська, English). By default the language comes from the browser. The choice syncs with the profile.
- All app texts, changelogs and templates are translated into English; dates, weekdays, emoji search and public holidays follow the language.

## 0.40.0 «Mnemosyne» · 24.11.2026
### Changed
- New name: **Mnemos Note** (formerly MyNote): in the app, on the phone's home screen, in the documentation and on the website. Server addresses did not change, so bookmarks and installed apps work as before.
- Codenames for significant releases: from antiquity (gods, islands, cities, philosophers), shown in “About”. The first name is “Mnemosyne”: the goddess of memory.
### Added
- The sync server version in “About” and a separate “Server changelog” tab.
- The project website in Ukrainian and English (draft).

## 0.39.1 · 24.11.2026
### Changed (phone)
- “Close” buttons in windows are round, in the app's overall style.

## 0.39.0 · 24.11.2026
### Changed (phone)
- Removed the app's own bubble above selected text that overlapped the iOS menu. Cut, copy, paste and select all are now provided by iOS only.
- The remaining features (copy as plain text or Markdown, save a fragment, module actions such as “Make an event”) are available with a button in the editor's bottom bar that appears when text is selected.

## 0.38.3 · 24.11.2026
### Changed
- Update window: the download bar fills in blue (like the switches) up to 100%, then “Installing…”; if the size is unknown, the bar moves back and forth.
- The “New version available” and download windows have the standard rounding and buttons, like the other windows.

## 0.38.2 · 24.11.2026
### Changed
- Phone: section icons in settings without black tiles, in the app's overall style.
### Fixed
- Phone: a long note context menu scrolls to the end (the “Delete” item is reachable): the menu is limited to the visible area of the screen.

## 0.38.1 · 24.11.2026
### Changed
- Settings: every item and section (event groups, day pages, calendars, holidays) is a separate bordered block.
- Larger spacing between the emoji and the note title in the list.

## 0.38.0 · 24.11.2026
### Changed
- Phone: settings like iOS: full screen, a vertical list of sections and connected modules, a section page with a “Back” button.
- Phone: in the bottom menu “Diary” replaces “Notes” when the module is connected (all notes are in “Folders”).
- Note font: the “Same as the interface” / “Serif” switch now works in the editor; text is smaller (15 px on desktop, 16 px on phone), margins are narrower, the column is wider.
### Fixed
- The full-screen diary day entry on phone showed an empty page.
- Clicking a checkbox no longer jerks the scroll to the top (scrolling to the cursor only after typing).

## 0.37.0 · 24.11.2026
### Changed (phone)
- The app opens on the folder list; at the bottom: Folders, Notes, “+”, Modules, Settings (a separate button).
- The “More” screen became the “Modules” screen: only tools and module management, no settings.
- The sync traffic light only shows the status and does not capture touches (it no longer gets in the way of the “More” button).
- The diary opens full screen; the day entry body is visible under the schedule (scroll down), a button opens the page full screen.
- From a note opened from the diary, “Back” returns to the diary, not to all notes.

## 0.36.0 · 24.11.2026
### Added
- Note icon: an emoji or icon before the title (the button to the left of the title), visible in the list and in the editor.
- Emoji window for inserting into text: full set, search, larger size.
- The “Note font” setting: same as the interface (default, 16 px) or serif.
### Changed
- All popup windows have a fixed “Close” button.
- Windows were brought to uniform sizes and rounding (forms 520 px).

## 0.35.0 · 24.11.2026
### Changed
- One “Edit folder” window: name, color, icon and emoji together. In the folder menu one “Edit folder…” item replaces “Rename” and “Icon and color”. A new folder and subfolder are also created with this window.
- Fixed: emoji were not displayed (the Noto font is now connected as a single file).

## 0.34.3 · 24.11.2026
### Changed
- The Google icon stays only in the account row in settings (the sign-in method); the profile photo is shown everywhere again.
- The profile photo is pulled automatically from the Google account if it is empty (once per profile; later you can change or remove it).

## 0.34.2 · 24.11.2026
### Changed
- The profile icon shows the sign-in method (Google) instead of the photo.
- Switches are blue when on.
- Emoji: the bright Noto font is turned on only where the browser supports it; elsewhere (for example Safari) the system Apple emoji stay so they do not disappear.

## 0.34.1 · 24.11.2026
### Changed
- The extra “Check for updates” item was removed from the popup menu (the button in “About” remains).

## 0.34.0 · 24.11.2026
### Added
- “Favorites” instead of “Pinned” in the sidebar: a star in the note and an “Add to favorites” item in the menu. Search: has:fav.
- Pinning to the top of the list: a quick pin button in the list row (on hover), the note is always on top for any sorting.
- Bright Noto Color Emoji (round, similar to Apple/Signal) instead of the flat Windows system ones: in folder icons, the diary and text.
### Changed
- A larger settings window (up to 1000×760).
- Previously pinned notes stay pinned at the top of the list but do not get into “Favorites”: add them with a star.

## 0.33.3 · 24.11.2026
### Changed
- Settings: the header with the title, search and the “Close” button is now fixed, only the content scrolls.
- Settings search in the window header.
- Under “About” a list of connected modules appeared: a click opens the module's settings, and if there are none, a placeholder is shown. In the “Modules” section long settings no longer unfold inside the list.

## 0.33.2 · 24.11.2026
### Added
- A “↻ Refresh” button in the diary calendar: immediately fetches events from Apple and other connected calendars.
### Changed
- Calendars to read refresh every 10 minutes instead of 30.

## 0.33.1 · 24.11.2026
### Changed
- The notes list shows only the notes of the open folder, and nested folders go as rows above them (a click opens the folder). Showing the notes of subfolders can be turned on in the list menu.
- Every note in the list shows the folder it belongs to (“No folder” for notes without one).

## 0.33.0 · 24.11.2026
### Added
- Diary day pages are created ahead of time: from today to December 31, and from the new year again until the end of that year (can be turned off: Settings → Modules → Diary). Pages have a permanent id, so duplicates do not appear on several devices, and creation waits for the first sync.
- Public holidays by country: Settings → Modules → Diary → “Public holidays” (33 countries, names in Ukrainian, from Google's public holiday calendars). Optionally only official holidays without unofficial and religious ones.
- A quick return to today: a “↩ Today” button next to the schedule header when another day is selected, and the “Diary: today” command in the palette (Ctrl+K).
### Changed
- “Upcoming events” are now short: today and tomorrow by default (configurable: 1, 2, 3, 7 or 14 days).
- A day page always has diary data: a header with the date without duplicate and without tags.
## 0.32.0 · 24.11.2026
### Added
- Importing calendars to read (Apple Calendar through “Public Calendar”, Google, any iCalendar): Settings → Modules → Diary → “Calendars to read”. Events appear in the calendar (day, week, month), the schedule, “Upcoming events” and give reminders (from VALARM). Repeats are supported (daily, weekly with weekdays, monthly, yearly, ending by date or count), exceptions, moved instances, multi-day events, time zones. Calendars refresh by themselves every 30 minutes, there is a “Refresh now” button. The list of calendars syncs with the profile. Apple events are read-only. The server reads the calendar by link, signing in to a profile is required.
### Changed
- In the “Day” view the arrows scroll the month in the calendar, and the selected day stays until you pick another with the mouse or touch. “Today” returns to the current day and month.
- The schedule is shown for the selected day regardless of which month is open in the calendar.
## 0.31.1 · 24.11.2026
### Added
- Flexible event repeat: “Daily”, “On weekdays (Mon–Fri)”, “Weekly”, “Every two weeks”, “Monthly”, “Yearly” and “Other…”: every N days, weeks, months or years (every other day, every three weeks, every two months…), on selected weekdays (for example, Mon and Wed), ending never, by a date or after N times. A repeat on the 31st falls on the last day of shorter months.
### Fixed
- Devices connected to sync with an old key (before profiles) had no Google sign-in button: it is now in “Sync” (“Switch to a Google profile”).
## 0.31.0 · 24.11.2026 (profiles)
### Added
- Profiles. Google sign-in creates a profile: notes, folders, the diary with events and groups, images, versions, read-only links, name, photo and settings belong to the profile and sync between devices. Profiles of different accounts are not mixed.
- A local database for every profile: the profile's data stays on the device and is pulled in when you sign in. The first profile on a device takes the existing local notes. “Sign out” opens an empty guest database, and the profile's notes wait on the device until the next sign-in.
- The profile name and photo come from Google, can be changed, and the changes sync.
- Profile settings sync: theme, font, sorting, subfolder grouping, pinned tags, typewriter mode, reminder and countdown display, enabled modules, data in the diary header. In Settings → Sync you can choose which groups to sync on this device.
- Administration (Settings → Administration, administrator only): a list of addresses allowed to sign in, open sign-in without permission, assigning administrators, a list of server profiles.
- In the profile menu at the bottom of the panel: “Sign in with Google…” and “Sign out”, and “Administration…” for the administrator.
### Changed
- Server: all data has an owner profile. Old data moves to the administrator from ALLOWED_EMAILS on first sign-in (old device keys and the master key keep working with this profile). A database migration is required (worker/migrations/001-profiles.sql).
## 0.30.2 · 23.11.2026
### Changed
- A diary day page without a duplicate title: the big editable heading with the date was removed, the title in the top-left corner remains. The properties row on such pages also has no “Diary” folder chip.
- Chips in a note's properties row on desktop are more compact (24 px, 7 px corners), like the rest of the interface.

## 0.30.1 · 23.11.2026
### Fixed
- The day panel no longer duplicates information: “Upcoming events” show only other days, and the selected day's events are visible only in “Schedule”. The chip linking to the day page itself next to an event was removed. The date in the list has no extra capital letters.

## 0.30.0 · 23.11.2026
### Added
- The event window has two states: view (name, type, group, day and time, reminder, repeat, place, description, linked note, “Edit”, “Close” and “Delete” buttons) and edit. After saving changes the view returns. A new event closes after “Save”.
- Clicking a highlighted entry in a note opens the event (view).
- Above the note text there is a small-font “Events” panel: on a day page the events of that day from morning to evening, in another note the events made from it or linked to it. A click on a row opens the event.
- In the note's properties row, next to the folder and reminder, event time chips “📅 Mon, 24 Nov 15:30” (a click opens the event).
- Notes with an active reminder have an orange stripe on the left in the list (desktop and phone).
### Changed
- An entry that becomes an event is now fully moved into the event description.
- The time and NBU rate from old day pages (a line at the start of the text) are automatically moved into chips and removed from the text.
### Fixed
- An event created from the window could end up without an id: because of this the window did not close after saving and editing one event changed others. Such events created earlier get an id automatically.
## 0.29.0 · 23.11.2026
### Added
- Event groups with colors (“Work”, “Home”, “Personal” from the start; your own are created in the event window or in Settings → Modules → Diary). The group color is visible in the calendar. In the day mini-calendar the marks are: a dot for a timed event, a bar for an all-day event, the color by group.
- “Make an event…”: select text in a note (or put the cursor in a paragraph) and choose the item in the right-click menu or the “calendar” button on the formatting bar. The event window opens: the first line becomes the name, the rest the description, a time at the start of the line (`15:30 …`) is picked up. The chosen entry in the note is highlighted with a semi-transparent group color.
- A “Planned” block at the bottom of the day panel: upcoming events for 60 days.
- A reminder chip in a note (orange, next to the folder): the time and a countdown (“in 12 min”), a click opens the reminder. Settings: Settings → Notifications.
- Settings → Notifications: the permission state and a “Send a test notification” button.
- Settings → Modules: modules with parameters got a “Module settings” section (for the diary: groups and the header of new days).
### Changed
- Time and date are in 24-hour format and DD.MM.YYYY everywhere (reminder, event and attachment fields), without AM/PM.
- The creation time and NBU rate on a day page are now chips in the properties row instead of tags, not a line in the text. Tags are not shown on diary pages.
- The “Well-being” block and the header settings were removed from the day panel.
### Fixed
- Notifications in the Windows app: permission is now requested from the system, not from the window that answered “denied”. If a notification fails, the app shows the reason.
## 0.28.0 · 23.11.2026
### Added (diary 2.0: planner and calendar)
- An event calendar in three views: Day (a narrow panel, the day entry alongside), Week and Month full width. In month and week the events are shown with colored marks: fill for all-day, a dot and the hour for timed. The type is marked with an icon: event, reminder, task, birthday; you can pick your own emoji and one of 20 colors. An event can repeat daily, weekly, monthly or yearly.
- Events with a time, end, place and reminder (at the moment, 5, 15, 30 minutes, an hour, 2 hours, a day before). Quick input in “Schedule”: `14:00 🍽️ lunch at the restaurant` and Enter. Dragging an event to another day in month and week.
- Attaching notes to a day and linking an event to a note (for example, lunch and the restaurant menu). From any note: the “…” menu → “Attach to a day…”.
- Day well-being: mood, energy, sleep, water; the mood is visible in the month, with a month summary. “This day in the past”: entries for this date in previous years.
- Data in the header of new days: creation time and NBU rate (USD, EUR), turned on at the bottom of the day panel.
- Exporting a month as one file (“month book”): Markdown, Word or text.
### Changed
- A day page starts empty (only the title with the date and weekday and, optionally, a line with data). The “Tasks, Notes, Summary” template was removed.
- The diary no longer collects “Notes of the day” and other people's reminders: only your events and attached notes.
## 0.27.0 · 21.11.2026
### Changed (redesign step 3: dialogs and tools)
- All dialogs and tools on desktop were switched to compact sizes: the Ctrl+K palette, modules, sync, versions, sharing, reminders, password, link picker, tags, folder icon, folder picker, details, search in note, board, diary, templates, graph. Rows 28–30 px, corners 7–8 px, smaller fonts.
- Switches are compact everywhere (32×18), the on state is light without color. Modules: denser rows and smaller marks.
- Phone unchanged.
## 0.26.1 · 21.11.2026
### Changed
- A new logo: a black outline, a white middle with three bars and a yellow dot. It is in the sidebar, the window bar, the “About” window, the tab icon and the PWA icon. The Windows app icons were also redrawn; in the installed app they will appear with the next build.
## 0.26.0 · 21.11.2026
### Changed (redesign step 2: panel bottom)
- The bottom of the sidebar like in Claude: “Archive” and “Trash”, and under them one profile row: a photo or letter, name, a sync status dot (green, yellow, red, gray) and an arrow. The row opens a menu: Settings, Sync (with status and time), Modules, Import, Export, Profile, About and Check for updates (in the Windows app).
- Profile (Settings → Profile): name and a photo that is cropped to a square. Stored on this device.
- The “Modules” and “Settings” buttons and the sync text were removed from the bottom of the panel: everything is in the profile menu.
## 0.25.0 · 21.11.2026
### Changed (redesign step 1: compact and neutral)
- A neutral palette without blue: warm graphite in the dark theme, light paper in the light one. Selection and hover are a gray fill; main buttons and switches are light on dark (like Claude). Keyboard focus is a simple thin outline.
- The desktop interface is more compact: rows and buttons 28–30 px instead of 32–44, icons 15–18 px, button corners 7–8 px instead of pills, panels 12 px, narrower gaps between panels. The right-click menu, settings and dialogs were moved to the same sizes.
- The phone stays finger-sized (large targets), only the colors changed.
## 0.24.0 · 21.11.2026
### Changed
- The notes list reads in levels: the title (bright and bold), the start of the text (a calmer gray), a service line with the date, folder and tag (small and dim). The folder name in the row is no longer bold.
- “About” in settings is centered: an icon, the version, the build date, the update state, a small “Check for updates” button (in the web version “Reload the page”) and a “Changelog” link. The update button was removed from the changelog.
## 0.23.2 · 21.11.2026
### Fixed
- The sidebar margins at the top, bottom and around buttons were returned as in 0.22: only the offsets of the folder tree itself changed (it moved closer to the panel edges).
## 0.23.1 · 21.11.2026
### Changed
- Folder tree: the subfolder line now stands right under the parent folder's arrow, the distances from the line to the icon and from the panel edge are reduced.
- The name font is lighter: a thinner weight and a slightly muted color (the selected folder is brighter).
- Settings → Appearance → “Interface font”: Inter, Source Sans (light), Golos Text, system (Segoe UI / SF) or Onest. The choice is stored on this device.
## 0.23.0 · 21.11.2026
### Added
- The folder order is changed by dragging: drag a folder with the mouse, press and hold with a finger and drag. You can drop over the top edge of a row (before the folder), the bottom (after) or the middle (inside as a subfolder). The order syncs.
- Folder icons: the folder menu → “Icon and color…”. Thousands of colored emoji (with search in Ukrainian) and over a thousand monochrome icons in the folder color (search in English). The icon replaces the folder in the tree.
- 20 folder colors instead of 8.
### Changed
- The folder tree is more compact: smaller margins on both sides, subfolders with a thin line in the parent folder's color instead of a thick branch with “elbows”, a lighter name font weight.
## 0.22.0 · 21.11.2026
### Changed
- “Collections” became “folders” everywhere: “No folder”, “New folder”, subfolders. In search both folder:Name and the old collection:Name work.
- The app opens on “All notes”, where every note shows the folder it lies in.
- Fonts: the interface is now Inter (more compact), on desktop the size was reduced from 15 to 13.5 px; lists, menus and folder rows are denser, notes in the editor are unchanged. Phone sizes did not change.
## 0.21.2 · 21.11.2026
### Added
- A collection with subcollections: in every list note, before the date you can see which subcollection it lies in (with a colored dot; deeper levels through ›). “All notes”, “Pinned” and search show the full path.
- Subcollection chips above the list (`All · English 5 · Turkce 7`): a click shows only the chosen subcollection.
- Grouping by subcollections: the list “…” menu → “Group by subfolders”. Notes go in blocks with headers that can be collapsed. The choice is stored on this device.
- The list “…” menu: “Show notes of subcollections” is now with a check mark.
## 0.21.1 · 21.11.2026
### Fixed
- In a narrow sidebar (a small window) the “Ctrl K” hint broke into two lines and overlapped the “New note” button: in a narrow panel it is now hidden. The panel bottom is one even row: the sync status (short in a narrow panel: time, counter or “Offline”), “Modules” and “Settings” are no longer scattered and overlapping. In the Windows app window bar the missing space between “MyNote” and the version number was returned.
## 0.21.0 · 21.11.2026
### Changed (after a design analysis)
- The note “…” menu is split into groups with headers: Quick, Sharing and protection, Copy and export, View and search, Modules. “Distraction-free mode” and “Typewriter” became items with a check mark. “Pin” is now also Ctrl+Shift+P.
- Note header: the first icon is “Pin” (with its state).
- Sidebar: the “New note” button became a solid two-part button (note + an arrow for templates and other ways), above the tool row a small “Tools” caption. The notes list toggle icon changed from a hamburger to a panel icon. In the Windows app the duplicate logo and name were removed from the sidebar (they are in the window bar). The version was removed from the panel bottom: it is in the window bar and in “Settings”.
- Editing bar on desktop: “cut / copy / paste” removed (there are Ctrl+X/C/V and right click), more room for formatting.
- A single “Settings” window (the gear): sections Appearance (theme), Data (export, backup, import), Sync, Modules, About. The gear menu was replaced by it.
- Phone: the “Tools” screen became the “More” screen: tool tiles and a settings list (Theme, Sync, Export and import, Modules, About). The bottom bar is a bit thinner.
- Unified terms: “Trash” instead of “Bin”, “smart collection” instead of “smart folder”.
## 0.20.1 · 21.11.2026
### Added
- Markdown file import understands the key `folder: Work/Projects` in the header (separators `/` or `›`): collections and subcollections are restored from it. Together with `title:`, `created:` and `updated:` (a date in ISO format) this allows moving notes from Apple Notes while keeping folders: a command on iPhone writes these fields into the header of every file.
## 0.20.0 · 21.11.2026
### Changed
- “Templates” is now a separate module (it can be turned on or off in “Modules”). A disabled module removes the “New from template…” and “Save as template” items and the service “Templates” collection. Next to the “New note” button in the sidebar a ▾ arrow appeared with all ways to create a note (also right click on the button). For this the module system got new slots: collection menu items, ways to create a note and modules' own dialogs.
- The tag strip under the list: selected tags with × and pinned tags in one or two rows, without scrolling. The rest of the tags are behind the “Tags” button (search, selecting several tags at once: a note must contain all of them, pinning tags to the strip). While nothing is pinned, the 6 most frequent tags are shown. Pinning is stored on this device. On the phone the tag list slides up as a bottom panel.
### Fixed
- In the narrow panel of the Windows app the “Modules” and “Settings” icons overlapped the sync status. The status now takes its own row, and “Archive” and “Trash” in a narrow panel remain an icon with a counter.
## 0.19.0 · 21.11.2026
### Changed
- A new menu. Sidebar: “New note” became an icon next to search, a row of tool icons (Diary, Board, Graph), “All notes” and “Pinned”, collections; “Archive” and “Trash” compactly at the bottom. “Inbox” was removed from the panel: notes without a collection are visible in “All notes”. “Modules” and “Settings” (the gear) became icons at the bottom. The gear menu keeps theme, sync, export, backup, import and “About”.
- The tabs of open notes were removed. The note header now has its title and icons: remind, share, versions, password.
- On the phone the bottom bar: Notes, Collections, “+”, Diary, Tools.
- Sync, the word counter and clean paste became part of the core (always on). Diary and Board remain modules. In “Details” there is no “Module” label next to sections.
- The “Diary” folder is not shown among collections, and diary entries do not get into “All notes” when the “Diary” module is on (you can find them in the diary itself and by search). The “Inbox” collection is now called “No collection”.
### Added
- Colored tags: in “All tags” you can create a tag in advance (also nested, project/core) and choose its color; the color is visible on the tag strip, in a note, on board cards and in “Details”. A tag can now be added to a note with the “+ tag” button: a list of existing tags with search opens (a click adds or removes), a new tag is created right there. Colors and created tags sync.
- Syncing a single note: in “Details” the “Sync” section shows the state (synced, waiting, server not connected, only on this device) and a “Sync with the server” switch. On by default. A turned-off note stays only on this device: it is not sent to the server and not updated from it (a copy that was already on the server and other devices stays there). In the list such a note is marked “only here”.
- Tags: a tag strip at the bottom of the notes list (a click filters), “All tags” with renaming, merging and deleting, tags with a “+ tag” field and hints right under the note title.
- Link to a note: a button in the editing bar and Ctrl+Shift+L open a window with search by titles and text. There is also a command in the Ctrl+K palette.
- Hotkeys now work with the Cyrillic layout too.
- The “Diary” module (Alt+D): a month calendar, an entry for every day from a template, “Planned” from reminders, notes of the day, carrying unfinished tasks to another day. The calendar as a separate view was removed, it is now in the diary.
- The “Board” module like Trello: columns by statuses or by subcollections, quick card adding, dragging with order, tags, checklist progress and a reminder date on the card, the note opens on the side, several boards.
- Tools in modules: a module can add its own screen to the tool row.
## 0.18.0 · 20.11.2026
### Added
- Daily note: Alt+D (or “More” → “Today's note”). Opens the note for today in the “Diary” collection or creates it from the “Diary” template (it is yours: change the template and new days will have your structure).
- Views (“More” → “Views”, the Ctrl+K palette): a link graph (notes as nodes, [[links]] as lines, a click opens), a calendar (when notes were created and changed, days with reminders) and a collection board (subcollections as columns, cards are dragged between columns, a note can be added in a column).

## 0.17.0 · 20.11.2026
### Added
- Reminders: “More” → “Remind…”. Quick options (in an hour, this evening, tomorrow morning, in a week) or an exact time. It fires as a system notification (in the Windows app, also when it is minimized, and in a tab/PWA), and ⏰ is visible next to the note in the list. The time is stored in the note and syncs. When the iPhone app is completely closed, the notification will not arrive: this needs push notifications, which do not exist yet.
- Protecting a note with a password: “More” → “Protect with a password…”. The text is encrypted on the device (AES-GCM, a key from the password), and only ciphertext goes to the server. The title, tags and images stay visible. The password cannot be recovered. Old open versions and read-only links of this note are deleted on the server. There is no biometrics (Windows Hello, Face ID) yet.
- A quick note in Windows: Ctrl+Alt+N from anywhere raises the MyNote window and creates a new note.

## 0.16.0 · 20.11.2026
### Added
- Import from other apps (“More” → “Import…” and “Import folder…”). Google Keep: Takeout files (.json or a whole .zip) with labels, pinning, checklists and images. Evernote: .enex with tags, checklists and images. Obsidian: a folder or .zip (nested folders become collections, ![[images]], [[link|alias]], tags from the header). Notion: the “Markdown & CSV” export (.zip). Apple Notes and others: export to .html, .md or .txt. Also .docx and a MyNote backup, as before.
- Exporting everything as an archive together with images: a ZIP with Markdown files and an assets folder. A note with images is saved as a ZIP.
- Sharing a note by link: “More” → “Share a link…”. A read-only snapshot is created (no sign-in, no editing, with images) with a validity of 1, 7, 30 days or no limit. The snapshot can be updated or the link turned off.
- Read-only link mode supports tables and images.

## 0.15.0 · 20.11.2026
### Added
- Images in notes. Paste from the clipboard (a screenshot, Ctrl+V), drag a file, the “Image” button on the bar or in the selection menu (on the phone the camera and photo library are there too). Before saving, an image is compressed (up to 1600 px, WebP, about 1 MB maximum), stays on the device and syncs through the server: on another device it appears by itself. In the note text it is ![description](mn:identifier), and the list shows “[image]”.

## 0.14.0 · 20.11.2026
### Added
- Search with filters. Operators work in the list search and the palette (Ctrl+K): #tag, collection:Name, has:checklist (also table, link, image, pinned), modified:7d (today, week, month, created: likewise) and "exact phrase". The filter button next to search inserts them for you. In results the found words are highlighted in the snippet.
- Smart folders: a saved search that collects notes by itself (for example, #work modified:7d). Created in the filter menu: “Save as a smart folder…”, it appears in the collection tree.
- Nested tags (#project/name) and a tag cloud in the sidebar: a tree with counters, a click shows notes with the tag and nested ones. On the phone also on the collections screen.
- Backlinks: “Details” shows which notes link to this one through [[Name]].
- Hints when typing [[ : a list of notes, arrows and Enter insert a link, and for a new name there is “Create”.

## 0.13.0 · 20.11.2026
### Added
- Find and replace in a note (Ctrl+F, Ctrl+H, or “More” → “Find and replace”): matches are highlighted, there is a “3 of 12” counter, Enter / Shift+Enter navigation, case matching, “Replace” and “All” (replace all in one step, Ctrl+Z reverts).
- Tables in the editor: a button on the bar and the “Table” menu (rows, columns, deleting). In the note they are stored as ordinary Markdown tables.
- Note outline: “Details” has a list of headings, a click jumps to the section.
- Distraction-free mode (text only, Esc exits) and “typewriter” (the cursor line in the middle of the screen). Both are in the note “More” menu and the command palette.
- The word counter shows the words in the selected fragment. “Heading 3” was added to the paragraph menu.

## 0.12.0 · 20.11.2026
### Added
- Templates. “New from template…” is in the list menu, the collection menu and the command palette (Ctrl+K). A template can be a single note (Diary, Meeting, To-do list) or a whole set: a collection with all notes and subcollections is created. As an example there is the “Software development” set (Ideas, Core, What it will run on, Choice of languages and technologies, Hosting and infrastructure, Architecture, Roadmap).
- Your own templates: “More” → “Save as template” in a note, “Save as template” in the collection menu. Templates live in the service “Templates” collection as ordinary notes: they can be edited, deleted, and they sync between devices. They do not get into “All notes”, search and tags.
- Templates support the substitutions {{date}}, {{time}} and {{name}} (a name you enter when creating).

## 0.11.1 · 18.11.2026
### Fixed
- The editing bar in a narrow window no longer loses buttons. Tools are split into groups (history, clipboard, formatting, blocks, modules). If they do not all fit, arrows appear on the sides that page the bar by whole groups.

## 0.11.0 · 18.11.2026
### Added
- Simultaneous edits of one note on different devices are now merged instead of overwriting each other. The text is kept as a shared document (CRDT, Yjs): you write on the PC, fix a line on the phone, and in the end both edits stay. Notes changed in an outdated app are not lost: your unsent version is kept as a “(conflict)” copy.
- Version history: the server keeps snapshots of the text during edits (up to 50 per note, no older than 90 days). Note → More → “Previous versions…”: view and restore. Before restoring, the current text also goes into the history.
- The sync icon shows how many notes are still unsent.
### Changed
- The “modified” time is taken from the server clock: a phone with an inaccurate clock no longer overwrites fresher edits.
- When the window is minimized or closed, unsent changes are sent to the server immediately.
- Notes over ~450 thousand characters are not synced (the limit used to be higher): the merge state takes space together with the text.
## 0.10.2 · 18.11.2026
### Fixed
- While typing the page could flicker for a moment and jump up: when a new version of the note arrived from another device, the editor reset the scroll. Now the scroll and cursor stay in place, and the editor does not overwrite text that is the same in content at all.
- The editor's own scroll-to-cursor and ours no longer compete with each other.

## 0.10.1 · 17.11.2026
### Fixed
- The text field is again without the lime selection frame on focus.

## 0.10.0 · 17.11.2026
### Added
- A “Word-like” editor: bold, italic, strikethrough, headings, lists, checklists (clickable), quotes, code and links are visible at once, without markup symbols. That is also how it is edited.
- Markdown remained for storing and transfer: “Copy as… → Markdown / Plain text” for the selection (or the whole note), export to .md, .txt, .docx.
- Tooltips with the button name on mouse hover for all buttons.
- A context menu with right click and long touch: in text (cut, copy, paste, copy as…, formatting, paragraph, save a fragment), in the notes list and in collections (new note here, subcollection, color, rename, move, save the collection, delete).
- H1 and H2 buttons on the editing bar.
### Fixed
- Phone: the “Paste from clipboard” button no longer covers the bottom bar.
- Phone: the editing bar buttons evenly take the full width of the bar.
- The word counter on desktop hides when there is no room instead of being cut off.
### Changed
- The “reading” mode (the eye) now only forbids editing; the text is shown formatted anyway.
- The editor loads as a separate file, so startup and the notes list did not become slower.
## 0.9.3 · 17.11.2026
### Fixed
- The bottom editing bar no longer goes outside and no longer covers side panels; the word counter is shown only where there is room, not cut off.

## 0.9.2 · 17.11.2026
### Changed
- The sync status on desktop moved to the footer of the sidebar, next to the version, and no longer covers anything.

## 0.9.1 · 17.11.2026
### Fixed
- If the key stored on the device is invalid, the app no longer stays in an error: it forgets it and offers to sign in again (notes on the device are not touched).

## 0.9.0 · 17.11.2026
### Added
- Google sign-in instead of codes and keys: only your accounts are allowed on the server.
- The sync indicator is always on screen: a green dot, “Syncing…” or an error, the time of the last sync.
- After the first connection it shows how many notes and collections were received.
- In “Sync”: comparing counts with the server and a “Download and send everything again” button.
- The web version learns about a new build by itself (on opening, on returning to the tab and every 10 minutes) and offers to update with a button.
- Windows app sign-in through the browser: the app opens the sign-in page, you confirm through Google, and it connects by itself.
### Changed
- The connection code and master key moved to “Advanced”.
- Before updating the Windows app, unsaved text is written and changes are sent to the server.
## 0.8.0 · 17.11.2026
### Added
- Windows app auto-update: at launch (and every 4 hours) a new version is checked, a “New version available” panel appears with “Update” and “Later” buttons.
- In “About” (in the Windows app): a “Check for updates” button and the update state.
### Changed
- The Windows build no longer carries the updates folder inside.

## 0.7.0 · 17.11.2026
### Added
- The web part version and the changelog inside the app: the settings menu → “About”.
- A QR code and a “Share” button for connecting a new device to sync.
- A step-by-step connection guide in the “Sync” dialog.
### Changed
- The text field: the cursor is always visible above the bottom bar, and there is spare scroll below the text.
### Fixed
- When text reached the bottom edge of the window, new lines were typed below the visible area.

## 0.6.0 · 17.11.2026
### Added
- Auto-sync: at launch, after changes, every 8 seconds in an open window and once a minute in the background.
- Connecting a new device with a one-time code or link, without the master key.
- A list of connected devices with the ability to disconnect.
### Fixed
- Sync hanging: a request to the server has a 20-second timeout.

## 0.5.1 · 17.11.2026
### Fixed
- The old offline cache could show an outdated page (an empty window after an update). Now the page is always taken from the network first.

## 0.5.0 · 17.11.2026
### Added
- Sync between devices through your own Cloudflare server (the “Sync” module).
- The web version on Cloudflare with HTTPS: https://mynote.mvoron.workers.dev, it can be installed as a PWA.
- Deletion spreads to all devices; on a conflict the newer change wins.

## 0.4.1 · 17.11.2026
### Fixed
- A long title was cut off, and a long note text might not be displayed.
- The lime focus frame around text fields.
- The JSON backup was not created (a `rune_outside_svelte` error).

## 0.4.0 · 17.11.2026
### Added
- A new design: the “Paper” and “Ink” system, the “Bead” icon pack, the Onest and Literata fonts.
- A phone shell (dock, swipe actions, sheets) and a PC shell (tabs, a collection tree with lines, a list, a “Details” panel).
- Selection menu: a bubble on the phone, a context menu on PC.
- Saving selected text (.txt, .docx, .md) and a new note from a fragment.
- Trash with auto-clean after 30 days.

## 0.3.0 · 17.11.2026
### Added
- The module system with the “Clean paste” and “Word counter” modules.
- The command palette (Ctrl+K), checklists, internal links `[[Name]]`, sorting, duplicating a note.
- The `meta` field for module data and a file store (API).

## 0.2.0 · 17.11.2026
### Added
- The editing bar: formatting, clipboard, emoji.
- Collection colors and connection lines in the tree.
- Saving a note as .txt, .docx and .md; importing .docx.
### Changed
- The side menu on the phone became slide-out with a close button.

## 0.1.0 · 17.11.2026
### Added
- The core: notes, nested collections, tags, search, pinning, archive and trash.
- Export to Markdown (ZIP) and a JSON backup, importing .md, .txt, .json.
- Offline operation (PWA).
