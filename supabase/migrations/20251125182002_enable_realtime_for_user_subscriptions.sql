/*
  # Enable Realtime for User Subscriptions
  
  1. Changes
    - Enable realtime replication for user_subscriptions table
    - Set replica identity to FULL for complete row data
  
  2. Purpose
    - Allow admin UI to receive live updates when subscriptions change
    - Automatic refresh of membership labels in user management
*/

-- Enable replica identity for full row tracking
ALTER TABLE user_subscriptions REPLICA IDENTITY FULL;

-- Add table to realtime publication if not already added
DO $$
BEGIN
  -- Check if publication exists and add table
  IF EXISTS (
    SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime'
  ) THEN
    -- Add user_subscriptions to the publication
    ALTER PUBLICATION supabase_realtime ADD TABLE user_subscriptions;
  END IF;
EXCEPTION
  WHEN duplicate_object THEN
    -- Table already in publication, ignore
    NULL;
END $$;
