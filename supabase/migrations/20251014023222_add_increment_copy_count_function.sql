/*
  # Add increment copy count function

  1. New Function
    - `increment_copy_count` - Safely increments the copy_count for a prompt
    - Takes prompt_id as parameter
    - Uses atomic increment to prevent race conditions
    
  2. Security
    - Function is accessible to anyone (anon and authenticated)
    - Safe operation that only increments a counter
*/

CREATE OR REPLACE FUNCTION increment_copy_count(prompt_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  UPDATE prompts
  SET copy_count = copy_count + 1
  WHERE id = prompt_id;
END;
$$;
