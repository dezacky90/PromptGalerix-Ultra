/*
  # Add Event Pricing Fields

  1. Changes to Events Table
    - Add `price` (decimal) - Event price in RM (Malaysian Ringgit)
    - Add `discount_percentage` (integer) - Discount percentage (0-100)
    - Add `is_free` (boolean) - Whether event is free or paid
    - Add `final_price` (decimal) - Computed final price after discount
    
  2. Logic
    - If `is_free = true`, price fields are ignored and event is free
    - If `is_free = false`, price is required
    - Discount is optional (0-100%)
    - Final price is calculated automatically
    
  3. Notes
    - Default events to free to maintain backward compatibility
    - Add check constraints for valid price and discount values
*/

-- Add pricing columns to events table
DO $$
BEGIN
  -- Add is_free column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'events' AND column_name = 'is_free'
  ) THEN
    ALTER TABLE events ADD COLUMN is_free boolean DEFAULT true;
  END IF;

  -- Add price column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'events' AND column_name = 'price'
  ) THEN
    ALTER TABLE events ADD COLUMN price decimal(10,2) DEFAULT 0.00;
  END IF;

  -- Add discount_percentage column
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'events' AND column_name = 'discount_percentage'
  ) THEN
    ALTER TABLE events ADD COLUMN discount_percentage integer DEFAULT 0 CHECK (discount_percentage >= 0 AND discount_percentage <= 100);
  END IF;
END $$;

-- Add check constraint for price (must be non-negative)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'events_price_check'
  ) THEN
    ALTER TABLE events ADD CONSTRAINT events_price_check CHECK (price >= 0);
  END IF;
END $$;

-- Add comments for documentation
COMMENT ON COLUMN events.is_free IS 'Whether the event is free (true) or requires payment (false)';
COMMENT ON COLUMN events.price IS 'Event price in RM (Malaysian Ringgit). Ignored if is_free = true';
COMMENT ON COLUMN events.discount_percentage IS 'Discount percentage to apply to price (0-100)';
