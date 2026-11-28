/*
  # Plan contents

  Free:    250 free prompts, 10 prompt copies, no favourites
  Basic:   all premium prompts, 300 prompt copies, Contributor & Affiliate, limited E-Learning
  Premium: all premium prompts, unlimited copies, all programs, favourites, full Mastery classes

  Favourites (saved prompts) are Premium only, so save_limit is 0 for Free and Basic.
  Which lessons Basic can open is set per lesson in admin (Learning > lock > plan).
*/
UPDATE membership_tiers
SET features = '["Akses 250 prompt percuma"]'::jsonb, save_limit = 0, updated_at = now()
WHERE slug = 'free';

UPDATE membership_tiers
SET features = '["Akses semua prompt premium", "Program Contributor & Affiliate", "E-Learning akses terhad"]'::jsonb,
    save_limit = 0, updated_at = now()
WHERE slug = 'basic';

UPDATE membership_tiers
SET features = '["Akses semua prompt premium", "Semua program (Affiliate & Contributor)", "Kegemaran", "Akses penuh kelas Mastery"]'::jsonb,
    save_limit = NULL, updated_at = now()
WHERE slug = 'premium';
