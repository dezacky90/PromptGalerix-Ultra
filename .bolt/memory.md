# Project memory

## Product intent & audience

- Web app built with Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons.
- Backend: Supabase (database + auth). App has login functionality and a guest/visitor screen.
- Product is a **prompt management system**: admins can create/import prompts; visitors can browse.
- Admin features include bulk CSV import of prompts with a downloadable template.
- Payments: Stripe integration present and must not be removed.
- Audience: administrators (managing prompts) and general users/guests (viewing prompts).

## Brand personality & voice

- Assistant communicates with the user in Malay (Bahasa Malaysia) when the user writes in Malay.

## Visual design & UX direction

- Authoritative global design instructions live in `.bolt/prompt` (beautiful, production-worthy, non-cookie-cutter).
- CSV import modal includes a prominent "Muat turun templat CSV" button shown **before** file selection.
- CSV template columns: `title`, `subtitle`, `content`, `category`, `tags`, `ai_model`, `created_by`, `is_locked`, `image_url`.
- No additional visual design context inferred yet beyond stack defaults and `.bolt/prompt`.

## Decisions, constraints & rationale

- Stack: Vite + React, JSX syntax, Tailwind CSS classes, React hooks, Lucide React for icons.
- Avoid installing additional UI theme or icon packages unless explicitly requested.
- Supabase client must be created safely with fallback when env config is missing; app must not crash on startup if DB connection is unavailable.
- Guest/home screen must render even without Supabase connection; data-fetch failures should not blank the entire screen.
- CSV template download available client-side so admins can verify column format before uploading.
- Admin password policy simplified: minimum 6 characters only; no uppercase, number, or special symbol required. User prefers uncomplicated passwords.
- Stripe integration must be preserved; do not remove its code.
- Production builds verified passing after changes.

## Open questions & assumptions

- White screen issue previously resolved: root cause was app crashing when Supabase connection config was missing/empty.
- Features requiring the database will not display data until Supabase env variables are configured.
- Prompt data model inferred from CSV columns; exact DB schema not yet confirmed.
- Full visual/design direction still open beyond `.bolt/prompt` defaults.