import { supabase } from '../lib/supabase';
import { compressImage } from './imageCompression';

export type ImageType = 'avatar' | 'hero';

export interface UploadImageResult {
  success: boolean;
  url?: string;
  error?: string;
}

export async function uploadProfileImage(
  file: File,
  userId: string,
  imageType: ImageType
): Promise<UploadImageResult> {
  try {
    const isGif = file.type === 'image/gif';
    const maxSizeMB = imageType === 'avatar' ? 2 : 5;
    const compressedFile = isGif ? file : await compressImage(file, maxSizeMB);

    const fileExt = file.name.split('.').pop();
    const fileName = `${userId}/${imageType}.${fileExt}`;

    const existingFile = await supabase.storage
      .from('profile-images')
      .list(userId, {
        search: imageType
      });

    if (existingFile.data && existingFile.data.length > 0) {
      await supabase.storage
        .from('profile-images')
        .remove([`${userId}/${existingFile.data[0].name}`]);
    }

    const { error: uploadError } = await supabase.storage
      .from('profile-images')
      .upload(fileName, compressedFile, {
        upsert: true,
        contentType: compressedFile.type
      });

    if (uploadError) {
      console.error('Upload error:', uploadError);
      return {
        success: false,
        error: uploadError.message
      };
    }

    const { data: urlData } = supabase.storage
      .from('profile-images')
      .getPublicUrl(fileName);

    const imageUrl = `${urlData.publicUrl}?t=${Date.now()}`;

    const columnName = imageType === 'avatar' ? 'avatar_url' : 'hero_image_url';
    const { error: updateError } = await supabase
      .from('user_profiles')
      .update({ [columnName]: imageUrl })
      .eq('id', userId);

    if (updateError) {
      console.error('Profile update error:', updateError);
      return {
        success: false,
        error: 'Failed to update profile'
      };
    }

    return {
      success: true,
      url: imageUrl
    };
  } catch (error) {
    console.error('Error uploading image:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

export async function deleteProfileImage(
  userId: string,
  imageType: ImageType
): Promise<{ success: boolean; error?: string }> {
  try {
    const existingFile = await supabase.storage
      .from('profile-images')
      .list(userId, {
        search: imageType
      });

    if (existingFile.data && existingFile.data.length > 0) {
      const { error: deleteError } = await supabase.storage
        .from('profile-images')
        .remove([`${userId}/${existingFile.data[0].name}`]);

      if (deleteError) {
        return {
          success: false,
          error: deleteError.message
        };
      }
    }

    const columnName = imageType === 'avatar' ? 'avatar_url' : 'hero_image_url';
    const { error: updateError } = await supabase
      .from('user_profiles')
      .update({ [columnName]: null })
      .eq('id', userId);

    if (updateError) {
      return {
        success: false,
        error: 'Failed to update profile'
      };
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

export function validateImageFile(file: File): { valid: boolean; error?: string } {
  const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

  if (!validTypes.includes(file.type)) {
    return {
      valid: false,
      error: 'Please upload a valid image file (JPEG, PNG, WebP, or GIF)'
    };
  }

  const maxSize = 10 * 1024 * 1024;
  if (file.size > maxSize) {
    return {
      valid: false,
      error: 'Image size must be less than 10MB'
    };
  }

  return { valid: true };
}
