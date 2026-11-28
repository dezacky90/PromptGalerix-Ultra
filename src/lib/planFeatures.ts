import { tierRank } from './tierAccess';

/* What each plan includes, shown on the pricing cards (BM source text, translated with tr()). */
export const PLAN_FEATURES: Record<string, string[]> = {
  free: ['Akses 250 prompt percuma'],
  basic: ['Akses semua prompt premium', 'Program Contributor & Affiliate', 'E-Learning akses terhad'],
  premium: ['Akses semua prompt premium', 'Semua program (Affiliate & Contributor)', 'Kegemaran', 'Akses penuh kelas Mastery'],
};

/** Favourites (saving prompts) is a Premium feature. Lifetime counts as Premium. */
export const canUseFavorites = (slug?: string | null) => tierRank(slug) >= tierRank('premium');

/** Contributor & affiliate programs need a paid plan (Basic and up). */
export const canJoinPrograms = (slug?: string | null) => tierRank(slug) >= tierRank('basic');
