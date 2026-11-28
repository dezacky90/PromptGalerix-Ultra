import { useEffect, useState, useCallback } from 'react';
import {
  Zap,
  Users,
  TrendingUp,
  TrendingDown,
  ShoppingCart,
  BarChart3,
  Search,
  RefreshCw,
  ChevronUp,
  ChevronDown,
  Package,
  Coins,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  Eye,
  Filter,
  Download,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { getStoredSessionToken } from '../lib/adminAuth';
import { AdminLayout } from '../components/AdminLayout';

type TokenUser = {
  user_id: string;
  full_name: string;
  email: string;
  avatar_url: string | null;
  balance: number;
  total_purchased: number;
  total_used: number;
  updated_at: string;
};

type TokenTransaction = {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  type: 'topup' | 'usage' | 'bonus' | 'refund';
  amount: number;
  balance_after: number;
  description: string;
  created_at: string;
};

type TokenPackage = {
  id: string;
  name: string;
  tokens: number;
  bonus_tokens: number;
  price_myr: number;
  is_popular: boolean;
  is_active: boolean;
  display_order: number;
  color_from: string;
  color_to: string;
  stripe_price_id: string | null;
};

type TokenPurchase = {
  id: string;
  user_id: string;
  full_name: string;
  email: string;
  package_name: string;
  tokens_credited: number;
  amount_paid: number;
  status: string;
  stripe_session_id: string | null;
  created_at: string;
  completed_at: string | null;
};

type OverviewStats = {
  totalTokensCirculating: number;
  totalTokensSold: number;
  totalTokensUsed: number;
  totalUsersWithTokens: number;
  totalRevenueMYR: number;
  avgBalancePerUser: number;
  topupCount: number;
  usageCount: number;
};

type SortField = 'balance' | 'total_purchased' | 'total_used' | 'updated_at';
type SortDir = 'asc' | 'desc';

const TYPE_CONFIG: Record<string, { label: string; color: string; bg: string; icon: typeof TrendingUp }> = {
  topup:  { label: 'Top Up',  color: 'text-green-700',  bg: 'bg-green-100',  icon: TrendingUp },
  usage:  { label: 'Usage',   color: 'text-blue-700',   bg: 'bg-blue-100',   icon: TrendingDown },
  bonus:  { label: 'Bonus',   color: 'text-amber-700',  bg: 'bg-amber-100',  icon: ArrowUpRight },
  refund: { label: 'Refund',  color: 'text-gray-600',   bg: 'bg-gray-100',   icon: ArrowDownRight },
};

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
}: {
  icon: typeof Zap;
  label: string;
  value: string;
  sub?: string;
  color: string;
}) {
  return (
    <div className="bg-white rounded-2xl p-5 border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl ${color} flex items-center justify-center`}>
          <Icon size={18} className="text-white" strokeWidth={2} />
        </div>
      </div>
      <div className="text-2xl font-extrabold text-gray-900 tabular-nums">{value}</div>
      <div className="text-xs font-medium text-gray-400 mt-0.5">{label}</div>
      {sub && <div className="text-xs text-gray-500 mt-1">{sub}</div>}
    </div>
  );
}

