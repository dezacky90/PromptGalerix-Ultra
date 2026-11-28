/*
  # Create Admin Delete Prompt Function

  1. New Functions
    - `admin_delete_prompt` - Allows admin to delete prompts using session token
    - Validates admin session before allowing deletion
    - Returns success boolean

  2. Security
    - Function validates admin session token
    - Only executes if valid admin session exists
    - Uses SECURITY DEFINER to bypass RLS
    - Sets search_path for security

  3. Important Notes
    - This function allows admin to delete any prompt
    - Validates session before deletion
    - Returns true on success, false on failure
*/

-- Create function to delete prompt as admin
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
  -- Validate admin session
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE session_token = p_session_token
    AND expires_at > now()
    AND is_valid = true;

  -- If no valid session found, return false
  IF v_admin_id IS NULL THEN
    RETURN false;
  END IF;

  -- Delete the prompt
  DELETE FROM prompts
  WHERE id = p_prompt_id;

  -- Return true if deletion was successful
  RETURN FOUND;
END;
$$;

-- Grant execute permission to authenticated and anon users
GRANT EXECUTE ON FUNCTION admin_delete_prompt(text, uuid) TO authenticated, anon;
