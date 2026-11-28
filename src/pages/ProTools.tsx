import { memo, useState, useEffect } from 'react';
import {
  Zap, Sparkles, Image, Video, ArrowRight, Plus,
  TrendingUp, History, LogIn, MessageSquare, User, Crown,
  Activity, ChevronRight, Clock,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { TopUpModal } from '../components/TopUpModal';
import { SuccessNotification } from '../components/SuccessNotification';
import { ImageGenerator } from './ImageGenerator';
import { VideoGenerator } from './VideoGenerator';
import { AiChat } from './AiChat';
import { useNavigate, useSearchParams } from 'react-router-dom';

type ActiveView = 'dashboard' | 'image-generator' | 'video-generator' | 'ai-chat';

/* ─── helpers ─── */
function getBalanceState(balance: number) {
  if (balance === 0) return { label: 'No tokens', color: 'text-red-400', bar: 'from-red-500 to-rose-500', hex: '#f87171' };
  if (balance < 50)  return { label: 'Low',  color: 'text-amber-400', bar: 'from-amber-400 to-orange-500', hex: '#fbbf24' };
  if (balance < 200) return { label: 'Good',  color: 'text-blue-400',  bar: 'from-blue-500 to-cyan-400',   hex: '#60a5fa' };
  return               { label: 'Healthy', color: 'text-emerald-400', bar: 'from-emerald-400 to-teal-400', hex: '#34d399' };
}

function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 100_000) return `${Math.floor(n / 1000)}K`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return n.toLocaleString();
}

