/*
  # Fix reference-images bucket to allow audio and video uploads

  1. Changes
    - Update `reference-images` bucket allowed MIME types to include audio (mp3, wav, ogg, mpeg) and video (mp4, webm) formats
    - This enables Infinitalk lipsync feature which requires audio file uploads
    - Increase file size limit to 50MB for video/audio files

  2. Important Notes
    - Previously only image types (jpeg, png, webp, gif) were allowed
    - Now supports all media types needed for AI video generation
*/

UPDATE storage.buckets
SET
  allowed_mime_types = ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/x-wav', 'audio/wave',
    'video/mp4', 'video/webm'
  ],
  file_size_limit = 52428800
WHERE name = 'reference-images';
