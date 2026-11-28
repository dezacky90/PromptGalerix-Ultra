/*
  # Add Display Order to Membership Tiers

  1. Changes
    - Add `display_order` column to control tier display sequence
    - Set display order for existing tiers:
      * Free: 1
      * Basic: 2
      * Lifetime Access: 3 (NEW - shown right after Basic)
      * Lifetime Premium: 4
      * Yearly Premium: 5
      * Company: 6
  
  2. Notes
    - Lower numbers appear first
    - Allows manual control of tier ordering in UI
*/

-- Add display_order column
ALTER TABLE membership_tiers 
ADD COLUMN IF NOT EXISTS display_order INTEGER DEFAULT 999;

-- Set display order for existing tiers
UPDATE membership_tiers SET display_order = 1 WHERE slug = 'free';
UPDATE membership_tiers SET display_order = 2 WHERE slug = 'basic';
UPDATE membership_tiers SET display_order = 3 WHERE slug = 'lifetime';
UPDATE membership_tiers SET display_order = 4 WHERE slug = 'premium';
UPDATE membership_tiers SET display_order = 5 WHERE slug = 'yearly';
UPDATE membership_tiers SET display_order = 6 WHERE slug = 'company';

-- Create index for better query performance
CREATE INDEX IF NOT EXISTS idx_membership_tiers_display_order 
ON membership_tiers(display_order);
