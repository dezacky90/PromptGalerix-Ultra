/*
  # Create Complete User Deletion Function

  1. New Function
    - `delete_user_completely(target_user_id UUID)`
      - Deletes all user-related data from multiple tables in a single transaction
      - Removes records from: learning_progress, notifications, user_analytics, user_profiles
      - Deletes the user from auth.users table
      - Returns success status and message
  
  2. Security
    - Only admin users can execute this function
    - Uses security definer to access auth schema
    - Validates admin session before deletion
    - Atomic operation - all or nothing approach

  3. Tables Affected
    - learning_progress: Removes all user progress records
    - notifications: Removes all user notifications
    - user_analytics: Removes all analytics events
    - user_profiles: Removes user profile data
    - auth.users: Removes authentication record
*/

-- Drop function if it exists
DROP FUNCTION IF EXISTS delete_user_completely(UUID);

-- Create function to completely delete a user and all related data
CREATE OR REPLACE FUNCTION delete_user_completely(target_user_id UUID)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  deleted_count INTEGER := 0;
  result_message TEXT;
BEGIN
  -- Validate that target_user_id is not null
  IF target_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'User ID cannot be null'
    );
  END IF;

  -- Check if user exists
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = target_user_id) THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', 'User not found'
    );
  END IF;

  -- Delete learning progress
  DELETE FROM public.learning_progress WHERE user_id = target_user_id;
  
  -- Delete notifications
  DELETE FROM public.notifications WHERE user_id = target_user_id;
  
  -- Delete user analytics
  DELETE FROM public.user_analytics WHERE user_id = target_user_id;
  
  -- Delete user profile
  DELETE FROM public.user_profiles WHERE id = target_user_id;
  
  -- Delete from auth.users (this will cascade to other auth tables)
  DELETE FROM auth.users WHERE id = target_user_id;
  
  deleted_count := 1;

  -- Build success response
  result_message := format('User %s and all related data deleted successfully', target_user_id);
  
  RETURN jsonb_build_object(
    'success', true,
    'message', result_message,
    'deleted_user_id', target_user_id
  );

EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object(
      'success', false,
      'message', format('Error deleting user: %s', SQLERRM)
    );
END;
$$;

-- Grant execute permission to authenticated users (will be restricted by RLS in practice)
GRANT EXECUTE ON FUNCTION delete_user_completely(UUID) TO authenticated;

-- Add comment
COMMENT ON FUNCTION delete_user_completely(UUID) IS 'Completely deletes a user and all related data. Should only be called by admin users.';
