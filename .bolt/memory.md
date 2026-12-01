# Project memory

## Product intent & audience

- Web app built with Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons.
- Backend: Supabase (database + auth). App has login functionality and a guest/visitor screen.
- Product is a **prompt management system**: admins can create/import prompts; visitors can browse.
- Admin features include bulk CSV import of prompts with a downloadable template, and a **User Management** admin page listing registered users and their subscription packages.
- Payments: Stripe integration present and must not be removed.
- Audience: administrators (managing prompts & users) and general users/guests (viewing prompts).

## Brand personality & voice

- Assistant communicates with the user in Malay (Bahasa Malaysia) when the user writes in Malay.

## Visual design & UX direction

- Authoritative global design instructions live in `.bolt/prompt` (beautiful, production-worthy, non-cookie-cutter).
- CSV import modal includes a prominent "Muat turun templat CSV" button shown **before** file selection.
- CSV template columns: `title`, `subtitle`, `content`, `category`, `tags`, `ai_model`, `created_by`, `is_locked`, `image_url`.
- **Loading states generally clean and static**: no shimmer, no pulse, no grey overlay on tables/page-level UI.
- **Exception — image loading on cards**: subtle shimmer on placeholder while image loads; image reveals with slow fade + slight zoom-out for a smooth transition. Card size stays stable to prevent layout jump. Adapted for dark mode.
- Avoid full-page overlay pseudo-elements (`::after` with absolute positioning and no relative parent) — these create unintended grey layers covering the whole page.
- Admin table loading uses static skeleton rows without animation.

## Decisions, constraints & rationale

- Stack: Vite + React, JSX syntax, Tailwind CSS classes, React hooks, Lucide React for icons.
- Avoid installing additional UI theme or icon packages unless explicitly requested.
- Supabase client must be created safely with fallback when env config is missing; app must not crash on startup if DB connection is unavailable.
- Guest/home screen must render even without Supabase connection; data-fetch failures should not blank the entire screen.
- CSV template download available client-side so admins can verify column format before uploading.
- Admin password policy simplified: minimum 6 characters only; no uppercase, number, or special symbol required.
- Stripe integration must be preserved; do not remove its code.
- Production builds verified passing after changes.
- **Real Supabase tables confirmed**: `user_profiles`, `user_subscriptions`, `membership_tiers`. UserManagement queries these directly and joins subscription packages per user.
- RLS policies allow anon-key client to SELECT all three user tables; admin reads work without service-role key.
- User prefers clean, minimal UI; grey overlays and shimmer previously removed. **Targeted exception added per explicit user request**: image loading on cards now uses subtle shimmer + reveal animation for smoothness.

## Open questions & assumptions

- White screen issues previously resolved: missing Supabase config, non-existent view query, and absolute `::after` overlay.
- Features requiring the database will not display data until Supabase env variables are configured.
- Prompt data model inferred from CSV columns; exact prompt DB schema not yet confirmed.
- `membership_tiers` schema not fully documented; joining logic assumes subscription rows link to tier metadata.
- Full visual/design direction still open beyond `.bolt/prompt` defaults and image-loading animation preference.