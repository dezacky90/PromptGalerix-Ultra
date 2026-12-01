# Project memory

## Product intent & audience

- Web app built with Vite + React (JSX), Tailwind CSS, React hooks, Lucide React icons.
- Backend: Supabase (database + auth). App has login functionality and a guest/visitor screen.
- Product is a **prompt management system**: admins can create/import prompts; visitors can browse.
- Admin features include bulk CSV import of prompts with a downloadable template, and a **User Management** admin page listing registered users and their subscription packages.
- Payments: Stripe integration present and must not be removed.
- **AI-assisted prompt creation**: "AI bantu isi" feature lets admins upload an image; AI auto-fills title, description, category, AI model, and tags from the image.
- **Contributor program temporarily disabled**: all contributor routes replaced with a "Coming Soon" page. Old contributor code preserved but unlinked for future reactivation.
- Audience: administrators (managing prompts & users) and general users/guests (viewing prompts).

## Brand personality & voice

- Assistant communicates with the user in Malay (Bahasa Malaysia) when the user writes in Malay.

## Visual design & UX direction

- Authoritative global design instructions live in `.bolt/prompt` (beautiful, production-worthy, non-cookie-cutter).
- CSV import modal includes a prominent "Muat turun templat CSV" button shown **before** file selection.
- CSV template columns: `title`, `subtitle`, `content`, `category`, `tags`, `ai_model`, `created_by`, `is_locked`, `image_url`.
- **Loading states generally clean and static**: no shimmer, no pulse, no grey overlay on tables/page-level UI.
- **Card image loading animation (standard across card grids, incl. Home & Favorites)**: real image starts blurred, a progress bar moves across it, then image sharpens smoothly when loaded. Card size stays stable to prevent layout jump. Adapted for dark mode.
- Avoid full-page overlay pseudo-elements (`::after` with absolute positioning and no relative parent) — these create unintended grey layers covering the entire page.
- Admin table loading uses static skeleton rows without animation.
- **Coming Soon page pattern**: branded screen with glowing logo, "COMING SOON" badge, back button, and feature preview cards. Used for both Contributor section and Pro Tools.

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
- **KIE Codex AI integration**: endpoint `https://api.kie.ai/codex/v1/responses` used server-side for the "AI bantu isi" feature. API key kept server-side; never exposed to client. Images sent as `input_image`; results read from `output_text`. Images temporarily uploaded via server and deleted after analysis.
- AI fills `title`, `subtitle`/description, `category`, `ai_model`, and `tags` from the uploaded image.
- User prefers clean, minimal UI; grey overlays and shimmer previously removed. **Targeted exception per explicit user request**: card image-loading uses blur + progress bar + smooth sharpen reveal. Applied consistently to Home and Favorites; intended as the standard pattern for all card-grid image loading.
- Shared image-loading component reused across Home and Favorites for consistency.
- **Contributor section disabled**: all contributor routes (`/contributor`, dashboard, submissions, earnings, profile, settings) now render a unified "Coming Soon" page. Old contributor page components remain in codebase but are unlinked, enabling easy reactivation when the program is ready.

## Open questions & assumptions

- White screen issues previously resolved: missing Supabase config, non-existent view query, and absolute `::after` overlay.
- Features requiring the database will not display data until Supabase env variables are configured.
- Prompt data model inferred from CSV columns; exact prompt DB schema not yet confirmed.
- `membership_tiers` schema not fully documented; joining logic assumes subscription rows link to tier metadata.
- KIE Codex API key storage: assumed configured via server environment variable; exact env var name not yet documented.
- Full visual/design direction still open beyond `.bolt/prompt` defaults and card image-loading animation preference.
- Assumption: the card image-loading pattern should extend to any future card grids; user has not explicitly confirmed beyond Home & Favorites.
- Timeline for re-enabling contributor program not specified; old code retention assumed sufficient for future restoration.