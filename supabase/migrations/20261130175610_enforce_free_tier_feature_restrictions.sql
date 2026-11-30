/*
# Enforce free-tier feature restrictions at the database level

## Purpose
Free users must only access features included in the Free package.
The frontend already hides UI for locked features, but the browser is
untrusted — a free user could call the Supabase Data API directly to
save prompts, apply for contributor/affiliate roles, or submit prompts.
This migration adds server-side enforcement so those writes are rejected
at the database level regardless of what the client does.

## Changes

### 1. New helper function: `user_tier_rank(uuid)`
- Returns the numeric rank of the caller's current subscription tier.
- free=0, basic=1, premium=2, yearly=2, company=3, lifetime=3.
- Defaults to 0 (free) when the user has no subscription row or an
  unknown tier slug.
- SECURITY DEFINER, runs as owner, search_path = public.
- Revoke EXECUTE from anon/public; grant to authenticated.

### 2. Updated RLS policies on `user_saved_prompts`
- INSERT policy renamed and tightened: only users with tier_rank >= 2
  (premium and above) can save prompts. Free and Basic users are
  rejected. This matches the frontend rule: favourites are a Premium
  feature (canUseFavorites = tierRank >= premium).
- SELECT/UPDATE/DELETE policies unchanged (owners can still
  view/remove their existing saves).

### 3. Updated RLS policies on `role_applications`
- INSERT policy tightened: only users with tier_rank >= 1 (basic and
  above) can create role applications. Free users are rejected.
  This matches canJoinPrograms = tierRank >= basic.
- SELECT/UPDATE policies unchanged.

### 4. Updated RLS policies on `contributor_submissions`
- INSERT policy tightened: only users with tier_rank >= 1 (basic and
  above) can create contributor submissions. Free users are rejected.
- SELECT policies unchanged.

## Security
- All changes are RLS policy changes (no schema changes, no data loss).
- The helper function uses auth.uid() to derive the caller — never a
  parameter supplied by the client.
- Existing saved prompts are not deleted; free users who previously
  saved prompts can still view and delete them.
*/

-- ── Helper function: user_tier_rank ──
CREATE OR REPLACE FUNCTION user_tier_rank(p_user uuid)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    CASE mt.slug
      WHEN 'free'     THEN 0
      WHEN 'basic'    THEN 1
      WHEN 'premium'  THEN 2
      WHEN 'yearly'   THEN 2
      WHEN 'company'  THEN 3
      WHEN 'lifetime' THEN 3
      ELSE 0
    END,
    0
  )
  FROM user_subscriptions us
  JOIN membership_tiers mt ON mt.id = us.tier_id
  WHERE us.user_id = p_user
    AND us.status = 'active'
  ORDER BY
    CASE mt.slug
      WHEN 'free' THEN 0 WHEN 'basic' THEN 1 WHEN 'premium' THEN 2
      WHEN 'yearly' THEN 2 WHEN 'company' THEN 3 WHEN 'lifetime' THEN 3
      ELSE 0
    END DESC
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION user_tier_rank(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION user_tier_rank(uuid) TO authenticated;

-- ── user_saved_prompts: restrict INSERT to premium+ ──
DROP POLICY IF EXISTS "Users can save prompts" ON user_saved_prompts;
DROP POLICY IF EXISTS "Premium users can save prompts" ON user_saved_prompts;

CREATE POLICY "Premium users can save prompts"
ON user_saved_prompts FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND user_tier_rank(auth.uid()) >= 2
);

-- ── role_applications: restrict INSERT to basic+ ──
DROP POLICY IF EXISTS "Users can create applications" ON role_applications;
DROP POLICY IF EXISTS "Paid users can create role applications" ON role_applications;

CREATE POLICY "Paid users can create role applications"
ON role_applications FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND user_tier_rank(auth.uid()) >= 1
);

-- ── contributor_submissions: restrict INSERT to basic+ ──
DROP POLICY IF EXISTS "Users can create submissions" ON contributor_submissions;
DROP POLICY IF EXISTS "Paid users can create submissions" ON contributor_submissions;

CREATE POLICY "Paid users can create submissions"
ON contributor_submissions FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND user_tier_rank(auth.uid()) >= 1
);
