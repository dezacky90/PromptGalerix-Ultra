# Project memory

## Product intent & audience

- Web app built with Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons.
- Backend: Supabase (database + auth). App has login functionality and a guest/visitor screen.
- Audience and product domain not yet specified.

## Brand personality & voice

- Assistant communicates with the user in Malay (Bahasa Malaysia) when the user writes in Malay.

## Visual design & UX direction

- No design context inferred yet beyond the stack defaults (Tailwind CSS, Lucide React).
- Authoritative global design instructions live in `.bolt/prompt`.

## Decisions, constraints & rationale

- Stack: Vite + React, JSX syntax, Tailwind CSS classes, React hooks, Lucide React for icons.
- Avoid installing additional UI theme or icon packages unless explicitly requested.
- Supabase client must be created safely with fallback when env config is missing; app must not crash on startup if DB connection is unavailable.
- Guest/home screen must render even without Supabase connection; data-fetch failures should not blank the entire screen.
- Production build verified passing after fix.

## Open questions & assumptions

- White screen issue resolved: root cause was app crashing when Supabase connection config was missing/empty.
- Features requiring the database will not display data until Supabase env variables are configured.
- Product purpose, target users, and visual direction still unknown.