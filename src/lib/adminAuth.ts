import { supabase } from './supabase';

export type AdminUser = {
  admin_id: string;
  username: string;
  is_valid: boolean;
};

export type AdminProfile = {
  id: string;
  username: string;
  full_name: string | null;
  email: string | null;
  phone_number: string | null;
  department: string | null;
  job_title: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string;
  last_login: string | null;
  last_password_change: string | null;
};

export type AdminPreferences = {
  theme_preference: string;
  notification_email: boolean;
  notification_browser: boolean;
  dashboard_layout: string;
  language_preference: string;
  timezone: string;
  items_per_page: number;
};

export type ActivityLog = {
  id: string;
  action_type: string;
  action_description: string;
  affected_table: string | null;
  affected_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
};

export type AdminSession = {
  session_token: string;
  expires_at: string;
};

const SESSION_KEY = 'admin_session_token';

export async function loginAdmin(username: string, password: string): Promise<AdminSession> {
  console.log('🔐 Attempting login for username:', username);

  const { data, error } = await supabase.rpc('verify_admin_password', {
    p_username: username,
    p_password: password,
  });

  console.log('🔍 verify_admin_password response:', { data, error });

  if (error) {
    console.error('❌ RPC Error:', error);
    throw new Error('Authentication failed: Invalid login credentials. Please contact support.');
  }

  if (!data || data.length === 0) {
    console.error('❌ No data returned from verify_admin_password');
    throw new Error('Authentication failed: Invalid login credentials. Please contact support.');
  }

  const adminId = data[0].admin_id;

  const { data: sessionData, error: sessionError } = await supabase.rpc('create_admin_session', {
    p_admin_id: adminId,
    p_ip_address: null,
  });

  if (sessionError || !sessionData || sessionData.length === 0) {
    throw new Error('Failed to create session');
  }

  const session: AdminSession = {
    session_token: sessionData[0].session_token,
    expires_at: sessionData[0].expires_at,
  };

  localStorage.setItem(SESSION_KEY, session.session_token);
  localStorage.setItem('admin_session_expires', session.expires_at);
  localStorage.setItem('admin_id', adminId);

  console.log('✅ Admin login successful! Session created.');
  console.log('   Admin ID:', adminId);
  console.log('   Session expires:', session.expires_at);

  return session;
}

export async function verifyAdminSession(token?: string): Promise<AdminUser | null> {
  const sessionToken = token || localStorage.getItem(SESSION_KEY);

  if (!sessionToken) {
    return null;
  }

  const { data, error } = await supabase.rpc('verify_admin_session', {
    p_token: sessionToken,
  });

  if (error || !data || data.length === 0) {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('admin_session_expires');
    return null;
  }

  const adminUser: AdminUser = {
    admin_id: data[0].admin_id,
    username: data[0].username,
    is_valid: data[0].is_valid,
  };

  if (!adminUser.is_valid) {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('admin_session_expires');
    return null;
  }

  return adminUser;
}

export async function logoutAdmin(): Promise<void> {
  const sessionToken = localStorage.getItem(SESSION_KEY);

  if (sessionToken) {
    await supabase.rpc('logout_admin_session', {
      p_token: sessionToken,
    });
  }

  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem('admin_session_expires');
  localStorage.removeItem('admin_id');
}

export function getStoredSessionToken(): string | null {
  return localStorage.getItem(SESSION_KEY);
}

export function isSessionExpiringSoon(): boolean {
  const expiresAt = localStorage.getItem('admin_session_expires');

  if (!expiresAt) {
    return false;
  }

  const expiryTime = new Date(expiresAt).getTime();
  const now = Date.now();
  const fiveMinutes = 5 * 60 * 1000;

  return expiryTime - now < fiveMinutes && expiryTime > now;
}

export function isSessionExpired(): boolean {
  const expiresAt = localStorage.getItem('admin_session_expires');

  if (!expiresAt) {
    return true;
  }

  const expiryTime = new Date(expiresAt).getTime();
  return Date.now() > expiryTime;
}

export async function getAdminUsername(): Promise<string | null> {
  const sessionToken = localStorage.getItem(SESSION_KEY);

  if (!sessionToken) {
    return null;
  }

  const adminUser = await verifyAdminSession(sessionToken);
  return adminUser ? adminUser.username : null;
}

/* Admin self-registration removed: new admins are created directly in the database. */

export async function getAdminProfile(adminId: string): Promise<AdminProfile | null> {
  try {
    console.log('Fetching admin profile for ID:', adminId);

    const { data, error } = await supabase.rpc('get_admin_profile', {
      p_admin_id: adminId,
    });

    if (error) {
      console.error('Error fetching admin profile:', {
        message: error.message,
        details: error.details,
        hint: error.hint,
      });
      return null;
    }

    if (!data || data.length === 0) {
      console.error('No admin profile found for ID:', adminId);
      return null;
    }

    console.log('Admin profile loaded successfully');
    return data[0];
  } catch (err) {
    console.error('Unexpected error fetching admin profile:', err);
    return null;
  }
}

