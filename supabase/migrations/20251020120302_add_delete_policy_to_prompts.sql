/*
  # Add DELETE policy for prompts table
  
  1. Changes
    - Add DELETE policy to allow anyone (including admin users) to delete prompts
    - This enables admin dashboard content management functionality
    
  2. Security
    - Policy allows anonymous and authenticated users to delete prompts
    - In production, you may want to restrict this to authenticated admins only
    
  3. Important Notes
    - This policy is necessary for the admin dashboard delete functionality to work
    - Without this policy, DELETE operations will fail due to RLS being enabled
*/

-- Allow anyone to delete prompts (needed for admin functionality)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies 
    WHERE schemaname = 'public' 
    AND tablename = 'prompts' 
    AND policyname = 'Anyone can delete prompts'
  ) THEN
    CREATE POLICY "Anyone can delete prompts"
      ON prompts
      FOR DELETE
      TO anon, authenticated
      USING (true);
  END IF;
END $$;
