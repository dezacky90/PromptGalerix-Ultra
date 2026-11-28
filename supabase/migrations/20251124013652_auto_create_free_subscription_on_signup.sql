/*
  # Auto Create Free Subscription on User Signup

  1. New Functions
    - `handle_new_user_subscription` - Automatically creates free tier subscription
    - Triggered when new user profile is created
    - Assigns default "Free" tier to all new users

  2. Changes
    - Add trigger to auto-assign free tier on signup
    - Ensures all users start with free membership
    - No manual intervention needed

  3. Security
    - Function runs as SECURITY DEFINER
    - Only triggered by system, not by users
    - Safe search_path set
*/

-- Function to auto-create free subscription for new users
CREATE OR REPLACE FUNCTION handle_new_user_subscription()
RETURNS TRIGGER
SECURITY DEFINER
SET search_path = public
LANGUAGE plpgsql
AS $$
DECLARE
  v_free_tier_id uuid;
BEGIN
  -- Get the free tier ID
  SELECT id INTO v_free_tier_id
  FROM membership_tiers
  WHERE slug = 'free'
  LIMIT 1;

  -- Create free subscription for new user
  IF v_free_tier_id IS NOT NULL THEN
    INSERT INTO user_subscriptions (
      user_id,
      tier_id,
      status,
      subscription_starts_at,
      subscription_ends_at,
      auto_renew
    ) VALUES (
      NEW.id,
      v_free_tier_id,
      'active',
      now(),
      NULL,  -- Free tier never expires
      false
    )
    ON CONFLICT (user_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- Create trigger on auth.users table
DROP TRIGGER IF EXISTS on_auth_user_created_subscription ON auth.users;

CREATE TRIGGER on_auth_user_created_subscription
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user_subscription();

-- Grant necessary permissions
GRANT EXECUTE ON FUNCTION handle_new_user_subscription() TO service_role;
