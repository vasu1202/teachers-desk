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

## Workspace architecture

- Register every optional tool in `src/app/featureRegistry.ts` with a lazy component and shared `FeatureProps`; navigation and resource actions derive from the registry so plugins do not require shell changes.
- Keep signed-in workspace snapshots in Lovable Cloud with optimistic revisions and account-scoped local caches; verification mode stays local, and raw uploaded binaries are never persisted. Why: cross-device saves must not mix accounts or overwrite newer work.
- Keep document, slide, and dictation generation as pure feature-local functions so their content and timing constraints can be tested independently; isolate browser-only PPTX/OCR/PDF libraries behind user actions.
- Keep verification-mode local trials separate from authenticated account entitlements; local cart selections and reminder dates must never grant private cloud access or paid privileges.
- Keep language, cart and the bounded job queue in shared providers; centralize trial, pricing and vault policies in the app configuration so every tool uses the same rules.
- Preserve original legacy storage keys and import readable history additively; explicit backup restore is the only flow that replaces user workspace data.
- Use recent source fingerprints for deterministic generation variants, and parse assessment samples before generating so their allocation cannot be replaced by generic headings.

- Sample-based generation goes through `src/core/sampleSkeleton.ts`: keep the sample's lines, markers, indentation and mark tags and swap content only; bullet levels are encoded as two leading spaces per level so editing keeps the hierarchy.
- Subscription end dates are written only by server-side payment confirmation (one month, no stacking); client cart state never sets entitlement dates.
- OCR workers are cached per language in `extractFile.ts`; the pdf.js worker is imported with `?url` so Vite bundles it.
- Question papers render through `src/core/PaperDocument.tsx` (screen and print) so title, header columns, rules and option grids match the sample; wrapped sample lines are dropped in `fillQuestionSkeleton`.
- TET papers are fetched by the fixed-list server route `src/routes/api/tet-paper.$id.ts` and drawn with pdf.js, because the source site blocks embedding.
- Full-screen presenting lives in `presentation-studio/FullscreenDeck.tsx`; full screen is requested directly from the click so browsers allow it.
- Per-tool subscriptions live in `student_profiles.tool_expiries` (feature id → end date), written only by the service-role `grant_tool_subscriptions` function (20 days); `hasActiveToolSubscription` in `accessRules.ts` is the single client check. Why: entitlements must never come from client state.
- Admin access is the `user_roles` table checked by `has_role`; the owner email is granted admin by a trigger once confirmed. Why: roles never live on profiles or in client code.

- Multi-resource assessments use feature-local `batch.ts` to keep each chapter separate; retain all prepared papers in the existing assessment draft and edit/export the selected paper. Why: chapters must never merge or disappear during bulk generation.
- Session activation reads the browser session before private RPC and retries only Unauthorized once; stale bootstrap/activation results must not overwrite a newer auth transition. Why: fresh browser login and sign-out must not race.
- Jobs & Reminders is not registered as a visible tool; keep the internal bounded preparation queue. Why: remove the unsupported tab without breaking generators.
