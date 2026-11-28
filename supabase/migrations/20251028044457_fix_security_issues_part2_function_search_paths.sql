/*
  # Fix Security Issues - Part 2: Function Search Paths
  
  ## Summary
  Set secure search_path for all SECURITY DEFINER functions to prevent
  search path injection attacks.
  
  ## Changes
  All SECURITY DEFINER functions now have search_path = public explicitly set.
  
  ## Security
  This prevents malicious users from exploiting mutable search paths in
  SECURITY DEFINER functions.
*/

-- Fix all SECURITY DEFINER functions to have immutable search_path

ALTER FUNCTION create_user_profile_if_missing(uuid) 
  SET search_path = public;

ALTER FUNCTION can_access_locked_content() 
  SET search_path = public;

ALTER FUNCTION toggle_content_lock(text, uuid, boolean) 
  SET search_path = public;

ALTER FUNCTION log_content_lock_activity() 
  SET search_path = public;

ALTER FUNCTION delete_user_completely(uuid) 
  SET search_path = public;

ALTER FUNCTION create_auth_user_for_admin(uuid, text) 
  SET search_path = public;

ALTER FUNCTION handle_new_user() 
  SET search_path = public;

ALTER FUNCTION notify_users_new_learning() 
  SET search_path = public;

ALTER FUNCTION notify_users_new_series() 
  SET search_path = public;

ALTER FUNCTION notify_users_learning_update() 
  SET search_path = public;

ALTER FUNCTION notify_users_new_prompt() 
  SET search_path = public;

ALTER FUNCTION notify_users_prompt_update() 
  SET search_path = public;

ALTER FUNCTION notify_users_series_update() 
  SET search_path = public;
