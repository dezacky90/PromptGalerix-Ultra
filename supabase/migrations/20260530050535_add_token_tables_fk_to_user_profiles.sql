/*
  # Add Foreign Keys from Token Tables to User Profiles

  ## Summary
  Adds foreign key constraints from user_tokens, token_transactions, and token_purchases
  to user_profiles so PostgREST can resolve direct joins without going through auth.users.

  ## Changes
  - user_tokens.user_id -> user_profiles.id FK
  - token_transactions.user_id -> user_profiles.id FK
  - token_purchases.user_id -> user_profiles.id FK

  ## Important Notes
  These FKs enable the admin token monitor to fetch user profile data
  alongside token data using Supabase's embedded resource syntax.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'user_tokens_user_id_user_profiles_fk'
    AND table_name = 'user_tokens'
  ) THEN
    ALTER TABLE user_tokens
      ADD CONSTRAINT user_tokens_user_id_user_profiles_fk
      FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'token_transactions_user_id_user_profiles_fk'
    AND table_name = 'token_transactions'
  ) THEN
    ALTER TABLE token_transactions
      ADD CONSTRAINT token_transactions_user_id_user_profiles_fk
      FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'token_purchases_user_id_user_profiles_fk'
    AND table_name = 'token_purchases'
  ) THEN
    ALTER TABLE token_purchases
      ADD CONSTRAINT token_purchases_user_id_user_profiles_fk
      FOREIGN KEY (user_id) REFERENCES user_profiles(id) ON DELETE CASCADE;
  END IF;
END $$;
