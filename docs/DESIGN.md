# Mnemos Note design: what is implemented

🇺🇦 [Українська версія](DESIGN.uk.md)

Source: the “Mnemos Note — interface design” canvas (the “Paper” and “Ink” system, the “Busyna” icon set, phone and desktop screens, selection menu, module slots).

## System
- **Tokens** in `src/app.css`: `--bg --fl --fl2 --bd --ink --ink2 --mk --onmk --inv --oninv --hv --dg --scr --sh --sh2`; for fields and buttons `--cbd --cfield --cbtn` (they stand out from the card behind them). Light “Paper”, dark “Ink”, “auto” follows the system.
- **Fonts:** Inter by default (or Source Sans, Golos Text, system, Onest); notes use the interface font or Literata. All are bundled and work offline.
- **Windows and prompts:** only the app's own (`core/ask.svelte.ts`), no system confirm/prompt/alert.
- **Icons:** `src/ui/icons.ts` + `Icon.svelte`.
- **Folder palette:** `src/core/hues.ts` (the dark theme shows the dark counterpart).
- **Principle:** islands instead of bars, one soft accent, radii 8 / 12 / 20 / 28, motion 160 ms, `prefers-reduced-motion`.

## Shells
| Shell | When | Files |
|---|---|---|
| Phone | width up to 900 px | `Phone.svelte`, `PhoneList`, `PhoneTree`, `PhoneEditor` |
| Desktop / browser / Windows | from 900 px | `Desktop.svelte`, `DeskSidebar`, `DeskList`, `DeskEditor` |

Shared: `EditorBody` (title, properties, text), `TreeNode`, `ContextMenu` (one menu everywhere), `SelectionBubble` (phone), `DetailsPanel`, `Palette`, `ModulesDialog`, `Picker`, `EmojiPopover`.

## Selection menu
- Phone: a bubble under the selection: cut, copy, paste, “Save ›” → note, .txt, .md, .docx.
- Desktop: context menu (right click): clipboard, formatting, “Save as…” (submenu), a “Module” group.

## Module slots
Toolbar button, menu item, status chip, details section, palette command. Up to two module buttons are visible on the toolbar, the rest go to “More”.

## Windows app (Tauri)
- Folder `src-tauri/`: Tauri 2, a window without the system title bar (`decorations: false`), the same web part as in the browser.
- Own title bar `src/ui/TitleBar.svelte`, shown only inside Tauri (`__TAURI_INTERNALS__`).
- Development: `npm run tauri dev`. Build: `npm run tauri build -- --no-bundle` (exe only) or `-- --bundles nsis` (installer).
- Output: `src-tauri/target/release/mynote.exe` and `src-tauri/target/release/bundle/nsis/`.
- Built for the Rust target `x86_64-pc-windows-gnu` (MinGW). A manifest warning while linking does not affect the app.

## Differences from the canvas
- The 600–900 px range shows the phone shell.
- The order of module buttons cannot be changed yet.
