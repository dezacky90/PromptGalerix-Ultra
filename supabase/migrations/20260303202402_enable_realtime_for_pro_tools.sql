/*
  # Enable Realtime for Pro Tools

  1. Changes
    - Enable realtime replication for `pro_tools` table
    - Allows user-facing Pro Tools page to receive live updates when admin modifies tools

  2. Notes
    - This ensures admin image/content changes appear immediately on the public page
*/

ALTER PUBLICATION supabase_realtime ADD TABLE pro_tools;
