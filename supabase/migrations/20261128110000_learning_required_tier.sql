/*
  # Choose which plan unlocks a locked lesson

  learning_content.required_tier: the lowest plan that can open a locked lesson
  (e.g. 'basic' or 'premium'). NULL on a locked lesson = any paid plan (old behaviour).
  Lifetime always counts as the top plan.
*/
ALTER TABLE learning_content ADD COLUMN IF NOT EXISTS required_tier text;
