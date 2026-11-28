import { Lock, Unlock, AlertTriangle } from 'lucide-react';

interface ButtonLockConfirmModalProps {
  isOpen: boolean;
  buttonName: string;
  currentlyLocked: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  loading?: boolean;
}

export function ButtonLockConfirmModal({
  isOpen,
  buttonName,
  currentlyLocked,
  onConfirm,
  onCancel,
  loading = false,
}: ButtonLockConfirmModalProps) {
  if (!isOpen) return null;

  const action = currentlyLocked ? 'unlock' : 'lock';
  const actionText = currentlyLocked ? 'Unlock' : 'Lock';
  const actionColor = currentlyLocked ? 'green' : 'red';

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 pb-28 overflow-y-auto">
      <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 rounded-3xl max-w-md w-full my-auto shadow-2xl border border-white/10 overflow-hidden animate-scale-in">
        <div className={`absolute top-0 left-0 right-0 h-1 bg-gradient-to-r ${
          currentlyLocked
            ? 'from-green-500 via-emerald-400 to-green-500'
            : 'from-red-500 via-orange-400 to-red-500'
        }`}></div>

        <div className="p-8">
          <div className="flex items-center gap-4 mb-6">
            <div className={`p-3 rounded-xl ${
              currentlyLocked
                ? 'bg-green-600/20'
                : 'bg-red-600/20'
            }`}>
              {currentlyLocked ? (
                <Unlock className="text-green-400" size={28} />
              ) : (
                <Lock className="text-red-400" size={28} />
              )}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-white">
                {actionText} Button?
              </h2>
              <p className="text-sm text-gray-400 mt-1">
                {buttonName}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 mb-6 p-4 bg-amber-600/10 border border-amber-500/20 rounded-xl">
            <AlertTriangle className="text-amber-400 flex-shrink-0 mt-0.5" size={20} />
            <div className="text-sm text-gray-300">
              {currentlyLocked ? (
                <>
                  <p className="font-semibold text-white mb-1">Unlocking this button will:</p>
                  <ul className="list-disc list-inside space-y-1 ml-2">
                    <li>Make the button visible and clickable for all users</li>
                    <li>Allow users to access this feature immediately</li>
                  </ul>
                </>
              ) : (
                <>
                  <p className="font-semibold text-white mb-1">Locking this button will:</p>
                  <ul className="list-disc list-inside space-y-1 ml-2">
                    <li>Disable the button for all users</li>
                    <li>Prevent access to this feature site-wide</li>
                    <li>Show a disabled state on the main page</li>
                  </ul>
                </>
              )}
            </div>
          </div>

          <p className="text-gray-300 mb-6">
            Are you sure you want to {action} the <span className="font-semibold text-white">"{buttonName}"</span> button?
          </p>

          <div className="flex gap-3">
            <button
              onClick={onCancel}
              disabled={loading}
              className="flex-1 px-6 py-3 border-2 border-gray-600 rounded-xl font-semibold text-gray-300 hover:bg-gray-700/50 transition disabled:opacity-50 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]"
            >
              Cancel
            </button>
            <button
              onClick={onConfirm}
              disabled={loading}
              className={`flex-1 px-6 py-3 rounded-xl font-semibold text-white transition disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] ${
                currentlyLocked
                  ? 'bg-gradient-to-r from-green-600 to-emerald-600 hover:shadow-lg shadow-green-500/30 hover:shadow-green-500/50'
                  : 'bg-gradient-to-r from-red-600 to-orange-600 hover:shadow-lg shadow-red-500/30 hover:shadow-red-500/50'
              }`}
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-5 w-5 border-2 border-white border-t-transparent" />
                  Processing...
                </>
              ) : (
                <>
                  {currentlyLocked ? <Unlock size={20} /> : <Lock size={20} />}
                  Yes, {actionText}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
