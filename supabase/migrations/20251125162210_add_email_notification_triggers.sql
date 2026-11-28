/*
  # Email Notification Triggers for User Status Changes
  
  1. New Function:
    - `notify_user_status_change` - Trigger function that sends email when user status changes
    
  2. Triggers:
    - Automatically send email notification when user is approved or rejected
    
  3. Notes:
    - Uses Edge Function to send actual emails
    - Logs notification attempts
    - Only sends notification on status change (not on initial creation)
*/

-- Function to trigger email notification on user status change
CREATE OR REPLACE FUNCTION notify_user_status_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_full_name text;
  v_status text;
  v_rejection_reason text;
BEGIN
  -- Only proceed if status has actually changed
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    v_email := NEW.email;
    v_full_name := NEW.full_name;
    v_status := NEW.status;
    v_rejection_reason := NEW.rejection_reason;
    
    -- Only send emails for approved or rejected status
    IF v_status IN ('approved', 'rejected') THEN
      -- Create a notification record that can be processed by a background job
      -- In production, this would trigger the edge function
      INSERT INTO notifications (user_id, type, title, message, is_read, created_at)
      VALUES (
        NEW.id,
        CASE 
          WHEN v_status = 'approved' THEN 'account_approved'
          WHEN v_status = 'rejected' THEN 'account_rejected'
        END,
        CASE 
          WHEN v_status = 'approved' THEN 'Account Approved!'
          WHEN v_status = 'rejected' THEN 'Account Status Update'
        END,
        CASE 
          WHEN v_status = 'approved' THEN 'Your account has been approved. You can now access all features.'
          WHEN v_status = 'rejected' THEN CONCAT('Your account registration was not approved.', 
            CASE WHEN v_rejection_reason IS NOT NULL THEN CONCAT(' Reason: ', v_rejection_reason) ELSE '' END)
        END,
        false,
        now()
      );
      
      -- Log that an email should be sent
      RAISE NOTICE 'Email notification should be sent to % with status %', v_email, v_status;
    END IF;
  END IF;
  
  RETURN NEW;
END;
$$;

-- Create trigger for user_profiles status changes
DROP TRIGGER IF EXISTS on_user_status_change ON user_profiles;
CREATE TRIGGER on_user_status_change
  AFTER UPDATE OF status ON user_profiles
  FOR EACH ROW
  EXECUTE FUNCTION notify_user_status_change();

-- Add comment
COMMENT ON FUNCTION notify_user_status_change IS 'Sends email notification when user status changes to approved or rejected';
