import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Upload, Clock, CheckCircle, XCircle, AlertCircle,
  ArrowLeft, Plus, Award, X, Crown, Image, Wallet, ArrowDownToLine, ArrowRight, Users, DollarSign,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchCategories, PROMPT_CATEGORIES_FALLBACK } from '../config/categories';

import { canJoinPrograms } from '../lib/planFeatures';
import { tr, trf, locale } from '../lib/i18n';
interface Application {
  id: string;
  application_status: string;
  review_notes: string | null;
  created_at: string;
}

interface Submission {
  id: string;
  title: string;
  description: string;
  prompt_text: string;
  category: string;
  status: string;
  admin_notes: string | null;
  created_at: string;
}

export default function ContributorHub() {
  const navigate = useNavigate();
  const { user, userTier } = useAuth();
  const canJoin = canJoinPrograms(userTier?.tier_slug);
  const [loading, setLoading] = useState(true);
  const [hasRole, setHasRole] = useState(false);
  const [application, setApplication] = useState<Application | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [showApplicationModal, setShowApplicationModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showWithdrawalModal, setShowWithdrawalModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [categoryList, setCategoryList] = useState<string[]>([...PROMPT_CATEGORIES_FALLBACK]);

  const [ratePer1000, setRatePer1000] = useState(10);
  const [paidCopies, setPaidCopies] = useState(0);
  const [myPrompts, setMyPrompts] = useState<{ id: string; title: string; image_url: string | null; copy_count: number; contributor_paid_copies: number; contributor_earnings: number }[]>([]);
  const [earnings, setEarnings] = useState({
    total: 0,
    pending: 0,
    paid: 0,
  });

  const [applicationForm, setApplicationForm] = useState({
    bio: '',
    portfolioUrl: '',
    specialization: [] as string[],
  });

  const [newPrompt, setNewPrompt] = useState({
    title: '',
    description: '',
    promptText: '',
    category: 'General',
    tags: '',
  });

  const [promptImage, setPromptImage] = useState<File | null>(null);
  const [promptImagePreview, setPromptImagePreview] = useState<string | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  const [withdrawalForm, setWithdrawalForm] = useState({
    amount: '',
    paymentMethod: 'bank_transfer',
    accountDetails: '',
    notes: '',
  });

  const specializationOptions = [
    tr('Content Writing'),
    'Marketing',
    'SEO',
    tr('Social Media'),
    tr('Email Marketing'),
    tr('Product Descriptions'),
    tr('Blog Posts'),
    tr('Technical Writing'),
    tr('Creative Writing'),
    tr('Business'),
  ];

  useEffect(() => {
    if (user) {
      checkContributorStatus();
    }
    fetchCategories().then(setCategoryList);
  }, [user]);

  async function checkContributorStatus() {
    if (!user) return;

    try {
      const [roleRes, appRes, subRes, earningsRes] = await Promise.all([
        supabase
          .from('user_roles')
          .select('*')
          .eq('user_id', user.id)
          .eq('role', 'contributor')
          .eq('is_active', true)
          .maybeSingle(),
        supabase
          .from('role_applications')
          .select('*')
          .eq('user_id', user.id)
          .eq('requested_role', 'contributor')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from('contributor_submissions')
          .select('*')
          .eq('contributor_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('contributor_profiles')
          .select('total_earnings, pending_earnings, paid_earnings, paid_copies')
          .eq('user_id', user.id)
          .maybeSingle()
      ]);

      if (roleRes.data) {
        setHasRole(true);
      }

      if (appRes.data) {
        setApplication(appRes.data);
      }

      if (subRes.data) {
        setSubmissions(subRes.data);
      }

      // Pay-per-copy: current rate and this contributor's published prompts
      const [rateRes, promptsRes] = await Promise.all([
        supabase.from('site_settings').select('contributor_rate_per_1000_copies').limit(1).maybeSingle(),
        supabase
          .from('prompts')
          .select('id, title, image_url, copy_count, contributor_paid_copies, contributor_earnings')
          .eq('user_id', user.id)
          .eq('created_by', 'Contributor')
          .order('contributor_earnings', { ascending: false }),
      ]);
      const r = parseFloat(rateRes.data?.contributor_rate_per_1000_copies ?? '10');
      if (!Number.isNaN(r) && r > 0) setRatePer1000(r);
      if (promptsRes.data) setMyPrompts(promptsRes.data as typeof myPrompts);
      if (earningsRes.data?.paid_copies != null) setPaidCopies(Number(earningsRes.data.paid_copies) || 0);

      if (earningsRes.data) {
        setEarnings({
          total: parseFloat(earningsRes.data.total_earnings || '0'),
          pending: parseFloat(earningsRes.data.pending_earnings || '0'),
          paid: parseFloat(earningsRes.data.paid_earnings || '0'),
        });
      }
    } catch (err: any) {
      console.error('Error checking contributor status:', err);
    } finally {
      setLoading(false);
    }
  }

  async function submitApplication() {
    if (!user || !applicationForm.bio.trim()) return;

    setError('');
    setSubmitting(true);

    try {
      const { data, error: rpcError } = await supabase.rpc('apply_for_contributor_role', {
        p_bio: applicationForm.bio,
        p_portfolio_url: applicationForm.portfolioUrl || null,
        p_specialization: applicationForm.specialization,
        p_social_links: {},
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || tr('Failed to submit application'));
      }

      setSuccess(tr('Application submitted successfully! We will review it within 1-2 business days.'));
      setShowApplicationModal(false);
      checkContributorStatus();
      setTimeout(() => setSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || tr('Failed to submit application'));
    } finally {
      setSubmitting(false);
    }
  }

  function handleImageSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file');
      setTimeout(() => setError(''), 3000);
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError(tr('Image size must be less than 5MB'));
      setTimeout(() => setError(''), 3000);
      return;
    }

    setPromptImage(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setPromptImagePreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  function removeImage() {
    setPromptImage(null);
    setPromptImagePreview(null);
  }

  async function uploadImage(): Promise<string | null> {
    if (!promptImage || !user) return null;

    setUploadingImage(true);
    try {
      const fileExt = promptImage.name.split('.').pop();
      const fileName = `${user.id}-${Date.now()}.${fileExt}`;
      const filePath = `${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('prompt-images')
        .upload(filePath, promptImage, {
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from('prompt-images')
        .getPublicUrl(filePath);

      return urlData.publicUrl;
    } catch (err: any) {
      console.error('Error uploading image:', err);
      throw new Error(tr('Failed to upload image'));
    } finally {
      setUploadingImage(false);
    }
  }

  async function submitPrompt() {
    if (!user || !newPrompt.title.trim() || !newPrompt.description.trim() || !newPrompt.promptText.trim()) return;

    setError('');
    setSubmitting(true);

    try {
      let imageUrl: string | null = null;

      if (promptImage) {
        imageUrl = await uploadImage();
      }

      const tags = newPrompt.tags
        .split(',')
        .map(tag => tag.trim())
        .filter(tag => tag.length > 0);

      const { data, error: rpcError } = await supabase.rpc('submit_prompt', {
        p_title: newPrompt.title,
        p_description: newPrompt.description,
        p_category: newPrompt.category,
        p_prompt_text: newPrompt.promptText,
        p_image_url: imageUrl,
        p_tags: tags,
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || tr('Failed to submit prompt'));
      }

      setSuccess(tr('Prompt submitted successfully! We will review it shortly.'));
      setShowSubmitModal(false);
      setNewPrompt({ title: '', description: '', promptText: '', category: 'General', tags: '' });
      removeImage();
      checkContributorStatus();
      setTimeout(() => setSuccess(''), 3000);
    } catch (err: any) {
      setError(err.message || tr('Failed to submit prompt'));
    } finally {
      setSubmitting(false);
    }
  }

  function toggleSpecialization(spec: string) {
    setApplicationForm(prev => ({
      ...prev,
      specialization: prev.specialization.includes(spec)
        ? prev.specialization.filter(s => s !== spec)
        : [...prev.specialization, spec]
    }));
  }

  async function submitWithdrawalRequest() {
    if (!user || !withdrawalForm.amount || !withdrawalForm.accountDetails.trim()) return;

    setError('');
    setSubmitting(true);

    try {
      const amount = parseFloat(withdrawalForm.amount);

      if (isNaN(amount) || amount < 50) {
        throw new Error(tr('Minimum withdrawal amount is RM50.00'));
      }

      if (amount > earnings.pending) {
        throw new Error(`Insufficient balance. Available: RM${earnings.pending.toFixed(2)}`);
      }

      const { data, error: rpcError } = await supabase.rpc('submit_contributor_withdrawal_request', {
        p_amount: amount,
        p_payment_method: withdrawalForm.paymentMethod,
        p_account_details: withdrawalForm.accountDetails,
        p_notes: withdrawalForm.notes || null,
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || tr('Failed to submit withdrawal request'));
      }

      setSuccess(tr('Withdrawal request submitted successfully! We will process it within 3-5 business days.'));
      setShowWithdrawalModal(false);
      setWithdrawalForm({ amount: '', paymentMethod: 'bank_transfer', accountDetails: '', notes: '' });
      setTimeout(() => setSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || tr('Failed to submit withdrawal request'));
    } finally {
      setSubmitting(false);
    }
  }

  function getStatusBadge(status: string) {
    switch (status) {
      case 'pending':
        return { icon: Clock, text: tr('Sedang disemak'), className: 'bg-amber-50 text-amber-700' };
      case 'approved':
        return { icon: CheckCircle, text: tr('Diluluskan'), className: 'bg-emerald-50 text-emerald-700' };
      case 'rejected':
        return { icon: XCircle, text: tr('Ditolak'), className: 'bg-red-50 text-red-700' };
      case 'published':
        return { icon: CheckCircle, text: tr('Diterbitkan'), className: 'bg-gray-100 text-gray-800' };
      default:
        return { icon: Clock, text: status, className: 'bg-gray-100 text-gray-700' };
    }
  }

  const stats = {
    total: submissions.length,
    pending: submissions.filter(s => s.status === 'pending').length,
    approved: submissions.filter(s => s.status === 'approved').length,
    published: submissions.filter(s => s.status === 'published').length,
  };
  const fmtDate = (d: string) => new Date(d).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });

  if (!user) {
    navigate('/login');
    return null;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 space-y-4 animate-pulse">
          <div className="h-8 w-48 rounded-lg bg-gray-200/70" />
          <div className="h-40 rounded-2xl bg-gray-200/70" />
        </div>
      </div>
    );
  }

  const rateLabel = trf('RM{rate} setiap 1,000 salinan', { rate: ratePer1000 % 1 === 0 ? ratePer1000.toFixed(0) : ratePer1000.toFixed(2) });
  const perks = [trf('Dapat {rate} prompt anda', { rate: rateLabel }), tr('Lebih ramai guna, lebih banyak pendapatan'), tr('Bina portfolio dan nama anda')];

  return (
    <div className="min-h-screen bg-gray-50 pb-24 lg:pb-12">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 h-9 pl-2 pr-3 -ml-2 mb-2 rounded-full text-sm text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        >
          <ArrowLeft size={17} /> {tr('Kembali')}
        </button>

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
          <div>
            <h1 className="text-2xl sm:text-[28px] font-semibold text-gray-900 tracking-tight">{tr('Contributor')}</h1>
            <p className="text-sm text-gray-500 mt-1">{trf('Hantar prompt anda. Setiap kali orang salin prompt anda, anda dapat ganjaran: {rate}.', { rate: rateLabel })}</p>
          </div>
          {hasRole && (
            <button
              onClick={() => setShowSubmitModal(true)}
              className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors self-start sm:self-auto"
            >
              <Plus size={16} /> {tr('Hantar prompt')}
            </button>
          )}
        </div>

        {error && (
          <div className="mb-5 flex items-start gap-2 rounded-xl bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> <span>{error}</span>
          </div>
        )}
        {success && (
          <div className="mb-5 flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-100 px-4 py-3 text-sm text-emerald-700">
            <CheckCircle size={16} className="mt-0.5 shrink-0" /> <span>{success}</span>
          </div>
        )}

        {/* Not yet a contributor */}
        {!hasRole && !application && (
          <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
            <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
              <div className="p-6 sm:p-8">
                <span className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full bg-amber-50 text-amber-700 text-xs font-medium mb-4">
                  <Crown size={12} /> {tr('Untuk ahli berbayar')}
                </span>
                <h2 className="text-xl font-semibold text-gray-900 mb-2">{tr('Jadi contributor')}</h2>
                <p className="text-sm text-gray-500 mb-5 max-w-md">{tr('Kongsi prompt terbaik anda. Bila prompt diluluskan dan masuk galeri, anda dapat ganjaran untuk setiap orang yang menyalinnya.')}</p>
                <ul className="space-y-2.5 mb-6">
                  {perks.map((t) => (
                    <li key={t} className="flex items-center gap-2.5 text-sm text-gray-700">
                      <CheckCircle size={16} className="text-emerald-500 shrink-0" /> {t}
                    </li>
                  ))}
                </ul>
                {canJoin ? (
                  <button
                    onClick={() => setShowApplicationModal(true)}
                    className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
                  >
                    {tr('Mohon jadi contributor')} <ArrowRight size={15} />
                  </button>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <button
                      onClick={() => navigate('/membership?checkout=basic')}
                      className="inline-flex items-center justify-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
                    >
                      <Crown size={15} /> {tr('Upgrade untuk mohon')}
                    </button>
                    <p className="text-[13px] text-gray-500">{tr('Program Contributor untuk ahli Basic dan Premium.')}</p>
                  </div>
                )}
              </div>
              <div className="hidden md:flex flex-col justify-center gap-3 bg-gray-50 border-l border-gray-100 p-8">
                {[
                  { n: '1', t: tr('Mohon'), d: tr('Isi bio dan bidang kepakaran anda.') },
                  { n: '2', t: tr('Hantar prompt'), d: tr('Sertakan tajuk, prompt dan contoh gambar.') },
                  { n: '3', t: tr('Dapat ikut salinan'), d: trf('{rate}. Kongsi prompt anda supaya lebih ramai guna.', { rate: rateLabel }) },
                ].map((st) => (
                  <div key={st.n} className="flex gap-3 rounded-xl bg-white border border-gray-100 p-3.5">
                    <span className="w-7 h-7 rounded-full bg-gray-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">{st.n}</span>
                    <div>
                      <p className="text-sm font-medium text-gray-900">{st.t}</p>
                      <p className="text-[13px] text-gray-500">{st.d}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Pending application */}
        {!hasRole && application && application.application_status === 'pending' && (
          <div className="rounded-2xl bg-white border border-gray-100 p-6 sm:p-8 max-w-2xl">
            <span className="w-11 h-11 rounded-xl bg-amber-50 flex items-center justify-center mb-4">
              <Clock size={20} className="text-amber-600" />
            </span>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">{tr('Permohonan sedang disemak')}</h2>
            <p className="text-sm text-gray-500 mb-5">{tr('Pasukan kami sedang menyemak permohonan anda. Anda akan dimaklumkan bila selesai.')}</p>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-[13px]">
              <span className="text-gray-500">{tr('Dihantar')} <span className="text-gray-900 font-medium">{fmtDate(application.created_at)}</span></span>
              <span className="text-gray-500">{tr('Status')} <span className="text-amber-700 font-medium">{tr('Sedang disemak')}</span></span>
            </div>
          </div>
        )}

        {/* Rejected application */}
        {!hasRole && application && application.application_status === 'rejected' && (
          <div className="rounded-2xl bg-white border border-gray-100 p-6 sm:p-8 max-w-2xl">
            <span className="w-11 h-11 rounded-xl bg-red-50 flex items-center justify-center mb-4">
              <XCircle size={20} className="text-red-600" />
            </span>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">{tr('Permohonan belum diluluskan')}</h2>
            <p className="text-sm text-gray-500 mb-4">{tr('Permohonan anda tidak diluluskan kali ini. Anda boleh memohon semula.')}</p>
            {application.review_notes && (
              <div className="rounded-xl bg-gray-50 border border-gray-100 p-4 mb-5">
                <p className="text-xs font-medium text-gray-500 mb-1">{tr('Maklum balas admin')}</p>
                <p className="text-sm text-gray-800">{application.review_notes}</p>
              </div>
            )}
            <button
              onClick={() => {
                setApplicationForm({ bio: '', portfolioUrl: '', specialization: [] });
                setShowApplicationModal(true);
              }}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors"
            >
              {tr('Mohon semula')}
            </button>
          </div>
        )}

        {/* Contributor dashboard */}
        {hasRole && (
          <div className="space-y-5">
            <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] gap-5">
              {/* Earnings */}
              <div className="rounded-2xl bg-white border border-gray-100 p-5 sm:p-6 flex flex-col">
                <div className="flex items-center gap-2 text-[13px] text-gray-500 mb-1">
                  <Wallet size={14} /> {tr('Baki boleh dikeluarkan')}
                </div>
                <p className="text-4xl font-semibold text-gray-900 tracking-tight tabular-nums mb-1">RM{earnings.pending.toFixed(2)}</p>
                <p className="text-xs text-gray-400 mb-5">{trf('Minimum pengeluaran RM{n}', { n: 50 })} · {rateLabel}</p>
                <div className="grid grid-cols-3 gap-3 mb-5">
                  <div className="rounded-xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-gray-500">{tr('Salinan dibayar')}</p>
                    <p className="text-base font-semibold text-gray-900 tabular-nums">{paidCopies.toLocaleString('en-US')}</p>
                  </div>
                  <div className="rounded-xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-gray-500">{tr('Jumlah diperoleh')}</p>
                    <p className="text-base font-semibold text-gray-900 tabular-nums">RM{earnings.total.toFixed(2)}</p>
                  </div>
                  <div className="rounded-xl bg-gray-50 border border-gray-100 p-3">
                    <p className="text-xs text-gray-500">{tr('Sudah dibayar')}</p>
                    <p className="text-base font-semibold text-gray-900 tabular-nums">RM{earnings.paid.toFixed(2)}</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowWithdrawalModal(true)}
                  disabled={earnings.pending < 50}
                  className="mt-auto self-start inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  title={earnings.pending < 50 ? tr('Minimum RM50 diperlukan') : tr('Keluarkan wang')}
                >
                  <ArrowDownToLine size={15} /> {tr('Keluarkan wang')}
                </button>
              </div>

              {/* Submission stats */}
              <div className="grid grid-cols-2 rounded-2xl bg-white border border-gray-100 overflow-hidden">
                {[
                  { label: tr('Jumlah dihantar'), value: stats.total, icon: Upload },
                  { label: tr('Sedang disemak'), value: stats.pending, icon: Clock },
                  { label: tr('Diluluskan'), value: stats.approved, icon: CheckCircle },
                  { label: tr('Diterbitkan'), value: stats.published, icon: Award },
                ].map((st, i) => {
                  const Icon = st.icon;
                  return (
                    <div key={st.label} className={`p-5 ${i % 2 === 0 ? 'border-r' : ''} ${i < 2 ? 'border-b' : ''} border-gray-100`}>
                      <Icon size={16} strokeWidth={1.75} className="text-gray-400 mb-3" />
                      <p className="text-2xl font-semibold text-gray-900 tabular-nums leading-none">{st.value}</p>
                      <p className="text-xs text-gray-500 mt-1.5">{st.label}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Published prompts & what they earn */}
            <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-gray-100">
                <div>
                  <h2 className="text-[15px] font-semibold text-gray-900">{tr('Prompt anda dalam galeri')}</h2>
                  <p className="text-xs text-gray-500 mt-0.5">{tr('Kongsi prompt anda supaya lebih ramai salin dan guna.')}</p>
                </div>
                <span className="text-xs text-gray-400">{myPrompts.length}</span>
              </div>
              {myPrompts.length === 0 ? (
                <p className="px-6 py-8 text-center text-[13px] text-gray-500">{tr('Prompt yang diluluskan akan muncul di sini bersama pendapatannya.')}</p>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {myPrompts.map((mp) => (
                    <li key={mp.id}>
                      <button onClick={() => navigate(`/prompt/${mp.id}`)} className="w-full flex items-center gap-3 px-5 sm:px-6 py-3 text-left hover:bg-gray-50 transition-colors">
                        <span className="relative w-11 h-11 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                          {mp.image_url && <img src={mp.image_url} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-medium text-gray-900 truncate">{mp.title}</span>
                          <span className="block text-xs text-gray-400">
                            {(mp.contributor_paid_copies || 0).toLocaleString('en-US')} {tr('salinan dibayar')} · {(mp.copy_count || 0).toLocaleString('en-US')} {tr('jumlah salinan')}
                          </span>
                        </span>
                        <span className="text-sm font-semibold text-gray-900 tabular-nums">RM{Number(mp.contributor_earnings || 0).toFixed(2)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="px-5 sm:px-6 py-3 border-t border-gray-100 bg-gray-50/60 text-[11px] text-gray-500">
                {tr('Hanya salinan oleh pengguna yang log masuk dikira, sekali bagi setiap pengguna untuk setiap prompt. Salinan anda sendiri tidak dikira.')}
              </p>
            </div>

            {/* Submissions */}
            <div className="rounded-2xl bg-white border border-gray-100 overflow-hidden">
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-gray-100">
                <h2 className="text-[15px] font-semibold text-gray-900">{tr('Prompt dihantar')}</h2>
                <span className="text-xs text-gray-400">{submissions.length}</span>
              </div>
              {submissions.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <span className="w-12 h-12 rounded-2xl bg-gray-50 border border-gray-100 flex items-center justify-center mx-auto mb-3">
                    <Upload size={20} className="text-gray-400" />
                  </span>
                  <p className="text-sm font-medium text-gray-900 mb-1">{tr('Belum ada prompt dihantar')}</p>
                  <p className="text-[13px] text-gray-500 mb-5">{tr('Hantar prompt pertama anda untuk mula dapat ganjaran.')}</p>
                  <button
                    onClick={() => setShowSubmitModal(true)}
                    className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-gray-900 text-white text-sm font-medium hover:bg-gray-800"
                  >
                    <Plus size={15} /> {tr('Hantar prompt pertama')}
                  </button>
                </div>
              ) : (
                <ul className="divide-y divide-gray-100">
                  {submissions.map((submission) => {
                    const statusBadge = getStatusBadge(submission.status);
                    const StatusIcon = statusBadge.icon;
                    return (
                      <li key={submission.id} className="px-5 sm:px-6 py-4">
                        <div className="flex items-start gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{submission.title}</p>
                            {submission.description && <p className="text-[13px] text-gray-500 line-clamp-1 mt-0.5">{submission.description}</p>}
                            <p className="text-xs text-gray-400 mt-1">{submission.category} · {fmtDate(submission.created_at)}</p>
                          </div>
                          <span className={`inline-flex items-center gap-1 h-6 px-2.5 rounded-full text-xs font-medium shrink-0 ${statusBadge.className}`}>
                            <StatusIcon size={12} /> {statusBadge.text}
                          </span>
                        </div>
                        {submission.admin_notes && (
                          <p className={`mt-2.5 rounded-lg px-3 py-2 text-[13px] ${submission.status === 'rejected' ? 'bg-red-50 text-red-700' : 'bg-gray-50 text-gray-700'}`}>
                            <span className="font-medium">{tr('Nota admin:')}</span> {submission.admin_notes}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* Cross-link */}
        <button
          onClick={() => navigate('/affiliate')}
          className="mt-5 w-full flex items-center gap-3 rounded-2xl bg-white border border-gray-100 p-4 sm:p-5 text-left hover:border-gray-200 transition-colors"
        >
          <span className="w-10 h-10 rounded-xl bg-gray-50 border border-gray-100 flex items-center justify-center shrink-0">
            <Users size={17} strokeWidth={1.75} className="text-gray-700" />
          </span>
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-gray-900">{tr('Program affiliate')}</span>
            <span className="block text-[13px] text-gray-500">{tr('Kongsi pautan anda dan dapat 20% bila rujukan anda melanggan.')}</span>
          </span>
          <ArrowRight size={16} className="text-gray-400 shrink-0" />
        </button>
      </div>

      {showApplicationModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-gray-900">{tr('Contributor Application')}</h3>
              <button
                onClick={() => setShowApplicationModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <DollarSign className="text-white" size={20} strokeWidth={2.5} />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 text-sm">{trf('Dapat {rate}', { rate: rateLabel })}</h4>
                  <p className="text-xs text-gray-600">{tr('Bila prompt anda diluluskan dan disalin oleh pengguna lain')}</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Bio / About You *')}
                </label>
                <textarea
                  value={applicationForm.bio}
                  onChange={(e) => setApplicationForm({ ...applicationForm, bio: e.target.value })}
                  placeholder={tr('Tell us about your experience and why you want to be a contributor...')}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Portfolio URL (Optional)')}
                </label>
                <input
                  type="url"
                  value={applicationForm.portfolioUrl}
                  onChange={(e) => setApplicationForm({ ...applicationForm, portfolioUrl: e.target.value })}
                  placeholder="https://your-portfolio.com"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Specialization (Select all that apply)')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {specializationOptions.map((spec) => (
                    <button
                      key={spec}
                      onClick={() => toggleSpecialization(spec)}
                      className={`px-3 py-2 text-sm font-medium rounded-xl border transition-colors ${
                        applicationForm.specialization.includes(spec)
                          ? 'bg-gray-900 text-white border-blue-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400 hover:bg-gray-50'
                      }`}
                    >
                      {spec}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowApplicationModal(false)}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={submitApplication}
                disabled={!applicationForm.bio.trim() || submitting}
                className="flex-1 px-4 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
              >
                {submitting ? 'Submitting...' : tr('Submit Application')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showSubmitModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-gray-900">{tr('Submit New Prompt')}</h3>
              <button
                onClick={() => {
                  setShowSubmitModal(false);
                  removeImage();
                }}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-4 flex items-center gap-3">
              <DollarSign className="text-green-600 flex-shrink-0" size={20} strokeWidth={2.5} />
              <p className="text-xs text-gray-700">
                <span className="font-semibold text-green-600">{trf('Dapat {rate}', { rate: rateLabel })}</span> {tr('bila prompt ini diluluskan dan disalin dalam galeri')}
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Title *')}
                </label>
                <input
                  type="text"
                  value={newPrompt.title}
                  onChange={(e) => setNewPrompt({ ...newPrompt, title: e.target.value })}
                  placeholder={tr('e.g., Professional Email Writer')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Short Description *')}
                </label>
                <input
                  type="text"
                  value={newPrompt.description}
                  onChange={(e) => setNewPrompt({ ...newPrompt, description: e.target.value })}
                  placeholder={tr('Brief description of what this prompt does')}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Prompt Content *')}
                </label>
                <textarea
                  value={newPrompt.promptText}
                  onChange={(e) => setNewPrompt({ ...newPrompt, promptText: e.target.value })}
                  placeholder={tr('Write your prompt here...')}
                  rows={10}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 resize-none font-mono text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Image (Optional)')}
                </label>
                {promptImagePreview ? (
                  <div className="relative">
                    <img
                      src={promptImagePreview}
                      alt={tr('Preview')}
                      className="w-full h-48 object-cover rounded-xl border border-gray-300"
                    />
                    <button
                      type="button"
                      onClick={removeImage}
                      className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-48 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:border-gray-900 hover:bg-gray-50 transition-colors">
                    <div className="flex flex-col items-center justify-center py-6">
                      <Image className="w-12 h-12 text-gray-400 mb-3" />
                      <p className="text-sm text-gray-600 font-medium mb-1">{tr('Click to upload image')}</p>
                      <p className="text-xs text-gray-500">{tr('PNG, JPG up to 5MB')}</p>
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageSelect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {tr('Category *')}
                  </label>
                  <select
                    value={newPrompt.category}
                    onChange={(e) => setNewPrompt({ ...newPrompt, category: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                  >
                    {categoryList.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {tr('Tags (comma-separated)')}
                  </label>
                  <input
                    type="text"
                    value={newPrompt.tags}
                    onChange={(e) => setNewPrompt({ ...newPrompt, tags: e.target.value })}
                    placeholder="e.g., email, business, professional"
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-gray-400 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button
                onClick={() => {
                  setShowSubmitModal(false);
                  removeImage();
                }}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={submitPrompt}
                disabled={!newPrompt.title.trim() || !newPrompt.description.trim() || !newPrompt.promptText.trim() || submitting || uploadingImage}
                className="flex-1 px-4 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
              >
                {uploadingImage ? tr('Uploading Image...') : submitting ? 'Submitting...' : tr('Submit for Review')}
              </button>
            </div>
          </div>
        </div>
      )}

      {showWithdrawalModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-semibold text-gray-900">{tr('Request Withdrawal')}</h3>
              <button
                onClick={() => setShowWithdrawalModal(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="bg-green-50 border border-green-200 rounded-xl p-4 mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-green-500 rounded-full flex items-center justify-center flex-shrink-0">
                  <Wallet className="text-white" size={20} />
                </div>
                <div>
                  <h4 className="font-semibold text-gray-900 text-sm">{tr('Pending Earnings (Available)')}</h4>
                  <p className="text-lg font-semibold text-green-600">RM{earnings.pending.toFixed(2)}</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Withdrawal Amount (Min. RM50) *')}
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -trangray-y-1/2 text-gray-600 font-medium">RM</span>
                  <input
                    type="number"
                    min="50"
                    step="0.01"
                    value={withdrawalForm.amount}
                    onChange={(e) => setWithdrawalForm({ ...withdrawalForm, amount: e.target.value })}
                    placeholder="50.00"
                    className="w-full pl-12 pr-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-green-500 text-sm"
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1">
                  {tr('Maksimum')}: RM{earnings.pending.toFixed(2)}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Payment Method *')}
                </label>
                <select
                  value={withdrawalForm.paymentMethod}
                  onChange={(e) => setWithdrawalForm({ ...withdrawalForm, paymentMethod: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-green-500 text-sm"
                >
                  <option value="bank_transfer">{tr('Bank Transfer')}</option>
                  <option value="paypal">PayPal</option>
                  <option value="e_wallet">{tr('E-Wallet (Touch n Go / GrabPay)')}</option>
                  <option value="wise">Wise</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Account Details *')}
                </label>
                <textarea
                  value={withdrawalForm.accountDetails}
                  onChange={(e) => setWithdrawalForm({ ...withdrawalForm, accountDetails: e.target.value })}
                  placeholder={
                    withdrawalForm.paymentMethod === 'bank_transfer'
                      ? tr('Bank Name, Account Number, Account Holder Name')
                      : tr('Email or Phone Number')
                  }
                  rows={3}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-green-500 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  {tr('Notes (Optional)')}
                </label>
                <textarea
                  value={withdrawalForm.notes}
                  onChange={(e) => setWithdrawalForm({ ...withdrawalForm, notes: e.target.value })}
                  placeholder={tr('Any additional information...')}
                  rows={2}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-200 focus:border-green-500 text-sm"
                />
              </div>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 mt-4 mb-4">
              <p className="text-xs text-amber-800">
                <strong>{tr('Note:')}</strong> {tr('Withdrawals are processed within 3-5 business days. You will receive a notification once your request is approved.')}
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowWithdrawalModal(false)}
                className="flex-1 px-4 py-2.5 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-colors font-medium text-sm"
              >
                {tr('Cancel')}
              </button>
              <button
                onClick={submitWithdrawalRequest}
                disabled={!withdrawalForm.amount || !withdrawalForm.accountDetails.trim() || submitting || parseFloat(withdrawalForm.amount) < 50 || parseFloat(withdrawalForm.amount) > earnings.pending}
                className="flex-1 px-4 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium text-sm"
              >
                {submitting ? 'Submitting...' : tr('Submit Request')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
