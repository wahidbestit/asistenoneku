<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- AI calls (chat, TTS, STT, live voice) run only in server modules under `src/lib/server/` and `src/lib/live-relay.server.ts`; default model IDs live in `src/lib/server/config.server.ts`, and user-selectable models live in `src/lib/model-options.ts`, which the server uses as a whitelist (unknown saved values fall back to the default).
- Daily per-user credit quota: rules (limit, costs, WIB day start) live in `src/lib/usage.ts`; servers charge through the security-definer `consume_credits` RPC before each AI action, and `usage_events` is read-only for users so the quota cannot be reset client-side; failed AI actions that produced nothing are refunded server-side via the admin client (`refundCredits`), never through a user-callable RPC.
- Server routes under `src/routes/api/` verify the Supabase bearer token with `authenticateRequest` before any AI call or data access; the live relay verifies the token sent in the first `app.start` message because browser WebSockets cannot send headers.
- Chat history is stored per thread as AI SDK `UIMessage` parts; the model receives text, recent user-uploaded images (signed URLs from the private `chat-media` bucket, videos as extracted frames) and short notes for past tool results, never raw reasoning/tool items, so stateless Responses calls stay valid.
- Media in chat is stored as `media:<storage path>` file parts and assistant tool outputs (`buat_gambar`, `cari_gambar`, `cari_video`, `buat_video`); videos are generated as tracked jobs and copied into private storage when finished because gateway downloads expire.
- The assistant face is an SVG/photo component animated via `requestAnimationFrame` reading a shared `levelRef`, so audio-driven animation never triggers React re-renders.
- Persona prompts are built in `src/lib/assistant-options.ts` and shared by text chat and live voice so both modes stay consistent.
