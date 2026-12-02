import { createContext, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { verifyAdminSession, AdminUser } from '../lib/adminAuth';
import { getPendingReferral, claimPendingReferral } from '../lib/referral';

interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string;
  hero_image_url?: string;
  bio?: string;
  created_at: string;
  updated_at: string;
  status?: string;
  user_role?: string;
  contributor_points?: number;
  referral_code?: string;
}

interface UserTier {
  tier_name: string;
  tier_slug: string;
  price_myr: number;
  save_limit: number | null;
  upload_limit: number | null;
  storage_mb: number | null;
  status: string;
}

interface TokenBalance {
  balance: number;
  total_purchased: number;
  total_used: number;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  session: Session | null;
  adminUser: AdminUser | null;
  userTier: UserTier | null;
  tokenBalance: TokenBalance | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signUp: (email: string, password: string, fullName: string, phone?: string, selectedPlan?: string) => Promise<{ error: any }>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<{ error: any }>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<{ error: any }>;
  refreshProfile: () => Promise<void>;
  refreshTokenBalance: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [userTier, setUserTier] = useState<UserTier | null>(null);
  const [tokenBalance, setTokenBalance] = useState<TokenBalance | null>(null);
  const [loading, setLoading] = useState(true);
  const profileFetchesRef = useRef(new Map<string, Promise<void>>());

  useEffect(() => {
    let cancelled = false;

    async function restoreSession(nextSession: Session | null) {
      setSession(nextSession);

      if (!nextSession?.user) {
        setUser(null);
        setProfile(null);
        setAdminUser(null);
        setUserTier(null);
        setTokenBalance(null);
        setLoading(false);
        return;
      }

      // Show the authenticated app immediately; profile details continue loading in the background.
      setUser(nextSession.user);
      setLoading(false);
      void fetchProfile(nextSession.user.id, nextSession.user);
      void checkAdminSession();
    }

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void (async () => {
        await restoreSession(nextSession);
      })();
    });

    supabase.auth.getSession()
      .then(({ data: { session: storedSession }, error }) => {
        if (error) throw error;
        void restoreSession(storedSession);
      })
      .catch((error) => {
        console.error('Unable to restore the current session:', error);
        if (!cancelled) {
          setSession(null);
          setUser(null);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    const subscriptionChannel = supabase
      .channel('user-subscription-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_subscriptions'
        },
        (payload) => {
          if (user && (payload.new as any)?.user_id === user.id) {
            fetchProfile(user.id);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(subscriptionChannel);
    };
  }, [user?.id]);

  async function checkAdminSession() {
    try {
      const adminSession = await verifyAdminSession();
      setAdminUser(adminSession);
    } catch (error) {
      console.error('Error verifying admin session:', error);
      setAdminUser(null);
    }
  }

  async function fetchTokenBalance(userId: string) {
    try {
      const { data } = await supabase.rpc('get_or_create_user_tokens', { p_user_id: userId });
      if (data && data.length > 0) {
        setTokenBalance(data[0]);
      } else {
        setTokenBalance({ balance: 0, total_purchased: 0, total_used: 0 });
      }
    } catch {
      setTokenBalance({ balance: 0, total_purchased: 0, total_used: 0 });
    }
  }

  // Affiliate: link a newly signed-up user to the affiliate whose link they used
  useEffect(() => {
    if (!user) return;
    const flag = `pg_ref_done_${user.id}`;
    let done = false;
    try { done = localStorage.getItem(flag) === '1'; } catch { /* ignore */ }
    const hasCode = !!getPendingReferral() || !!user.user_metadata?.referral_code;
    if (done || !hasCode) return;
    claimPendingReferral().finally(() => {
      try { localStorage.setItem(flag, '1'); } catch { /* ignore */ }
    });
  }, [user?.id]);

  async function refreshTokenBalance() {
    if (user) await fetchTokenBalance(user.id);
  }

  async function fetchProfile(userId: string, authenticatedUser?: User) {
    const existingFetch = profileFetchesRef.current.get(userId);
    if (existingFetch) {
      await existingFetch;
      return;
    }

    const profileFetch = (async () => {
      try {
        const [profileResult, tierResult] = await Promise.all([
          supabase
            .from('user_profiles')
            .select('*')
            .eq('id', userId)
            .maybeSingle(),
          supabase.rpc('get_user_tier', { p_user_id: userId })
        ]);

        if (profileResult.error) {
          console.error('Error fetching profile:', profileResult.error);
          throw profileResult.error;
        }

        if (!profileResult.data) {
          console.warn('No profile found for user, attempting to create one...');
          await createProfileIfMissing(userId);
          return;
        }

        setProfile(profileResult.data);
        const currentUser = authenticatedUser || user;
        if (currentUser?.id === userId) {
          setUser(profileResult.data.status === 'approved' ? currentUser : null);
        }

        if (tierResult.data && tierResult.data.length > 0) {
          setUserTier(tierResult.data[0]);
        } else {
          setUserTier(null);
        }

        await fetchTokenBalance(userId);
      } catch (error) {
        console.error('Error in fetchProfile:', error);
      }
    })();

    profileFetchesRef.current.set(userId, profileFetch);
    try {
      await profileFetch;
    } finally {
      profileFetchesRef.current.delete(userId);
    }
  }

  async function createProfileIfMissing(userId: string) {
    try {
      const { error } = await supabase.rpc('create_user_profile_if_missing', {
        p_user_id: userId,
      });

      if (error) {
        console.error('Error creating profile:', error);
        return;
      }

      const { data } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (data) {
        setProfile(data);
      }
    } catch (error) {
      console.error('Error in createProfileIfMissing:', error);
    }
  }

  async function signIn(email: string, password: string) {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) return { error };

      if (data.user) {
        await fetchProfile(data.user.id);

        // Check user approval status
        const { data: statusData, error: statusError } = await supabase
          .rpc('get_user_status', { p_user_id: data.user.id });

        if (statusError) {
          console.error('Error checking user status:', statusError);
          await supabase.auth.signOut();
          return {
            error: {
              message: 'Unable to verify account status. Please try again.'
            }
          };
        }

        if (statusData && statusData.length > 0) {
          const userStatus = statusData[0].status;

          if (userStatus === 'pending') {
            await supabase.auth.signOut();
            return {
              error: {
                message: 'Your account is pending approval. Please wait for admin approval.'
              }
            };
          }

          if (userStatus === 'rejected') {
            await supabase.auth.signOut();
            const reason = statusData[0].rejection_reason
              ? ` Reason: ${statusData[0].rejection_reason}`
              : '';
            return {
              error: {
                message: `Your account has been rejected.${reason}`
              }
            };
          }

          // If user is approved, update last login
          if (userStatus === 'approved') {
            try {
              await supabase.rpc('update_user_last_login', { p_user_id: data.user.id });
            } catch (loginError) {
              console.error('Error updating last login:', loginError);
              // Don't fail the login if this fails
            }
          }
        }
      }

      return { error: null };
    } catch (err: any) {
      console.error('Error during signIn:', err);
      return { error: err };
    }
  }

