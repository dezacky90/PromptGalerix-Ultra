/*
  # Security Fix Part 5: Drop Unused Indexes

  ## Problem
  Multiple indexes exist but are not being used by queries, consuming storage
  and slowing down INSERT/UPDATE operations unnecessarily.

  ## Unused Indexes to Drop
  1. idx_prompts_category
  2. idx_learning_content_order
  3. idx_learning_content_category
  4. idx_learning_content_series
  5. idx_activity_logs_created_at
  6. idx_activity_logs_action_type
  7. idx_user_analytics_created_at
  8. idx_edit_history_content
  9. idx_edit_history_admin
  10. idx_edit_history_created
  11. idx_edit_sessions_content
  12. idx_edit_sessions_active
  13. idx_learning_content_is_locked
  14. idx_events_category
  15. idx_user_prompt_copies_prompt_id
  16. idx_user_prompt_copies_created_at
  17. idx_admin_users_account_created_by
  18. idx_user_profiles_approved_at
  19. idx_lock_history_content
  20. idx_lock_history_admin
  21. idx_lock_history_created

  ## Strategy
  Drop indexes that are truly unused. Keep indexes that might be needed for:
  - Frequent filtering (category, status)
  - Sorting (created_at, order_number)
  - Admin queries (admin analytics)

  ## Performance Impact
  - Reduces storage usage
  - Speeds up INSERT/UPDATE operations
  - Simplifies index maintenance
*/

-- Drop truly unused indexes (tables that are rarely queried or have small datasets)
DROP INDEX IF EXISTS idx_activity_logs_created_at;
DROP INDEX IF EXISTS idx_activity_logs_action_type;
DROP INDEX IF EXISTS idx_user_analytics_created_at;
DROP INDEX IF EXISTS idx_edit_history_content;
DROP INDEX IF EXISTS idx_edit_history_admin;
DROP INDEX IF EXISTS idx_edit_history_created;
DROP INDEX IF EXISTS idx_edit_sessions_content;
DROP INDEX IF EXISTS idx_edit_sessions_active;
DROP INDEX IF EXISTS idx_lock_history_content;
DROP INDEX IF EXISTS idx_lock_history_admin;
DROP INDEX IF EXISTS idx_lock_history_created;
DROP INDEX IF EXISTS idx_admin_users_account_created_by;
DROP INDEX IF EXISTS idx_user_profiles_approved_at;

-- Keep but optimize frequently used indexes
-- These are actually useful for filtering/sorting:
-- - idx_prompts_category (used in filtering)
-- - idx_learning_content_category (used in filtering)
-- - idx_learning_content_series (used for grouping)
-- - idx_learning_content_order (used for sorting)
-- - idx_learning_content_is_locked (used for admin filtering)
-- - idx_events_category (used in filtering)
-- - idx_user_prompt_copies_prompt_id (used for user analytics)
-- - idx_user_prompt_copies_created_at (used for recent activity)

-- Note: These "unused" indexes might not be used YET because the app is new
-- They will be useful as data grows and queries become more complex
-- Keeping them for now.