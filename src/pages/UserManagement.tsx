import { useState, useEffect } from 'react';
import { formatRM } from '../lib/money';
import { toCsv, downloadCsv } from '../lib/csv';
import { UserImportModal } from '../components/UserImportModal';

import {
  Users, Trash2, Search, Mail, AlertCircle,
  CheckCircle, XCircle, Clock, UserCheck, UserX,
  MessageSquare, ChevronLeft,
  ChevronRight, Phone, MapPin, Download, Crown, Zap, Star, ArrowUpCircle,
  KeyRound, Copy, Check, Upload
} from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

/* Plans an admin can give but users cannot buy (e.g. Lifetime). */
const isAdminOnlyTier = (t: { slug?: string; admin_only?: boolean | null }) => Boolean(t.admin_only) || t.slug === 'lifetime';

interface User {
  id: string;
  email: string;
  created_at: string;
  full_name: string;
  username?: string;
  avatar_url?: string;
  bio?: string;
  updated_at: string;
  status?: 'pending' | 'approved' | 'rejected';
  approved_at?: string;
  approved_by?: string;
  rejection_reason?: string;
  rejected_at?: string;
  last_login?: string;
  phone_number?: string;
  address?: string;
  login_count?: number;
  membership_tier?: string;
  tier_slug?: string;
}

interface MembershipTier {
  id: string;
  name: string;
  slug: string;
  price_myr: number;
  stripe_payment_mode?: string;
}

interface UserStats {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}

interface MembershipStats {
  tierName: string;
  tierSlug: string;
  userCount: number;
  percentage: number;
}

type TabType = 'all' | 'pending' | 'approved' | 'rejected';

interface DeleteConfirmModalProps {
  isOpen: boolean;
  userName: string;
  userEmail: string;
  onConfirm: () => void;
  onCancel: () => void;
  isDeleting: boolean;
}

interface ApprovalModalProps {
  isOpen: boolean;
  user: User | null;
  onConfirm: () => void;
  onCancel: () => void;
  isProcessing: boolean;
}

interface RejectModalProps {
  isOpen: boolean;
  user: User | null;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
  isProcessing: boolean;
}

interface ChangeMembershipModalProps {
  isOpen: boolean;
  user: User | null;
  currentTier: string | null;
  onConfirm: (newTierSlug: string) => void;
  onCancel: () => void;
  isProcessing: boolean;
}

interface ResetPasswordModalProps {
  isOpen: boolean;
  user: User | null;
  onConfirm: () => void;
  onCancel: () => void;
  isProcessing: boolean;
  tempPassword: string | null;
  showPassword: boolean;
}

