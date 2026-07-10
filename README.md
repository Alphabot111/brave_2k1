# For You ❤️

A private website: invited people each answer a few thoughtful questions, read a letter from you, and can write one back. Supports one Admin and up to three separate User accounts, each with fully private answers and letters.

## Setup

```bash
npm install
npm start
```

Then open **http://localhost:3000**.

The SQLite database and session store are created automatically on first run, in the `data/` folder.

## How registration works

- Up to **4 accounts total** can exist: **1 Admin + 3 Users**.
- Registration requires the invitation code (default: `FOREVER2026`, changeable in `.env` or later from `/admin/settings`).
- The username **`Linus`** is reserved for the one Admin account. Anyone else who registers becomes a regular User, up to 3 of them.
- Once all 4 slots are filled, registration is permanently disabled.
- Each User's questionnaire answers and letter are completely private to them — no User can see another User's answers or letters, only the Admin can.

## The flow (for each User)

1. Log in.
2. Answer the questionnaire, one question at a time (autosaves as they type).
3. Read "For You" — the love letter (same letter, authored by the Admin, shown to every User).
4. Read "Thank You" — the appreciation letter.
5. Write a letter back (private to them).
6. See a one-time "Thank You" confirmation page.
7. Every login after that goes straight to **My Letters**, where they can reread both letters and edit their own letter any time.

## Admin (`/admin`)

Only the Admin account can access this — anyone else gets a 403.

- **Overview** — registration status across all Users, aggregate questionnaire/letter progress, and **Active User Session** (online/offline status, login time, last activity, and a Force Logout button per User).
- **Answers** — pick a User from the list to view their questionnaire answers: searchable, printable, exportable as JSON.
- **Letters** — pick a User from the list to read, edit, or delete their letter.
- **Users** — profiles, login history, completion status for everyone.
- **Settings** — change the invitation code, change the Admin password, edit the "For You" letter text.

### Session management

The Admin can force-log-out any currently online User from the Overview page. This immediately destroys that User's server-side session — they're redirected to the login page (with a "Your session has ended" message) the moment their browser next checks in, and they must log back in with their own password. It does not let the Admin access a User's account or see their password.

## Configuration

Environment variables (see `.env`):

| Variable | Description |
|---|---|
| `PORT` | Port to run the server on (default 3000) |
| `SESSION_SECRET` | Long random string used to sign session cookies — change this before real use |
| `INVITE_CODE` | Initial invitation code (default `FOREVER2026`) |
| `NODE_ENV` | Set to `production` when deploying (enables secure cookies over HTTPS) |

## Editing the questions

The questionnaire lives in `utils/questions.js` — edit the `QUESTIONS` array to add, remove, or reword questions. Each entry needs a unique `id`, a `section`, a `type` (`text` or `textarea`), and a `prompt`.

## Security notes

- Passwords are hashed with bcrypt (12 rounds).
- Sessions are stored server-side in SQLite (`connect-sqlite3`), signed with `SESSION_SECRET`.
- Helmet sets standard security headers; a Content-Security-Policy is enabled.
- Login and registration are rate-limited.
- All form input is validated server-side with `express-validator`.
- Each User's data is scoped strictly to their own account id in every query — one User can never view or edit another User's answers or letter.
- Set `SESSION_SECRET` to a real random value and run behind HTTPS with `NODE_ENV=production` before sharing this with anyone.
