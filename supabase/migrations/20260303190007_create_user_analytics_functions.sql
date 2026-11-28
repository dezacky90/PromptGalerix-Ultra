/*
  # Create User Analytics Functions

  ## Summary
  Creates all the RPC functions needed by the User Analytics admin page.
  These functions aggregate data from user_profiles, learning_progress,
  learning_content, and user_bookmarks tables.

  ## New Functions
  1. get_total_users_count - Total registered users
  2. get_active_users_count - Users active within N days
  3. get_new_users_count - New registrations within N days
  4. get_total_course_completions - Total completed courses
  5. get_average_completion_rate - Avg completion percentage
  6. get_total_learning_hours - Sum of learning time
  7. get_popular_courses - Top courses by completions
  8. get_top_learners - Users with most completions
  9. get_user_registrations_by_date - Daily registration chart data
  10. get_engagement_metrics - Comprehensive engagement overview

  ## Security
  - All functions use SECURITY DEFINER for admin access
  - Search path set to public
*/

CREATE OR REPLACE FUNCTION get_total_users_count()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer FROM user_profiles;
$$;

CREATE OR REPLACE FUNCTION get_active_users_count(days integer DEFAULT 30)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer
  FROM user_profiles
  WHERE last_login >= (now() - (days || ' days')::interval);
$$;

CREATE OR REPLACE FUNCTION get_new_users_count(days integer DEFAULT 7)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer
  FROM user_profiles
  WHERE created_at >= (now() - (days || ' days')::interval);
$$;

CREATE OR REPLACE FUNCTION get_total_course_completions()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COUNT(*)::integer
  FROM learning_progress
  WHERE completed = true;
$$;

CREATE OR REPLACE FUNCTION get_average_completion_rate()
RETURNS numeric
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    ROUND(
      (COUNT(*) FILTER (WHERE completed = true)::numeric /
       NULLIF(COUNT(*)::numeric, 0)) * 100,
      1
    ),
    0
  )
  FROM learning_progress;
$$;

CREATE OR REPLACE FUNCTION get_total_learning_hours()
RETURNS numeric
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    ROUND(SUM(time_spent)::numeric / 3600, 1),
    0
  )
  FROM learning_progress;
$$;

CREATE OR REPLACE FUNCTION get_popular_courses(limit_count integer DEFAULT 5)
RETURNS TABLE (
  content_id uuid,
  title text,
  category text,
  completion_count bigint,
  bookmark_count bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lc.id AS content_id,
    lc.title,
    lc.category,
    COUNT(lp.id) FILTER (WHERE lp.completed = true) AS completion_count,
    (SELECT COUNT(*) FROM user_bookmarks ub WHERE ub.learning_content_id = lc.id) AS bookmark_count
  FROM learning_content lc
  LEFT JOIN learning_progress lp ON lp.content_id = lc.id
  GROUP BY lc.id, lc.title, lc.category
  ORDER BY completion_count DESC, lc.title ASC
  LIMIT limit_count;
$$;

CREATE OR REPLACE FUNCTION get_top_learners(limit_count integer DEFAULT 10)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  completion_count bigint,
  total_watch_hours numeric
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    lp.user_id,
    COALESCE(up.full_name, 'Unknown') AS full_name,
    COUNT(*) FILTER (WHERE lp.completed = true) AS completion_count,
    COALESCE(ROUND(SUM(lp.time_spent)::numeric / 3600, 1), 0) AS total_watch_hours
  FROM learning_progress lp
  LEFT JOIN user_profiles up ON up.id = lp.user_id
  GROUP BY lp.user_id, up.full_name
  HAVING COUNT(*) FILTER (WHERE lp.completed = true) > 0
  ORDER BY completion_count DESC, total_watch_hours DESC
  LIMIT limit_count;
$$;

CREATE OR REPLACE FUNCTION get_user_registrations_by_date(days integer DEFAULT 30)
RETURNS TABLE (
  registration_date date,
  user_count bigint
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    created_at::date AS registration_date,
    COUNT(*) AS user_count
  FROM user_profiles
  WHERE created_at >= (now() - (days || ' days')::interval)
  GROUP BY created_at::date
  ORDER BY registration_date ASC;
$$;

CREATE OR REPLACE FUNCTION get_engagement_metrics()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_users integer;
  v_users_with_progress integer;
  v_users_with_completions integer;
  v_avg_courses numeric;
  v_result jsonb;
BEGIN
  SELECT COUNT(*)::integer INTO v_total_users FROM user_profiles;

  SELECT COUNT(DISTINCT user_id)::integer INTO v_users_with_progress
  FROM learning_progress;

  SELECT COUNT(DISTINCT user_id)::integer INTO v_users_with_completions
  FROM learning_progress
  WHERE completed = true;

  SELECT COALESCE(
    ROUND(AVG(cnt), 1), 0
  ) INTO v_avg_courses
  FROM (
    SELECT user_id, COUNT(*) AS cnt
    FROM learning_progress
    GROUP BY user_id
  ) sub;

  v_result := jsonb_build_object(
    'total_users', v_total_users,
    'users_with_progress', v_users_with_progress,
    'users_with_completions', v_users_with_completions,
    'engagement_rate', CASE WHEN v_total_users > 0
      THEN ROUND(v_users_with_progress::numeric / v_total_users * 100, 1)
      ELSE 0 END,
    'completion_rate', CASE WHEN v_total_users > 0
      THEN ROUND(v_users_with_completions::numeric / v_total_users * 100, 1)
      ELSE 0 END,
    'avg_courses_per_user', v_avg_courses
  );

  RETURN v_result;
END;
$$;
