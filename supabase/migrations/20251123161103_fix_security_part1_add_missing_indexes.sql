/*
  # Security Fix Part 1: Add Missing Foreign Key Indexes

  ## Problem
  Several tables have foreign keys without covering indexes, leading to suboptimal query performance.

  ## Tables Affected
  1. content_edit_sessions.admin_id
  2. learning_content.locked_by
  3. prompts.locked_by
  4. user_profiles.approved_by

  ## Solution
  Create indexes for all unindexed foreign keys.

  ## Performance Impact
  - Improves JOIN performance on foreign key columns
  - Speeds up CASCADE operations
  - Reduces query planning time
*/

-- Index for content_edit_sessions foreign key
CREATE INDEX IF NOT EXISTS idx_content_edit_sessions_admin_id
ON content_edit_sessions(admin_id);

-- Index for learning_content foreign key
CREATE INDEX IF NOT EXISTS idx_learning_content_locked_by
ON learning_content(locked_by);

-- Index for prompts foreign key
CREATE INDEX IF NOT EXISTS idx_prompts_locked_by
ON prompts(locked_by);

-- Index for user_profiles foreign key
CREATE INDEX IF NOT EXISTS idx_user_profiles_approved_by
ON user_profiles(approved_by);