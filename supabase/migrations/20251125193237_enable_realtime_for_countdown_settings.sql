/*
  # Enable Realtime for Countdown Settings

  1. Changes
    - Enable realtime replication for countdown_settings table
    - Allows frontend to subscribe to changes and update automatically
    
  2. Purpose
    - When admin updates countdown settings, all connected clients will see the changes immediately
    - No need to refresh the page
*/

ALTER PUBLICATION supabase_realtime ADD TABLE countdown_settings;
