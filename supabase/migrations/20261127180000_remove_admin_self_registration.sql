/*
  # Remove admin self-registration

  register_new_admin() was callable by anyone (anon) and created an ACTIVE admin
  account immediately, so anyone who found the page or the function could make
  themselves an admin. The page is removed from the app and the function is dropped.

  To add a new admin, insert into admin_users from the Supabase SQL editor, e.g.:

    INSERT INTO admin_users (username, password_hash, full_name, is_active, is_public)
    VALUES ('newadmin', crypt('a-strong-password', gen_salt('bf')), 'Nama Admin', true, false);
*/
DROP FUNCTION IF EXISTS register_new_admin(text, text, text, text, text, text, text, text);
DROP FUNCTION IF EXISTS register_new_admin(text, text, text, text);
