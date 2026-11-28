import { useEffect, useState } from 'react';
import { DollarSign, TrendingUp, Clock, CheckCircle, FileText, Loader2, Download, AlertCircle, X } from 'lucide-react';
import { ContributorLayout } from '../components/ContributorLayout';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface Submission {
  id: string;
  title: string;
  category: string;
  status: string;
  earning_amount: number;
  payment_status: string;
  paid_at: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface WithdrawalRequest {
  id: string;
  amount: number;
  status: string;
  created_at: string;
  processed_at: string | null;
  admin_notes: string | null;
}

export function ContributorEarnings() {
  const { user, profile } = useAuth();
  const [earnings, setEarnings] = useState({
    total: 0,
    pending: 0,
    paid: 0,
  });
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [withdrawNotes, setWithdrawNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      loadEarnings();
      loadSubmissions();
      loadWithdrawalRequests();
    }
  }, [user]);

  useEffect(() => {
    if (profile && showWithdrawModal) {
      setBankName(profile.bank_name || '');
      setBankAccountNumber(profile.bank_account_number || '');
      setBankAccountName(profile.bank_account_name || '');
    }
  }, [profile, showWithdrawModal]);

  async function loadEarnings() {
    try {
      const { data } = await supabase
        .from('contributor_profiles')
        .select('total_earnings, pending_earnings, paid_earnings')
        .eq('user_id', user?.id)
        .maybeSingle();

      if (data) {
        const earnData = {
          total: parseFloat(data.total_earnings || '0'),
          pending: parseFloat(data.pending_earnings || '0'),
          paid: parseFloat(data.paid_earnings || '0'),
        };
        console.log('💰 Earnings loaded:', earnData);
        console.log('💰 Pending amount:', earnData.pending);
        console.log('💰 Button should be:', earnData.pending >= 50 ? 'ENABLED ✅' : 'DISABLED ❌');
        setEarnings(earnData);
      }
    } catch (error) {
      console.error('Error loading earnings:', error);
    } finally {
      setLoading(false);
    }
  }

  async function loadSubmissions() {
    try {
      const { data, error } = await supabase
        .from('contributor_submissions')
        .select('id, title, category, status, earning_amount, payment_status, paid_at, created_at, reviewed_at')
        .eq('contributor_id', user?.id)
        .eq('status', 'approved')
        .order('reviewed_at', { ascending: false });

      if (error) throw error;

      setSubmissions(data || []);
    } catch (error) {
      console.error('Error loading submissions:', error);
    }
  }

  async function loadWithdrawalRequests() {
    try {
      const { data, error } = await supabase
        .from('contributor_withdrawal_requests')
        .select('id, amount, status, created_at, processed_at, admin_notes')
        .eq('contributor_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setWithdrawalRequests(data || []);
    } catch (error) {
      console.error('Error loading withdrawal requests:', error);
    }
  }

  async function handleWithdrawal() {
    if (!user) return;

    setError('');
    setSubmitting(true);

    try {
      const amount = parseFloat(withdrawAmount);

      if (isNaN(amount) || amount < 50) {
        setError('Minimum withdrawal amount is RM50');
        setSubmitting(false);
        return;
      }

      if (amount > earnings.pending) {
        setError(`Insufficient balance. Available: RM${earnings.pending.toFixed(2)}`);
        setSubmitting(false);
        return;
      }

      if (!bankName || !bankAccountNumber || !bankAccountName) {
        setError('Please fill in all bank details');
        setSubmitting(false);
        return;
      }

      const accountDetails = `${bankAccountName} - ${bankName} - ${bankAccountNumber}`;

      const { data, error: rpcError } = await supabase.rpc('submit_contributor_withdrawal_request', {
        p_amount: amount,
        p_payment_method: 'bank_transfer',
        p_account_details: accountDetails,
        p_notes: withdrawNotes || null
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;

      if (!result.success) {
        throw new Error(result.error || 'Failed to submit withdrawal request');
      }

      setSuccess('Withdrawal request submitted successfully!');
      setShowWithdrawModal(false);
      setWithdrawAmount('');
      setBankName('');
      setBankAccountNumber('');
      setBankAccountName('');
      setWithdrawNotes('');

      await Promise.all([loadEarnings(), loadWithdrawalRequests()]);

      setTimeout(() => setSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to submit withdrawal request');
    } finally {
      setSubmitting(false);
    }
  }

  console.log('📊 ContributorEarnings rendering. Pending:', earnings.pending, 'Modal shown:', showWithdrawModal);

  return (
    <ContributorLayout>
      <div className="relative">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6 relative" style={{ zIndex: 100 }}>
          <h1 className="text-3xl font-bold text-white">Earnings</h1>
          <div className="flex flex-col items-end gap-2 relative" style={{ zIndex: 100 }}>
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                console.log('🔔 Withdraw button CLICKED! Pending:', earnings.pending);
                console.log('🔔 Opening modal...');
                setShowWithdrawModal(true);
              }}
              onMouseEnter={() => console.log('🖱️ Mouse entered withdraw button')}
              onMouseLeave={() => console.log('🖱️ Mouse left withdraw button')}
              onMouseDown={() => console.log('🖱️ Mouse down on withdraw button')}
              onMouseUp={() => console.log('🖱️ Mouse up on withdraw button')}
              onPointerDown={() => console.log('👆 Pointer down on withdraw button')}
              onPointerUp={() => console.log('👆 Pointer up on withdraw button')}
              onTouchStart={() => console.log('📱 Touch start on withdraw button')}
              onTouchEnd={() => console.log('📱 Touch end on withdraw button')}
              type="button"
              disabled={earnings.pending < 50}
              style={{
                position: 'relative',
                zIndex: 9999,
                pointerEvents: 'auto',
                touchAction: 'manipulation',
                userSelect: 'none'
              }}
              className="flex items-center gap-2 px-6 py-3 bg-white text-slate-900 rounded-lg hover:bg-white/90 active:scale-95 transition font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
              aria-label="Request withdrawal"
              id="withdraw-button"
            >
              <Download size={20} />
              Withdraw
            </button>
            {earnings.pending < 50 ? (
              <span className="text-xs text-white/60">Minimum RM50 required</span>
            ) : (
              <span className="text-xs text-green-300">Available for withdrawal</span>
            )}
          </div>
        </div>

        {success && (
          <div className="mb-6 bg-green-500/20 border border-green-500/50 text-white px-4 py-3 rounded-lg flex items-start gap-3">
            <CheckCircle className="flex-shrink-0 mt-0.5" size={20} />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div className="mb-6 bg-red-500/20 border border-red-500/50 text-white px-4 py-3 rounded-lg flex items-start gap-3">
            <AlertCircle className="flex-shrink-0 mt-0.5" size={20} />
            <span>{error}</span>
          </div>
        )}

        <div className="mb-6 bg-blue-500/20 border border-blue-500/50 text-white px-4 py-3 rounded-lg">
          <div className="flex items-start gap-3">
            <AlertCircle className="flex-shrink-0 mt-0.5" size={20} />
            <div className="text-sm">
              <p className="font-semibold mb-1">💡 How to Withdraw</p>
              <ul className="text-white/80 space-y-1 mt-2">
                <li>• Click <span className="text-white font-medium">"Withdraw"</span> button above when you have at least RM50 in <span className="text-yellow-300 font-medium">Pending Payment</span></li>
                <li>• Fill in your bank details and submit request</li>
                <li>• Admin will review and process your withdrawal</li>
                <li>• Money will be transferred to your bank account</li>
              </ul>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-4 border-white border-t-transparent"></div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-white/20 rounded-lg">
                    <DollarSign className="text-white" size={24} />
                  </div>
                  <h3 className="text-white/80 font-medium">Total Earnings</h3>
                </div>
                <p className="text-3xl font-bold text-white">RM{earnings.total.toFixed(2)}</p>
              </div>

              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-yellow-500/20 rounded-lg">
                    <Clock className="text-yellow-300" size={24} />
                  </div>
                  <h3 className="text-white/80 font-medium">Pending Payment</h3>
                </div>
                <p className="text-3xl font-bold text-yellow-300">RM{earnings.pending.toFixed(2)}</p>
                <p className="text-xs text-white/60 mt-2">Available for withdrawal (Min. RM50)</p>
              </div>

              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-green-500/20 rounded-lg">
                    <CheckCircle className="text-green-300" size={24} />
                  </div>
                  <h3 className="text-white/80 font-medium">Paid Earnings</h3>
                </div>
                <p className="text-3xl font-bold text-green-300">RM{earnings.paid.toFixed(2)}</p>
                <p className="text-xs text-white/60 mt-2">Already withdrawn</p>
              </div>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-white">Earnings History</h2>
                <span className="text-sm text-white/60">{submissions.length} approved submissions</span>
              </div>

              {submissions.length === 0 ? (
                <div className="text-center py-12">
                  <FileText className="w-12 h-12 text-white/30 mx-auto mb-3" />
                  <p className="text-white/60">No approved submissions yet. Start submitting prompts to earn!</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {submissions.map((submission) => (
                    <div
                      key={submission.id}
                      className="bg-white/5 border border-white/10 rounded-lg p-4 hover:bg-white/10 transition-colors"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <h3 className="font-semibold text-white mb-1">{submission.title}</h3>
                          <div className="flex items-center gap-2 text-sm text-white/60">
                            <span className="px-2 py-0.5 bg-white/10 rounded text-xs">
                              {submission.category}
                            </span>
                            <span>•</span>
                            <span>
                              Approved {submission.reviewed_at ? new Date(submission.reviewed_at).toLocaleDateString() : 'Recently'}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-bold text-white">
                            RM{submission.earning_amount.toFixed(2)}
                          </div>
                          <div className="flex items-center justify-end gap-1 mt-1">
                            {submission.payment_status === 'paid' ? (
                              <>
                                <CheckCircle className="text-green-400" size={14} />
                                <span className="text-xs text-green-400 font-medium">Paid</span>
                              </>
                            ) : (
                              <>
                                <Clock className="text-amber-400" size={14} />
                                <span className="text-xs text-amber-400 font-medium">Pending</span>
                              </>
                            )}
                          </div>
                          {submission.payment_status === 'paid' && submission.paid_at && (
                            <div className="text-xs text-white/50 mt-1">
                              {new Date(submission.paid_at).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {withdrawalRequests.length > 0 && (
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20 mt-8">
                <h2 className="text-xl font-bold text-white mb-6">Withdrawal History</h2>
                <div className="space-y-3">
                  {withdrawalRequests.map((request) => (
                    <div
                      key={request.id}
                      className="bg-white/5 border border-white/10 rounded-lg p-4"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <span className="text-lg font-bold text-white">
                              RM{request.amount.toFixed(2)}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                              request.status === 'completed' ? 'bg-green-500/20 text-green-300' :
                              request.status === 'approved' ? 'bg-blue-500/20 text-blue-300' :
                              request.status === 'rejected' ? 'bg-red-500/20 text-red-300' :
                              'bg-yellow-500/20 text-yellow-300'
                            }`}>
                              {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                            </span>
                          </div>
                          <p className="text-sm text-white/60">
                            Requested: {new Date(request.created_at).toLocaleDateString()}
                          </p>
                          {request.processed_at && (
                            <p className="text-sm text-white/60">
                              Processed: {new Date(request.processed_at).toLocaleDateString()}
                            </p>
                          )}
                          {request.admin_notes && (
                            <div className="mt-2 p-2 bg-white/5 rounded text-sm text-white/80">
                              <span className="font-medium">Admin Note:</span> {request.admin_notes}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showWithdrawModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4" onClick={() => setShowWithdrawModal(false)}>
          <div className="bg-slate-900 rounded-xl max-w-md w-full p-6 border border-white/20 max-h-[90vh] overflow-y-auto relative z-[101]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-white">Request Withdrawal</h3>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setShowWithdrawModal(false);
                  setError('');
                  setWithdrawAmount('');
                  setBankName('');
                  setBankAccountNumber('');
                  setBankAccountName('');
                  setWithdrawNotes('');
                }}
                className="text-white/60 hover:text-white transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <div className="mb-4 p-4 bg-yellow-500/20 border border-yellow-500/50 rounded-lg">
              <p className="text-sm text-white">
                Pending Payment: <span className="font-bold text-yellow-300">RM{earnings.pending.toFixed(2)}</span>
              </p>
              <p className="text-xs text-white/60 mt-1">Minimum withdrawal: RM50 • Admin will review your request</p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-white mb-2">
                  Amount (RM) <span className="text-red-400">*</span>
                </label>
                <input
                  type="number"
                  min="50"
                  step="0.01"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="50.00"
                  className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:ring-2 focus:ring-white/50 focus:border-transparent"
                />
              </div>

              <div className="border-t border-white/10 pt-4">
                <p className="text-sm font-semibold text-white mb-3">Bank Details</p>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">
                      Bank Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="e.g., Maybank, CIMB, Public Bank"
                      className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:ring-2 focus:ring-white/50 focus:border-transparent text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">
                      Account Number <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="1234567890"
                      className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:ring-2 focus:ring-white/50 focus:border-transparent text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">
                      Account Holder Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={bankAccountName}
                      onChange={(e) => setBankAccountName(e.target.value)}
                      placeholder="Full name as per bank account"
                      className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:ring-2 focus:ring-white/50 focus:border-transparent text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-white mb-2">
                  Notes / Remark (Optional)
                </label>
                <textarea
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="Add any additional notes for admin..."
                  rows={3}
                  className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:ring-2 focus:ring-white/50 focus:border-transparent resize-none"
                />
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleWithdrawal();
                }}
                disabled={submitting}
                className="w-full px-4 py-3 bg-white text-slate-900 rounded-lg hover:bg-white/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-semibold flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Download size={20} />
                    Submit Request
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </ContributorLayout>
  );
}
