/*
# Enable secure board item management

1. Purpose
- Allows signed-in users to view and manage prompt items inside their own
  saved boards.
- Ensures a board can only contain prompts already saved by its owner.

2. Modified Table
- `collection_items`
- Keeps the existing board and prompt relationships unchanged.
- Adds owner-scoped SELECT, INSERT, UPDATE, and DELETE policies.

3. Security
- Policies are limited to `authenticated` users.
- Access is granted only when the related `saved_collections` row belongs to
  the current user.
- Adding or changing an item also requires the prompt to exist in that user's
  `user_saved_prompts` rows.
- Anonymous table access is revoked because boards are private user data.

4. Important Notes
- Existing boards and board items are preserved.
- Deleting a board continues to remove its items through the existing cascade.
- The change completes the “Simpan ke board” flow without changing the
  Premium/Lifetime favorite-save restriction.
*/

ALTER TABLE collection_items ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON collection_items FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON collection_items TO authenticated;

DROP POLICY IF EXISTS "Users can view items in their collections" ON collection_items;
CREATE POLICY "Users can view items in their collections"
ON collection_items FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM saved_collections
    WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
  )
);

DROP POLICY IF EXISTS "Users can add items to their collections" ON collection_items;
CREATE POLICY "Users can add items to their collections"
ON collection_items FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM saved_collections
    WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
  )
  AND EXISTS (
    SELECT 1
    FROM user_saved_prompts
    WHERE user_saved_prompts.user_id = auth.uid()
      AND user_saved_prompts.prompt_id = collection_items.prompt_id
  )
);

DROP POLICY IF EXISTS "Users can update items in their collections" ON collection_items;
CREATE POLICY "Users can update items in their collections"
ON collection_items FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM saved_collections
    WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM saved_collections
    WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
  )
  AND EXISTS (
    SELECT 1
    FROM user_saved_prompts
    WHERE user_saved_prompts.user_id = auth.uid()
      AND user_saved_prompts.prompt_id = collection_items.prompt_id
  )
);

DROP POLICY IF EXISTS "Users can remove items from their collections" ON collection_items;
CREATE POLICY "Users can remove items from their collections"
ON collection_items FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM saved_collections
    WHERE saved_collections.id = collection_items.collection_id
      AND saved_collections.user_id = auth.uid()
  )
);