function PackageCard({ pkg }: { pkg: TokenPackage }) {
  const total = pkg.tokens + pkg.bonus_tokens;
  const perToken = pkg.price_myr / total;

  const COLOR_MAP: Record<string, string> = {
    'from-gray-600': '#4b5563', 'to-gray-800': '#1f2937',
    'from-blue-500': '#3b82f6', 'to-cyan-500': '#06b6d4',
    'from-amber-500': '#f59e0b', 'to-orange-600': '#ea580c',
    'from-rose-500': '#f43f5e', 'to-orange-500': '#f97316',
  };
  const gradStyle = {
    background: `linear-gradient(135deg, ${COLOR_MAP[pkg.color_from] || '#3b82f6'}, ${COLOR_MAP[pkg.color_to] || '#06b6d4'})`,
  };

  return (
    <div className={`relative rounded-2xl p-4 text-white overflow-hidden ${!pkg.is_active ? 'opacity-50' : ''}`} style={gradStyle}>
      {pkg.is_popular && (
        <div className="absolute top-2 right-2 text-[10px] font-bold bg-white/20 backdrop-blur-sm px-2 py-0.5 rounded-full">POPULAR</div>
      )}
      {!pkg.is_active && (
        <div className="absolute top-2 left-2 text-[10px] font-bold bg-black/20 px-2 py-0.5 rounded-full">INACTIVE</div>
      )}
      <div className="text-xs font-semibold text-white/70 mb-1">{pkg.name}</div>
      <div className="text-2xl font-extrabold">{total.toLocaleString()}</div>
      <div className="text-xs text-white/70 mb-3">
        {pkg.tokens.toLocaleString()} + {pkg.bonus_tokens} bonus tokens
      </div>
      <div className="flex items-end justify-between">
        <div>
          <div className="text-lg font-bold">RM {Number(pkg.price_myr).toFixed(2)}</div>
          <div className="text-[10px] text-white/60">RM {perToken.toFixed(3)} / token</div>
        </div>
      </div>
    </div>
  );
}

