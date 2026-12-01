# PPISBOOK

A fictional social network built with plain HTML, CSS, vanilla JavaScript and Supabase (static-hosting friendly, works on GitHub Pages).

## Folder structure
- `index.html`, `login.html`, `register.html` — pages (`profile.html`, `messages.html` are added in later stages)
- `css/` — style.css (design system + loader), auth.css, feed.css, responsive.css
- `js/` — config.js (Supabase keys), app.js (shared helpers/navbar), auth.js, feed.js
- `sql/supabase_setup.sql` — tables, RLS, storage buckets/policies, realtime
- `assets/images/ppisbook-logo.png` — your logo (a built-in fallback logo is used if missing)

## Supabase setup
1. Open your project > **SQL Editor** > **New query**.
2. Paste all of `sql/supabase_setup.sql` and click **Run**.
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