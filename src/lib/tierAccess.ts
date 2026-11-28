/* Plan ranking used to decide who can open locked content.
   Lifetime / yearly / company count as the top plan. */
const RANK: Record<string, number> = { free: 0, basic: 1, premium: 2, yearly: 2, company: 3, lifetime: 3 };

export const tierRank = (slug?: string | null) => RANK[String(slug || 'free').toLowerCase()] ?? 1;

/** Locked content with no plan set keeps the old behaviour: any paid plan (Basic and up). */
export function requiredSlug(lockedTier?: string | null) {
  return (lockedTier || 'basic').toLowerCase();
}

export function canAccess(userSlug: string | null | undefined, isLocked: boolean | undefined, lockedTier?: string | null) {
  if (!isLocked) return true;
  return tierRank(userSlug) >= tierRank(requiredSlug(lockedTier));
}

export function tierName(slug?: string | null) {
  const s = requiredSlug(slug);
  return s.charAt(0).toUpperCase() + s.slice(1);
}
