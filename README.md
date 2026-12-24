# Meet the People

Purpose-based people meeting platform. Main target: **Business / Startup / Product Idea**.
All categories present (unlimited, admin can add), public identity by default, hidden mode
per conversation with helper consent, Bangladesh/Global scope switch, free.

## Run locally
    node server.js        # http://localhost:3000
    node test.js          # 32 end-to-end tests

## Deploy (Render free)
New Web Service from this GitHub repo, runtime Node, start `node server.js`.
Env vars: `ADMIN_USER`, `ADMIN_PASS` (change it), `AI_API_KEY` (owner pastes his own key
for the AI Consultant; optional `AI_API_URL`, `AI_MODEL`). No card, no domain needed:
service gets a free `*.onrender.com` URL.

Admin: `/#/admin` (default user `meetboss`, password from `ADMIN_PASS`).

Note: data is stored in `data.json` on the server disk. On Render free tier the disk is
ephemeral across deploys/restarts — move to Supabase Postgres before real user growth.

## Email verification (required)
Registered users must verify email before Talk Now / chat. Guest entry stays open.
Set in Render env (owner only, never in chat): `SMTP_HOST`, `SMTP_PORT` (587 STARTTLS
or 465 TLS), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`, optional `APP_URL`.
Until SMTP is set, no real email is sent — Admin → Email settings shows pending users
with their verification link/code, editable verification/welcome/password-reset
templates (`{{name}} {{link}} {{code}}`), SMTP status (password masked) and test-send.
