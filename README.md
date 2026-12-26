# CAMPUSIQ 2.0

React + Vite frontend, Supabase authentication/database, and a Vercel serverless Gemini endpoint.

## 1. Configure environment variables

Create a local `.env` file from `.env.example` and fill in:

- `VITE_SUPABASE_URL`: Supabase Project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: Supabase publishable key (or legacy anon key).
- `GEMINI_API_KEY`: Google AI Studio key. This is server-side only; do not add a `VITE_` prefix.

For Vercel, add all three values in **Project → Settings → Environment Variables** for Production (and Preview if needed), then redeploy.

## 2. Configure Supabase database

In Supabase, open **SQL Editor → New query**, paste `supabase-schema.sql`, and run it. It creates the `profiles` and `tasks` tables and enables row-level security so users can access only their own rows.

## 3. Configure email authentication and password reset

In Supabase, open **Authentication → URL Configuration**:

- Set **Site URL** to your deployed Vercel URL, e.g. `https://YOUR-PROJECT.vercel.app`.
- Add these **Redirect URLs**:
  - `https://YOUR-PROJECT.vercel.app/**`
  - `http://localhost:5173/**`

The app's **Forgot password?** link uses Supabase's built-in `resetPasswordForEmail` email flow. The recovery link redirects to `/reset-password`; the app then updates the password with Supabase Auth. You do not need Resend for the basic free-tier flow. Supabase's built-in email service has sending/rate limits and is intended for testing; configure custom SMTP if you need dependable production delivery.

## 4. Run locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env
# Fill in .env
npm run dev
```

The Gemini API route is a Vercel Function. For local testing of `/api/ai`, use Vercel CLI (`npx vercel dev`) and configure the same environment variables.

## 5. Deploy

Push the project folder contents to the GitHub repository connected to Vercel. Set the Vercel **Root Directory** to the folder containing this `package.json` (normally `./` if the repository contains these files at its root). Vercel build settings:

- Build command: `npm run build`
- Output directory: `dist`

`vercel.json` includes a SPA fallback so direct visits and Supabase redirects to `/reset-password` resolve to the Vite app. The `/api/ai` serverless function remains at its API path.

## Security and limitations

- Never commit `.env`, `.env.local`, API keys, Supabase service-role keys, `.git`, `node_modules`, or `dist`.
- The Supabase publishable/anon key is designed for client use; database security depends on the included row-level security policies.
- The Gemini key is read only by `api/ai.js` from `process.env.GEMINI_API_KEY`.
- Study Materials supports uploading `.docx`, `.xlsx`, `.xls`, `.csv`, `.txt`, and `.md` files or pasting lecture notes (stored locally per signed-in user in the browser).
- AI Study can optionally include your uploaded study materials as context when chatting with Gemini, and can extract explicit dated deadlines into My Planner.
