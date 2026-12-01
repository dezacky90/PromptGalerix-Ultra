import { useEffect, useState } from 'react';
import { DollarSign, Clock, CheckCircle, Download, X, Loader2, AlertCircle, Wallet, Save } from 'lucide-react';
import { AffiliateLayout } from '../components/AffiliateLayout';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

interface WithdrawalRequest {
  id: string;
  amount: number;
  status: string;
  payout_method: string | null;
  payout_details: Record<string, any> | null;
  created_at: string;
  reviewed_at: string | null;
}

type PayoutMethod = 'bank_transfer' | 'paypal' | 'wise' | 'other';

const EMPTY_PAYOUT = {
  bankName: '',
  accountNumber: '',
  accountName: '',
  paypalEmail: '',
};

export function AffiliateEarnings() {
  const { user } = useAuth();
  const [earnings, setEarnings] = useState({ total: 0, pending: 0, paid: 0 });
  const [minimumPayout, setMinimumPayout] = useState(50);
  const [withdrawalRequests, setWithdrawalRequests] = useState<WithdrawalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('bank_transfer');
  const [payout, setPayout] = useState(EMPTY_PAYOUT);
  const [savedPayout, setSavedPayout] = useState<{ method: PayoutMethod; details: Record<string, any> } | null>(null);
  const [savingPayout, setSavingPayout] = useState(false);
  const [payoutMessage, setPayoutMessage] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      loadEarnings();
      loadPayoutDetails();
      loadWithdrawalRequests();
    }
  }, [user]);

  function detailsFromJson(details: Record<string, any> | null) {
    return {
      bankName: details?.bank_name || '',
      accountNumber: details?.account_number || '',
      accountName: details?.account_name || '',
      paypalEmail: details?.paypal_email || '',
    };
  }

  async function loadEarnings() {
    try {
      const { data } = await supabase
        .from('affiliate_profiles')
        .select('total_earnings, pending_earnings, paid_earnings, minimum_payout')
        .eq('user_id', user?.id)
        .maybeSingle();

      if (data) {
        setEarnings({
          total: parseFloat(data.total_earnings || '0'),
          pending: parseFloat(data.pending_earnings || '0'),
          paid: parseFloat(data.paid_earnings || '0'),
        });
        setMinimumPayout(Number(data.minimum_payout) || 50);
      }
    } catch (err) {
      console.error('Error loading earnings:', err);
    } finally {
      setLoading(false);
    }
  }

  async function loadPayoutDetails() {
    try {
      const { data } = await supabase
        .from('affiliate_profiles')
        .select('payout_method, payout_details')
        .eq('user_id', user?.id)
        .maybeSingle();

      if (data?.payout_method && data.payout_details) {
        setPayoutMethod(data.payout_method);
        setPayout(detailsFromJson(data.payout_details));
        setSavedPayout({ method: data.payout_method, details: data.payout_details });
      }
    } catch (err) {
      console.error('Error loading payout details:', err);
    }
  }

  async function loadWithdrawalRequests() {
    try {
      const { data, error } = await supabase
        .from('affiliate_withdrawal_requests')
        .select('id, amount, status, payout_method, payout_details, created_at, reviewed_at')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setWithdrawalRequests(data || []);
    } catch (err) {
      console.error('Error loading withdrawal requests:', err);
    }
  }

  function payoutDetailsJson() {
    if (payoutMethod === 'paypal') {
      return { paypal_email: payout.paypalEmail };
    }
    return {
      bank_name: payout.bankName,
      account_number: payout.accountNumber,
      account_name: payout.accountName,
    };
  }

  function payoutComplete() {
    if (payoutMethod === 'paypal') return !!payout.paypalEmail.trim();
    return !!(payout.bankName.trim() && payout.accountNumber.trim() && payout.accountName.trim());
  }

  async function handleSavePayout() {
    setError('');
    setPayoutMessage('');

    if (!payoutComplete()) {
      setError('Please fill in all payout details');
      setTimeout(() => setError(''), 3000);
      return;
    }

    setSavingPayout(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('save_affiliate_payout_details', {
        p_payout_method: payoutMethod,
        p_payout_details: payoutDetailsJson(),
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;
      if (!result.success) throw new Error(result.error || 'Failed to save payout details');

      setSavedPayout({ method: payoutMethod, details: payoutDetailsJson() });
      setPayoutMessage('Payout details saved. They will be used for your withdrawal requests.');
      setTimeout(() => setPayoutMessage(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to save payout details');
      setTimeout(() => setError(''), 4000);
    } finally {
      setSavingPayout(false);
    }
  }

  async function handleWithdrawal() {
    if (!user) return;

    setError('');

    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount < minimumPayout) {
      setError(`Minimum withdrawal amount is RM${minimumPayout}`);
      return;
    }

    if (amount > earnings.pending) {
      setError(`Insufficient balance. Available: RM${earnings.pending.toFixed(2)}`);
      return;
    }

    if (!savedPayout) {
      setError('Please save your payout details first');
      return;
    }

    setSubmitting(true);
    try {
      const { data, error: rpcError } = await supabase.rpc('submit_affiliate_withdrawal_request', {
        p_amount: amount,
        p_payout_method: savedPayout.method,
        p_payout_details: savedPayout.details,
      });

      if (rpcError) throw rpcError;

      const result = typeof data === 'string' ? JSON.parse(data) : data;
      if (!result.success) throw new Error(result.error || 'Failed to submit withdrawal request');

      setSuccess('Withdrawal request submitted successfully!');
      setShowWithdrawModal(false);
      setWithdrawAmount('');

      await Promise.all([loadEarnings(), loadWithdrawalRequests()]);
      setTimeout(() => setSuccess(''), 5000);
    } catch (err: any) {
      setError(err.message || 'Failed to submit withdrawal request');
    } finally {
      setSubmitting(false);
    }
  }

  function payoutSummary(details: Record<string, any> | null) {
    if (!details) return '';
    if (details.paypal_email) return details.paypal_email;
    return [details.bank_name, details.account_number].filter(Boolean).join(' - ');
  }

  return (
    <AffiliateLayout>
      <div>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <h1 className="text-3xl font-bold text-white">Earnings</h1>
          <div className="flex flex-col items-end gap-2">
            <button
              onClick={() => setShowWithdrawModal(true)}
              disabled={earnings.pending < minimumPayout || !savedPayout}
              className="flex items-center gap-2 px-6 py-3 bg-white text-slate-900 rounded-lg hover:bg-white/90 active:scale-95 transition font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-lg"
            >
              <Download size={20} />
              Withdraw
            </button>
            {earnings.pending < minimumPayout ? (
              <span className="text-xs text-white/60">Minimum RM{minimumPayout} required</span>
            ) : savedPayout ? (
              <span className="text-xs text-green-300">Available for withdrawal</span>
            ) : (
              <span className="text-xs text-yellow-300">Save payout details to withdraw</span>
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
                <p className="text-xs text-white/60 mt-2">Available for withdrawal (Min. RM{minimumPayout})</p>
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

            {/* Payout details */}
            <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20 mb-8">
              <div className="flex items-center gap-3 mb-1">
                <div className="p-2.5 bg-white/20 rounded-lg">
                  <Wallet className="text-white" size={20} />
                </div>
                <h2 className="text-xl font-bold text-white">Payout Details</h2>
                {savedPayout && (
                  <span className="ml-auto inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-green-500/20 text-green-300">
                    <CheckCircle size={12} /> Saved
                  </span>
                )}
              </div>
              <p className="text-sm text-white/60 mb-5">
                Save your bank or PayPal details once so admin can pay you quickly when you request a withdrawal.
              </p>

              {payoutMessage && (
                <div className="mb-4 p-3 bg-green-500/20 border border-green-500/50 rounded-lg text-sm text-white">
                  {payoutMessage}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-white/80 mb-1">Payout Method</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                    className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white text-sm focus:ring-2 focus:ring-white/50 focus:border-transparent"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="paypal">PayPal</option>
                    <option value="wise">Wise</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                {payoutMethod !== 'paypal' && (
                  <>
                    <div>
                      <label className="block text-xs font-medium text-white/80 mb-1">Bank Name</label>
                      <input
                        type="text"
                        value={payout.bankName}
                        onChange={(e) => setPayout({ ...payout, bankName: e.target.value })}
                        placeholder="e.g., Maybank, CIMB, Public Bank"
                        className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 text-sm focus:ring-2 focus:ring-white/50 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/80 mb-1">Account Number</label>
                      <input
                        type="text"
                        value={payout.accountNumber}
                        onChange={(e) => setPayout({ ...payout, accountNumber: e.target.value })}
                        placeholder="1234567890"
                        className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 text-sm font-mono focus:ring-2 focus:ring-white/50 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-white/80 mb-1">Account Holder Name</label>
                      <input
                        type="text"
                        value={payout.accountName}
                        onChange={(e) => setPayout({ ...payout, accountName: e.target.value })}
                        placeholder="Full name as per bank account"
                        className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 text-sm focus:ring-2 focus:ring-white/50 focus:border-transparent"
                      />
                    </div>
                  </>
                )}

                {payoutMethod === 'paypal' && (
                  <div>
                    <label className="block text-xs font-medium text-white/80 mb-1">PayPal Email</label>
                    <input
                      type="email"
                      value={payout.paypalEmail}
                      onChange={(e) => setPayout({ ...payout, paypalEmail: e.target.value })}
                      placeholder="your@paypal.com"
                      className="w-full px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 text-sm focus:ring-2 focus:ring-white/50 focus:border-transparent"
                    />
                  </div>
                )}
              </div>

              <button
                onClick={handleSavePayout}
                disabled={savingPayout}
                className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 bg-white text-slate-900 rounded-lg hover:bg-white/90 transition font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingPayout ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save size={16} />}
                {savingPayout ? 'Saving...' : 'Save Payout Details'}
              </button>
            </div>

            {withdrawalRequests.length > 0 && (
              <div className="bg-white/10 backdrop-blur-md rounded-xl p-6 border border-white/20 mb-8">
                <h2 className="text-xl font-bold text-white mb-6">Withdrawal History</h2>
                <div className="space-y-3">
                  {withdrawalRequests.map((request) => (
                    <div key={request.id} className="bg-white/5 border border-white/10 rounded-lg p-4">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="text-lg font-bold text-white">RM{request.amount.toFixed(2)}</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          request.status === 'completed' ? 'bg-green-500/20 text-green-300' :
                          request.status === 'approved' ? 'bg-blue-500/20 text-blue-300' :
                          request.status === 'rejected' ? 'bg-red-500/20 text-red-300' :
                          'bg-yellow-500/20 text-yellow-300'
                        }`}>
                          {request.status.charAt(0).toUpperCase() + request.status.slice(1)}
                        </span>
                      </div>
                      {payoutSummary(request.payout_details) && (
                        <div className="mb-2 p-2 bg-white/5 rounded text-sm">
                          <p className="text-white/60 text-xs mb-1">
                            {request.payout_method === 'paypal' ? 'PayPal' : 'Bank Details'}:
                          </p>
                          <p className="text-white font-medium">{payoutSummary(request.payout_details)}</p>
                        </div>
                      )}
                      <p className="text-sm text-white/60">
                        Requested: {new Date(request.created_at).toLocaleDateString()}
                      </p>
                      {request.reviewed_at && (
                        <p className="text-sm text-white/60">
                          Reviewed: {new Date(request.reviewed_at).toLocaleDateString()}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {showWithdrawModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 rounded-xl max-w-md w-full p-6 border border-white/20 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-xl font-bold text-white">Request Withdrawal</h3>
              <button
                onClick={() => { setShowWithdrawModal(false); setError(''); setWithdrawAmount(''); }}
                className="text-white/60 hover:text-white"
              >
                <X size={24} />
              </button>
            </div>

            <div className="mb-4 p-4 bg-yellow-500/20 border border-yellow-500/50 rounded-lg">
              <p className="text-sm text-white">
                Pending Payment: <span className="font-bold text-yellow-300">RM{earnings.pending.toFixed(2)}</span>
              </p>
              <p className="text-xs text-white/60 mt-1">Minimum withdrawal: RM{minimumPayout}</p>
            </div>

            {savedPayout ? (
              <div className="mb-4 p-4 bg-white/5 border border-white/10 rounded-lg text-sm">
                <p className="text-white/60 text-xs mb-1">Payment will be sent to:</p>
                <p className="text-white font-medium">
                  {savedPayout.method === 'paypal' ? 'PayPal' : 'Bank Transfer'} - {payoutSummary(savedPayout.details)}
                </p>
              </div>
            ) : (
              <div className="mb-4 p-4 bg-red-500/20 border border-red-500/50 rounded-lg text-sm text-white">
                Please save your payout details above before requesting a withdrawal.
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-white mb-2">
                  Amount (RM) <span className="text-red-400">*</span>
                </label>
                <input
                  type="number"
                  min={minimumPayout}
                  step="0.01"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder={minimumPayout.toFixed(2)}
                  className="w-full px-4 py-2 bg-white/10 border border-white/20 rounded-lg text-white placeholder-white/40 focus:ring-2 focus:ring-white/50 focus:border-transparent"
                />
              </div>

              <button
                onClick={handleWithdrawal}
                disabled={submitting || !savedPayout}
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
    </AffiliateLayout>
  );
}