  async function signUp(email: string, password: string, fullName: string, phone?: string, selectedPlan?: string) {
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: undefined,
          data: {
            full_name: fullName,
            phone_number: phone || '',
            selected_plan: selectedPlan || 'free',
            ...(getPendingReferral() ? { referral_code: getPendingReferral() } : {}),
          },
        },
      });

      if (error) {
        console.error('Supabase signUp error:', {
          message: error.message,
          status: error.status,
          name: error.name,
          code: error.code,
        });

        let friendlyMessage = error.message;

        if (error.message.includes('User already registered')) {
          friendlyMessage = 'This email is already registered. Please sign in instead.';
        } else if (error.message.includes('Invalid email')) {
          friendlyMessage = 'Please enter a valid email address.';
        } else if (error.message.includes('Password should be')) {
          friendlyMessage = 'Password must be at least 6 characters long.';
        } else if (error.message.includes('Database error')) {
          friendlyMessage = 'Registration failed due to a server error. Please try again.';
        }

        return { error: { ...error, code: error.code, message: friendlyMessage } };
      }

      if (data?.user) {
        console.log('User created successfully:', {
          id: data.user.id,
          email: data.user.email,
          confirmed: data.user.email_confirmed_at !== null
        });

        if (!data.user.email_confirmed_at) {
          console.log('Email confirmation is required for this user');
        }

        await new Promise(resolve => setTimeout(resolve, 1000));
        await fetchProfile(data.user.id);
      }

      return { error: null };
    } catch (err: any) {
      console.error('Unexpected error during signUp:', err);
      return {
        error: {
          message: err?.message || 'An unexpected error occurred during registration',
          status: 500,
          name: 'UnexpectedError'
        }
      };
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    setProfile(null);
    setUserTier(null);
  }

  async function resetPassword(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    return { error };
  }

  async function updateProfile(updates: Partial<UserProfile>) {
    if (!user) return { error: new Error('No user logged in') };

    const { error } = await supabase
      .from('user_profiles')
      .update(updates)
      .eq('id', user.id);

    if (!error) {
      await fetchProfile(user.id);
    }

    return { error };
  }

  async function refreshProfile() {
    const { data: { session: currentSession }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (currentSession?.user) {
      await fetchProfile(currentSession.user.id);
    }
  }

  const value = {
    user,
    profile,
    session,
    adminUser,
    userTier,
    tokenBalance,
    loading,
    signIn,
    signUp,
    signOut,
    resetPassword,
    updateProfile,
    refreshProfile,
    refreshTokenBalance,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export type { UserProfile, UserTier, TokenBalance };
