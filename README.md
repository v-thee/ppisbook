# PPISBOOK

A fictional social network built with plain HTML, CSS, vanilla JavaScript and Supabase (static-hosting friendly, works on GitHub Pages).

## Folder structure
- Pages: `index.html` (feed + stories), `login.html`, `register.html`, `profile.html`, `friends.html`, `messages.html`, `settings.html`
- `css/` — style, glass, auth, feed, profile, messenger, responsive
- `js/` — config (Supabase keys), app (shared navbar/helpers), auth, feed, demo-data (default posts), stories, social (friend requests), friends, profile, settings, messenger
- `sql/supabase_setup.sql` — tables, RLS, storage buckets/policies, realtime
- `sql/stage6_messenger_profile.sql` — upgrade migration for existing projects
- `assets/images/` — `ppisbook-logo.png`, `pfp-1..10.png`, `minghao-photo1..4.png`, `shared-post1.png`

## Supabase setup
1. Open your project > **SQL Editor** > **New query**.
2. Paste all of `sql/supabase_setup.sql` and click **Run**.
   If your Supabase project was set up earlier, also run `sql/stage6_messenger_profile.sql` to add Messenger upgrades, follower counts, and custom follower display counts.
3. **Authentication > Providers > Email**: for easy testing, turn OFF "Confirm email" so new accounts can log in immediately.
4. **Authentication > URL Configuration**: set Site URL to your GitHub Pages URL (and add `http://localhost:8000` for local testing).
5. **Storage**: the SQL creates the four buckets; check they appear under Storage.

## Run locally
```
python -m http.server 8000
```
Open http://localhost:8000/login.html (don't open the files by double-clicking).

## Deploy on GitHub Pages
Push the project to a repo > Settings > Pages > Deploy from branch `main` / root. Open `https://<user>.github.io/<repo>/login.html`.