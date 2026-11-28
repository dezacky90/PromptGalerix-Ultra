/*
  # Fix unsave trigger to use OLD.user_id

  1. Changes
    - Update trigger_update_save_count() function to accept user_id parameter
    - Fix trigger_on_unsave_prompt to pass OLD.user_id instead of NEW.user_id
    - NEW is NULL on DELETE triggers, must use OLD instead

  2. Details
    - For INSERT triggers: NEW contains the new row data
    - For DELETE triggers: OLD contains the deleted row data
    - This was causing NULL user_id errors when unsaving prompts
*/

-- Drop existing triggers first
DROP TRIGGER IF EXISTS trigger_on_save_prompt ON user_saved_prompts;
DROP TRIGGER IF EXISTS trigger_on_unsave_prompt ON user_saved_prompts;

-- Create updated trigger function that handles both INSERT and DELETE
CREATE OR REPLACE FUNCTION trigger_update_save_count()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_user_id uuid;
BEGIN
  -- For INSERT, use NEW.user_id
  -- For DELETE, use OLD.user_id
  IF TG_OP = 'INSERT' THEN
    v_user_id := NEW.user_id;
  ELSIF TG_OP = 'DELETE' THEN
    v_user_id := OLD.user_id;
  END IF;

  -- Only proceed if we have a valid user_id
  IF v_user_id IS NOT NULL THEN
    PERFORM update_save_count(v_user_id);
  END IF;

  -- Return appropriate record based on operation
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$;

-- Recreate triggers
CREATE TRIGGER trigger_on_save_prompt
  AFTER INSERT ON user_saved_prompts
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_save_count();

CREATE TRIGGER trigger_on_unsave_prompt
  AFTER DELETE ON user_saved_prompts
  FOR EACH ROW
  EXECUTE FUNCTION trigger_update_save_count();
