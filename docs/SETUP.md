# Setup

Everything here is a one-off. Until step 1 is done the app runs in local-only
mode. None of these steps has been run yet against a real project, so check
each as you go.

## 1. Supabase (accounts and sync)

1. Create a project at [supabase.com](https://supabase.com) (free tier).
2. Create the tables, one of two ways (not both):
   - **GitHub integration** (Project Settings → Integrations → GitHub): pick
     the repo, working directory `.`, deploy to production on, branch `main`.
     Each push to `main` then applies new files in `supabase/migrations/`.
   - **By hand:** SQL Editor, run `supabase/migrations/0001_init.sql`, then
     `0002_habits_focus_push.sql`.
3. Authentication → Sign In / Providers: turn **on** "Allow new users to sign
   up", and under Email turn **off** "Confirm email". People then make their
   own account from Tempo's sign-in screen and are signed in at once, with no
   email sent. (With "Confirm email" on, sign-up still works but each person
   must open an emailed link first, and the built-in mail allows only a few
   an hour.)
4. Authentication → URL Configuration: set Site URL to where the app runs
   (`http://localhost:5180` in development, the hosted address once deployed).
   Links in Supabase emails send people there.
5. Optional, since people can sign up themselves: Authentication → Users →
   Add user. Either **Create new
   user** with a password and "Auto Confirm User" ticked, or **Send
   invitation**: opening the emailed link lands on Tempo's "Set your password"
   screen. "Send password recovery" on a user does the same later. No custom
   mail server (SMTP) is needed, but Supabase's built-in mail only allows a
   few messages an hour.
6. Copy `.env.example` to `.env.local` and fill in the project URL and anon
   key (Project Settings → API). Restart `npm run dev`.

Check: sign in, add a task, see the row in the `tasks` table; open a second
browser, sign in, and watch a change appear in the other within a few seconds.

## 2. Hosting

Any static host works; the build output is `dist/`. On Vercel or Cloudflare
Pages: connect the GitHub repo, build command `npm run build`, output `dist`,
and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (and later
`VITE_VAPID_PUBLIC_KEY`) as build environment variables. HTTPS is required for
installing and for notifications.

## 3. Install on devices

- **iPhone:** open the site in Safari → Share → Add to Home Screen. Sign in
  inside the installed app.
- **Mac:** Safari → File → Add to Dock, or Chrome → Install.

## 4. Push reminders (optional)

Without this, reminders show only while Tempo is open. With it they arrive when
the app is closed. On iPhone this needs iOS 16.4+ and the app installed to the
Home Screen.

1. Create keys: `npx web-push generate-vapid-keys`.
2. Add the **public** key as `VITE_VAPID_PUBLIC_KEY` (in `.env.local` and on the
   host), then redeploy.
3. Set the function's secrets in the Supabase dashboard (Edge Functions →
   Secrets): `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (the app's
   `https://` address, or `mailto:you@example.com`) and `CRON_SECRET` (a long
   random string, for example from `openssl rand -hex 32`).

   The function itself needs no deploy step: the GitHub integration deploys
   `supabase/functions/send-reminders` on each push to `main` (seen 2026-12-29:
   it answers `401 unauthorized` until it is called with the secret). Without
   the integration, use the CLI: `supabase link`, then
   `supabase functions deploy send-reminders --no-verify-jwt`.

4. Schedule it every minute. In the SQL Editor (enable the `pg_cron` and
   `pg_net` extensions first under Database → Extensions):

   ```sql
   select cron.schedule(
     'tempo-reminders', '* * * * *',
     $$ select net.http_post(
          url := 'https://<project-ref>.supabase.co/functions/v1/send-reminders',
          headers := jsonb_build_object('Authorization', 'Bearer <CRON_SECRET>')
        ) $$
   );
   ```

5. In Tempo → Settings → Reminders → Turn on. The status line should read
   "Sent by push".

The private VAPID key, `CRON_SECRET` and the service-role key are secrets:
keep them out of the repo and out of any `VITE_` variable.
