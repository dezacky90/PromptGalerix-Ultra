/*
  # Add Sold Out Flag to Membership Tiers

  1. Changes
    - Add `is_sold_out` boolean column to mark packages as sold out
    - Packages can be visible (is_active = true) but marked as sold out
    - Users can see sold out packages but cannot purchase them
  
  2. Notes
    - This allows showing packages that are no longer available for purchase
    - Separate from `is_active` which controls visibility
    - Set Lifetime Access as sold out
*/

-- Add is_sold_out column
ALTER TABLE membership_tiers 
ADD COLUMN IF NOT EXISTS is_sold_out BOOLEAN DEFAULT false;

-- Mark Lifetime Access as sold out
UPDATE membership_tiers SET is_sold_out = true WHERE slug = 'lifetime';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_membership_tiers_sold_out 
ON membership_tiers(is_sold_out);
