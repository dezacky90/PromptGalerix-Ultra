/*
  # Enable Real-time Replication for Content Tables

  1. Purpose
    - Enable real-time updates for prompts table
    - Enable real-time updates for learning_content table
    - Allow frontend to receive instant updates when admin changes lock status

  2. Changes
    - Add prompts table to supabase_realtime publication
    - Add learning_content table to supabase_realtime publication

  3. Benefits
    - Users see locked/unlocked content instantly without refresh
    - Real-time sync between admin panel and user-facing pages
    - Better user experience with instant updates

  4. Security
    - RLS policies still apply to real-time subscriptions
    - Users can only see data they're allowed to see per RLS
    - Real-time just enables push notifications, doesn't bypass security
*/

-- Enable real-time replication for prompts table
ALTER PUBLICATION supabase_realtime ADD TABLE prompts;

-- Enable real-time replication for learning_content table
ALTER PUBLICATION supabase_realtime ADD TABLE learning_content;
