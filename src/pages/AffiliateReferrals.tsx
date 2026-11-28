import { useEffect, useState } from 'react';
import { Users, CheckCircle, Clock, XCircle, Copy, Check, Share2 } from 'lucide-react';
import { AffiliateLayout } from '../components/AffiliateLayout';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface Referral {
  id: string;
  referred_user_id: string;
  referred_name: string;
  referred_email: string;
  signup_completed: boolean;
  subscription_created: boolean;
  commission_amount: number;
  commission_paid: boolean;
  click_count: number;
  created_at: string;
}

export function AffiliateReferrals() {
  const { user, profile } = useAuth();
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'signup' | 'pending'>('all');

  const referralLink = profile?.referral_code
    ? `${window.location.origin}/register?ref=${profile.referral_code}`
    : '';

  useEffect(() => {
    if (user) loadReferrals();
  }, [user]);

  async function loadReferrals() {
    try {
      const { data, error } = await supabase
        .from('affiliate_referrals')
        .select('*')
        .eq('referrer_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const enriched = await Promise.all(
        (data || []).map(async (ref) => {
          const { data: profile } = await supabase
            .from('user_profiles')
            .select('full_name, email')
            .eq('id', ref.referred_user_id)
            .maybeSingle();

          return {
            ...ref,
            referred_name: profile?.full_name || 'User',
            referred_email: profile?.email || '',
          };
        })
      );

      setReferrals(enriched);
    } catch (err) {
      console.error('Error loading referrals:', err);
    } finally {
      setLoading(false);
    }
  }

  async function copyLink() {
    if (!referralLink) return;
    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  }

  const filtered = referrals.filter((r) => {
    if (filter === 'active') return r.subscription_created;
    if (filter === 'signup') return r.signup_completed && !r.subscription_created;
    if (filter === 'pending') return !r.signup_completed;
    return true;
  });

  const totalActive = referrals.filter((r) => r.subscription_created).length;
  const totalSignups = referrals.filter((r) => r.signup_completed).length;
  const totalCommission = referrals.reduce(
    (sum, r) => sum + parseFloat(r.commission_amount?.toString() || '0'),
    0
  );

  return (
    <AffiliateLayout>
      <div>
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-white mb-2">My Referrals</h1>
          <p className="text-white/80">Track all your referrals and their status</p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
            <p className="text-2xl font-bold text-white">{referrals.length}</p>
            <p className="text-sm text-white/70">Total Referrals</p>
          </div>
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
            <p className="text-2xl font-bold text-green-300">{totalActive}</p>
            <p className="text-sm text-white/70">Active Subscribers</p>
          </div>
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
            <p className="text-2xl font-bold text-blue-300">{totalSignups}</p>
            <p className="text-sm text-white/70">Signed Up</p>
          </div>
          <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20">
            <p className="text-2xl font-bold text-yellow-300">RM{totalCommission.toFixed(2)}</p>
            <p className="text-sm text-white/70">Total Commission</p>
          </div>
        </div>

        <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/20 mb-6">
          <div className="flex items-center gap-2 mb-3">
            <Share2 className="text-white" size={18} />
            <h3 className="text-sm font-semibold text-white">Your Referral Link</h3>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={referralLink}
              readOnly
              className="flex-1 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm"
            />
            <button
              onClick={copyLink}
              className="px-4 py-2 bg-white text-orange-600 rounded-lg font-semibold hover:bg-white/90 transition-colors flex items-center gap-2 text-sm"
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        </div>

        <div className="bg-white/10 backdrop-blur-md rounded-xl border border-white/20 overflow-hidden">
          <div className="flex gap-1 p-3 border-b border-white/10 overflow-x-auto">
            {(['all', 'active', 'signup', 'pending'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  filter === f
                    ? 'bg-white text-orange-600'
                    : 'text-white/80 hover:bg-white/10'
                }`}
              >
                {f === 'all' ? `All (${referrals.length})` :
                 f === 'active' ? `Subscribed (${totalActive})` :
                 f === 'signup' ? `Signed Up (${totalSignups - totalActive})` :
                 `Pending (${referrals.length - totalSignups})`}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-10 w-10 border-4 border-white border-t-transparent"></div>
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12">
              <Users className="mx-auto text-white/30 mb-4" size={48} />
              <p className="text-white/60 font-medium">No referrals found</p>
              <p className="text-white/40 text-sm mt-1">Share your referral link to start earning!</p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {filtered.map((referral) => (
                <div
                  key={referral.id}
                  className="flex items-center justify-between p-4 hover:bg-white/5 transition-colors"
                >
                  <div className="flex-1 min-w-0 mr-4">
                    <p className="font-semibold text-white truncate">{referral.referred_name}</p>
                    <p className="text-xs text-white/50 truncate">{referral.referred_email}</p>
                    <p className="text-xs text-white/40 mt-1">
                      {new Date(referral.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0">
                    {referral.commission_amount > 0 && (
                      <span className={`text-sm font-bold ${referral.commission_paid ? 'text-green-300' : 'text-yellow-300'}`}>
                        RM{parseFloat(referral.commission_amount.toString()).toFixed(2)}
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-full ${
                        referral.subscription_created
                          ? 'bg-green-500/20 text-green-300'
                          : referral.signup_completed
                          ? 'bg-blue-500/20 text-blue-300'
                          : 'bg-white/10 text-white/60'
                      }`}
                    >
                      {referral.subscription_created ? (
                        <><CheckCircle size={12} /> Subscribed</>
                      ) : referral.signup_completed ? (
                        <><Clock size={12} /> Signed Up</>
                      ) : (
                        <><XCircle size={12} /> Pending</>
                      )}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AffiliateLayout>
  );
}
