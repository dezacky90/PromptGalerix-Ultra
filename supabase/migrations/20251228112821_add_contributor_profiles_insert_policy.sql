/*
  # Add INSERT Policy for Contributor Profiles

  1. Changes
    - Add RLS policy to allow users to insert their own contributor profile
    - This enables the submit_prompt function to create profiles via INSERT...ON CONFLICT
  
  2. Security
    - Users can only insert their own profile (user_id = auth.uid())
    - Maintains existing security model
*/

-- Allow users to create their own contributor profile
CREATE POLICY "Users can create their own contributor profile"
  ON contributor_profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);
