# Hasbia

A cosy shared space for couples and friends: take photo strips together, pin them to a wall that is only yours, leave letters that open on the right day, plan date nights and play little games.

Product architecture: see the "Hasbia product architecture" doc in the project.

## Start here: use Hasbia with your friends

Friends on other phones and laptops need a public address, so Hasbia has to run online. It's free, takes about 20 minutes, and you do it once:

1. **Database (Supabase):** follow "Setting up hosted Supabase" below. This creates the database, logins and photo storage, and loads Hasbia's tables.
2. **Website (Vercel):** follow "Deploying (free)" below. You get an address like `https://hasbia-yourname.vercel.app`.
3. **Tell Supabase your address:** Supabase dashboard > Authentication > URL Configuration. Put your Vercel address in **Site URL**, and add `https://<your-address>/**` under **Redirect URLs**.
4. Open your address, sign up, create a Space, then use **Make an invite link** and send it to your friends.

If you only want to try it on your own computer first, see "Run it on your computer".

## What works today

Tested end to end against a real local Supabase with separate browser users (see "Tests" below).

- **Accounts**: sign up, sign in, sign out (`/signup`, `/login`). Pages for Spaces need you signed in; you're sent back where you were going after signing in.
- **Profile** (`/me`): name, short bio, colour, and a profile photo (cropped in the browser, stored in private Supabase Storage).
- **Spaces** (`/spaces`): create as many as you like. Pick who it's for (couple, best friends, long distance, siblings, family, friend group) and its size: a **duo** (2 people) or a **group** (up to 12).
- **Invite links**: make a link in the Space, copy or share it. The person opens it, signs up or signs in, and joins. Links expire (1 to 30 days) and have a use limit; full Spaces refuse new joins.
- **Inside a Space** (`/s/<id>`): your Space's header with a Space switcher and members, and the dock (Room, Booth, Plans, Memories, Play, Settings).
- **Your Room** (the Space's home): a shared wall. Add sticky notes (6 colours), photos with captions (shrunk in the browser, stored privately), doodles (pens, sizes, undo) and stickers. Drag anything to arrange it. Tap an item to react (6 emoji), comment, pin it as a memory, edit your note, or remove it (author, or the Space owner). Pinned memories show in a row above the wall. Everything updates live for everyone in the Space through Supabase Realtime, with a "2 here now" presence badge and a Connecting/Offline state.
- **Plans** (`/s/<id>/plans`): a shared calendar for the Space. Add a plan (date night, hangout, call, trip, birthday, anniversary, occasion, other) with a time or all-day date, place, link, notes and a to-do list. Birthdays and anniversaries repeat every year. The next plan gets a big live countdown; the rest are listed under "Coming up". Month view (Monday first) with each day's plans; tick to-dos and mark plans done. A shared **bucket list** with a progress meter that shows who ticked what. **Ideas & picker**: 24 date and hangout ideas, filtered by category, "works apart" and free, sorted for your kind of Space, with a "Surprise us" spinner; send any idea to the calendar (with its steps as to-dos) or the bucket list. All of it updates live for everyone. Any member can edit a plan; only whoever added it, or the owner, can delete it.
- **Memories** (`/s/<id>/memories`): your shared story.
  - **Timeline**: photos and notes from the Room, booth strips, opened letters and capsules, finished plans and bucket-list wins, grouped by month. Add an old photo or a note with the date it happened; the author can change that date later. Filters, "On this day" from earlier years, reactions and comments on everything.
  - **Coming up to celebrate**: birthdays, anniversaries and occasions from Plans in the next 60 days ("turns 26", "3 years"), each with a "Write for it" button that starts a letter sealed until that day. These reminders are in the app only; there are no emails or push notifications yet.
  - **Letters**: write to everyone or to chosen people, on coloured paper. Seal a letter until a date and time: nobody else can read it before then (enforced by the database, not just hidden in the page). The people it's for see "A sealed letter from Hana · in 2d 4h", and it opens on their screen at that moment without a refresh. A letter addressed to someone else is never shown to you, even after it opens.
  - **Time capsules**: pick an opening date; everyone adds notes and photos. Until it opens, each person sees only what they added plus a count ("3 things inside from 2 people"). After it opens, everyone sees everything and nothing more can be added.
  - **Collections**: shared albums (any member can add or remove memories).
- **Playground** (`/s/<id>/play`): 10 real-time games for everyone in the Space. Start one from the shelf; others see it under "Happening now" and join; the host presses Start. Draw & Guess, Would You Rather, Creature Lab, Quick Quiz, Spin the Wheel, How Well Do You Know Me?, Tic-Tac-Toe, Emoji Guessing, Word Association and Finish the Story. Secret things (the word to draw, picks and answers before a reveal, Creature Lab parts) are stored so other players' browsers can't read them until the reveal. Moves are saved with a version check, so two people pressing at once can't break a game. Finished games show under "Recent games" with the winner; a Creature Lab creature can be pinned to the Room.
- **Settings** (`/s/<id>/settings`): rename, theme (7 themes), duo/group size, nickname, invite links (make, turn off), remove members (owner), leave, delete (owner, type the name to confirm). If the owner leaves, the longest-standing member becomes owner; the last person to leave deletes the Space.
- **Privacy**: Row Level Security in Postgres. People only see Spaces they belong to, and the profiles of people they share a Space with. A non-member opening a Space link sees "Nothing here for you".
- **Photobooth**: live camera, countdown, filters, layouts, frames, stickers.
  - Solo, no account (`/booth`): strips save on this device (`/booth/collection`).
  - In a Space (`/s/<id>/booth`): **Save to <Space>** uploads the strip privately and, if "Also stick it on the Room wall" is ticked, pins it to the wall. The Space's **Collection** (`/s/<id>/booth/collection`) shows every member's strips by month, live as they're added, with download, wall on/off and delete (taker or owner). Strips saved on this device earlier can be copied in with **Add strips from this device**.
  - **Live booth** (`/s/<id>/booth/live/<session>`): take photos together from different places. Start one from the Booth page; others in the Space see "<name>'s live booth · Join". Up to 4 people see each other's cameras live (WebRTC, peer to peer; Supabase only carries the "who's here" and connection setup messages on a private, members-only channel). The host picks a layout (side by side, stacked, or a 3-photo strip) and a filter, and starts a countdown that's clock-synced on every screen. Each person's own camera takes their frame at the same moment; the host combines them and sends the result to everyone, and each person can decorate and save their copy to the Space. Shows Connecting / Reconnecting / Couldn't connect per person, and tells you when someone leaves.

## Run it on your computer

You need:

- **Node.js 20 or newer** (`node -v` to check).
- **Docker Desktop**, running. The Supabase CLI uses it to run the database, login and storage on your machine. Download it from docker.com, install, open it once, and wait until it says "Engine running".

Then, in this folder:

```bash
npm install
npx supabase start        # first run downloads images, takes a few minutes
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000 and click **Get started**. `npx supabase start` prints the local URL and keys; `.env.example` already holds the CLI's standard local values, so you normally don't need to edit `.env.local`.

Useful extras while developing:

- Local database dashboard (Supabase Studio): http://127.0.0.1:54323
- Emails the app would send (Mailpit): http://127.0.0.1:54324
- `npm run db:reset` re-creates the local database from `supabase/migrations/` (wipes local data).
- `npx supabase stop` stops the local stack when you're done.

The camera only works on `localhost` or `https://`, so to try the booth on your phone, deploy it (below) instead of opening your laptop's IP address.

### Live booth on strict networks (optional TURN server)

Video goes directly between browsers using free public STUN servers, which works on most home Wi-Fi and phones. Some networks (offices, schools, some mobile carriers) block direct connections; then the tile says "Couldn't connect". To fix that, use a TURN relay. Metered.ca and Cloudflare Calls both have free tiers. Put its details in `.env.local` (and in Vercel):

```
NEXT_PUBLIC_TURN_URL=turn:your-turn-host:3478
NEXT_PUBLIC_TURN_USERNAME=...
NEXT_PUBLIC_TURN_CREDENTIAL=...
```

## Tests

- `npm test`: unit tests for the game rules (Vitest).
- `npm run db:test`: the Row Level Security script. It signs in as three users (two members and an outsider) and checks what each can see and change. Needs `npx supabase start` and a fresh `npm run db:reset`.
- `npm run test:e2e`: browser tests (Playwright) with separate users: sign up, create a duo, invite by link, outsider blocked, group Space, rename, leave, ownership hand-off, delete, sign in again; profile and photo upload; the live booth (two browsers with simulated cameras see each other, shoot side-by-side and 3-photo strips together, and handle someone leaving); the booth in a Space (shooting with Chrome's fake camera, the other member seeing the strip in the collection and on the wall); and the Room, where two members add notes, photos, doodles and stickers, react, comment, pin, drag, edit and delete, each seeing the other's changes live. Needs the local stack running. First time only: `npx playwright install chromium`.
- `npx tsc --noEmit`, `npm run lint`, `npm run build`.

## Project layout

```
src/app/                    pages (Next.js App Router)
  (auth)/                   /login, /signup and their server actions
  auth/callback/            finishes email-confirmation links
  spaces/                   your Spaces list + create
  join/[code]/              invite landing page
  me/                       profile
  s/[id]/                   inside a Space: layout (header + dock), room, settings, booth
src/proxy.ts                refreshes the login cookie and guards signed-in pages (Next 16's "middleware")
src/lib/supabase/           browser + server clients, generated database types
src/lib/spaces/             vibes, sizes, themes, and Space queries
src/lib/booth/              photobooth logic (canvas)
src/lib/games/              Playground game rules (pure TypeScript, unit tested)
src/components/             booth UI, header, avatars, form pieces
supabase/migrations/        database schema, run in order
supabase/tests/policies.sql security tests
e2e/                        Playwright browser tests
```

## Setting up hosted Supabase (for deploying)

1. Go to https://supabase.com, sign in with GitHub, click **New project**. Name it `hasbia`, make a strong database password (save it in a password manager), pick the region closest to you. The free plan is fine.
2. Put the schema in. Easiest: in this folder run `npx supabase login`, then `npx supabase link` (pick your project, enter the database password), then `npx supabase db push`. It applies every file in `supabase/migrations/` in order.
   Alternative without the CLI: open **SQL Editor** in the dashboard and run each file in `supabase/migrations/` one by one, oldest first.
3. Open **Project Settings > API**. Copy the **Project URL** and the **anon / publishable key** into `.env.local` (and later into Vercel). Never use the `service_role` / secret key in this app.
4. Open **Authentication > URL Configuration**. Set **Site URL** to your deployed address (for example `https://hasbia.vercel.app`). Under **Redirect URLs**, add `https://hasbia.vercel.app/**` and `http://localhost:3000/**`.
5. Email confirmation is on by default in hosted projects: people get a "confirm your email" link, which lands on `/auth/callback` and signs them in. Supabase's built-in email sender only sends a few emails per hour; for real use, set up custom SMTP under **Authentication > Emails** (Resend has a free tier).

Free projects pause after a week with no activity. Open the dashboard and click **Restore** if that happens.

## Deploying (free)

1. Push this repository to GitHub.
2. Go to https://vercel.com, sign in with GitHub, **Add New > Project**, pick the repo, click **Deploy**. 
3. Under **Settings > Environment Variables**, add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` from your hosted Supabase project, then redeploy.

Vercel's free Hobby plan is for non-commercial use. Before charging money, move to Vercel Pro or Cloudflare Workers.