export function AdminTokenMonitor() {
  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [users, setUsers] = useState<TokenUser[]>([]);
  const [transactions, setTransactions] = useState<TokenTransaction[]>([]);
  const [packages, setPackages] = useState<TokenPackage[]>([]);
  const [purchases, setPurchases] = useState<TokenPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'transactions' | 'purchases' | 'packages'>('overview');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState<SortField>('balance');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [txFilter, setTxFilter] = useState<'all' | 'topup' | 'usage' | 'bonus' | 'refund'>('all');
  const [refreshing, setRefreshing] = useState(false);

  const fetchAll = useCallback(async () => {
    setRefreshing(true);
    const token = getStoredSessionToken() || '';
    try {
      const [usersRes, txRes, pkgRes, purchasesRes] = await Promise.all([
        supabase
          .from('user_tokens')
          .select(`
            user_id,
            balance,
            total_purchased,
            total_used,
            updated_at,
            user_profiles!user_tokens_user_id_user_profiles_fk (full_name, email, avatar_url)
          `)
          .order('balance', { ascending: false })
          .setHeader('x-admin-token', token),

        supabase
          .from('token_transactions')
          .select(`
            id,
            user_id,
            type,
            amount,
            balance_after,
            description,
            created_at,
            user_profiles!token_transactions_user_id_user_profiles_fk (full_name, email)
          `)
          .order('created_at', { ascending: false })
          .limit(200)
          .setHeader('x-admin-token', token),

        supabase
          .from('token_packages')
          .select('*')
          .order('display_order', { ascending: true })
          .setHeader('x-admin-token', token),

        supabase
          .from('token_purchases')
          .select(`
            id,
            user_id,
            tokens_credited,
            amount_paid,
            status,
            stripe_session_id,
            created_at,
            completed_at,
            package:package_id (name),
            user_profiles!token_purchases_user_id_user_profiles_fk (full_name, email)
          `)
          .order('created_at', { ascending: false })
          .limit(200)
          .setHeader('x-admin-token', token),
      ]);

      const rawUsers: TokenUser[] = (usersRes.data || []).map((r: any) => ({
        user_id: r.user_id,
        balance: r.balance,
        total_purchased: r.total_purchased,
        total_used: r.total_used,
        updated_at: r.updated_at,
        full_name: r.user_profiles?.full_name || 'Unknown',
        email: r.user_profiles?.email || '',
        avatar_url: r.user_profiles?.avatar_url || null,
      }));

      const rawTx: TokenTransaction[] = (txRes.data || []).map((r: any) => ({
        id: r.id,
        user_id: r.user_id,
        type: r.type,
        amount: r.amount,
        balance_after: r.balance_after,
        description: r.description,
        created_at: r.created_at,
        full_name: r.user_profiles?.full_name || 'Unknown',
        email: r.user_profiles?.email || '',
      }));

      setUsers(rawUsers);
      setTransactions(rawTx);
      setPackages(pkgRes.data || []);

      const rawPurchases: TokenPurchase[] = (purchasesRes.data || []).map((r: any) => ({
        id: r.id,
        user_id: r.user_id,
        full_name: r.user_profiles?.full_name || 'Unknown',
        email: r.user_profiles?.email || '',
        package_name: r.package?.name || 'Unknown',
        tokens_credited: r.tokens_credited,
        amount_paid: r.amount_paid,
        status: r.status,
        stripe_session_id: r.stripe_session_id,
        created_at: r.created_at,
        completed_at: r.completed_at,
      }));
      setPurchases(rawPurchases);

      const totalCirculating = rawUsers.reduce((s, u) => s + u.balance, 0);
      const totalSold = rawUsers.reduce((s, u) => s + u.total_purchased, 0);
      const totalUsed = rawUsers.reduce((s, u) => s + u.total_used, 0);
      const topupTxs = rawTx.filter((t) => t.type === 'topup');
      const usageTxs = rawTx.filter((t) => t.type === 'usage');

      const totalRevenue = rawPurchases
        .filter((p) => p.status === 'completed')
        .reduce((acc, p) => acc + Number(p.amount_paid), 0);

      setOverview({
        totalTokensCirculating: totalCirculating,
        totalTokensSold: totalSold,
        totalTokensUsed: totalUsed,
        totalUsersWithTokens: rawUsers.length,
        totalRevenueMYR: totalRevenue,
        avgBalancePerUser: rawUsers.length > 0 ? Math.round(totalCirculating / rawUsers.length) : 0,
        topupCount: topupTxs.length,
        usageCount: usageTxs.length,
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  useEffect(() => {
    const channel = supabase
      .channel('admin-token-monitor')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'token_purchases' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'token_transactions' }, () => fetchAll())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'user_tokens' }, () => fetchAll())
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [fetchAll]);

  function handleSort(field: SortField) {
    if (sortField === field) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortField(field); setSortDir('desc'); }
  }

  const filteredUsers = users
    .filter((u) =>
      !search || u.full_name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
    )
    .sort((a, b) => {
      const mult = sortDir === 'asc' ? 1 : -1;
      if (sortField === 'updated_at') return mult * (new Date(a.updated_at).getTime() - new Date(b.updated_at).getTime());
      return mult * (a[sortField] - b[sortField]);
    });

  const filteredTx = transactions.filter((t) =>
    (txFilter === 'all' || t.type === txFilter) &&
    (!search || t.full_name.toLowerCase().includes(search.toLowerCase()) ||
      t.email.toLowerCase().includes(search.toLowerCase()))
  );

  function SortIcon({ field }: { field: SortField }) {
    if (sortField !== field) return <ChevronUp size={12} className="text-gray-300" />;
    return sortDir === 'asc'
      ? <ChevronUp size={12} className="text-blue-500" />
      : <ChevronDown size={12} className="text-blue-500" />;
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString('ms-MY', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function Avatar({ name, url }: { name: string; url: string | null }) {
    if (url) return <img src={url} className="w-8 h-8 rounded-full object-cover" alt="" />;
    return (
      <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white text-xs font-bold">
        {name.charAt(0).toUpperCase()}
      </div>
    );
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="w-10 h-10 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      </AdminLayout>
    );
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'users', label: `Users (${users.length})`, icon: Users },
    { id: 'transactions', label: `Transactions (${transactions.length})`, icon: Activity },
    { id: 'purchases', label: `Purchases (${purchases.length})`, icon: ShoppingCart },
    { id: 'packages', label: 'Packages', icon: Package },
  ] as const;

  return (
    <AdminLayout>
      <div className="p-4 sm:p-6 max-w-7xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-600 flex items-center justify-center">
                <Zap size={16} className="text-white" strokeWidth={2.5} />
              </div>
              Token Monitor
            </h1>
            <p className="text-sm text-gray-500 mt-0.5 ml-10">Track token usage, top-ups, and user balances</p>
          </div>
          <button
            onClick={fetchAll}
            disabled={refreshing}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition duration-200 ${
                  activeTab === tab.id
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <Icon size={13} />
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'overview' && overview && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                icon={Coins}
                label="Tokens in Circulation"
                value={overview.totalTokensCirculating.toLocaleString()}
                color="bg-gradient-to-br from-blue-500 to-cyan-500"
              />
              <StatCard
                icon={ShoppingCart}
                label="Total Tokens Sold"
                value={overview.totalTokensSold.toLocaleString()}
                color="bg-gradient-to-br from-green-500 to-emerald-600"
              />
              <StatCard
                icon={Zap}
                label="Total Tokens Used"
                value={overview.totalTokensUsed.toLocaleString()}
                color="bg-gradient-to-br from-amber-500 to-orange-600"
              />
              <StatCard
                icon={Users}
                label="Users with Tokens"
                value={overview.totalUsersWithTokens.toLocaleString()}
                color="bg-gradient-to-br from-rose-500 to-pink-600"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <StatCard
                icon={TrendingUp}
                label="Est. Revenue"
                value={`RM ${overview.totalRevenueMYR.toFixed(2)}`}
                color="bg-gradient-to-br from-teal-500 to-cyan-600"
              />
              <StatCard
                icon={BarChart3}
                label="Avg Token Balance"
                value={overview.avgBalancePerUser.toLocaleString()}
                sub="per active user"
                color="bg-gradient-to-br from-sky-500 to-blue-600"
              />
              <StatCard
                icon={ArrowUpRight}
                label="Top-Up Events"
                value={overview.topupCount.toLocaleString()}
                color="bg-gradient-to-br from-violet-500 to-purple-600"
              />
              <StatCard
                icon={Activity}
                label="Usage Events"
                value={overview.usageCount.toLocaleString()}
                color="bg-gradient-to-br from-gray-500 to-gray-700"
              />
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <h3 className="text-sm font-bold text-gray-700 mb-4">Token Health Overview</h3>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                    <span>Tokens Used vs Sold</span>
                    <span className="font-semibold">
                      {overview.totalTokensSold > 0
                        ? Math.round((overview.totalTokensUsed / overview.totalTokensSold) * 100)
                        : 0}%
                    </span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full transition duration-300"
                      style={{
                        width: `${overview.totalTokensSold > 0 ? Math.min(100, Math.round((overview.totalTokensUsed / overview.totalTokensSold) * 100)) : 0}%`,
                      }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                    <span>Tokens Remaining (Unredeemed)</span>
                    <span className="font-semibold">
                      {overview.totalTokensSold > 0
                        ? Math.round((overview.totalTokensCirculating / overview.totalTokensSold) * 100)
                        : 100}%
                    </span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-green-500 to-emerald-500 rounded-full transition duration-300"
                      style={{
                        width: `${overview.totalTokensSold > 0 ? Math.min(100, Math.round((overview.totalTokensCirculating / overview.totalTokensSold) * 100)) : 100}%`,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-700">Top 5 Users by Balance</h3>
              </div>
              <div className="divide-y divide-gray-50">
                {users.slice(0, 5).map((u, i) => (
                  <div key={u.user_id} className="flex items-center gap-3 px-5 py-3">
                    <span className="w-5 text-xs font-bold text-gray-400">{i + 1}</span>
                    <Avatar name={u.full_name} url={u.avatar_url} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-gray-800 truncate">{u.full_name}</div>
                      <div className="text-xs text-gray-400 truncate">{u.email}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-bold text-blue-600 tabular-nums">{u.balance.toLocaleString()}</div>
                      <div className="text-[10px] text-gray-400">tokens</div>
                    </div>
                  </div>
                ))}
                {users.length === 0 && (
                  <div className="px-5 py-8 text-center text-sm text-gray-400">No token holders yet</div>
                )}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search users..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">User</th>
                      {([
                        { field: 'balance' as SortField, label: 'Balance' },
                        { field: 'total_purchased' as SortField, label: 'Purchased' },
                        { field: 'total_used' as SortField, label: 'Used' },
                        { field: 'updated_at' as SortField, label: 'Last Activity' },
                      ]).map(({ field, label }) => (
                        <th
                          key={field}
                          className="text-right px-4 py-3 text-xs font-semibold text-gray-500 cursor-pointer hover:text-blue-600 transition-colors"
                          onClick={() => handleSort(field)}
                        >
                          <div className="flex items-center justify-end gap-1">
                            {label}
                            <SortIcon field={field} />
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredUsers.map((u) => {
                      const usagePct = u.total_purchased > 0 ? Math.round((u.total_used / u.total_purchased) * 100) : 0;
                      return (
                        <tr key={u.user_id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={u.full_name} url={u.avatar_url} />
                              <div className="min-w-0">
                                <div className="font-semibold text-gray-800 text-xs truncate max-w-[140px]">{u.full_name}</div>
                                <div className="text-[10px] text-gray-400 truncate max-w-[140px]">{u.email}</div>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="font-bold text-blue-600 tabular-nums">{u.balance.toLocaleString()}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="font-semibold text-green-600 tabular-nums">{u.total_purchased.toLocaleString()}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex flex-col items-end gap-1">
                              <span className="font-semibold text-gray-700 tabular-nums">{u.total_used.toLocaleString()}</span>
                              <div className="w-16 h-1 bg-gray-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-gradient-to-r from-blue-500 to-cyan-500 rounded-full"
                                  style={{ width: `${usagePct}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right text-[10px] text-gray-400 whitespace-nowrap">
                            {formatDate(u.updated_at)}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-12 text-center text-sm text-gray-400">
                          No users found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 border-t border-gray-100 text-xs text-gray-400">
                {filteredUsers.length} of {users.length} users
              </div>
            </div>
          </div>
        )}

        {activeTab === 'transactions' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search by user..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400"
                />
              </div>
              <div className="flex gap-1.5 bg-gray-100 rounded-xl p-1">
                {(['all', 'topup', 'usage', 'bonus', 'refund'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setTxFilter(f)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition ${
                      txFilter === f ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    {f === 'all' ? 'All' : TYPE_CONFIG[f]?.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">User</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">Type</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Amount</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Balance After</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 hidden sm:table-cell">Description</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredTx.map((tx) => {
                      const cfg = TYPE_CONFIG[tx.type] || TYPE_CONFIG.usage;
                      const TxIcon = cfg.icon;
                      return (
                        <tr key={tx.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="min-w-0">
                              <div className="font-semibold text-gray-800 text-xs truncate max-w-[120px]">{tx.full_name}</div>
                              <div className="text-[10px] text-gray-400 truncate max-w-[120px]">{tx.email}</div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold ${cfg.bg} ${cfg.color}`}>
                              <TxIcon size={10} />
                              {cfg.label}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className={`font-bold tabular-nums ${tx.type === 'topup' || tx.type === 'bonus' ? 'text-green-600' : 'text-gray-700'}`}>
                              {tx.type === 'usage' ? '-' : '+'}{tx.amount.toLocaleString()}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="font-semibold text-blue-600 tabular-nums">{tx.balance_after.toLocaleString()}</span>
                          </td>
                          <td className="px-4 py-3 hidden sm:table-cell">
                            <span className="text-xs text-gray-500 truncate max-w-[180px] block">{tx.description}</span>
                          </td>
                          <td className="px-4 py-3 text-right text-[10px] text-gray-400 whitespace-nowrap">
                            {formatDate(tx.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                    {filteredTx.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-400">
                          No transactions found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 border-t border-gray-100 text-xs text-gray-400">
                Showing {filteredTx.length} of {transactions.length} transactions (last 200)
              </div>
            </div>
          </div>
        )}

        {activeTab === 'purchases' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <StatCard
                icon={ShoppingCart}
                label="Total Purchases"
                value={purchases.filter(p => p.status === 'completed').length.toLocaleString()}
                color="bg-gradient-to-br from-green-500 to-emerald-600"
              />
              <StatCard
                icon={Coins}
                label="Total Revenue"
                value={`RM ${purchases.filter(p => p.status === 'completed').reduce((s, p) => s + Number(p.amount_paid), 0).toFixed(2)}`}
                color="bg-gradient-to-br from-blue-500 to-cyan-600"
              />
              <StatCard
                icon={Zap}
                label="Tokens Credited"
                value={purchases.filter(p => p.status === 'completed').reduce((s, p) => s + p.tokens_credited, 0).toLocaleString()}
                color="bg-gradient-to-br from-amber-500 to-orange-600"
              />
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">User</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">Package</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Tokens</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Amount</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">Status</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {purchases.map((p) => (
                      <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-gray-800 text-xs truncate max-w-[140px]">{p.full_name}</div>
                            <div className="text-[10px] text-gray-400 truncate max-w-[140px]">{p.email}</div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-xs font-semibold text-gray-700">{p.package_name}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-bold text-blue-600 tabular-nums">{p.tokens_credited.toLocaleString()}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="font-semibold text-gray-700">RM {Number(p.amount_paid).toFixed(2)}</span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${
                            p.status === 'completed' ? 'bg-green-100 text-green-700' :
                            p.status === 'pending' ? 'bg-amber-100 text-amber-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {p.status === 'completed' ? 'Completed' : p.status === 'pending' ? 'Pending' : 'Failed'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right text-[10px] text-gray-400 whitespace-nowrap">
                          {formatDate(p.created_at)}
                        </td>
                      </tr>
                    ))}
                    {purchases.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-12 text-center text-sm text-gray-400">
                          No purchases yet
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-3 border-t border-gray-100 text-xs text-gray-400">
                Showing {purchases.length} purchases
              </div>
            </div>
          </div>
        )}

        {activeTab === 'packages' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {packages.map((pkg) => (
                <PackageCard key={pkg.id} pkg={pkg} />
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
              <div className="p-5 border-b border-gray-100">
                <h3 className="text-sm font-bold text-gray-700">Package Details</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-100">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">Package</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Tokens</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Bonus</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Total</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Price (MYR)</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">Per Token</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-gray-500">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {packages.map((pkg) => {
                      const total = pkg.tokens + pkg.bonus_tokens;
                      return (
                        <tr key={pkg.id} className="hover:bg-gray-50 transition-colors">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-gray-800">{pkg.name}</span>
                              {pkg.is_popular && (
                                <span className="text-[10px] font-bold bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-full">POPULAR</span>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-gray-700 tabular-nums">{pkg.tokens.toLocaleString()}</td>
                          <td className="px-4 py-3 text-right font-semibold text-green-600 tabular-nums">+{pkg.bonus_tokens}</td>
                          <td className="px-4 py-3 text-right font-bold text-blue-600 tabular-nums">{total.toLocaleString()}</td>
                          <td className="px-4 py-3 text-right font-semibold text-gray-700">RM {Number(pkg.price_myr).toFixed(2)}</td>
                          <td className="px-4 py-3 text-right text-xs text-gray-500">RM {(pkg.price_myr / total).toFixed(3)}</td>
                          <td className="px-4 py-3 text-center">
                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full ${pkg.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                              {pkg.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