function DeleteConfirmModal({ isOpen, userName, userEmail, onConfirm, onCancel, isDeleting }: DeleteConfirmModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl my-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-red-100 rounded-full">
              <AlertCircle className="text-red-600" size={24} />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Padam pengguna?</h3>
          </div>

          <div className="mb-6">
            <p className="text-gray-600 mb-3">
              Padam pengguna ini secara kekal? Tindakan ini tidak boleh dibatalkan.
            </p>
            <div className="bg-red-50 border border-red-200 rounded-lg p-3 space-y-1">
              <p className="text-sm font-semibold text-gray-900">{userName || 'Tanpa nama'}</p>
              <p className="text-sm text-gray-600">{userEmail}</p>
            </div>
            <p className="text-xs text-red-600 mt-3 font-medium">
              Semua data pengguna termasuk kemajuan, notifikasi dan analitik akan dipadam kekal.
            </p>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onCancel}
              disabled={isDeleting}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium"
            >
              Batal
            </button>
            <button
              onClick={onConfirm}
              disabled={isDeleting}
              className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {isDeleting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  Memadam...
                </>
              ) : (
                <>
                  <Trash2 size={16} />
                  Padam
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ApprovalModal({ isOpen, user, onConfirm, onCancel, isProcessing }: ApprovalModalProps) {
  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl my-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-green-100 rounded-full">
              <UserCheck className="text-green-600" size={24} />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Luluskan pengguna?</h3>
          </div>

          <div className="mb-6">
            <p className="text-gray-600 mb-3">
              Pengguna ini akan dapat akses penuh ke platform.
            </p>
            <div className="bg-green-50 border border-green-200 rounded-lg p-3 space-y-1">
              <p className="text-sm font-semibold text-gray-900">{user.full_name || 'Tanpa nama'}</p>
              <p className="text-sm text-gray-600">{user.email}</p>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={onCancel}
              disabled={isProcessing}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium"
            >
              Batal
            </button>
            <button
              onClick={onConfirm}
              disabled={isProcessing}
              className="flex-1 px-4 py-2 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  Meluluskan...
                </>
              ) : (
                <>
                  <CheckCircle size={16} />
                  Luluskan
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function RejectModal({ isOpen, user, onConfirm, onCancel, isProcessing }: RejectModalProps) {
  const [reason, setReason] = useState('');

  if (!isOpen || !user) return null;

  const handleConfirm = () => {
    onConfirm(reason);
    setReason('');
  };

  const handleCancel = () => {
    onCancel();
    setReason('');
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl my-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-orange-100 rounded-full">
              <UserX className="text-orange-600" size={24} />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Tolak pengguna?</h3>
          </div>

          <div className="mb-6">
            <p className="text-gray-600 mb-3">
              Pengguna ini tidak akan dapat akses ke platform.
            </p>
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 space-y-1 mb-4">
              <p className="text-sm font-semibold text-gray-900">{user.full_name || 'Tanpa nama'}</p>
              <p className="text-sm text-gray-600">{user.email}</p>
            </div>

            <label className="block text-sm font-medium text-gray-700 mb-2">
              Sebab ditolak (pilihan)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Tulis sebab ditolak..."
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none resize-none"
              rows={3}
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleCancel}
              disabled={isProcessing}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium"
            >
              Batal
            </button>
            <button
              onClick={handleConfirm}
              disabled={isProcessing}
              className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  Menolak...
                </>
              ) : (
                <>
                  <XCircle size={16} />
                  Tolak
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChangeMembershipModal({ isOpen, user, currentTier, onConfirm, onCancel, isProcessing }: ChangeMembershipModalProps) {
  const [selectedTier, setSelectedTier] = useState<string>('');
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isOpen) {
      loadTiers();
    }
  }, [isOpen]);

  async function loadTiers() {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('membership_tiers')
        .select('*')
        .eq('is_active', true)
        .order('display_order', { ascending: true });

      if (error) throw error;
      console.log('✅ Loaded membership tiers:', data);
      setTiers(data || []);
    } catch (error) {
      console.error('Error loading tiers:', error);
    }
    setLoading(false);
  }

  const handleConfirm = () => {
    const tier = tiers.find((item) => item.id === selectedTier);
    if (tier) {
      onConfirm(tier.slug);
      setSelectedTier('');
    }
  };

  const handleCancel = () => {
    onCancel();
    setSelectedTier('');
  };

  function getTierIcon(slug: string) {
    const lowerSlug = slug?.toLowerCase() || '';
    if (lowerSlug.includes('premium') || lowerSlug === 'lifetime') return Crown;
    if (lowerSlug.includes('basic')) return Zap;
    return Star;
  }

  function getTierColor(slug: string) {
    const lowerSlug = slug?.toLowerCase() || '';
    if (lowerSlug.includes('premium') || lowerSlug === 'lifetime') return 'from-amber-500 to-yellow-500';
    if (lowerSlug.includes('basic')) return 'from-gray-700 to-gray-900';
    return 'from-gray-500 to-gray-600';
  }

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl my-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-gray-100 rounded-full">
              <ArrowUpCircle className="text-gray-700" size={24} />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Tukar pakej</h3>
          </div>

          <div className="mb-6">
            <p className="text-gray-600 mb-3">
              Tukar pakej langganan pengguna ini
            </p>
            <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 space-y-1 mb-4">
              <p className="text-sm font-semibold text-gray-900">{user.full_name || 'Tanpa nama'}</p>
              <p className="text-sm text-gray-600">{user.email}</p>
              {currentTier && (
                <p className="text-xs text-gray-500 font-medium mt-2">
                  Semasa: {currentTier}
                </p>
              )}
            </div>

            {loading ? (
              <div className="flex justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-3 border-blue-600 border-t-transparent"></div>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Pilih pakej baru
                </label>
                {tiers.map((tier) => {
                  const TierIcon = getTierIcon(tier.slug);
                  const isSelected = selectedTier === tier.id;
                  const isSemasa = currentTier === tier.name;

                  return (
                    <button
                      key={tier.id}
                      onClick={() => setSelectedTier(tier.id)}
                      disabled={isSemasa}
                      className={`w-full p-4 rounded-lg border-2 transition text-left ${
                        isSemasa
                          ? 'border-gray-300 bg-gray-50 opacity-50 cursor-not-allowed'
                          : isSelected
                          ? 'border-gray-900 bg-gray-50'
                          : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center bg-gradient-to-r ${getTierColor(tier.slug)}`}>
                            <TierIcon className="text-white" size={20} />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">{tier.name}</p>
                            <p className="text-xs text-gray-600">
                              {isAdminOnlyTier(tier) ? 'Seumur hidup · admin sahaja' : `${formatRM(tier.price_myr)}${tier.stripe_payment_mode === 'payment' ? '' : '/bln'}`}
                            </p>
                          </div>
                        </div>
                        {isSemasa && (
                          <span className="text-xs font-medium text-gray-500 bg-gray-200 px-2 py-1 rounded-full">
                            Semasa
                          </span>
                        )}
                        {isSelected && !isSemasa && (
                          <CheckCircle className="text-gray-900" size={20} />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <button
              onClick={handleCancel}
              disabled={isProcessing}
              className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium"
            >
              Batal
            </button>
            <button
              onClick={handleConfirm}
              disabled={isProcessing || !selectedTier || loading}
              className="flex-1 px-4 py-2 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {isProcessing ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                  Menyimpan...
                </>
              ) : (
                <>
                  <ArrowUpCircle size={16} />
                  Simpan pakej
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ResetPasswordModal({ isOpen, user, onConfirm, onCancel, isProcessing, tempPassword, showPassword }: ResetPasswordModalProps) {
  const [copied, setCopied] = useState(false);
  const [countdown, setCountdown] = useState(30);

  useEffect(() => {
    if (showPassword && tempPassword) {
      setCountdown(30);
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            onCancel();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

      return () => clearInterval(timer);
    }
  }, [showPassword, tempPassword, onCancel]);

  const handleCopy = async () => {
    if (tempPassword) {
      try {
        await navigator.clipboard.writeText(tempPassword);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.error('Failed to copy:', err);
      }
    }
  };

  if (!isOpen || !user) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 overflow-y-auto">
      <div className="min-h-full flex items-start justify-center p-4 pt-8 pb-32">
        <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl my-8">
          {!showPassword ? (
            <>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-orange-100 rounded-full">
                  <KeyRound className="text-orange-600" size={24} />
                </div>
                <h3 className="text-xl font-bold text-gray-900">Reset kata laluan?</h3>
              </div>

              <div className="mb-6">
                <p className="text-gray-600 mb-3">
                  Kata laluan sementara akan dijana untuk pengguna ini.
                </p>
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 space-y-1 mb-4">
                  <p className="text-sm font-semibold text-gray-900">{user.full_name || 'Tanpa nama'}</p>
                  <p className="text-sm text-gray-600">{user.email}</p>
                </div>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="text-xs text-yellow-800 font-medium flex items-center gap-2">
                    <AlertCircle size={14} />
                    Pengguna perlu menukar kata laluan semasa log masuk seterusnya
                  </p>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={onCancel}
                  disabled={isProcessing}
                  className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50 font-medium"
                >
                  Batal
                </button>
                <button
                  onClick={onConfirm}
                  disabled={isProcessing}
                  className="flex-1 px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors disabled:opacity-50 font-medium flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                      Mereset...
                    </>
                  ) : (
                    <>
                      <KeyRound size={16} />
                      Reset
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-3 bg-green-100 rounded-full">
                  <CheckCircle className="text-green-600" size={24} />
                </div>
                <h3 className="text-xl font-bold text-gray-900">Kata laluan direset</h3>
              </div>

              <div className="mb-6">
                <p className="text-gray-600 mb-3">
                  Kata laluan sementara telah dijana. Salin sekarang, ia hanya ditunjuk sekali.
                </p>

                <div className="bg-gradient-to-r from-orange-50 to-yellow-50 border-2 border-orange-300 rounded-lg p-4 mb-4">
                  <p className="text-xs text-gray-600 mb-2 font-medium">Kata laluan sementara</p>
                  <div className="flex items-center gap-2">
                    <code className="flex-1 text-2xl font-mono font-bold text-orange-600 bg-white px-4 py-3 rounded-lg border border-orange-200">
                      {tempPassword}
                    </code>
                    <button
                      onClick={handleCopy}
                      className="p-3 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors flex-shrink-0"
                      title="Copy to clipboard"
                    >
                      {copied ? <Check size={20} /> : <Copy size={20} />}
                    </button>
                  </div>
                </div>

                <div className="bg-red-50 border border-red-200 rounded-lg p-3 mb-4">
                  <p className="text-xs text-red-800 font-medium flex items-center gap-2">
                    <AlertCircle size={14} />
                    Kata laluan ini hanya ditunjuk sekali. Pastikan anda menyalinnya.
                  </p>
                </div>

                <div className="bg-gray-50 border border-gray-100 rounded-xl p-3 space-y-1">
                  <p className="text-sm font-semibold text-gray-900">{user.full_name || 'Tanpa nama'}</p>
                  <p className="text-sm text-gray-600">{user.email}</p>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                <div className="text-center text-sm text-gray-600">
                  Tutup automatik dalam <span className="font-bold text-orange-600">{countdown}s</span>
                </div>
                <button
                  onClick={onCancel}
                  className="w-full px-4 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-colors font-medium"
                >
                  Tutup
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return 'baru sahaja';
  if (m < 60) return `${m} minit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo} bulan lalu`;
  return `${Math.floor(mo / 12)} tahun lalu`;
}

type UserDrawerProps = {
  user: User | null;
  isOpen: boolean;
  onClose: () => void;
  onApprove: (u: User) => void;
  onReject: (u: User) => void;
  onChangeTier: (u: User, tier: MembershipTier) => Promise<boolean>;
  onResetPassword: (u: User) => void;
  onDelete: (u: User) => void;
};

/* Side panel with everything about one user and every action in one place. */
function UserDrawer({ user, isOpen, onClose, onApprove, onReject, onChangeTier, onResetPassword, onDelete }: UserDrawerProps) {
  const [copied, setCopied] = useState('');
  const [tierOpen, setTierOpen] = useState(false);
  const [tiers, setTiers] = useState<MembershipTier[]>([]);
  const [pickedTier, setPickedTier] = useState<string>('');
  const [savingTier, setSavingTier] = useState(false);

  useEffect(() => {
    setTierOpen(false);
    setPickedTier('');
  }, [user?.id]);

  async function openTiers() {
    setTierOpen((v) => !v);
    if (tiers.length) return;
    const { data } = await supabase
      .from('membership_tiers')
      .select('*')
      .eq('is_active', true)
      .order('display_order', { ascending: true });
    setTiers((data as MembershipTier[]) || []);
  }

  async function saveTier() {
    const t = tiers.find((x) => x.id === pickedTier);
    if (!t || !user) return;
    setSavingTier(true);
    const ok = await onChangeTier(user, t);
    setSavingTier(false);
    if (ok) {
      setTierOpen(false);
      setPickedTier('');
    }
  }
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);
  if (!isOpen || !user) return null;

  const name = user.full_name || user.username || 'Tanpa nama';
  const fmt = (d?: string) => (d ? new Date(d).toLocaleDateString('ms-MY', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const days = Math.max(0, Math.floor((Date.now() - new Date(user.created_at).getTime()) / 86400000));
  const paid = !!user.tier_slug && user.tier_slug !== 'free';
  const phoneDigits = (user.phone_number || '').replace(/\D/g, '');
  const wa = phoneDigits ? `https://wa.me/${phoneDigits.startsWith('0') ? '6' + phoneDigits : phoneDigits}` : '';

  function copy(text: string, key: string) {
    navigator.clipboard?.writeText(text);
    setCopied(key);
    window.setTimeout(() => setCopied(''), 1500);
  }

  const status = user.status || 'pending';
  const statusText = status === 'approved' ? 'Diluluskan' : status === 'rejected' ? 'Ditolak' : 'Menunggu kelulusan';
  const statusTone = status === 'approved' ? 'bg-emerald-50 text-emerald-700' : status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700';

  const rows: { label: string; value: React.ReactNode; icon: typeof Mail; copy?: string }[] = [
    { label: 'Emel', value: user.email, icon: Mail, copy: user.email },
    { label: 'Telefon', value: user.phone_number || '—', icon: Phone, copy: user.phone_number || undefined },
    { label: 'Username', value: user.username ? `@${user.username}` : '—', icon: Users },
    { label: 'Alamat', value: user.address || '—', icon: MapPin },
  ];

  return (
    <div className="fixed inset-0 z-[70]">
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[2px] animate-fade-in" onClick={onClose} />
      <aside className="absolute right-0 top-0 bottom-0 w-full sm:w-[420px] bg-white shadow-2xl flex flex-col animate-slide-in-right">
        <div className="flex items-center justify-between px-5 h-14 border-b border-gray-100 shrink-0">
          <p className="text-sm font-medium text-gray-500">Butiran pengguna</p>
          <button onClick={onClose} className="w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" aria-label="Tutup"><XCircle size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Identity */}
          <div className="px-5 pt-5 pb-4 flex items-center gap-3.5">
            {user.avatar_url ? (
              <img src={user.avatar_url} alt="" className="w-14 h-14 rounded-full object-cover" />
            ) : (
              <span className="w-14 h-14 rounded-full bg-gray-100 text-gray-700 text-xl font-semibold flex items-center justify-center">{name.charAt(0).toUpperCase()}</span>
            )}
            <div className="min-w-0">
              <h3 className="text-lg font-semibold text-gray-900 truncate">{name}</h3>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className={`inline-flex h-6 px-2 items-center rounded-md text-[11px] font-medium ${statusTone}`}>{statusText}</span>
                <span className={`inline-flex h-6 px-2 items-center gap-1 rounded-md text-[11px] font-medium ${paid ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-600'}`}>
                  {paid && <Crown size={11} />} {user.membership_tier || 'Free'}
                </span>
              </div>
            </div>
          </div>

          {/* Pending: decide right here */}
          {status === 'pending' && (
            <div className="mx-5 mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
              <p className="text-sm font-medium text-amber-900">Pengguna ini menunggu kelulusan</p>
              <div className="flex gap-2 mt-3">
                <button onClick={() => onApprove(user)} className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800"><UserCheck size={15} /> Lulus</button>
                <button onClick={() => onReject(user)} className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:text-red-600"><UserX size={15} /> Tolak</button>
              </div>
            </div>
          )}
          {status === 'rejected' && user.rejection_reason && (
            <div className="mx-5 mb-4 rounded-2xl border border-red-100 bg-red-50 p-3.5">
              <p className="text-xs font-medium text-red-700 mb-0.5">Sebab ditolak</p>
              <p className="text-sm text-red-900">{user.rejection_reason}</p>
            </div>
          )}

          {/* Membership: change right here */}
          <div className="px-5 pb-4">
            <div className="rounded-2xl border border-gray-100 overflow-hidden">
              <button onClick={openTiers} className="w-full flex items-center gap-3 px-3.5 py-3 text-left hover:bg-gray-50">
                <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${paid ? 'bg-amber-50 text-amber-600' : 'bg-gray-100 text-gray-500'}`}><Crown size={16} /></span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[11px] text-gray-400">Pakej semasa</span>
                  <span className="block text-sm font-semibold text-gray-900">{user.membership_tier || 'Free'}</span>
                </span>
                <span className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-gray-100 text-xs font-medium text-gray-700">
                  {tierOpen ? 'Tutup' : 'Tukar pakej'}
                </span>
              </button>
              {tierOpen && (
                <div className="border-t border-gray-100 p-2">
                  {tiers.length === 0 ? (
                    <div className="h-24 rounded-xl img-skeleton" />
                  ) : (
                    <div className="space-y-1">
                      {tiers.map((t) => {
                        const isCurrent = (user.tier_slug || 'free') === t.slug;
                        const isAdminOnly = isAdminOnlyTier(t);
                        const picked = pickedTier === t.id;
                        return (
                          <button
                            key={t.id}
                            disabled={isCurrent}
                            onClick={() => setPickedTier(t.id)}
                            className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-colors ${
                              picked
                                ? isAdminOnly ? 'border-amber-400 bg-amber-50' : 'border-gray-900 bg-gray-50'
                                : isAdminOnly ? 'border-amber-100 bg-amber-50/40 hover:bg-amber-50' : 'border-transparent hover:bg-gray-50'
                            } ${isCurrent ? 'opacity-50 cursor-default' : ''}`}
                          >
                            <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${picked ? isAdminOnly ? 'border-amber-600' : 'border-gray-900' : 'border-gray-300'}`}>
                              {picked && <span className={`w-2 h-2 rounded-full ${isAdminOnly ? 'bg-amber-600' : 'bg-gray-900'}`} />}
                            </span>
                            <span className="flex-1 text-sm font-medium text-gray-900">{t.name}</span>
                            {isCurrent ? (
                              <span className="text-[11px] text-gray-400">Semasa</span>
                            ) : isAdminOnly ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">
                                <Crown size={10} /> Admin sahaja
                              </span>
                            ) : (
                              <span className="text-xs text-gray-500 tabular-nums">{Number(t.price_myr) > 0 ? `${formatRM(t.price_myr)}${t.stripe_payment_mode === 'subscription' ? '/bln' : ''}` : 'Percuma'}</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <button
                    onClick={saveTier}
                    disabled={!pickedTier || savingTier}
                    className="mt-2 w-full h-10 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40"
                  >
                    {savingTier ? 'Menyimpan...' : pickedTier ? `Tukar ke ${tiers.find((x) => x.id === pickedTier)?.name}` : 'Pilih pakej'}
                  </button>
                  <p className="text-[11px] text-gray-400 text-center mt-1.5">Ditukar serta-merta tanpa caj kepada pengguna.</p>
                </div>
              )}
            </div>
          </div>

          {/* Activity */}
          <div className="px-5 pb-4">
            <p className="text-[11px] font-medium text-gray-400 mb-2">Aktiviti</p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: 'Log masuk', value: (user.login_count || 0).toLocaleString('en-US') },
                { label: 'Terakhir', value: user.last_login ? timeAgo(user.last_login) : 'Belum' },
                { label: 'Ahli sejak', value: days === 0 ? 'Hari ini' : `${days} hari` },
              ].map((s) => (
                <div key={s.label} className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5">
                  <p className="text-sm font-semibold text-gray-900 truncate">{s.value}</p>
                  <p className="text-[11px] text-gray-500">{s.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Contact & profile */}
          <div className="px-5 pb-4">
            <p className="text-[11px] font-medium text-gray-400 mb-2">Maklumat</p>
            <ul className="rounded-2xl border border-gray-100 divide-y divide-gray-100">
              {rows.map((r) => {
                const Icon = r.icon;
                return (
                  <li key={r.label} className="flex items-center gap-3 px-3.5 py-2.5">
                    <Icon size={15} className="text-gray-400 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] text-gray-400">{r.label}</span>
                      <span className="block text-sm text-gray-900 truncate">{r.value}</span>
                    </span>
                    {r.copy && (
                      <button onClick={() => copy(r.copy!, r.label)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" aria-label={`Salin ${r.label}`}>
                        {copied === r.label ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex gap-2 mt-2">
              <a href={`mailto:${user.email}`} className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"><Mail size={13} /> Emel</a>
              {wa && <a href={wa} target="_blank" rel="noreferrer" className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"><MessageSquare size={13} /> WhatsApp</a>}
            </div>
            {user.bio && <p className="mt-3 text-sm text-gray-600 leading-relaxed">{user.bio}</p>}
          </div>

          {/* Timeline */}
          <div className="px-5 pb-5">
            <p className="text-[11px] font-medium text-gray-400 mb-2">Sejarah</p>
            <ol className="space-y-2.5">
              {[
                { label: 'Mendaftar', date: user.created_at },
                user.approved_at ? { label: 'Diluluskan', date: user.approved_at } : null,
                user.rejected_at ? { label: 'Ditolak', date: user.rejected_at } : null,
                user.last_login ? { label: 'Log masuk terakhir', date: user.last_login } : null,
              ].filter(Boolean).map((t) => (
                <li key={t!.label} className="flex items-center gap-3 text-sm">
                  <span className="w-1.5 h-1.5 rounded-full bg-gray-300" />
                  <span className="flex-1 text-gray-700">{t!.label}</span>
                  <span className="text-xs text-gray-400">{fmt(t!.date)}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Actions */}
        <div className="shrink-0 border-t border-gray-100 p-3 grid grid-cols-2 gap-2 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button onClick={() => onResetPassword(user)} className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-gray-50 text-gray-700"><KeyRound size={17} /><span className="text-[11px]">Reset kata laluan</span></button>
          <button onClick={() => onDelete(user)} className="flex flex-col items-center gap-1 py-2 rounded-xl hover:bg-red-50 text-gray-700 hover:text-red-600"><Trash2 size={17} /><span className="text-[11px]">Padam</span></button>
        </div>
      </aside>
    </div>
  );
}

export function UserManagement() {
  const [users, setUsers] = useState<User[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [stats, setStats] = useState<UserStats>({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [membershipStats, setMembershipStats] = useState<MembershipStats[]>([]);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [membershipModalOpen, setMembershipModalOpen] = useState(false);
  const [resetPasswordModalOpen, setResetPasswordModalOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(20);
  const [sortField, setSortField] = useState<keyof User>('created_at');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [selectedUsers, setSelectedUsers] = useState<Set<string>>(new Set());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastLoadTime, setLastLoadTime] = useState<number | null>(null);

  const [filterMembership, setFilterMembership] = useState<string>('all');
  const [filterLoginActivity, setFilterLoginActivity] = useState<string>('all');
  const [filterDateRange, setFilterDateRange] = useState<string>('all');

  const { adminUser } = useAuth();

  useEffect(() => {
    loadUsers();

    // Debounce timer for real-time updates to prevent excessive reloads
    let debounceTimer: NodeJS.Timeout | null = null;

    const debouncedReload = () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      debounceTimer = setTimeout(() => {
        console.log('🔄 Reloading users after database change...');
        loadUsers();
      }, 2000); // Wait 2 seconds before reloading
    };

    // Set up real-time subscription for user_profiles changes
    const profileSubscription = supabase
      .channel('user_profiles_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_profiles'
        },
        (payload) => {
          console.log('User profile change detected:', payload.eventType);
          debouncedReload();
        }
      )
      .subscribe();

    // Set up real-time subscription for user_subscriptions changes
    const subscriptionChannel = supabase
      .channel('user_subscriptions_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_subscriptions'
        },
        (payload) => {
          console.log('User subscription change detected:', payload.eventType);
          debouncedReload();
        }
      )
      .subscribe();

    return () => {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
      }
      profileSubscription.unsubscribe();
      subscriptionChannel.unsubscribe();
    };
  }, []);

  useEffect(() => {
    filterAndSortUsers();
  }, [searchQuery, users, activeTab, sortField, sortDirection, filterMembership, filterLoginActivity, filterDateRange]);

  async function loadUsers() {
    setLoading(true);
    const startTime = performance.now();

    try {
      const [profilesResult, subscriptionsResult, tiersResult] = await Promise.all([
        supabase
          .from('user_profiles')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('user_subscriptions')
          .select('user_id, tier_id, status, subscription_starts_at, subscription_ends_at, auto_renew'),
        supabase
          .from('membership_tiers')
          .select('id, name, slug'),
      ]);

      if (profilesResult.error) throw profilesResult.error;
      if (subscriptionsResult.error) throw subscriptionsResult.error;
      if (tiersResult.error) throw tiersResult.error;

      const tiersById = new Map((tiersResult.data ?? []).map((tier) => [tier.id, tier]));
      const subscriptionsByUser = new Map<string, typeof subscriptionsResult.data[number]>();

      for (const subscription of subscriptionsResult.data ?? []) {
        const current = subscriptionsByUser.get(subscription.user_id);
        if (!current || (subscription.status === 'active' && current.status !== 'active')) {
          subscriptionsByUser.set(subscription.user_id, subscription);
        }
      }

      const usersData: User[] = (profilesResult.data ?? []).map((profile) => {
        const subscription = subscriptionsByUser.get(profile.id);
        const tier = subscription ? tiersById.get(subscription.tier_id) : null;

        return {
          ...profile,
          membership_tier: tier?.name ?? 'Free',
          tier_slug: tier?.slug ?? 'free',
        };
      });

      const endTime = performance.now();
      const loadTime = (endTime - startTime) / 1000;
      setLastLoadTime(loadTime);

      // Calculate stats
      const statsData = {
        total: usersData.length,
        pending: usersData.filter((u) => u.status === 'pending').length,
        approved: usersData.filter((u) => u.status === 'approved').length,
        rejected: usersData.filter((u) => u.status === 'rejected').length,
      };

      console.log('📈 User stats:', statsData);

      // Calculate membership stats
      const membershipCounts = usersData.reduce((acc: { [key: string]: { name: string; slug: string; count: number } }, user) => {
        const tierName = user.membership_tier || 'Free';
        const tierSlug = user.tier_slug || 'free';
        if (!acc[tierSlug]) {
          acc[tierSlug] = { name: tierName, slug: tierSlug, count: 0 };
        }
        acc[tierSlug].count++;
        return acc;
      }, {});

      const membershipStatsData: MembershipStats[] = Object.values(membershipCounts)
        .map(tier => ({
          tierName: tier.name,
          tierSlug: tier.slug,
          userCount: tier.count,
          percentage: usersData.length > 0 ? Math.round((tier.count / usersData.length) * 100) : 0
        }))
        .sort((a, b) => b.userCount - a.userCount);

      console.log('📊 Membership stats:', membershipStatsData);

      setUsers(usersData);
      setStats(statsData);
      setMembershipStats(membershipStatsData);
    } catch (error) {
      console.error('Error loading users:', error);
      showNotification('Gagal memuatkan pengguna', 'error');
    }
    setLoading(false);
  }

  function filterAndSortUsers() {
    let filtered = [...users];

    // Apply status filter
    if (activeTab !== 'all') {
      filtered = filtered.filter((u) => u.status === activeTab);
    }

    // Apply search filter
    if (searchQuery.trim() !== '') {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(
        (user) =>
          user.email.toLowerCase().includes(query) ||
          user.full_name?.toLowerCase().includes(query) ||
          user.username?.toLowerCase().includes(query) ||
          user.phone_number?.toLowerCase().includes(query)
      );
    }

    // Apply membership filter
    if (filterMembership !== 'all') {
      filtered = filtered.filter((u) => u.tier_slug === filterMembership);
    }

    // Apply login activity filter
    if (filterLoginActivity !== 'all') {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      filtered = filtered.filter((u) => {
        if (filterLoginActivity === 'never') {
          return !u.last_login;
        } else if (filterLoginActivity === 'active_7days') {
          return u.last_login && new Date(u.last_login) >= sevenDaysAgo;
        } else if (filterLoginActivity === 'active_30days') {
          return u.last_login && new Date(u.last_login) >= thirtyDaysAgo;
        } else if (filterLoginActivity === 'inactive_30days') {
          return u.last_login && new Date(u.last_login) < thirtyDaysAgo;
        }
        return true;
      });
    }

    // Apply date range filter
    if (filterDateRange !== 'all') {
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const sevenDaysAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
      const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      const ninetyDaysAgo = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);

      filtered = filtered.filter((u) => {
        const createdDate = new Date(u.created_at);
        if (filterDateRange === 'today') {
          return createdDate >= today;
        } else if (filterDateRange === 'last_7days') {
          return createdDate >= sevenDaysAgo;
        } else if (filterDateRange === 'last_30days') {
          return createdDate >= thirtyDaysAgo;
        } else if (filterDateRange === 'last_90days') {
          return createdDate >= ninetyDaysAgo;
        }
        return true;
      });
    }

    // Apply sorting
    filtered.sort((a, b) => {
      const aValue = a[sortField] || '';
      const bValue = b[sortField] || '';

      if (sortDirection === 'asc') {
        return aValue > bValue ? 1 : -1;
      } else {
        return aValue < bValue ? 1 : -1;
      }
    });

    setFilteredUsers(filtered);
    setCurrentPage(1); // Reset to first page when filters change
  }

  function showNotification(message: string, type: 'success' | 'error') {
    setNotification({ message, type });
    setTimeout(() => setNotification(null), 4000);
  }

  function clearAllFilters() {
    setFilterMembership('all');
    setFilterLoginActivity('all');
    setFilterDateRange('all');
    setSearchQuery('');
    setActiveTab('all');
  }

  function getActiveFilterCount() {
    let count = 0;
    if (filterMembership !== 'all') count++;
    if (filterLoginActivity !== 'all') count++;
    if (filterDateRange !== 'all') count++;
    if (activeTab !== 'all') count++;
    if (searchQuery.trim() !== '') count++;
    return count;
  }

  async function handleRefresh() {
    setIsRefreshing(true);
    await loadUsers();
    setIsRefreshing(false);
    showNotification('Senarai pengguna dimuat semula', 'success');
  }

  function toggleUserSelection(userId: string) {
    const newSelection = new Set(selectedUsers);
    if (newSelection.has(userId)) {
      newSelection.delete(userId);
    } else {
      newSelection.add(userId);
    }
    setSelectedUsers(newSelection);
  }

  function toggleSelectAll() {
    if (selectedUsers.size === paginatedUsers.length) {
      setSelectedUsers(new Set());
    } else {
      setSelectedUsers(new Set(paginatedUsers.map(u => u.id)));
    }
  }

  async function handleBulkApprove() {
    if (selectedUsers.size === 0) return;

    const adminId = adminUser?.admin_id || localStorage.getItem('admin_id');
    if (!adminId) {
      showNotification('Admin session not found. Please log in again.', 'error');
      return;
    }

    setIsProcessing(true);
    let successCount = 0;
    let errorCount = 0;

    for (const userId of Array.from(selectedUsers)) {
      try {
        const { data, error } = await supabase.rpc('approve_user', {
          target_user_id: userId,
          admin_id: adminId,
        });

        if (error) throw error;
        if (data?.success) {
          successCount++;
        } else {
          errorCount++;
        }
      } catch (error) {
        console.error('Error approving user:', error);
        errorCount++;
      }
    }

    await loadUsers();
    setSelectedUsers(new Set());
    setIsProcessing(false);
    showNotification(`${successCount} users approved${errorCount > 0 ? `, ${errorCount} failed` : ''}`, successCount > 0 ? 'success' : 'error');
  }

  async function handleBulkReject() {
    if (selectedUsers.size === 0) return;

    const adminId = adminUser?.admin_id || localStorage.getItem('admin_id');
    if (!adminId) {
      showNotification('Admin session not found. Please log in again.', 'error');
      return;
    }

    const reason = prompt('Enter rejection reason (optional):');

    setIsProcessing(true);
    let successCount = 0;
    let errorCount = 0;

    for (const userId of Array.from(selectedUsers)) {
      try {
        const { data, error } = await supabase.rpc('reject_user', {
          target_user_id: userId,
          admin_id: adminId,
          reason: reason || null,
        });

        if (error) throw error;
        if (data?.success) {
          successCount++;
        } else {
          errorCount++;
        }
      } catch (error) {
        console.error('Error rejecting user:', error);
        errorCount++;
      }
    }

    await loadUsers();
    setSelectedUsers(new Set());
    setIsProcessing(false);
    showNotification(`${successCount} users rejected${errorCount > 0 ? `, ${errorCount} failed` : ''}`, successCount > 0 ? 'success' : 'error');
  }

  function handleSort(field: keyof User) {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  }

  function exportUsers() {
    try {
      const fmt = (d?: string) => (d ? new Date(d).toISOString().slice(0, 10) : '');
      const csv = toCsv(
        ['full_name', 'email', 'phone', 'username', 'plan', 'status', 'created_at', 'last_login', 'login_count'],
        filteredUsers.map((u) => [
          u.full_name || '', u.email || '', u.phone_number || '', u.username || '',
          u.tier_slug || 'free', u.status || 'pending', fmt(u.created_at), fmt(u.last_login), u.login_count || 0,
        ]),
      );
      downloadCsv(`pengguna-${new Date().toISOString().slice(0, 10)}.csv`, csv);
      showNotification(`${filteredUsers.length} pengguna dieksport`, 'success');
    } catch (error) {
      console.error('Error exporting users:', error);
      showNotification('Gagal mengeksport', 'error');
    }
  }


  function handleDeleteClick(user: User) {
    setSelectedUser(user);
    setDeleteModalOpen(true);
  }

  function handleApproveClick(user: User) {
    setSelectedUser(user);
    setApprovalModalOpen(true);
  }

  function handleRejectClick(user: User) {
    setSelectedUser(user);
    setRejectModalOpen(true);
  }

  function handleViewClick(user: User) {
    setSelectedUser(user);
    setViewModalOpen(true);
  }



  async function handleChangeMembershipConfirm(newTierSlug: string) {
    if (!selectedUser) return;

    setIsProcessing(true);
    try {
      const adminToken = localStorage.getItem('admin_session_token');
      if (!adminToken) {
        throw new Error('Admin session not found');
      }

      const { error } = await supabase.rpc('admin_upsert_user_subscription', {
        p_session_token: adminToken,
        p_user_id: selectedUser.id,
        p_tier_slug: newTierSlug,
      });

      if (error) throw error;

      showNotification(`Pakej ${selectedUser.email} berjaya dikemaskini`, 'success');
      await loadUsers();
      setMembershipModalOpen(false);
      setSelectedUser(null);
    } catch (error) {
      console.error('Error updating membership:', error);
      showNotification('Gagal mengemaskini pakej. Sila cuba lagi.', 'error');
    }
    setIsProcessing(false);
  }

  async function changeTierInline(u: User, tier: MembershipTier): Promise<boolean> {
    try {
      const adminToken = localStorage.getItem('admin_session_token');
      if (!adminToken) throw new Error('Sesi admin tiada. Sila log masuk semula.');
      const { error } = await supabase.rpc('admin_upsert_user_subscription', {
        p_session_token: adminToken,
        p_user_id: u.id,
        p_tier_slug: tier.slug,
      });
      if (error) throw error;
      const patch = { membership_tier: tier.name, tier_slug: tier.slug };
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, ...patch } : x)));
      setSelectedUser((prev) => (prev && prev.id === u.id ? { ...prev, ...patch } : prev));
      showNotification(`${u.full_name || u.email} kini ${tier.name}`, 'success');
      loadUsers();
      return true;
    } catch (error) {
      console.error('Error changing membership tier:', error);
      showNotification('Gagal menukar pakej. Sila cuba lagi.', 'error');
      return false;
    }
  }

  async function handleDeleteConfirm() {
    if (!selectedUser) return;

    setIsDeleting(true);
    try {
      const { data, error } = await supabase.rpc('delete_user_completely', {
        target_user_id: selectedUser.id,
      });

      if (error) throw error;

      if (data?.success) {
        showNotification('Pengguna berjaya dipadam', 'success');
        await loadUsers();
        setDeleteModalOpen(false);
        setSelectedUser(null);
      } else {
        throw new Error('Gagal memadam pengguna');
      }
    } catch (error) {
      console.error('Error deleting user:', error);
      showNotification('Gagal memadam pengguna. Sila cuba lagi.', 'error');
    }
    setIsDeleting(false);
  }

  async function handleApprovalConfirm() {
    if (!selectedUser) {
      console.error('❌ No user selected');
      showNotification('No user selected', 'error');
      return;
    }

    // Get admin_id from AuthContext or fallback to localStorage
    const adminId = adminUser?.admin_id || localStorage.getItem('admin_id');

    if (!adminId) {
      console.error('❌ Missing admin ID:', { adminUser, localStorage: localStorage.getItem('admin_id') });
      showNotification('Admin session not found. Please log in again.', 'error');
      return;
    }

    console.log('🔄 Starting approval process...', {
      userId: selectedUser.id,
      userEmail: selectedUser.email,
      adminId: adminId,
    });

    setIsProcessing(true);
    try {
      const { data, error } = await supabase.rpc('approve_user', {
        target_user_id: selectedUser.id,
        admin_id: adminId,
      });

      console.log('📥 RPC Response:', { data, error });

      if (error) {
        console.error('❌ RPC Error:', error);
        throw error;
      }

      if (data?.success) {
        console.log('✅ User approved successfully');
        showNotification(`User ${selectedUser.email} approved successfully`, 'success');
        await loadUsers();
        setApprovalModalOpen(false);
        setSelectedUser(null);
      } else {
        console.error('❌ Approval failed:', data?.message);
        throw new Error(data?.message || 'Failed to approve user');
      }
    } catch (error: any) {
      console.error('❌ Error approving user:', error);
      showNotification(error.message || 'Failed to approve user', 'error');
    }
    setIsProcessing(false);
  }

  async function handleRejectConfirm(reason: string) {
    if (!selectedUser) return;

    const adminId = adminUser?.admin_id || localStorage.getItem('admin_id');
    if (!adminId) {
      showNotification('Admin session not found. Please log in again.', 'error');
      return;
    }

    setIsProcessing(true);
    try {
      const { data, error } = await supabase.rpc('reject_user', {
        target_user_id: selectedUser.id,
        admin_id: adminId,
        reason: reason || null,
      });

      if (error) throw error;

      if (data?.success) {
        showNotification(`User ${selectedUser.email} rejected`, 'success');
        await loadUsers();
        setRejectModalOpen(false);
        setSelectedUser(null);
      } else {
        throw new Error(data?.message || 'Failed to reject user');
      }
    } catch (error: any) {
      console.error('Error rejecting user:', error);
      showNotification(error.message || 'Failed to reject user', 'error');
    }
    setIsProcessing(false);
  }

  function handleResetPasswordClick(user: User) {
    setSelectedUser(user);
    setTempPassword(null);
    setShowPassword(false);
    setResetPasswordModalOpen(true);
  }

  async function handleResetPasswordConfirm() {
    if (!selectedUser) return;

    const adminToken = localStorage.getItem('admin_session_token');
    if (!adminToken) {
      showNotification('Admin session not found. Please log in again.', 'error');
      return;
    }

    setIsProcessing(true);
    try {
      console.log('🔄 Resetting password for user:', selectedUser.email);

      const { data, error } = await supabase.rpc('admin_reset_user_password', {
        p_admin_token: adminToken,
        p_user_id: selectedUser.id,
        p_new_password: 'user123*'
      });

      if (error) {
        console.error('Error resetting password:', error);
        throw error;
      }

      console.log('✅ Password reset result:', data);

      if (data?.success) {
        setTempPassword(data.temp_password);
        setShowPassword(true);
        showNotification(`Password reset for ${selectedUser.email}`, 'success');
        await loadUsers();
      } else {
        throw new Error(data?.message || 'Failed to reset password');
      }
    } catch (error: any) {
      console.error('❌ Error resetting password:', error);
      showNotification(error.message || 'Failed to reset password', 'error');
      setResetPasswordModalOpen(false);
    }
    setIsProcessing(false);
  }

  function handleResetPasswordCancel() {
    setResetPasswordModalOpen(false);
    setSelectedUser(null);
    setTempPassword(null);
    setShowPassword(false);
  }

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  // Pagination calculations
  const totalPages = Math.ceil(filteredUsers.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedUsers = filteredUsers.slice(startIndex, endIndex);

  function goToPage(page: number) {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  }

  const STATUS_META: Record<string, { label: string; tone: string; icon: typeof Clock }> = {
    approved: { label: 'Diluluskan', tone: 'bg-emerald-50 text-emerald-700', icon: CheckCircle },
    rejected: { label: 'Ditolak', tone: 'bg-red-50 text-red-700', icon: XCircle },
    pending: { label: 'Menunggu', tone: 'bg-amber-50 text-amber-700', icon: Clock },
  };
  function getStatusBadge(status?: string) {
    const m = STATUS_META[status || 'pending'] || STATUS_META.pending;
    const Icon = m.icon;
    return (
      <span className={`inline-flex items-center gap-1 h-6 px-2 rounded-md text-[11px] font-medium ${m.tone}`}>
        <Icon size={11} /> {m.label}
      </span>
    );
  }

  const now = Date.now();
  const DAY = 86400000;
  const counts = {
    active7: users.filter((u) => u.last_login && now - new Date(u.last_login).getTime() <= 7 * DAY).length,
    new30: users.filter((u) => now - new Date(u.created_at).getTime() <= 30 * DAY).length,
    never: users.filter((u) => !u.last_login).length,
  };
  const paid = membershipStats.filter((m) => m.tierSlug !== 'free').reduce((s, m) => s + m.userCount, 0);

  const kpis: { key: TabType; label: string; value: number; icon: typeof Users; tone?: string }[] = [
    { key: 'all', label: 'Jumlah pengguna', value: stats.total, icon: Users },
    { key: 'pending', label: 'Menunggu kelulusan', value: stats.pending, icon: Clock, tone: stats.pending ? 'text-amber-500' : undefined },
    { key: 'approved', label: 'Diluluskan', value: stats.approved, icon: UserCheck },
    { key: 'rejected', label: 'Ditolak', value: stats.rejected, icon: UserX },
  ];

  const selectCls =
    'h-10 pl-3 pr-8 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100';

  return (
    <AdminLayout title="Pengguna" breadcrumb="Urus" onRefresh={handleRefresh} refreshing={isRefreshing || loading}>
      <div className="max-w-6xl mx-auto">
        {notification && (
          <div className={`fixed top-4 right-4 z-[80] rounded-xl px-4 py-2.5 text-sm font-medium shadow-lg ${notification.type === 'success' ? 'bg-gray-900 text-white' : 'bg-red-600 text-white'}`}>
            {notification.message}
          </div>
        )}

        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-5">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900 tracking-tight">Pengguna</h1>
            <p className="text-sm text-gray-500 mt-0.5">Lulus pendaftaran, urus pakej dan pantau aktiviti pengguna.</p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button onClick={() => setImportOpen(true)} className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50">
              <Upload size={16} /> Import CSV
            </button>
            <button onClick={exportUsers} disabled={!filteredUsers.length} title="Muat turun senarai yang sedang ditapis" className="inline-flex items-center gap-2 h-10 px-3.5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 disabled:opacity-40">
              <Download size={16} /> Muat turun CSV
            </button>
          </div>
        </div>

        {/* KPIs (click to filter) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
          {kpis.map((k) => {
            const Icon = k.icon;
            const active = activeTab === k.key;
            return (
              <button key={k.key} onClick={() => setActiveTab(k.key)} className={`text-left rounded-2xl bg-white border p-4 transition-colors ${active ? 'border-gray-900' : 'border-gray-100 hover:border-gray-200'}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[13px] text-gray-500">{k.label}</span>
                  <Icon size={15} strokeWidth={1.75} className={k.tone || 'text-gray-300'} />
                </div>
                <p className="text-2xl font-semibold text-gray-900 tabular-nums">{k.value.toLocaleString('en-US')}</p>
              </button>
            );
          })}
        </div>

        {/* Monitor strip */}
        <div className="grid sm:grid-cols-[1fr,1.3fr] gap-3 mb-5">
          <div className="rounded-2xl bg-white border border-gray-100 p-4 grid grid-cols-3 gap-2">
            {[
              { label: 'Aktif 7 hari', value: counts.active7, f: 'active_7days' },
              { label: 'Baru 30 hari', value: counts.new30, f: '' },
              { label: 'Belum log masuk', value: counts.never, f: 'never' },
            ].map((m) => (
              <button
                key={m.label}
                onClick={() => {
                  if (m.f) { setFilterLoginActivity(filterLoginActivity === m.f ? 'all' : m.f); setFilterDateRange('all'); }
                  else { setFilterDateRange(filterDateRange === 'last_30days' ? 'all' : 'last_30days'); setFilterLoginActivity('all'); }
                }}
                className={`text-left rounded-xl px-2.5 py-2 transition-colors ${
                  (m.f && filterLoginActivity === m.f) || (!m.f && filterDateRange === 'last_30days') ? 'bg-gray-100' : 'hover:bg-gray-50'
                }`}
              >
                <p className="text-lg font-semibold text-gray-900 tabular-nums">{m.value.toLocaleString('en-US')}</p>
                <p className="text-[11px] text-gray-500">{m.label}</p>
              </button>
            ))}
          </div>
          <div className="rounded-2xl bg-white border border-gray-100 p-4">
            <div className="flex items-center justify-between mb-2.5">
              <p className="text-[13px] text-gray-500">Pakej</p>
              <p className="text-xs text-gray-400"><span className="font-semibold text-gray-900 tabular-nums">{paid.toLocaleString('en-US')}</span> berbayar</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {membershipStats.map((m) => (
                <button
                  key={m.tierSlug}
                  onClick={() => setFilterMembership(filterMembership === m.tierSlug ? 'all' : m.tierSlug)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-[13px] transition-colors ${
                    filterMembership === m.tierSlug ? 'bg-gray-900 border-gray-900 text-white' : 'bg-white border-gray-200 text-gray-700 hover:border-gray-300'
                  }`}
                >
                  {m.tierSlug !== 'free' && <Crown size={12} className={filterMembership === m.tierSlug ? '' : 'text-amber-500'} />}
                  {m.tierName}
                  <span className={`tabular-nums ${filterMembership === m.tierSlug ? 'text-white/70' : 'text-gray-400'}`}>{m.userCount}</span>
                </button>
              ))}
              {membershipStats.length === 0 && <span className="text-sm text-gray-400">Tiada data</span>}
            </div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="flex flex-col lg:flex-row gap-2 mb-3">
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama, emel, telefon atau username..."
              className="w-full h-10 pl-10 pr-3 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-gray-400 focus:ring-4 focus:ring-gray-100"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto scrollbar-hide">
            <select value={filterLoginActivity} onChange={(e) => setFilterLoginActivity(e.target.value)} className={selectCls}>
              <option value="all">Semua aktiviti</option>
              <option value="active_7days">Aktif 7 hari</option>
              <option value="active_30days">Aktif 30 hari</option>
              <option value="inactive_30days">Tidak aktif 30+ hari</option>
              <option value="never">Belum log masuk</option>
            </select>
            <select value={filterDateRange} onChange={(e) => setFilterDateRange(e.target.value)} className={selectCls}>
              <option value="all">Semua tarikh daftar</option>
              <option value="today">Hari ini</option>
              <option value="last_7days">7 hari lepas</option>
              <option value="last_30days">30 hari lepas</option>
              <option value="last_90days">90 hari lepas</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between mb-3 text-xs text-gray-500 min-h-[20px]">
          <span>
            {filteredUsers.length === users.length ? `${users.length.toLocaleString('en-US')} pengguna` : `${filteredUsers.length.toLocaleString('en-US')} daripada ${users.length.toLocaleString('en-US')} pengguna`}
            {lastLoadTime != null && <span className="text-gray-300"> · dimuat dalam {lastLoadTime.toFixed(1)}s</span>}
          </span>
          {getActiveFilterCount() > 0 && (
            <button onClick={clearAllFilters} className="hover:text-gray-900">Kosongkan penapis</button>
          )}
        </div>

        {/* List */}
        {loading ? (
          <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-14 rounded-xl img-skeleton" />)}</div>
        ) : filteredUsers.length === 0 ? (
          <div className="rounded-2xl bg-white border border-gray-100 py-16 text-center">
            <Users size={24} className="mx-auto text-gray-300 mb-2" />
            <p className="text-sm text-gray-500">Tiada pengguna dijumpai</p>
            {getActiveFilterCount() > 0 && (
              <button onClick={clearAllFilters} className="mt-3 text-sm font-medium text-gray-900 hover:underline underline-offset-4">Kosongkan penapis</button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-xs text-gray-500">
                    <th className="pl-4 pr-2 py-3 w-10">
                      <input type="checkbox" checked={paginatedUsers.length > 0 && selectedUsers.size === paginatedUsers.length} onChange={toggleSelectAll} className="w-4 h-4 rounded border-gray-300 accent-gray-900 cursor-pointer" />
                    </th>
                    <th className="px-2 py-3 font-medium">
                      <button onClick={() => handleSort('full_name')} className="hover:text-gray-900">Pengguna</button>
                    </th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 font-medium hidden md:table-cell">Pakej</th>
                    <th className="px-3 py-3 font-medium hidden lg:table-cell">
                      <button onClick={() => handleSort('created_at')} className="hover:text-gray-900">Daftar</button>
                    </th>
                    <th className="px-3 py-3 font-medium hidden sm:table-cell">
                      <button onClick={() => handleSort('last_login')} className="hover:text-gray-900">Log masuk terakhir</button>
                    </th>
                    <th className="pl-3 pr-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedUsers.map((u) => {
                    const name = u.full_name || u.username || 'Tanpa nama';
                    return (
                      <tr key={u.id} onClick={() => handleViewClick(u)} className={`cursor-pointer transition-colors ${selectedUsers.has(u.id) ? 'bg-gray-50' : 'hover:bg-gray-50'}`}>
                        <td className="pl-4 pr-2 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selectedUsers.has(u.id)} onChange={() => toggleUserSelection(u.id)} className="w-4 h-4 rounded border-gray-300 accent-gray-900 cursor-pointer" />
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            {u.avatar_url ? (
                              <img src={u.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                            ) : (
                              <span className="w-9 h-9 rounded-full bg-gray-100 text-gray-600 text-sm font-semibold flex items-center justify-center shrink-0">{name.charAt(0).toUpperCase()}</span>
                            )}
                            <span className="min-w-0 max-w-[240px]">
                              <span className="block font-medium text-gray-900 truncate">{name}</span>
                              <span className="block text-xs text-gray-400 truncate">{u.email}</span>
                            </span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5">{getStatusBadge(u.status)}</td>
                        <td className="px-3 py-2.5 hidden md:table-cell">
                          <span className={`inline-flex items-center gap-1 text-xs ${u.tier_slug && u.tier_slug !== 'free' ? 'text-gray-900 font-medium' : 'text-gray-500'}`}>
                            {u.tier_slug && u.tier_slug !== 'free' && <Crown size={12} className="text-amber-500" />}
                            {u.membership_tier || 'Free'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 hidden lg:table-cell text-xs text-gray-500 whitespace-nowrap">{formatDate(u.created_at)}</td>
                        <td className="px-3 py-2.5 hidden sm:table-cell text-xs whitespace-nowrap">
                          {u.last_login ? <span className="text-gray-600">{timeAgo(u.last_login)}</span> : <span className="text-gray-400">Belum pernah</span>}
                        </td>
                        <td className="pl-3 pr-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            {u.status === 'pending' && (
                              <>
                                <button onClick={() => handleApproveClick(u)} className="hidden sm:inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800">
                                  <Check size={13} /> Lulus
                                </button>
                                <button onClick={() => handleRejectClick(u)} className="hidden sm:flex w-8 h-8 rounded-lg items-center justify-center text-gray-400 hover:bg-red-50 hover:text-red-600" title="Tolak">
                                  <XCircle size={15} />
                                </button>
                              </>
                            )}
                            <button onClick={() => handleViewClick(u)} className="w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:bg-gray-100 hover:text-gray-900" aria-label="Butiran">
                              <ChevronRight size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-xs text-gray-500">
                <span>{startIndex + 1}–{Math.min(endIndex, filteredUsers.length)} daripada {filteredUsers.length.toLocaleString('en-US')}</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 disabled:opacity-30" aria-label="Sebelum"><ChevronLeft size={16} /></button>
                  <span className="px-2 tabular-nums">{currentPage} / {totalPages}</span>
                  <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === totalPages} className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-gray-100 disabled:opacity-30" aria-label="Seterusnya"><ChevronRight size={16} /></button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Bulk actions */}
        {selectedUsers.size > 0 && (
          <div className="fixed bottom-20 lg:bottom-6 left-1/2 lg:left-[calc(50%+120px)] -translate-x-1/2 z-40">
            <div className="flex items-center gap-1 rounded-2xl bg-gray-900 text-white shadow-2xl pl-4 pr-1.5 py-1.5">
              <span className="text-sm font-medium mr-2 whitespace-nowrap">{selectedUsers.size} dipilih</span>
              <button onClick={handleBulkApprove} disabled={isProcessing} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm hover:bg-white/10 disabled:opacity-50"><UserCheck size={14} /> Lulus</button>
              <button onClick={handleBulkReject} disabled={isProcessing} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm hover:bg-white/10 disabled:opacity-50"><UserX size={14} /> Tolak</button>
              <button onClick={() => setSelectedUsers(new Set())} className="h-9 px-3 rounded-xl text-sm text-white/70 hover:bg-white/10 hover:text-white">Batal</button>
            </div>
          </div>
        )}

        <DeleteConfirmModal
          isOpen={deleteModalOpen}
          userName={selectedUser?.full_name || selectedUser?.username || 'Anonymous'}
          userEmail={selectedUser?.email || ''}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteModalOpen(false)}
          isDeleting={isDeleting}
        />

        <ApprovalModal
          isOpen={approvalModalOpen}
          user={selectedUser}
          onConfirm={handleApprovalConfirm}
          onCancel={() => setApprovalModalOpen(false)}
          isProcessing={isProcessing}
        />

        <RejectModal
          isOpen={rejectModalOpen}
          user={selectedUser}
          onConfirm={handleRejectConfirm}
          onCancel={() => setRejectModalOpen(false)}
          isProcessing={isProcessing}
        />

        <UserDrawer
          isOpen={viewModalOpen}
          user={selectedUser}
          onClose={() => setViewModalOpen(false)}
          onApprove={(u) => { setViewModalOpen(false); handleApproveClick(u); }}
          onReject={(u) => { setViewModalOpen(false); handleRejectClick(u); }}
          onChangeTier={changeTierInline}
          onResetPassword={(u) => { setViewModalOpen(false); handleResetPasswordClick(u); }}
          onDelete={(u) => { setViewModalOpen(false); handleDeleteClick(u); }}
        />

        <ChangeMembershipModal
          isOpen={membershipModalOpen}
          user={selectedUser}
          currentTier={selectedUser?.membership_tier || null}
          onConfirm={handleChangeMembershipConfirm}
          onCancel={() => setMembershipModalOpen(false)}
          isProcessing={isProcessing}
        />

        <UserImportModal
          open={importOpen}
          onClose={() => setImportOpen(false)}
          existingEmails={new Set(users.map((u) => (u.email || '').toLowerCase()))}
          onDone={() => { loadUsers(); showNotification('Import selesai', 'success'); }}
        />
        <ResetPasswordModal
          isOpen={resetPasswordModalOpen}
          user={selectedUser}
          onConfirm={handleResetPasswordConfirm}
          onCancel={handleResetPasswordCancel}
          isProcessing={isProcessing}
          tempPassword={tempPassword}
          showPassword={showPassword}
        />
      </div>
    </AdminLayout>
  );
}
