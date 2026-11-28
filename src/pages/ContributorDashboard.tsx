import { useEffect, useState } from 'react';
import { Upload, CheckCircle, XCircle, Clock, DollarSign, Award, TrendingUp, Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { ContributorLayout } from '../components/ContributorLayout';

type ContributorStats = {
  totalSubmissions: number;
  pendingSubmissions: number;
  approvedSubmissions: number;
  rejectedSubmissions: number;
  totalEarnings: number;
  pendingEarnings: number;
  paidEarnings: number;
  contributorRating: number;
  contributorPoints: number;
};

type RecentSubmission = {
  id: string;
  title: string;
  status: string;
  created_at: string;
  reviewed_at: string | null;
};

export function ContributorDashboard() {
  const { user, profile } = useAuth();
  const [stats, setStats] = useState<ContributorStats>({
    totalSubmissions: 0,
    pendingSubmissions: 0,
    approvedSubmissions: 0,
    rejectedSubmissions: 0,
    totalEarnings: 0,
    pendingEarnings: 0,
    paidEarnings: 0,
    contributorRating: 0,
    contributorPoints: 0,
  });
  const [recentSubmissions, setRecentSubmissions] = useState<RecentSubmission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      loadDashboardData();
    }
  }, [user]);

  async function loadDashboardData() {
    try {
      const [profileData, submissionsData, contributorProfile, earningsData] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('contributor_points')
          .eq('id', user?.id)
          .maybeSingle(),
        supabase
          .from('contributor_submissions')
          .select('id, title, status, created_at, reviewed_at')
          .eq('contributor_id', user?.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('contributor_profiles')
          .select('*')
          .eq('user_id', user?.id)
          .maybeSingle(),
        supabase
          .from('contributor_submissions')
          .select('earning_amount, payment_status')
          .eq('contributor_id', user?.id)
          .eq('status', 'approved')
      ]);

      const submissions = submissionsData.data || [];
      const totalEarnings = earningsData.data?.reduce((sum, item) => sum + (item.earning_amount || 0), 0) || 0;
      const pendingEarnings = earningsData.data?.filter(item => item.payment_status === 'pending').reduce((sum, item) => sum + (item.earning_amount || 0), 0) || 0;
      const paidEarnings = earningsData.data?.filter(item => item.payment_status === 'paid').reduce((sum, item) => sum + (item.earning_amount || 0), 0) || 0;

      if (contributorProfile.data) {
        setStats({
          totalSubmissions: submissions.length,
          pendingSubmissions: submissions.filter(s => s.status === 'pending').length,
          approvedSubmissions: submissions.filter(s => s.status === 'approved').length,
          rejectedSubmissions: submissions.filter(s => s.status === 'rejected').length,
          totalEarnings,
          pendingEarnings,
          paidEarnings,
          contributorRating: parseFloat(contributorProfile.data.contributor_rating || '0'),
          contributorPoints: profileData.data?.contributor_points || 0,
        });
      } else {
        setStats({
          totalSubmissions: submissions.length,
          pendingSubmissions: submissions.filter(s => s.status === 'pending').length,
          approvedSubmissions: submissions.filter(s => s.status === 'approved').length,
          rejectedSubmissions: submissions.filter(s => s.status === 'rejected').length,
          totalEarnings,
          pendingEarnings,
          paidEarnings,
          contributorRating: 0,
          contributorPoints: profileData.data?.contributor_points || 0,
        });
      }

      if (submissions) {
        setRecentSubmissions(submissions.slice(0, 5));
      }
    } catch (error) {
      console.error('Error loading dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }

  const statCards = [
    {
      title: 'Total Submissions',
      value: stats.totalSubmissions,
      icon: Upload,
      color: 'from-blue-500 to-cyan-500',
      bgColor: 'bg-blue-50',
    },
    {
      title: 'Pending Review',
      value: stats.pendingSubmissions,
      icon: Clock,
      color: 'from-yellow-500 to-amber-500',
      bgColor: 'bg-yellow-50',
    },
    {
      title: 'Approved',
      value: stats.approvedSubmissions,
      icon: CheckCircle,
      color: 'from-green-500 to-emerald-500',
      bgColor: 'bg-green-50',
    },
    {
      title: 'Total Earnings',
      value: `RM${stats.totalEarnings.toFixed(2)}`,
      icon: DollarSign,
      color: 'from-purple-500 to-purple-600',
      bgColor: 'bg-purple-50',
    },
  ];

  function getStatusBadge(status: string) {
    switch (status) {
      case 'pending':
        return { icon: Clock, text: 'Pending', className: 'bg-yellow-100 text-yellow-800' };
      case 'approved':
        return { icon: CheckCircle, text: 'Approved', className: 'bg-green-100 text-green-800' };
      case 'rejected':
        return { icon: XCircle, text: 'Rejected', className: 'bg-red-100 text-red-800' };
      default:
        return { icon: Clock, text: status, className: 'bg-slate-100 text-slate-800' };
    }
  }

  return (
    <ContributorLayout>
      <div>
        <div className="flex items-center justify-between mb-6 md:mb-8">
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-white mb-2">Dashboard</h1>
            <p className="text-white/80">Welcome back, {profile?.full_name}</p>
          </div>
          <div className="flex items-center gap-2 bg-white/10 backdrop-blur-md rounded-xl px-4 py-2 border border-white/20">
            <Award className="text-yellow-300" size={20} />
            <span className="text-white font-semibold">{stats.contributorPoints} Points</span>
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
              <div className="bg-white/10 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <DollarSign className="text-white" size={20} />
                  <span>Earnings Overview</span>
                </h2>
                <div className="space-y-4">
                  <div className="flex items-center justify-between p-3 bg-white/5 rounded-lg">
                    <span className="text-white/80">Total Earned</span>
                    <span className="text-2xl font-bold text-white">
                      RM{stats.totalEarnings.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-amber-500/10 rounded-lg border border-amber-500/20">
                    <span className="text-amber-300">Pending Payment</span>
                    <span className="text-xl font-bold text-amber-300">
                      RM{stats.pendingEarnings.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-green-500/10 rounded-lg border border-green-500/20">
                    <span className="text-green-300">Paid Out</span>
                    <span className="text-xl font-bold text-green-300">
                      RM{stats.paidEarnings.toFixed(2)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-white/60 text-sm">Approval Rate</span>
                      <span className="text-lg font-bold text-white">
                        {stats.totalSubmissions > 0
                          ? ((stats.approvedSubmissions / stats.totalSubmissions) * 100).toFixed(1)
                          : 0}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-white/10 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6">
                <h2 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                  <Eye className="text-white" size={20} />
                  <span>Recent Submissions</span>
                </h2>
                <div className="space-y-3">
                  {recentSubmissions.length === 0 ? (
                    <p className="text-white/60 text-center py-8">No submissions yet</p>
                  ) : (
                    recentSubmissions.map((submission) => {
                      const statusBadge = getStatusBadge(submission.status);
                      const StatusIcon = statusBadge.icon;

                      return (
                        <div
                          key={submission.id}
                          className="flex items-center justify-between p-3 bg-white/10 rounded-lg hover:bg-white/20 transition"
                        >
                          <div className="flex-1 min-w-0 mr-3">
                            <h3 className="font-semibold text-white truncate text-sm">
                              {submission.title}
                            </h3>
                            <p className="text-xs text-white/60">
                              {new Date(submission.created_at).toLocaleDateString()}
                            </p>
                          </div>
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${statusBadge.className}`}>
                            <StatusIcon size={12} />
                            {statusBadge.text}
                          </span>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="bg-gradient-to-br from-white/10 to-white/5 backdrop-blur-md rounded-xl md:rounded-2xl shadow-lg border border-white/20 p-6">
              <h2 className="text-xl font-bold text-white mb-4">Quick Actions</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <a
                  href="/contributor/submissions"
                  className="flex items-center gap-3 p-4 bg-white/10 hover:bg-white/20 rounded-lg transition border border-white/20"
                >
                  <Upload className="text-white" size={24} />
                  <div>
                    <h3 className="font-semibold text-white">Submit New Prompt</h3>
                    <p className="text-xs text-white/60">Share your expertise</p>
                  </div>
                </a>
                <a
                  href="/contributor/earnings"
                  className="flex items-center gap-3 p-4 bg-white/10 hover:bg-white/20 rounded-lg transition border border-white/20"
                >
                  <DollarSign className="text-white" size={24} />
                  <div>
                    <h3 className="font-semibold text-white">View Earnings</h3>
                    <p className="text-xs text-white/60">Track your income</p>
                  </div>
                </a>
                <a
                  href="/contributor/profile"
                  className="flex items-center gap-3 p-4 bg-white/10 hover:bg-white/20 rounded-lg transition border border-white/20"
                >
                  <Award className="text-white" size={24} />
                  <div>
                    <h3 className="font-semibold text-white">Edit Profile</h3>
                    <p className="text-xs text-white/60">Update your info</p>
                  </div>
                </a>
              </div>
            </div>
          </>
        )}
      </div>
    </ContributorLayout>
  );
}
