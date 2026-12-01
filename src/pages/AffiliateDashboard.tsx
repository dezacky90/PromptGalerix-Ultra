import { useEffect, useState } from 'react';
import { Users, TrendingUp, DollarSign, Target, Copy, Check, Share2, Gift } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { AffiliateLayout } from '../components/AffiliateLayout';

type AffiliateStats = {
  totalReferrals: number;
  activeReferrals: number;
  totalEarnings: number;
  pendingEarnings: number;
  paidEarnings: number;
  clickCount: number;
  conversionRate: number;
  commissionRate: number;
};

type RecentReferral = {
  id: string;
  referred_user_email: string;
  subscription_created: boolean;
  created_at: string;
};

export function AffiliateDashboard() {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState<AffiliateStats>({
    totalReferrals: 0,
    activeReferrals: 0,
    totalEarnings: 0,
    pendingEarnings: 0,
    paidEarnings: 0,
    clickCount: 0,
    conversionRate: 0,
    commissionRate: 20,
  });
  const [recentReferrals, setRecentReferrals] = useState<RecentReferral[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const referralLink = profile?.referral_code
    ? `${window.location.origin}/register?ref=${profile.referral_code}`
    : '';

  useEffect(() => {
    if (user) {
      loadDashboardData();
    }
  }, [user]);

  async function loadDashboardData() {
    try {
      const [affiliateProfile, referralsData, commissionsData] = await Promise.all([
        supabase
          .from('affiliate_profiles')
          .select('*')
          .eq('user_id', user?.id)
          .maybeSingle(),
        supabase
          .from('affiliate_commissions')
          .select('referred_user_id, amount, status')
          .eq('affiliate_id', user?.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('affiliate_referrals')
          .select('*')
          .eq('affiliate_id', user?.id)
          .order('created_at', { ascending: false }),
      ]);

      if (affiliateProfile.data) {
        // A referral counts as subscribed once a commission exists for it
        const referrals = referralsData.data || [];
        const subscribed = new Set(
          (commissionsData.data || []).map((c: any) => c.referred_user_id)
        );
        const clicks = referrals.reduce((sum, r) => sum + (r.click_count || 0), 0);

        setStats({
          totalReferrals: affiliateProfile.data.total_referrals,
          activeReferrals: affiliateProfile.data.active_referrals,
          totalEarnings: parseFloat(affiliateProfile.data.total_earnings || '0'),
          pendingEarnings: parseFloat(affiliateProfile.data.pending_earnings || '0'),
          paidEarnings: parseFloat(affiliateProfile.data.paid_earnings || '0'),
          clickCount: clicks,
          conversionRate: referrals.length > 0 ? (subscribed.size / referrals.length) * 100 : 0,
          commissionRate: parseFloat(affiliateProfile.data.commission_rate || '20'),
        });
      } else {
        const referrals = referralsData.data || [];
        const subscribed = new Set(
          (commissionsData.data || []).map((c: any) => c.referred_user_id)
        );
        const clicks = referrals.reduce((sum, r) => sum + (r.click_count || 0), 0);

        setStats({
          totalReferrals: referrals.length,
          activeReferrals: subscribed.size,
          totalEarnings: (commissionsData.data || [])
            .filter((c: any) => c.status === 'paid')
            .reduce((sum: number, c: any) => sum + parseFloat(c.amount.toString()), 0),
          pendingEarnings: (commissionsData.data || [])
            .filter((c: any) => c.status !== 'paid')
            .reduce((sum: number, c: any) => sum + parseFloat(c.amount.toString()), 0),
          paidEarnings: 0,
          clickCount: clicks,
          conversionRate: referrals.length > 0 ? (subscribed.size / referrals.length) * 100 : 0,
          commissionRate: 20,
        });
      }

      if (referralsData.data) {
        const referralsWithEmails = await Promise.all(
          referralsData.data.slice(0, 5).map(async (ref) => {
            const { data: userData } = await supabase
              .from('user_profiles')
              .select('email')
              .eq('id', ref.referred_user_id)
              .maybeSingle();

            return {
              ...ref,
              referred_user_email: userData?.email || 'User',
            };
          })
        );
        setRecentReferrals(referralsWithEmails);
      }
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function copyReferralLink() {
    if (!referralLink) return;

    try {
      await navigator.clipboard.writeText(referralLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  }

  const statCards = [
    {
      title: 'Total Referrals',
      value: stats.totalReferrals,
      icon: Users,
      color: 'from-blue-500 to-cyan-500',
    },
    {
      title: 'Active Subscribers',
      value: stats.activeReferrals,
      icon: TrendingUp,
      color: 'from-green-500 to-emerald-500',
    },
    {
      title: 'Total Earnings',
      value: `RM${stats.totalEarnings.toFixed(2)}`,
      icon: DollarSign,
      color: 'from-orange-500 to-amber-500',
    },
    {
      title: 'Pending Earnings',
      value: `RM${stats.pendingEarnings.toFixed(2)}`,
      icon: Gift,
      color: 'from-purple-500 to-purple-600',
    },
  ];

  return (
    <AffiliateLayout>
      <div>
        <div className="flex items-center justify-between mb-6 md:mb-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Dashboard</h1>
            <p className="text-white/80">Welcome back, {profile?.full_name}</p>
          </div>
          <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md rounded-xl px-4 py-2 border border-white/20">
            <Target className="text-yellow-300" size={20} />
            <span className="text-white font-semibold">{stats.commissionRate}% Commission</span>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="inline-block animate-spin rounded-full h-12 w-12 border-4 border-white border-t-transparent"></div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-6 mb-6 md:mb-8">
              {statCards.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.title}
                    className="bg-white/10 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg hover:shadow-2xl transition duration-300 border border-white/20 hover:border-white/30 p-4 md:p-6 group"
                  >
                    <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 md:gap-0 md:mb-4">
                      <div className="p-2 md:p-3 bg-white/20 backdrop-blur-sm rounded-lg md:rounded-xl transition-transform duration-300 group-hover:scale-110">
                        <Icon className="text-white" size={20} strokeWidth={2.5} />
                      </div>
                      <div className="text-2xl md:text-3xl font-bold text-white">
                        {card.value}
                      </div>
                    </div>
                    <h3 className="text-white/80 font-medium text-sm md:text-base">{card.title}</h3>
                  </div>
                );
              })}
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6 mb-6">
              <h2 className="text-xl font-bold text-white mb-4">Your Referral Link</h2>
              <div className="flex gap-3 mb-4">
                <input
                  type="text"
                  value={referralLink}
                  readOnly
                  className="flex-1 px-4 py-3 bg-white/10 border border-white/20 rounded-lg text-white"
                />
                <button
                  onClick={copyReferralLink}
                  className="px-6 py-3 bg-white text-orange-600 rounded-lg font-semibold hover:bg-white/90 transition-colors flex items-center gap-2"
                >
                  {copied ? <Check size={18} /> : <Copy size={18} />}
                  {copied ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <div className="flex items-center gap-2 text-sm text-white/80">
                <Share2 size={16} />
                <span>Share this link to earn {stats.commissionRate}% commission on every subscription!</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <div className="bg-white/10 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <TrendingUp className="text-white" size={20} />
                  <span>Performance Metrics</span>
                </h2>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-white/80">Total Clicks</span>
                    <span className="text-2xl font-bold text-white">{stats.clickCount}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/80">Conversion Rate</span>
                    <span className="text-2xl font-bold text-white">
                      {stats.conversionRate.toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-white/80">Average Commission</span>
                    <span className="text-2xl font-bold text-green-300">
                      RM{stats.totalReferrals > 0 ? (stats.totalEarnings / stats.totalReferrals).toFixed(2) : '0.00'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <Users className="text-white" size={20} />
                  <span>Recent Referrals</span>
                </h2>
                <div className="space-y-3">
                  {recentReferrals.length === 0 ? (
                    <p className="text-white/60 text-center py-8">No referrals yet</p>
                  ) : (
                    recentReferrals.map((referral) => (
                      <div
                        key={referral.id}
                        className="flex items-center justify-between p-3 bg-white/10 rounded-lg hover:bg-white/20 transition"
                      >
                        <div className="flex-1 min-w-0 mr-3">
                          <h3 className="font-semibold text-white truncate text-sm">
                            {referral.referred_user_email}
                          </h3>
                          <p className="text-xs text-white/60">
                            {new Date(referral.created_at).toLocaleDateString()}
                          </p>
                        </div>
                        <span
                          className={`inline-flex px-2 py-1 rounded-full text-xs font-semibold ${
                            referral.subscription_created
                              ? 'bg-green-100 text-green-800'
                              : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {referral.subscription_created ? 'Active' : 'Pending'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6">
              <h2 className="text-xl font-bold text-white mb-4">Quick Actions</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <a
                  href="/affiliate/referrals"
                  className="flex items-center gap-3 p-4 bg-white/10 hover:bg-white/20 rounded-lg transition border border-white/20"
                >
                  <Users className="text-white" size={24} />
                  <div>
                    <h3 className="font-semibold text-white">View All Referrals</h3>
                    <p className="text-xs text-white/60">Track your referrals</p>
                  </div>
                </a>
                <a
                  href="/affiliate/marketing"
                  className="flex items-center gap-3 p-4 bg-white/10 hover:bg-white/20 rounded-lg transition border border-white/20"
                >
                  <Share2 className="text-white" size={24} />
                  <div>
                    <h3 className="font-semibold text-white">Marketing Tools</h3>
                    <p className="text-xs text-white/60">Get promotional materials</p>
                  </div>
                </a>
                <a
                  href="/affiliate/earnings"
                  className="flex items-center gap-3 p-4 bg-white/10 hover:bg-white/20 rounded-lg transition border border-white/20"
                >
                  <DollarSign className="text-white" size={24} />
                  <div>
                    <h3 className="font-semibold text-white">View Earnings</h3>
                    <p className="text-xs text-white/60">Check payouts</p>
                  </div>
                </a>
              </div>
            </div>
          </>
        )}
      </div>
    </AffiliateLayout>
  );
}
