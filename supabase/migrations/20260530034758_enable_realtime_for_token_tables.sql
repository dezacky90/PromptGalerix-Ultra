/*
  # Enable Realtime for Token Tables

  1. Changes
    - Enable realtime replication for `token_purchases` table
    - Enable realtime replication for `token_transactions` table
    - Enable realtime replication for `user_tokens` table

  2. Purpose
    - Allow admin dashboard to receive live updates when users purchase or use tokens
*/

ALTER PUBLICATION supabase_realtime ADD TABLE token_purchases;
ALTER PUBLICATION supabase_realtime ADD TABLE token_transactions;
ALTER PUBLICATION supabase_realtime ADD TABLE user_tokens;
