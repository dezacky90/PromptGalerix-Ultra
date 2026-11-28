/*
  # Fix Admin Delete Prompt Function - Use Correct Column Names

  1. Changes
    - Update admin_delete_prompt to use correct column names
    - Column is 'token' not 'session_token'
    - Remove 'is_valid' check (column doesn't exist)
    - Only check if session exists and not expired

  2. Security
    - Validates admin session by checking token
    - Checks expiry time
    - Uses SECURITY DEFINER to bypass RLS
*/

-- Drop and recreate function with correct column names
DROP FUNCTION IF EXISTS admin_delete_prompt(text, uuid);

CREATE OR REPLACE FUNCTION admin_delete_prompt(
  p_session_token text,
  p_prompt_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
BEGIN
  -- Validate admin session using correct column name 'token'
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > now();

  -- If no valid session found, return false
  IF v_admin_id IS NULL THEN
    RETURN false;
  END IF;

  -- Delete the prompt (CASCADE will handle related records)
  DELETE FROM prompts
  WHERE id = p_prompt_id;

  -- Return true if deletion was successful
  RETURN FOUND;
END;
$$;

-- Grant execute permission
GRANT EXECUTE ON FUNCTION admin_delete_prompt(text, uuid) TO authenticated, anon;