/* ─── Token sidebar (desktop) ─── */
function TokenBalanceSidebar({ onTopUp }: { onTopUp: () => void }) {
  const { tokenBalance, profile, userTier } = useAuth();
  const balance = tokenBalance?.balance ?? 0;
  const totalPurchased = tokenBalance?.total_purchased ?? 0;
  const totalUsed = tokenBalance?.total_used ?? 0;
  const usagePercent = totalPurchased > 0 ? Math.round((totalUsed / totalPurchased) * 100) : 0;
  const { label, color, bar, hex } = getBalanceState(balance);
  const tierLabel = userTier?.tier_name ?? 'Free';
  const isPro = tierLabel.toLowerCase() !== 'free';

  return (
    <div className="relative rounded-3xl overflow-hidden border border-blue-500/20 bg-[#070d1a]"
      style={{ boxShadow: '0 0 40px rgba(59,130,246,0.08), inset 0 1px 0 rgba(255,255,255,0.05)' }}>

      {/* grid overlay */}
      <div className="absolute inset-0 opacity-[0.04]"
        style={{ backgroundImage: 'linear-gradient(#3b82f6 1px,transparent 1px),linear-gradient(90deg,#3b82f6 1px,transparent 1px)', backgroundSize: '32px 32px' }} />

      {/* blue glow top-right */}
      <div className="absolute -top-10 -right-10 w-48 h-48 rounded-full bg-blue-600/20 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 w-40 h-40 rounded-full bg-cyan-500/10 blur-3xl pointer-events-none" />

      <div className="relative p-6">
        {/* profile row */}
        <div className="flex items-center gap-3 mb-6 pb-5 border-b border-white/5">
          <div className="relative">
            {profile?.avatar_url ? (
              <img src={profile.avatar_url} alt="" className="w-11 h-11 rounded-2xl object-cover border border-blue-500/30" />
            ) : (
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center border border-blue-500/30">
                <User size={18} className="text-white" />
              </div>
            )}
            {isPro && (
              <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 flex items-center justify-center shadow-lg shadow-amber-400/40">
                <Crown size={9} className="text-white" strokeWidth={3} />
              </div>
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-white font-bold text-sm truncate">{profile?.full_name ?? 'Pengguna'}</p>
            <span className={`text-[10px] font-bold uppercase tracking-wider ${isPro ? 'text-amber-400' : 'text-blue-400/70'}`}>{tierLabel}</span>
          </div>
          <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20">
            <Activity size={10} className="text-blue-400" />
            <span className="text-[9px] text-blue-400 font-bold uppercase tracking-wider">Live</span>
          </div>
        </div>

        {/* token label */}
        <div className="flex items-center gap-2 mb-3">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center shadow shadow-blue-500/40">
            <Zap size={11} className="text-white" strokeWidth={3} />
          </div>
          <span className="text-blue-400/70 text-[10px] font-bold uppercase tracking-widest">Token Balance</span>
        </div>

        {/* big number */}
        <div className="relative mb-1">
          <p className="text-5xl font-black text-white tabular-nums leading-none tracking-tight truncate"
            style={{ textShadow: `0 0 30px ${hex}40` }}>
            {formatCompact(balance)}
          </p>
        </div>
        <div className="flex items-center gap-2 mb-5">
          <span className="text-white/25 text-xs">tokens</span>
          <span className={`text-[10px] font-black uppercase tracking-wider ${color}`}>{label}</span>
        </div>

        {/* stats */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          {[
            { icon: TrendingUp, iconColor: 'text-emerald-400', label: 'Dibeli', value: totalPurchased },
            { icon: History,    iconColor: 'text-blue-400',    label: 'Digunakan', value: totalUsed },
          ].map(s => (
            <div key={s.label} className="bg-white/[0.03] border border-white/5 rounded-2xl p-3.5">
              <div className="flex items-center gap-1.5 mb-2">
                <s.icon size={10} className={s.iconColor} />
                <span className="text-white/30 text-[9px] font-bold uppercase tracking-wider">{s.label}</span>
              </div>
              <span className="text-white font-black text-lg tabular-nums">{formatCompact(s.value)}</span>
            </div>
          ))}
        </div>

        {/* usage bar */}
        {totalPurchased > 0 && (
          <div className="mb-5">
            <div className="flex justify-between mb-2">
              <span className="text-white/25 text-[9px] uppercase tracking-wider">Penggunaan</span>
              <span className="text-white/50 text-[9px] font-black">{usagePercent}%</span>
            </div>
            <div className="h-1 bg-white/5 rounded-full overflow-hidden">
              <div className={`h-full rounded-full bg-gradient-to-r ${bar}`}
                style={{ width: `${Math.max(usagePercent, 2)}%`, boxShadow: `0 0 8px ${hex}80` }} />
            </div>
          </div>
        )}

        {/* top up */}
        <button onClick={onTopUp}
          className="group w-full relative overflow-hidden flex items-center justify-center gap-2.5 py-3.5 rounded-2xl text-white font-black text-sm transition duration-300 hover:scale-[1.02] active:scale-[0.98]"
          style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)', boxShadow: '0 0 20px rgba(37,99,235,0.4), inset 0 1px 0 rgba(255,255,255,0.1)' }}>
          <div className="absolute inset-0 bg-white/0 group-hover:bg-white/5 transition-colors" />
          <Plus size={14} strokeWidth={3} />
          TOP UP TOKENS
        </button>
      </div>

      <div className="relative border-t border-white/5 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Sparkles size={10} className="text-amber-400" />
          <span className="text-white/30 text-[10px]">Jana kandungan AI</span>
        </div>
        <button onClick={onTopUp} className="flex items-center gap-0.5 text-blue-400 hover:text-blue-300 text-[10px] font-bold uppercase tracking-wider transition-colors">
          Top Up <ChevronRight size={10} />
        </button>
      </div>
    </div>
  );
}

/* ─── Token card (mobile) ─── */
function TokenBalanceMobile({ onTopUp }: { onTopUp: () => void }) {
  const { tokenBalance, profile, userTier } = useAuth();
  const balance = tokenBalance?.balance ?? 0;
  const totalPurchased = tokenBalance?.total_purchased ?? 0;
  const totalUsed = tokenBalance?.total_used ?? 0;
  const usagePercent = totalPurchased > 0 ? Math.round((totalUsed / totalPurchased) * 100) : 0;
  const { label, color, bar, hex } = getBalanceState(balance);
  const tierLabel = userTier?.tier_name ?? 'Free';
  const isPro = tierLabel.toLowerCase() !== 'free';

  return (
    <div className="relative rounded-3xl overflow-hidden border border-blue-500/20 bg-[#070d1a] mb-5"
      style={{ boxShadow: '0 0 30px rgba(59,130,246,0.08)' }}>
      <div className="absolute inset-0 opacity-[0.03]"
        style={{ backgroundImage: 'linear-gradient(#3b82f6 1px,transparent 1px),linear-gradient(90deg,#3b82f6 1px,transparent 1px)', backgroundSize: '28px 28px' }} />
      <div className="absolute -top-8 -right-8 w-40 h-40 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />

      <div className="relative p-5">
        {/* top row: avatar + balance */}
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="relative">
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="w-10 h-10 rounded-xl object-cover border border-blue-500/30" />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center">
                  <User size={16} className="text-white" />
                </div>
              )}
              {isPro && (
                <div className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 flex items-center justify-center">
                  <Crown size={7} className="text-white" strokeWidth={3} />
                </div>
              )}
            </div>
            <div>
              <p className="text-white font-bold text-sm leading-none mb-0.5 truncate max-w-[130px]">{profile?.full_name ?? 'Pengguna'}</p>
              <span className={`text-[10px] font-bold uppercase tracking-wider ${isPro ? 'text-amber-400' : 'text-blue-400/60'}`}>{tierLabel}</span>
            </div>
          </div>

          <button onClick={onTopUp}
            className="flex-shrink-0 flex flex-col items-center gap-1 px-3.5 py-2.5 rounded-2xl text-white font-black text-[10px] uppercase tracking-wider transition hover:scale-105 active:scale-95"
            style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)', boxShadow: '0 0 16px rgba(37,99,235,0.4)' }}>
            <Plus size={14} strokeWidth={3} />
            Top Up
          </button>
        </div>

        {/* balance number */}
        <div className="flex items-center gap-2 mb-1">
          <Zap size={12} className="text-blue-400 flex-shrink-0" strokeWidth={2.5} />
          <span className="text-[10px] text-blue-400/60 font-bold uppercase tracking-widest">Token Balance</span>
        </div>
        <p className="text-4xl font-black text-white tabular-nums leading-none mb-1 truncate"
          style={{ textShadow: `0 0 20px ${hex}40` }}>
          {formatCompact(balance)}
        </p>
        <span className={`text-xs font-black uppercase tracking-wider ${color} mb-4 block`}>{label}</span>

        {/* stats row */}
        <div className="grid grid-cols-2 gap-2">
          {[
            { icon: TrendingUp, iconColor: 'text-emerald-400', label: 'Dibeli', value: totalPurchased },
            { icon: History,    iconColor: 'text-blue-400',    label: 'Digunakan', value: totalUsed },
          ].map(s => (
            <div key={s.label} className="bg-white/[0.04] border border-white/5 rounded-xl p-3">
              <div className="flex items-center gap-1 mb-1">
                <s.icon size={9} className={s.iconColor} />
                <span className="text-white/30 text-[9px] font-bold uppercase tracking-wider">{s.label}</span>
              </div>
              <span className="text-white font-black text-base tabular-nums">{formatCompact(s.value)}</span>
            </div>
          ))}
        </div>

        {totalPurchased > 0 && (
          <div className="mt-3">
            <div className="flex justify-between mb-1.5">
              <span className="text-white/20 text-[9px] uppercase tracking-wider">Penggunaan</span>
              <span className="text-white/40 text-[9px] font-black">{usagePercent}%</span>
            </div>
            <div className="h-1 bg-white/5 rounded-full overflow-hidden">
              <div className={`h-full rounded-full bg-gradient-to-r ${bar}`}
                style={{ width: `${Math.max(usagePercent, 2)}%`, boxShadow: `0 0 8px ${hex}80` }} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Profile header (top bar right) ─── */
function ProfileHeaderCard({ onTopUp }: { onTopUp: () => void }) {
  const { profile, userTier, tokenBalance } = useAuth();
  const balance = tokenBalance?.balance ?? 0;
  const tierLabel = userTier?.tier_name ?? 'Free';
  const isPro = tierLabel.toLowerCase() !== 'free';

  return (
    <button onClick={onTopUp} className="flex items-center gap-2 group flex-shrink-0">
      <div className="relative flex-shrink-0">
        {profile?.avatar_url ? (
          <img src={profile.avatar_url} alt="" className="w-8 h-8 rounded-xl object-cover border border-blue-500/30" />
        ) : (
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 flex items-center justify-center">
            <User size={14} className="text-white" />
          </div>
        )}
        {isPro && (
          <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-amber-400 flex items-center justify-center">
            <Crown size={7} className="text-white" strokeWidth={3} />
          </div>
        )}
      </div>

      <div className="hidden sm:flex flex-col leading-none">
        <span className="text-sm font-black text-white truncate max-w-[100px]">{profile?.full_name ?? 'Pengguna'}</span>
        <span className={`text-[9px] font-bold uppercase tracking-wider mt-0.5 ${isPro ? 'text-amber-400' : 'text-blue-400/60'}`}>{tierLabel}</span>
      </div>

      <div className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-white text-[11px] font-black transition group-hover:scale-[1.03] active:scale-[0.97]"
        style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)', boxShadow: '0 0 14px rgba(37,99,235,0.5)' }}>
        <Zap size={9} strokeWidth={3} />
        <span className="tabular-nums">{formatCompact(balance)}</span>
      </div>
    </button>
  );
}

/* ─── Tool data ─── */
const TOOLS = [
  {
    id: 'image-generator' as ActiveView,
    icon: Image,
    title: 'IMAGE GENERATOR',
    subtitle: 'Text to Image',
    desc: 'Jana gambar AI dari teks — pelbagai gaya & nisbah.',
    accent: '#f97316',
    glowColor: 'rgba(249,115,22,0.25)',
    borderColor: 'rgba(249,115,22,0.3)',
    bg: 'from-orange-900/80 via-rose-800/70 to-amber-700/60',
    photo: 'https://images.pexels.com/photos/1070534/pexels-photo-1070534.jpeg?auto=compress&cs=tinysrgb&w=1200',
    comingSoon: false,
    tags: [
      { label: '10 token/gambar', amber: true },
      { label: '8 gaya tersedia', amber: false },
      { label: '4 nisbah saiz', amber: false },
    ],
  },
  {
    id: 'video-generator' as ActiveView,
    icon: Video,
    title: 'VIDEO GENERATOR',
    subtitle: 'Text to Video',
    desc: 'Jana video pendek AI — sesuai untuk media sosial.',
    accent: '#06b6d4',
    glowColor: 'rgba(6,182,212,0.25)',
    borderColor: 'rgba(6,182,212,0.3)',
    bg: 'from-blue-900/80 via-cyan-800/70 to-teal-700/60',
    photo: 'https://images.pexels.com/photos/7499161/pexels-photo-7499161.jpeg?auto=compress&cs=tinysrgb&w=1200',
    comingSoon: false,
    tags: [
      { label: '30 token/video', amber: true },
      { label: 'Sehingga 8 saat', amber: false },
      { label: '720p HD', amber: false },
    ],
  },
  {
    id: 'ai-chat' as ActiveView,
    icon: MessageSquare,
    title: 'AI CHAT',
    subtitle: 'ChatGPT · Grok · Gemini',
    desc: 'Chat dengan model AI terbaik dunia dalam satu tempat.',
    accent: '#3b82f6',
    glowColor: 'rgba(59,130,246,0.25)',
    borderColor: 'rgba(59,130,246,0.3)',
    bg: 'from-slate-900/80 via-blue-900/70 to-gray-800/60',
    photo: 'https://images.pexels.com/photos/8438979/pexels-photo-8438979.jpeg?auto=compress&cs=tinysrgb&w=1200',
    comingSoon: true,
    tags: [
      { label: '3-5 token/mesej', amber: true },
      { label: '🤖 ChatGPT', amber: false },
      { label: '⚡ Grok', amber: false },
      { label: '✨ Gemini', amber: false },
    ],
  },
];

function ToolCard({ tool, onClick, wide }: { tool: typeof TOOLS[0]; onClick: () => void; wide?: boolean }) {
  const Icon = tool.icon;
  return (
    <button onClick={tool.comingSoon ? undefined : onClick}
      className={`group relative overflow-hidden rounded-3xl text-left transition duration-300 focus:outline-none ${wide ? 'min-h-[200px]' : 'min-h-[260px]'} ${tool.comingSoon ? 'cursor-default' : ''}`}
      style={{
        border: `1px solid ${tool.borderColor}`,
        boxShadow: `0 0 0 0 ${tool.glowColor}`,
        transition: 'all 0.3s ease',
      }}
      onMouseEnter={e => { if (!tool.comingSoon) { (e.currentTarget as HTMLElement).style.boxShadow = `0 0 30px ${tool.glowColor}, 0 20px 40px rgba(0,0,0,0.4)`; (e.currentTarget as HTMLElement).style.transform = 'translateY(-4px)'; } }}
      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = `0 0 0 0 ${tool.glowColor}`; (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'; }}
    >
      {/* background photo */}
      <div className="absolute inset-0">
        <img src={tool.photo} alt="" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105" />
        <div className={`absolute inset-0 bg-gradient-to-br ${tool.bg}`} />
        {/* dark overlay bottom */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
        {/* grid lines */}
        <div className="absolute inset-0 opacity-[0.06]"
          style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,0.5) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,0.5) 1px,transparent 1px)', backgroundSize: '40px 40px' }} />
      </div>

      {/* scan line animation */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute left-0 right-0 h-px opacity-0 group-hover:opacity-100 group-hover:animate-none"
          style={{ background: `linear-gradient(90deg,transparent,${tool.accent},transparent)`, animation: 'none', top: '50%' }} />
      </div>

      <div className={`relative flex flex-col justify-between h-full ${wide ? 'p-6 sm:p-8' : 'p-6 sm:p-7'}`}
        style={{ minHeight: wide ? '200px' : '260px' }}>
        {/* top row */}
        <div className="flex items-start justify-between">
          <div>
            {/* icon */}
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center border mb-3 group-hover:scale-110 transition-transform duration-300"
              style={{ background: `${tool.accent}20`, borderColor: `${tool.accent}40`, boxShadow: `0 0 20px ${tool.accent}30` }}>
              <Icon size={22} style={{ color: tool.accent }} strokeWidth={1.8} />
            </div>
            {/* subtitle chip */}
            <span className="text-[9px] font-black uppercase tracking-[0.2em] px-2 py-0.5 rounded-md"
              style={{ color: tool.accent, background: `${tool.accent}15`, border: `1px solid ${tool.accent}30` }}>
              {tool.subtitle}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {tool.comingSoon ? (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg border"
                style={{ background: 'rgba(251,191,36,0.12)', borderColor: 'rgba(251,191,36,0.3)' }}>
                <Clock size={9} className="text-amber-400" strokeWidth={2.5} />
                <span className="text-[9px] font-black uppercase tracking-widest text-amber-400">Coming Soon</span>
              </div>
            ) : (
              <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg border"
                style={{ background: `${tool.accent}15`, borderColor: `${tool.accent}30` }}>
                <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: tool.accent }} />
                <span className="text-[9px] font-black uppercase tracking-widest" style={{ color: tool.accent }}>LIVE</span>
              </div>
            )}
            {!tool.comingSoon && (
              <div className="w-7 h-7 rounded-full flex items-center justify-center border opacity-0 group-hover:opacity-100 transition duration-300 translate-x-2 group-hover:translate-x-0"
                style={{ background: `${tool.accent}20`, borderColor: `${tool.accent}40` }}>
                <ArrowRight size={12} style={{ color: tool.accent }} />
              </div>
            )}
          </div>
        </div>

        {/* bottom text */}
        <div>
          <h3 className="font-black text-white leading-tight mb-1"
            style={{ fontSize: wide ? '1.75rem' : '1.5rem', textShadow: `0 0 30px ${tool.accent}60`, letterSpacing: '-0.02em' }}>
            {tool.title}
          </h3>
          <p className="text-white/60 text-sm mb-4 leading-relaxed max-w-sm">{tool.desc}</p>
          <div className="flex items-center gap-2 flex-wrap">
            {tool.tags.map(t => (
              <span key={t.label} className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold"
                style={t.amber
                  ? { color: '#fbbf24', background: 'rgba(251,191,36,0.1)', border: '1px solid rgba(251,191,36,0.25)' }
                  : { color: 'rgba(255,255,255,0.65)', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }
                }>
                {t.amber && <Zap size={8} strokeWidth={3} />}
                {t.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </button>
  );
}

const viewTitle: Record<ActiveView, string> = {
  dashboard: 'PRO TOOLS',
  'image-generator': 'IMAGE GENERATOR',
  'video-generator': 'VIDEO GENERATOR',
  'ai-chat': 'AI CHAT',
};

/* ─── Main ─── */
export const ProTools = memo(function ProTools() {
  const { user, refreshTokenBalance } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [showTopUp, setShowTopUp] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [showSuccess, setShowSuccess] = useState(false);
  const [videoRefImageUrl, setVideoRefImageUrl] = useState<string | null>(null);

  useEffect(() => {
    if (searchParams.get('token_success') === 'true') {
      refreshTokenBalance();
      setShowSuccess(true);
      setSearchParams({}, { replace: true });
    } else if (searchParams.get('token_cancel') === 'true') {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, refreshTokenBalance, setSearchParams]);

  if (!user) {
    return (
      <div className="min-h-full bg-[#050b14] flex items-center justify-center px-6 pb-24">
        <div className="max-w-sm w-full text-center">
          <div className="relative mb-10">
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="w-44 h-44 rounded-full bg-blue-600/20 blur-3xl" />
            </div>
            <div className="relative w-24 h-24 mx-auto rounded-3xl flex items-center justify-center shadow-2xl rotate-3"
              style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)', boxShadow: '0 0 40px rgba(37,99,235,0.5)' }}>
              <Sparkles size={40} className="text-white" strokeWidth={1.5} />
            </div>
          </div>
          <h2 className="text-3xl font-black text-white mb-2 uppercase tracking-tight">Pro Tools</h2>
          <p className="text-white/40 mb-8 leading-relaxed text-sm">Log in untuk akses alat AI premium — jana gambar, video dan chat AI.</p>
          <button onClick={() => navigate('/login')}
            className="w-full flex items-center justify-center gap-2 py-3.5 text-white font-black rounded-2xl mb-3 transition hover:scale-[1.02] active:scale-[0.98]"
            style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)', boxShadow: '0 0 20px rgba(37,99,235,0.4)' }}>
            <LogIn size={18} /> Log Masuk
          </button>
          <button onClick={() => navigate('/register')}
            className="w-full flex items-center justify-center gap-2 py-3.5 bg-white/5 border border-white/10 text-white/70 font-bold rounded-2xl hover:bg-white/10 transition-colors text-sm">
            Daftar Akaun Percuma
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-[#050b14]">

      {/* ── top gradient line ── */}
      <div className="h-px w-full" style={{ background: 'linear-gradient(90deg,transparent,#3b82f6,#06b6d4,transparent)' }} />

      {/* ── Header ── */}
      <div className="sticky top-0 z-40 border-b border-white/5"
        style={{ background: 'rgba(5,11,20,0.85)', backdropFilter: 'blur(20px)', boxShadow: '0 1px 0 rgba(59,130,246,0.1)' }}>
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-10 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              {activeView !== 'dashboard' && (
                <button onClick={() => setActiveView('dashboard')}
                  className="w-8 h-8 rounded-xl flex items-center justify-center border border-white/10 bg-white/5 hover:bg-white/10 transition-colors flex-shrink-0">
                  <ArrowRight size={15} className="text-white/70 rotate-180" />
                </button>
              )}
              <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)', boxShadow: '0 0 14px rgba(37,99,235,0.5)' }}>
                <Sparkles size={14} className="text-white" strokeWidth={2.5} />
              </div>
              <h1 className="text-xs sm:text-base font-black tracking-widest truncate"
                style={{ background: 'linear-gradient(90deg,#60a5fa,#22d3ee)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                {viewTitle[activeView]}
              </h1>
            </div>
            <ProfileHeaderCard onTopUp={() => setShowTopUp(true)} />
          </div>
        </div>
      </div>

      {/* ── Dashboard ── */}
      {activeView === 'dashboard' && (
        <div className="max-w-screen-xl mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-10 pb-28">

          {/* mobile token */}
          <div className="lg:hidden">
            <TokenBalanceMobile onTopUp={() => setShowTopUp(true)} />
          </div>

          {/* desktop 2-col */}
          <div className="lg:grid lg:grid-cols-[300px_1fr] xl:grid-cols-[320px_1fr] lg:gap-8 xl:gap-10">

            {/* left sidebar */}
            <div className="hidden lg:flex flex-col gap-5">
              <TokenBalanceSidebar onTopUp={() => setShowTopUp(true)} />

              {/* tips */}
              <div className="rounded-3xl overflow-hidden border border-blue-500/10 p-5"
                style={{ background: 'rgba(5,11,20,0.8)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.03)' }}>
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-5 h-5 rounded-lg flex items-center justify-center"
                    style={{ background: 'linear-gradient(135deg,#2563eb,#0891b2)' }}>
                    <Sparkles size={9} className="text-white" />
                  </div>
                  <span className="text-xs font-black text-white/60 uppercase tracking-widest">Tips</span>
                </div>
                <ul className="space-y-3">
                  {[
                    { icon: '🎨', text: 'Jana visual promosi dengan Image Generator' },
                    { icon: '🎬', text: 'Buat reel & short-form video AI' },
                    { icon: '💬', text: 'Tanya AI untuk idea, penulisan & analisis' },
                  ].map(t => (
                    <li key={t.icon} className="flex items-start gap-2.5">
                      <span className="text-sm leading-none mt-0.5">{t.icon}</span>
                      <span className="text-[11px] text-white/35 leading-relaxed">{t.text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* right: cards */}
            <div className="flex flex-col gap-4 lg:gap-5">
              {/* desktop: image + video side by side */}
              <div className="hidden lg:grid lg:grid-cols-2 gap-5">
                {TOOLS.slice(0, 2).map(tool => (
                  <ToolCard key={tool.id} tool={tool} onClick={() => { if (tool.id === 'video-generator') setVideoRefImageUrl(null); setActiveView(tool.id); }} />
                ))}
              </div>
              {/* desktop: AI Chat full width */}
              <div className="hidden lg:block">
                <ToolCard tool={TOOLS[2]} onClick={() => setActiveView('ai-chat')} wide />
              </div>
              {/* mobile: stacked */}
              <div className="flex flex-col gap-4 lg:hidden">
                {TOOLS.map(tool => (
                  <ToolCard key={tool.id} tool={tool} onClick={() => { if (tool.id === 'video-generator') setVideoRefImageUrl(null); setActiveView(tool.id); }} />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeView === 'image-generator' && <ImageGenerator onTurnIntoVideo={(url) => { setVideoRefImageUrl(url); setActiveView('video-generator'); }} />}
      {activeView === 'video-generator' && <VideoGenerator initialRefImageUrl={videoRefImageUrl} />}
      {activeView === 'ai-chat' && (
        <div className="flex flex-col" style={{ height: 'calc(100vh - 113px)' }}>
          <AiChat />
        </div>
      )}

      {showTopUp && <TopUpModal onClose={() => setShowTopUp(false)} />}
      <SuccessNotification
        message="Pembayaran berjaya! Token telah dikreditkan ke akaun anda."
        isVisible={showSuccess}
        onClose={() => setShowSuccess(false)}
      />
    </div>
  );
});
