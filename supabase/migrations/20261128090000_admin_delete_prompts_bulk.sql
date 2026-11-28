/*
  # Bulk delete prompts (admin)

  admin_delete_prompts(token, ids) deletes many prompts in one call, used by
  "Padam" in the admin Prompt page when several prompts are selected.
  Returns the number of prompts deleted, or -1 when the admin session is invalid.
*/
CREATE OR REPLACE FUNCTION admin_delete_prompts(
  p_session_token text,
  p_prompt_ids uuid[]
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_count integer;
BEGIN
  SELECT admin_id INTO v_admin_id
  FROM admin_sessions
  WHERE token = p_session_token
    AND expires_at > now();

  IF v_admin_id IS NULL THEN
    RETURN -1;
  END IF;

  IF p_prompt_ids IS NULL OR array_length(p_prompt_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  IF array_length(p_prompt_ids, 1) > 1000 THEN
    RAISE EXCEPTION 'Max 1000 prompts per call';
  END IF;

  DELETE FROM prompts WHERE id = ANY(p_prompt_ids);
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION admin_delete_prompts(text, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_delete_prompts(text, uuid[]) TO authenticated, anon;
