# sr-project

SR Investment project built with React, Vite, Supabase, and Tailwind CSS.

## Development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

The project uses React with Vite and Oxlint. Supabase migrations and the live support Edge Function are located in `supabase/`.

### Server environment variables

Copy `.env.example` to `.env.local` for local development and set the real values. The `SUPABASE_SERVICE_ROLE_KEY` is server-only and is required by the Forgot Password reset endpoint (`/api/auth/reset-password`). Never expose it through a `NEXT_PUBLIC_` variable or commit it to GitHub. In production, add it in the hosting provider's server environment variables and redeploy.
