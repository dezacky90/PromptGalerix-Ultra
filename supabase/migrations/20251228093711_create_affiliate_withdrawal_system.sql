/*
  # Create Affiliate Withdrawal System

  1. New Tables
    - `withdrawal_requests`
      * `id` (uuid, primary key)
      * `user_id` (uuid, references auth.users) - Affiliate requesting withdrawal
      * `amount` (numeric) - Amount requested
      * `payment_method` (text) - Bank transfer, PayPal, etc.
      * `payment_details` (jsonb) - Bank account, PayPal email, etc.
      * `status` (text) - pending, approved, rejected, paid
      * `admin_notes` (text) - Admin notes for approval/rejection
      * `processed_by` (uuid) - Admin who processed the request
      * `processed_at` (timestamptz) - When request was processed
      * `transaction_id` (text) - Payment transaction reference
      * `created_at` (timestamptz)
      * `updated_at` (timestamptz)

  2. Updates
    - Add payment info fields to user_profiles for bank details
    - Create functions for withdrawal requests
    - Auto-create affiliate_profiles for all users

  3. Security
    - Enable RLS on withdrawal_requests
    - Users can only view/create their own requests
    - Admins can view/process all requests
*/

-- Create withdrawal_requests table
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(10,2) NOT NULL CHECK (amount > 0),
  payment_method text NOT NULL CHECK (payment_method IN ('bank_transfer', 'paypal', 'wise', 'other')),
  payment_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'paid')),
  admin_notes text,
  processed_by uuid REFERENCES auth.users(id),
  processed_at timestamptz,
  transaction_id text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Add payment info to user_profiles if not exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_profiles' AND column_name = 'bank_name'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN bank_name text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_profiles' AND column_name = 'bank_account_number'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN bank_account_number text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_profiles' AND column_name = 'bank_account_name'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN bank_account_name text;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'user_profiles' AND column_name = 'paypal_email'
  ) THEN
    ALTER TABLE user_profiles ADD COLUMN paypal_email text;
  END IF;
END $$;

-- Enable RLS on withdrawal_requests
ALTER TABLE withdrawal_requests ENABLE ROW LEVEL SECURITY;

-- Users can view their own withdrawal requests
CREATE POLICY "Users can view own withdrawal requests"
  ON withdrawal_requests FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Users can create their own withdrawal requests
CREATE POLICY "Users can create withdrawal requests"
  ON withdrawal_requests FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- Admins can view all withdrawal requests
CREATE POLICY "Admins can view all withdrawal requests"
  ON withdrawal_requests FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

-- Admins can update withdrawal requests
CREATE POLICY "Admins can update withdrawal requests"
  ON withdrawal_requests FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM admin_sessions
      WHERE admin_sessions.admin_id = auth.uid()
      AND admin_sessions.expires_at > now()
    )
  );

-- Function to create withdrawal request
CREATE OR REPLACE FUNCTION create_withdrawal_request(
  p_amount numeric,
  p_payment_method text,
  p_payment_details jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_affiliate_profile affiliate_profiles%ROWTYPE;
  v_request_id uuid;
  v_min_payout numeric;
BEGIN
  -- Get user ID
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Get affiliate profile
  SELECT * INTO v_affiliate_profile
  FROM affiliate_profiles
  WHERE user_id = v_user_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Affiliate profile not found');
  END IF;

  -- Check if active
  IF NOT v_affiliate_profile.is_active THEN
    RETURN jsonb_build_object('success', false, 'error', 'Affiliate account is not active');
  END IF;

  -- Check minimum payout
  v_min_payout := COALESCE(v_affiliate_profile.minimum_payout, 50.00);
  IF p_amount < v_min_payout THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Minimum withdrawal amount is RM' || v_min_payout::text
    );
  END IF;

  -- Check available balance
  IF p_amount > v_affiliate_profile.pending_earnings THEN
    RETURN jsonb_build_object(
      'success', false, 
      'error', 'Insufficient balance. Available: RM' || v_affiliate_profile.pending_earnings::text
    );
  END IF;

  -- Check for pending requests
  IF EXISTS (
    SELECT 1 FROM withdrawal_requests
    WHERE user_id = v_user_id
    AND status = 'pending'
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'You have a pending withdrawal request');
  END IF;

  -- Create withdrawal request
  INSERT INTO withdrawal_requests (
    user_id,
    amount,
    payment_method,
    payment_details,
    status
  ) VALUES (
    v_user_id,
    p_amount,
    p_payment_method,
    p_payment_details,
    'pending'
  )
  RETURNING id INTO v_request_id;

  RETURN jsonb_build_object(
    'success', true,
    'request_id', v_request_id,
    'message', 'Withdrawal request submitted successfully'
  );
