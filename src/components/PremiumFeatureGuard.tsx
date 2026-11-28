import { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Crown, Zap, Clock } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { PremiumFeature, checkPremiumFeatureAccess, getLockedFeatureMessage, PREMIUM_FEATURES } from '../utils/premiumFeatures';

interface PremiumFeatureGuardProps {
  feature: PremiumFeature;
  children: ReactNode;
  fallback?: ReactNode;
  showUpgradePrompt?: boolean;
}

export function PremiumFeatureGuard({
  feature,
  children,
  fallback,
  showUpgradePrompt = true,
}: PremiumFeatureGuardProps) {
  const { userTier } = useAuth();
  const navigate = useNavigate();

  const featureConfig = PREMIUM_FEATURES[feature];
  const hasAccess = checkPremiumFeatureAccess(feature, userTier?.tier_slug);

  if (hasAccess && !featureConfig.comingSoon) {
    return <>{children}</>;
  }

  if (fallback) {
    return <>{fallback}</>;
  }

  if (!showUpgradePrompt) {
    return null;
  }

  if (featureConfig.comingSoon) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
        <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 rounded-3xl max-w-md w-full shadow-2xl border border-white/10 overflow-hidden animate-in zoom-in-95 duration-300">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500"></div>

          <div className="p-8 text-center">
            <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-amber-600 to-yellow-600 rounded-2xl mb-6 shadow-lg shadow-amber-500/30">
              <Clock className="text-white" size={40} strokeWidth={2} />
            </div>

            <h3 className="text-2xl font-bold text-white mb-3">
              Coming Soon
            </h3>

            <p className="text-gray-300 mb-8 leading-relaxed">
              {featureConfig.name} is currently under development. We're working hard to bring you this exciting feature!
            </p>

            <button
              onClick={() => navigate(-1)}
              className="w-full px-6 py-3 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 hover:from-amber-600 hover:via-yellow-600 hover:to-amber-700 text-white font-bold rounded-xl shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              Go Back
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-in fade-in duration-200">
      <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 rounded-3xl max-w-md w-full shadow-2xl border border-white/10 overflow-hidden animate-in zoom-in-95 duration-300">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-500 via-cyan-400 to-blue-500"></div>

        <div className="p-8 text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-blue-600 to-cyan-600 rounded-2xl mb-6 shadow-lg shadow-blue-500/30">
            <Lock className="text-white" size={40} strokeWidth={2} />
          </div>

          <h3 className="text-2xl font-bold text-white mb-3">
            Premium Feature Locked
          </h3>

          <p className="text-gray-300 mb-8 leading-relaxed">
            {getLockedFeatureMessage(feature)}
          </p>

          <div className="space-y-4 mb-8">
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-lg bg-blue-600/20 flex items-center justify-center flex-shrink-0">
                <Zap className="text-blue-400" size={20} strokeWidth={2.5} />
              </div>
              <span className="text-gray-200 font-medium">Unlimited saves & uploads</span>
            </div>
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-lg bg-cyan-600/20 flex items-center justify-center flex-shrink-0">
                <Lock className="text-cyan-400" size={20} strokeWidth={2.5} />
              </div>
              <span className="text-gray-200 font-medium">Access to all premium content</span>
            </div>
            <div className="flex items-center gap-3 text-left">
              <div className="w-10 h-10 rounded-lg bg-amber-600/20 flex items-center justify-center flex-shrink-0">
                <Crown className="text-amber-400" size={20} strokeWidth={2.5} />
              </div>
              <span className="text-gray-200 font-medium">Exclusive features & early access</span>
            </div>
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => {}}
              className="flex-1 px-6 py-3 border-2 border-gray-600 text-gray-300 rounded-xl hover:bg-gray-700/50 transition font-semibold hover:scale-[1.02] active:scale-[0.98]"
            >
              Maybe Later
            </button>
            <button
              onClick={() => navigate('/membership')}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 hover:from-amber-600 hover:via-yellow-600 hover:to-amber-700 text-white font-bold rounded-xl shadow-lg shadow-amber-500/30 hover:shadow-amber-500/50 transition hover:scale-[1.02] active:scale-[0.98]"
            >
              <Crown size={20} strokeWidth={2.5} />
              Upgrade Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
