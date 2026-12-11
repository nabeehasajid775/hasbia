# Hasbia: notes for AI coding tools

@AGENTS.md

- Product: Hasbia (never rename it). A private shared space for couples and friends. Photobooth and shared Room are central; Plans, Memories and Playground (incl. Creature Lab) plug in as item kinds.
- Stack: Next.js 16 App Router + TypeScript + Tailwind 4, Supabase (Auth, Postgres RLS, Storage, Realtime) via @supabase/ssr; local stack with `npx supabase start`. Keep it zero-cost.
- Data model: everything in a Space is a row in `items` (kind + jsonb data). Add a feature by adding a kind and a Zod schema, not new tables, unless Postgres needs real columns. Schema in `supabase/migrations/`.
- Booth code: pure canvas logic in `src/lib/booth/`, UI in `src/components/booth/`. Browser-only components load through `ClientOnly.tsx` (ssr: false).
- Style: warm scrapbook, not a dashboard. Theme tokens live in `src/app/globals.css` (`paper`, `ink`, `rose`, `apricot`, `butter`, `sage`, `lilac`; `font-display` = Fraunces). Use `.btn`, `.btn-primary`, `.btn-ghost`, `.paper-card`.
- Check work with `npx tsc --noEmit`, `npm run lint`, `npm run build`.
- Auth: server code uses `createClient()` from `src/lib/supabase/server.ts` (acts as the user, RLS applies); client code uses `src/lib/supabase/client.ts`. `src/proxy.ts` refreshes the session and guards `/spaces`, `/s/*`, `/me`.
- Cache Components is on: anything reading cookies/params goes inside `<Suspense>`; the server Supabase client calls `io()` because it reads the clock.
- Space pages: `getSpace()` returns null for non-members; the `/s/[id]` layout then shows the not-found page and skips children. Add a Space tab in `SpaceDock.tsx` only when its module works end to end.
- Room wall: `src/components/room/`. Items with a `wall` position are on the wall; data shapes are Zod schemas in `src/lib/items/schemas.ts`. Realtime DELETE events cannot be filtered by space, so subscribe to them unfiltered and ignore unknown ids.
- Plans: `events` table (real columns for times; `plan` jsonb parsed by `src/lib/plans/events.ts`). Bucket list items are `items` with kind `bucket`. UI in `src/components/plans/`.
- Memories: client-loaded (`src/lib/memories/model.ts`, `src/components/memories/`). Sealed rows are invisible to others by RLS, so the UI learns about them from the `sealed_teasers(sid)` RPC (who/when, never content) plus a members-only broadcast "poke" on `space:<id>:memories`; it reloads when the next unlock time passes.
- Playground: `src/lib/games/client.ts` (`useGameSession`: `act()` runs the reducer and saves via `game_apply` with retry on `version_conflict`; `reveal(round)` opens private turns). One screen per game in `src/components/play/games/`, registered in `views.ts`.
- Tests: `npm test` (games), `npm run db:test` (RLS, needs local stack), `npm run test:e2e` (Playwright, needs local stack + app).