END;
$$;

-- Function to process withdrawal request (admin only)
CREATE OR REPLACE FUNCTION admin_process_withdrawal(
  p_request_id uuid,
  p_status text,
  p_admin_notes text DEFAULT NULL,
  p_transaction_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_id uuid;
  v_request withdrawal_requests%ROWTYPE;
  v_affiliate_profile affiliate_profiles%ROWTYPE;
BEGIN
  -- Verify admin
  v_admin_id := auth.uid();
  
  IF NOT EXISTS (
    SELECT 1 FROM admin_sessions
    WHERE admin_id = v_admin_id
    AND expires_at > now()
  ) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Admin authentication required');
  END IF;

  -- Get withdrawal request
  SELECT * INTO v_request
  FROM withdrawal_requests
  WHERE id = p_request_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Withdrawal request not found');
  END IF;

  -- Check if already processed
  IF v_request.status != 'pending' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Request already processed');
  END IF;

  -- Get affiliate profile
  SELECT * INTO v_affiliate_profile
  FROM affiliate_profiles
  WHERE user_id = v_request.user_id;

  -- Update withdrawal request
  UPDATE withdrawal_requests
  SET 
    status = p_status,
    admin_notes = p_admin_notes,
    processed_by = v_admin_id,
    processed_at = now(),
    transaction_id = p_transaction_id,
    updated_at = now()
  WHERE id = p_request_id;

  -- If approved/paid, update affiliate profile earnings
  IF p_status IN ('approved', 'paid') THEN
    UPDATE affiliate_profiles
    SET 
      pending_earnings = pending_earnings - v_request.amount,
      paid_earnings = paid_earnings + v_request.amount,
      updated_at = now()
    WHERE user_id = v_request.user_id;

    -- Mark related referrals as paid
    UPDATE affiliate_referrals
    SET 
      commission_paid = true,
      payout_date = now(),
      updated_at = now()
    WHERE referrer_id = v_request.user_id
    AND commission_paid = false
    AND commission_amount > 0;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'message', 'Withdrawal request processed successfully'
  );
END;
$$;

-- Function to auto-create affiliate profile for users
CREATE OR REPLACE FUNCTION ensure_affiliate_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Create affiliate profile if not exists
  INSERT INTO affiliate_profiles (
    user_id,
    commission_rate,
    total_referrals,
    active_referrals,
    total_earnings,
    pending_earnings,
    paid_earnings,
    minimum_payout,
    is_active
  ) VALUES (
    NEW.id,
    20.00,
    0,
    0,
    0.00,
    0.00,
    0.00,
    50.00,
    true
  )
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Create trigger to auto-create affiliate profile
DROP TRIGGER IF EXISTS ensure_affiliate_profile_trigger ON user_profiles;
CREATE TRIGGER ensure_affiliate_profile_trigger
  AFTER INSERT ON user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION ensure_affiliate_profile();

-- Create affiliate profiles for existing users
INSERT INTO affiliate_profiles (
  user_id,
  commission_rate,
  total_referrals,
  active_referrals,
  total_earnings,
  pending_earnings,
  paid_earnings,
  minimum_payout,
  is_active
)
SELECT 
  id,
  20.00,
  0,
  0,
  0.00,
  0.00,
  0.00,
  50.00,
  true
FROM auth.users
WHERE NOT EXISTS (
  SELECT 1 FROM affiliate_profiles
  WHERE affiliate_profiles.user_id = auth.users.id
);

-- Add updated_at trigger for withdrawal_requests
CREATE OR REPLACE FUNCTION update_withdrawal_requests_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER withdrawal_requests_updated_at
  BEFORE UPDATE ON withdrawal_requests
  FOR EACH ROW
  EXECUTE FUNCTION update_withdrawal_requests_updated_at();

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_user_id ON withdrawal_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_status ON withdrawal_requests(status);
CREATE INDEX IF NOT EXISTS idx_withdrawal_requests_created_at ON withdrawal_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_affiliate_profiles_user_id ON affiliate_profiles(user_id);