export async function updateAdminProfile(
  adminId: string,
  updates: Partial<{
    full_name: string;
    email: string;
    phone_number: string;
    department: string;
    job_title: string;
    bio: string;
    avatar_url: string;
  }>
): Promise<{ success: boolean; message: string }> {
  try {
    const { data, error } = await supabase.rpc('update_admin_profile', {
      p_admin_id: adminId,
      p_full_name: updates.full_name || null,
      p_email: updates.email || null,
      p_phone_number: updates.phone_number || null,
      p_department: updates.department || null,
      p_job_title: updates.job_title || null,
      p_bio: updates.bio || null,
      p_avatar_url: updates.avatar_url || null,
    });

    if (error) {
      console.error('Error updating admin profile:', error);
      return {
        success: false,
        message: error.message || 'Failed to update profile',
      };
    }

    if (data && data.length > 0 && data[0].success) {
      return {
        success: true,
        message: data[0].message || 'Profile updated successfully',
      };
    }

    return {
      success: false,
      message: 'Failed to update profile',
    };
  } catch (err) {
    console.error('Unexpected error updating admin profile:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : 'An unexpected error occurred',
    };
  }
}

export async function updateAdminPassword(
  adminId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  try {
    const { data, error } = await supabase.rpc('update_admin_password', {
      p_admin_id: adminId,
      p_current_password: currentPassword,
      p_new_password: newPassword,
    });

    if (error) {
      console.error('Error updating admin password:', error);
      return {
        success: false,
        message: error.message || 'Failed to update password',
      };
    }

    if (data && data.length > 0 && data[0].success) {
      return {
        success: true,
        message: data[0].message || 'Password updated successfully',
      };
    }

    return {
      success: false,
      message: data && data.length > 0 ? data[0].message : 'Failed to update password',
    };
  } catch (err) {
    console.error('Unexpected error updating admin password:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : 'An unexpected error occurred',
    };
  }
}

export async function getAdminPreferences(adminId: string): Promise<AdminPreferences | null> {
  try {
    console.log('Fetching admin preferences for ID:', adminId);

    const { data, error } = await supabase.rpc('get_admin_preferences', {
      p_admin_id: adminId,
    });

    if (error) {
      console.error('Error fetching admin preferences:', {
        message: error.message,
        details: error.details,
      });
      return null;
    }

    if (!data || data.length === 0) {
      console.warn('No preferences found for admin ID:', adminId);
      return null;
    }

    console.log('Admin preferences loaded successfully');
    return data[0];
  } catch (err) {
    console.error('Unexpected error fetching admin preferences:', err);
    return null;
  }
}

export async function updateAdminPreferences(
  adminId: string,
  preferences: Partial<AdminPreferences>
): Promise<{ success: boolean; message: string }> {
  try {
    const { data, error } = await supabase.rpc('update_admin_preferences', {
      p_admin_id: adminId,
      p_theme_preference: preferences.theme_preference || null,
      p_notification_email: preferences.notification_email ?? null,
      p_notification_browser: preferences.notification_browser ?? null,
      p_dashboard_layout: preferences.dashboard_layout || null,
      p_language_preference: preferences.language_preference || null,
      p_timezone: preferences.timezone || null,
      p_items_per_page: preferences.items_per_page || null,
    });

    if (error) {
      console.error('Error updating admin preferences:', error);
      return {
        success: false,
        message: error.message || 'Failed to update preferences',
      };
    }

    if (data && data.length > 0 && data[0].success) {
      return {
        success: true,
        message: data[0].message || 'Preferences updated successfully',
      };
    }

    return {
      success: false,
      message: 'Failed to update preferences',
    };
  } catch (err) {
    console.error('Unexpected error updating admin preferences:', err);
    return {
      success: false,
      message: err instanceof Error ? err.message : 'An unexpected error occurred',
    };
  }
}

export async function getAdminActivityLogs(
  adminId: string,
  limit: number = 50,
  offset: number = 0,
  actionType?: string
): Promise<ActivityLog[]> {
  try {
    const { data, error } = await supabase.rpc('get_admin_activity_logs', {
      p_admin_id: adminId,
      p_limit: limit,
      p_offset: offset,
      p_action_type: actionType || null,
    });

    if (error) {
      console.error('Error fetching admin activity logs:', error);
      return [];
    }

    return data || [];
  } catch (err) {
    console.error('Unexpected error fetching admin activity logs:', err);
    return [];
  }
}

export async function getActiveSessionsCount(adminId: string): Promise<number> {
  try {
    console.log('Fetching active sessions count for admin ID:', adminId);

    const { data, error } = await supabase.rpc('get_admin_sessions_count', {
      p_admin_id: adminId,
    });

    if (error) {
      console.error('Error fetching sessions count:', {
        message: error.message,
        details: error.details,
      });
      return 0;
    }

    console.log('Sessions count:', data);
    return data || 0;
  } catch (err) {
    console.error('Unexpected error fetching sessions count:', err);
    return 0;
  }
}
