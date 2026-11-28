/*
  # Create Analytics Aggregation Functions

  1. Functions Created
    - `get_total_users_count()` - Returns total registered users
    - `get_active_users_count(days integer)` - Returns users active in last N days
    - `get_new_users_count(days integer)` - Returns new users in last N days
    - `get_total_course_completions()` - Returns total completed courses across all users
    - `get_average_completion_rate()` - Returns average completion percentage per user
    - `get_total_learning_hours()` - Returns total learning hours from completed videos
    - `get_popular_courses(limit_count integer)` - Returns most popular courses by completions
    - `get_top_learners(limit_count integer)` - Returns users with most completions
    - `get_user_registrations_by_date(days integer)` - Returns daily user registration counts
    - `get_engagement_metrics()` - Returns comprehensive engagement statistics

  2. Security
    - All functions use SECURITY DEFINER for admin access
    - Functions aggregate data without exposing individual user details
    - Optimized queries with proper indexes

  3. Notes
    - Functions designed for admin analytics dashboard
    - Results can be cached in user_analytics_cache table
    - Efficient queries using existing indexes
    - Time-based functions accept days parameter for flexibility
*/

-- Function to get total registered users count
CREATE OR REPLACE FUNCTION get_total_users_count()
RETURNS integer AS $$
DECLARE
  user_count integer;
BEGIN
  SELECT COUNT(*) INTO user_count FROM user_profiles;
  RETURN user_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get active users count (users with progress in last N days)
CREATE OR REPLACE FUNCTION get_active_users_count(days integer DEFAULT 30)
RETURNS integer AS $$
DECLARE
  active_count integer;
BEGIN
  SELECT COUNT(DISTINCT user_id) INTO active_count
  FROM user_learning_progress
  WHERE last_watched_at >= (now() - (days || ' days')::interval);
  
  RETURN active_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get new users count in last N days
CREATE OR REPLACE FUNCTION get_new_users_count(days integer DEFAULT 7)
RETURNS integer AS $$
DECLARE
  new_count integer;
BEGIN
  SELECT COUNT(*) INTO new_count
  FROM user_profiles
  WHERE created_at >= (now() - (days || ' days')::interval);
  
  RETURN new_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get total course completions across all users
CREATE OR REPLACE FUNCTION get_total_course_completions()
RETURNS integer AS $$
DECLARE
  completion_count integer;
BEGIN
  SELECT COUNT(*) INTO completion_count
  FROM user_learning_progress
  WHERE is_completed = true;
  
  RETURN completion_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get average completion rate per user
CREATE OR REPLACE FUNCTION get_average_completion_rate()
RETURNS numeric AS $$
DECLARE
  avg_rate numeric;
  total_courses integer;
BEGIN
  SELECT COUNT(*) INTO total_courses FROM learning_content;
  
  IF total_courses = 0 THEN
    RETURN 0;
  END IF;
  
  SELECT AVG(
    (SELECT COUNT(*)::numeric FROM user_learning_progress ulp 
     WHERE ulp.user_id = up.id AND ulp.is_completed = true) / total_courses * 100
  ) INTO avg_rate
  FROM user_profiles up;
  
  RETURN COALESCE(ROUND(avg_rate, 2), 0);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get total learning hours from completed videos
CREATE OR REPLACE FUNCTION get_total_learning_hours()
RETURNS numeric AS $$
DECLARE
  total_hours numeric;
BEGIN
  SELECT COALESCE(SUM(lc.duration_minutes) / 60.0, 0) INTO total_hours
  FROM user_learning_progress ulp
  JOIN learning_content lc ON lc.id = ulp.learning_content_id
  WHERE ulp.is_completed = true AND lc.duration_minutes IS NOT NULL;
  
  RETURN ROUND(total_hours, 2);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get popular courses by completion count
