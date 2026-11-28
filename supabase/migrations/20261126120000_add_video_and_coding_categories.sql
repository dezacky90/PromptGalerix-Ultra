/*
  # Add Video and Coding prompt categories

  Ensures the "Video" and "Coding" categories exist and are active,
  so they appear in the sidebar category list, search and upload forms.
  Safe to run more than once.
*/

INSERT INTO prompt_categories (name, slug, display_order, is_active)
VALUES
  ('Video', 'video', COALESCE((SELECT MAX(display_order) FROM prompt_categories), 0) + 1, true),
  ('Coding', 'coding', COALESCE((SELECT MAX(display_order) FROM prompt_categories), 0) + 2, true)
ON CONFLICT (name) DO UPDATE SET is_active = true, updated_at = now();
