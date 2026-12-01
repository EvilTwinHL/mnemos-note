# AI connector

🇺🇦 [Українська версія](AI-CONNECTOR.uk.md)

Lets an AI program (Claude, ChatGPT, Gemini and other [MCP](https://modelcontextprotocol.io) clients) work with the notes you open to it. It is part of the sync server, **off by default**, and does nothing until you turn it on.

## Turn it on
1. Settings → Modules → enable **AI connector**, then switch **Connector is on**.
2. Choose the rights and the folders. A single folder or note can also be opened or closed from its menu (“AI access…”).
3. Connect a program:
   - **Claude, ChatGPT:** add a custom (MCP) connector with the address `https://<your-sync-server>/mcp`. A page of your server opens; enter the one-time code from “Get a code”.
   - **Claude Code, Gemini CLI and others that accept a header:** “Create a key”, then pass `Authorization: Bearer <key>`.

For example, in Claude Code:

```bash
claude mcp add --transport http mnemos https://<your-sync-server>/mcp --header "Authorization: Bearer <key>"
```

Whether the Gemini or ChatGPT apps offer custom connectors depends on your plan and country.

## Rights
| Right | Default | Tools | What to keep in mind |
|---|---|---|---|
| Read and search | on | `list_folders`, `search_notes`, `get_note` | What it reads goes to the company that runs the AI |
| Diary and events | off | `get_diary` | Regardless of open folders |
| Shared: read and fill | off | `get_shared`, `add_shared`, `update_shared` | The other person writes there too: agree on it with them. The AI cannot delete |
| Create notes | on | `create_note` (tag `ai`) | |
| Edit notes | off | `append_to_note`, `replace_in_note` | The previous text stays in “Previous versions” |
| Organize | off | `organize_note` | Move, tags, pin, archive |
| Move to trash | off | `trash_note` | Never deletes permanently |

No folder is open by default.

## What the AI never gets
- Notes protected with a password, notes in the trash, notes kept only on a device.
- The content of pictures, recordings and attached files (only their names).
- Settings, the account, other profiles, share links.
- Anything on a profile with [end-to-end encryption](ENCRYPTION.md): the server cannot read it, so the connector is unavailable (enabling encryption disconnects all programs).

## Safety
- Keys are stored on the server only as hashes. A connection can be revoked at once; turning the connector off stops all of them.
- Sign-in returns only to the sign-in addresses of Claude, ChatGPT and Gemini Enterprise, or to a program on your own computer. A self-hosted server can add its own full addresses in `AI_REDIRECTS` (comma separated).
- Text written by the AI cannot make the app load anything from the internet: external pictures become ordinary links.
- A user removed by the administrator loses AI access too. Sign-in code attempts and program registrations are rate limited per address.
- Diary pages stay behind the diary right even in subfolders or when moved elsewhere.
- The activity log shows which program did what (without note texts); it keeps the last 1000 actions and can be downloaded as CSV.
- **Prompt injection:** text copied from a website or a letter may contain instructions aimed at the AI. Give no more rights than you need.

## For developers
`worker/src/ai.ts` (MCP over Streamable HTTP, OAuth 2.1 with PKCE and dynamic client registration), `worker/src/ai-tools.ts` (tools), `src/core/ai-access.ts` (visibility rules shared with the app), `src/modules/ai/` (settings), migration `worker/migrations/005-ai.sql`. Tests: `worker/test/ai-access-test.ts` and, against `wrangler dev --local`, `worker/test/ai-test.ts`.