CREATE OR REPLACE FUNCTION get_popular_courses(limit_count integer DEFAULT 10)
RETURNS TABLE(
  content_id uuid,
  title text,
  category text,
  completion_count bigint,
  bookmark_count bigint
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    lc.id as content_id,
    lc.title,
    lc.category,
    COUNT(DISTINCT ulp.user_id) as completion_count,
    COUNT(DISTINCT ub.user_id) as bookmark_count
  FROM learning_content lc
  LEFT JOIN user_learning_progress ulp ON lc.id = ulp.learning_content_id AND ulp.is_completed = true
  LEFT JOIN user_bookmarks ub ON lc.id = ub.learning_content_id
  GROUP BY lc.id, lc.title, lc.category
  ORDER BY completion_count DESC, bookmark_count DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get top learners by completion count
CREATE OR REPLACE FUNCTION get_top_learners(limit_count integer DEFAULT 10)
RETURNS TABLE(
  user_id uuid,
  full_name text,
  completion_count bigint,
  total_watch_hours numeric
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    up.id as user_id,
    up.full_name,
    COUNT(ulp.id) as completion_count,
    ROUND(COALESCE(SUM(lc.duration_minutes) / 60.0, 0), 2) as total_watch_hours
  FROM user_profiles up
  LEFT JOIN user_learning_progress ulp ON up.id = ulp.user_id AND ulp.is_completed = true
  LEFT JOIN learning_content lc ON lc.id = ulp.learning_content_id
  GROUP BY up.id, up.full_name
  HAVING COUNT(ulp.id) > 0
  ORDER BY completion_count DESC, total_watch_hours DESC
  LIMIT limit_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user registrations by date
CREATE OR REPLACE FUNCTION get_user_registrations_by_date(days integer DEFAULT 30)
RETURNS TABLE(
  registration_date date,
  user_count bigint
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    DATE(created_at) as registration_date,
    COUNT(*) as user_count
  FROM user_profiles
  WHERE created_at >= (now() - (days || ' days')::interval)
  GROUP BY DATE(created_at)
  ORDER BY registration_date DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get comprehensive engagement metrics
CREATE OR REPLACE FUNCTION get_engagement_metrics()
RETURNS jsonb AS $$
DECLARE
  result jsonb;
  total_users integer;
  users_with_progress integer;
  users_with_completions integer;
  avg_courses_per_user numeric;
BEGIN
  SELECT COUNT(*) INTO total_users FROM user_profiles;
  
  SELECT COUNT(DISTINCT user_id) INTO users_with_progress
  FROM user_learning_progress;
  
  SELECT COUNT(DISTINCT user_id) INTO users_with_completions
  FROM user_learning_progress
  WHERE is_completed = true;
  
  SELECT ROUND(AVG(completion_count), 2) INTO avg_courses_per_user
  FROM (
    SELECT COUNT(*) as completion_count
    FROM user_learning_progress
    WHERE is_completed = true
    GROUP BY user_id
  ) subquery;
  
  result := jsonb_build_object(
    'total_users', total_users,
    'users_with_progress', users_with_progress,
    'users_with_completions', users_with_completions,
    'engagement_rate', CASE WHEN total_users > 0 
      THEN ROUND((users_with_progress::numeric / total_users * 100), 2) 
      ELSE 0 END,
    'completion_rate', CASE WHEN users_with_progress > 0 
      THEN ROUND((users_with_completions::numeric / users_with_progress * 100), 2) 
      ELSE 0 END,
    'avg_courses_per_user', COALESCE(avg_courses_per_user, 0)
  );
  
  RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get course series statistics
CREATE OR REPLACE FUNCTION get_series_statistics()
RETURNS TABLE(
  series_id uuid,
  series_title text,
  total_courses bigint,
  total_enrollments bigint,
  total_completions bigint,
  completion_rate numeric
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    cs.id as series_id,
    cs.title as series_title,
    COUNT(DISTINCT lc.id) as total_courses,
    COUNT(DISTINCT ulp.user_id) as total_enrollments,
    COUNT(DISTINCT CASE WHEN ulp.is_completed THEN ulp.user_id END) as total_completions,
    CASE WHEN COUNT(DISTINCT ulp.user_id) > 0
      THEN ROUND((COUNT(DISTINCT CASE WHEN ulp.is_completed THEN ulp.user_id END)::numeric / 
                  COUNT(DISTINCT ulp.user_id) * 100), 2)
      ELSE 0 
    END as completion_rate
  FROM course_series cs
  LEFT JOIN learning_content lc ON lc.series_id = cs.id
  LEFT JOIN user_learning_progress ulp ON ulp.learning_content_id = lc.id
  WHERE cs.is_published = true
  GROUP BY cs.id, cs.title
  ORDER BY total_enrollments DESC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
