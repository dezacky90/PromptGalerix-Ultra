import { Heart, Lock, X, Crown, Zap, Copy, Check, ChevronRight } from 'lucide-react';
import { useState, memo, useRef, useEffect } from 'react';
import { recordRecentPrompt } from '../lib/searchBus';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Prompt, supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';

import { tr, trf } from '../lib/i18n';
import { canUseFavorites } from '../lib/planFeatures';
import { useCopyQuota } from '../hooks/useCopyQuota';
import { CopyLimitModal } from './CopyLimitModal';
interface PromptCardProps {
  prompt: Prompt;
  onCopy: (id: string) => void;
  isCopied?: boolean;
  onCopiedChange?: (copied: boolean) => void;
  isSaved?: boolean;
  onSaveToggle?: (id: string, isSaved: boolean) => void;
  hidden?: boolean;
}

export const PromptCard = memo(function PromptCard({ prompt, onCopy, isCopied = false, onCopiedChange, isSaved = false, onSaveToggle, hidden = false }: PromptCardProps) {
  const [showPrompt, setShowPrompt] = useState(false);
  const [isVisible, setIsVisible] = useState(false);
  const [isFadingOut, setIsFadingOut] = useState(false);
  const [showLockedModal, setShowLockedModal] = useState(false);
  const [showSaveLimitModal, setShowSaveLimitModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [localSavedState, setLocalSavedState] = useState(isSaved);
  const [imageLoaded, setImageLoaded] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const timeoutRef = useRef<number | null>(null);
  const fadeOutTimeoutRef = useRef<number | null>(null);
  const mouseDownPos = useRef<{ x: number; y: number } | null>(null);
  const { user, userTier } = useAuth();
  const navigate = useNavigate();
  const { canCopy, showLimitModal, setShowLimitModal, quotaInfo, isBlockedCached } = useCopyQuota();

  // If image is already in browser cache, mark as loaded immediately (no shimmer flash)
  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setImageLoaded(true);
    }
  }, []);

  // Update local state when prop changes
  useEffect(() => {
    setLocalSavedState(isSaved);
  }, [isSaved]);

  // Check if content is locked for current user
  // Locked for: guests (!user) OR free tier users (user with tier_slug === 'free')
  const isFreeTier = userTier && userTier.tier_slug === 'free';
  const isLocked = prompt.is_locked && (!user || isFreeTier);
  const canAccess = !prompt.is_locked || (user && !isFreeTier);

  // Clean up timeout on unmount
  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        window.clearTimeout(timeoutRef.current);
      }
      if (fadeOutTimeoutRef.current) {
        window.clearTimeout(fadeOutTimeoutRef.current);
      }
    };
  }, []);

  // Handle show/hide with fade animations
  useEffect(() => {
    // Clear any existing timeouts
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (fadeOutTimeoutRef.current !== null) {
      window.clearTimeout(fadeOutTimeoutRef.current);
      fadeOutTimeoutRef.current = null;
    }

    if (isCopied) {
      // Show immediately
      setIsFadingOut(false);
      setIsVisible(true);

      // Start fade out after 1.7 seconds (before 2s timer)
      timeoutRef.current = window.setTimeout(() => {
        setIsFadingOut(true);

        // Actually hide after fade out animation completes (300ms)
        fadeOutTimeoutRef.current = window.setTimeout(() => {
          setIsVisible(false);
          onCopiedChange?.(false);
        }, 300);
      }, 1700);
    } else {
      // Reset states
      setIsVisible(false);
      setIsFadingOut(false);
    }
  }, [isCopied, onCopiedChange]);

  const handleCopy = async (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    // Show modal if content is locked
    if (isLocked) {
      setShowLockedModal(true);
      return;
    }

    // Copy instantly — never wait on the database. Quota was pre-checked in the
    // background when the card mounted; only a known-exhausted quota blocks here.
    if (user && isBlockedCached()) {
      await canCopy(); // refreshes quota and shows the limit modal
      return;
    }

    recordRecentPrompt(prompt.id);

    // Copy to clipboard
    navigator.clipboard.writeText(prompt.content).catch((error) => {
      console.error('Failed to copy to clipboard:', error);
    });

    // Update copy count and trigger parent state change
    onCopy(prompt.id);

    // Re-check quota in the background so a just-exhausted limit is caught
    if (user) void canCopy();
  };

  const handleImageClick = (e: React.MouseEvent) => {
    e.preventDefault();
    if (isLocked) {
      setShowLockedModal(true);
      return;
    }
    handleCopy();
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;
    mouseDownPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleCardClick = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button')) return;

    if (!mouseDownPos.current) return;

    const deltaX = Math.abs(e.clientX - mouseDownPos.current.x);
    const deltaY = Math.abs(e.clientY - mouseDownPos.current.y);

    const threshold = 5;
    if (deltaX > threshold || deltaY > threshold) {
      mouseDownPos.current = null;
      return;
    }

    mouseDownPos.current = null;
    e.preventDefault();
    e.stopPropagation();

    if (isLocked) {
      setShowLockedModal(true);
    } else {
      handleCopy(e);
    }
  };

  const handleSaveToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (!user) {
      navigate('/login');
      return;
    }

    if (isSaving) return;

    setIsSaving(true);

    try {
      if (localSavedState) {
        setLocalSavedState(false);

        const { error } = await supabase
          .from('user_saved_prompts')
          .delete()
          .eq('user_id', user.id)
          .eq('prompt_id', prompt.id);

        if (error) {
          console.error('Error unsaving:', error);
          setLocalSavedState(true);
          throw error;
        }

        onSaveToggle?.(prompt.id, false);
      } else {
        // Favourites is a Premium feature
        if (!canUseFavorites(userTier?.tier_slug)) {
          setShowSaveLimitModal(true);
          setIsSaving(false);
          return;
        }

        setLocalSavedState(true);

        const { error } = await supabase
          .from('user_saved_prompts')
          .insert({
            user_id: user.id,
            prompt_id: prompt.id
          });

        if (error) {
          console.error('Error saving:', error);
          setLocalSavedState(false);
          throw error;
        }

        onSaveToggle?.(prompt.id, true);
      }
    } catch (error) {
      console.error('Error toggling save:', error);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {/* Copy Limit Modal */}
      <CopyLimitModal
        open={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        used={quotaInfo?.used ?? 0}
        limit={quotaInfo?.limit ?? null}
        tierSlug={quotaInfo?.tier_slug ?? 'free'}
      />

      {/* Save Limit Modal */}
      {showSaveLimitModal && createPortal(
        <div className="fixed inset-0 z-[9999] flex items-end sm:items-center justify-center sm:p-4" onClick={() => setShowSaveLimitModal(false)}>
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
          <div className="relative w-full sm:max-w-sm bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6" onClick={(e) => e.stopPropagation()}>
            <button onClick={() => setShowSaveLimitModal(false)} aria-label={tr('Tutup')} className="absolute top-4 right-4 w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100"><X size={16} /></button>
            <span className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-500 flex items-center justify-center mb-4"><Heart size={22} fill="currentColor" /></span>
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full mb-2"><Crown size={11} /> Premium</span>
            <h3 className="text-lg font-semibold text-gray-900">{tr('Kegemaran untuk ahli Premium')}</h3>
            <p className="mt-1.5 text-sm text-gray-500 leading-relaxed">{tr('Simpan prompt kegemaran dan susun ikut board dengan pakej Premium. Dapat juga copy prompt tanpa had dan akses penuh kelas Mastery.')}</p>
            <div className="mt-5 flex flex-col gap-2">
              <button onClick={() => { setShowSaveLimitModal(false); navigate('/membership?checkout=premium'); }} className="h-11 rounded-xl bg-gray-900 text-white text-sm font-semibold hover:bg-gray-800">{trf('Upgrade ke {plan}', { plan: 'Premium' })}</button>
              <button onClick={() => { setShowSaveLimitModal(false); navigate('/membership'); }} className="h-11 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100">{tr('Lihat semua pakej')}</button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Locked Content Modal */}
      {showLockedModal && createPortal(
        <div
          className="fixed inset-0 bg-black/70 backdrop-blur-md z-[9999] flex items-center justify-center p-4"
          onClick={() => setShowLockedModal(false)}
        >
          <div
            className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden transform transition animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              onClick={() => setShowLockedModal(false)}
              className="absolute top-3 right-3 z-10 w-8 h-8 rounded-full bg-white/90 shadow-lg flex items-center justify-center hover:bg-white transition-colors"
            >
              <X size={16} className="text-gray-600" />
            </button>

            {/* Poster image area */}
            <div className="relative">
              <div className="w-full aspect-[4/3] bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 opacity-20" style={{ backgroundImage: 'radial-gradient(circle at 30% 50%, #3b82f6 0%, transparent 50%), radial-gradient(circle at 70% 30%, #06b6d4 0%, transparent 40%)' }} />
                <div className="relative text-center px-6">
                  <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-xl shadow-amber-500/30">
                    <Crown size={32} className="text-white" strokeWidth={2} />
                  </div>
                  <h2 className="text-white text-2xl font-black tracking-tight leading-tight">
                    Premium<br/>Prompt
                  </h2>
                  <p className="text-blue-200/70 text-xs mt-2 font-medium">{tr('by Prompt Galerix')}</p>
                </div>
              </div>

              {/* Badge */}
              <div className="absolute top-3 left-1/2 -translate-x-1/2">
                <div className="flex items-center gap-1.5 bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-1 rounded-full shadow-lg shadow-amber-500/30">
                  <Zap size={10} className="text-white" strokeWidth={3} />
                  <span className="text-[10px] font-black text-white uppercase tracking-wider">Premium</span>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 text-center">
              <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-2">{tr('Exclusive Content')}</p>
              <h3 className="text-xl font-black text-gray-900 mb-1.5">
                {user && isFreeTier ? (
                  <>{tr('Unlock')} <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-cyan-600">{tr('Premium Access')}</span></>
                ) : (
                  <>{tr('Get')} <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-cyan-600">{tr('Free Access')}</span></>
                )}
              </h3>
              <p className="text-sm text-gray-500 leading-relaxed mb-5">
                {user && isFreeTier
                  ? tr('Naik taraf ke Premium untuk akses semua prompt eksklusif tanpa had.')
                  : tr('Daftar akaun percuma untuk mula gunakan prompt AI kami hari ini.')
                }
              </p>

              {user && isFreeTier ? (
                <button
                  onClick={() => {
                    setShowLockedModal(false);
                    navigate('/membership');
                  }}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-gray-900 to-gray-800 text-white font-bold rounded-2xl shadow-xl hover:shadow-2xl transition hover:scale-[1.02] active:scale-[0.98]"
                >
                  {tr('Upgrade Sekarang')}
                  <ChevronRight size={16} strokeWidth={2.5} />
                </button>
              ) : (
                <button
                  onClick={() => {
                    setShowLockedModal(false);
                    navigate('/register');
                  }}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-gray-900 to-gray-800 text-white font-bold rounded-2xl shadow-xl hover:shadow-2xl transition hover:scale-[1.02] active:scale-[0.98]"
                >
                  {tr('Daftar Percuma')}
                  <ChevronRight size={16} strokeWidth={2.5} />
                </button>
              )}

              <p className="text-[11px] text-gray-400 mt-3 flex items-center justify-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-green-400"></span>
                {user && isFreeTier
                  ? tr('Akses tanpa had semua prompt premium')
                  : tr('Percuma — tiada kad kredit diperlukan')
                }
              </p>
            </div>
          </div>
        </div>,
        document.body
      )}

      <div
        className="bg-white rounded-2xl shadow-sm hover:shadow-xl transition-shadow duration-200 flex flex-col group overflow-hidden relative cursor-pointer select-none"
        onMouseDown={handleMouseDown}
        onClick={handleCardClick}
        style={hidden ? { display: 'none' } : {
          touchAction: 'pan-y pan-x',
          WebkitTapHighlightColor: 'transparent',
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          overscrollBehavior: 'auto'
        }}
      >
      {/* Copied overlay */}
      {isVisible && (
        <div
          className={`absolute inset-0 z-50 flex flex-col items-center justify-center gap-2.5 bg-black/55 transition-opacity duration-200 ${
            isFadingOut ? 'opacity-0' : 'opacity-100'
          }`}
        >
          <div
            className={`relative w-14 h-14 rounded-full bg-white flex items-center justify-center shadow-lg transition-transform duration-300 ${
              isFadingOut ? 'scale-75' : 'scale-100'
            }`}
            style={{ animation: isFadingOut ? 'none' : 'scaleIn 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)' }}
          >
            <Check size={26} className="text-gray-900" strokeWidth={3} />
            <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 ring-2 ring-white flex items-center justify-center">
              <Copy size={12} className="text-white" strokeWidth={2.5} />
            </span>
          </div>
          <p
            className={`text-white text-sm font-semibold tracking-tight transition duration-300 ${
              isFadingOut ? 'opacity-0 translate-y-2' : 'opacity-100 translate-y-0'
            }`}
          >
            {tr('Prompt disalin')}
          </p>
        </div>
      )}

      {prompt.image_url && (
        <div className={`relative w-full overflow-hidden bg-gray-100 ${!imageLoaded ? 'aspect-[4/5] img-skeleton' : ''}`}>
          <img
            ref={imgRef}
            src={prompt.image_url}
            alt={prompt.title}
            className={`w-full object-cover pointer-events-none transition-[opacity,transform] duration-300 ease-out group-hover:scale-[1.02] ${
              imageLoaded
                ? 'relative h-auto opacity-100 scale-100'
                : 'absolute inset-0 h-full opacity-0 scale-[1.02]'
            }`}
            loading="lazy"
            decoding="async"
            draggable={false}
            onLoad={() => setImageLoaded(true)}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
              setImageLoaded(true);
            }}
          />

          {isLocked && (
            <>
              {/* Frosted glass overlay with gradient */}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/40 to-black/20 group-hover:from-black/80 group-hover:via-black/50 transition duration-300" />

              {/* Lock icon with glow */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 p-4">
                <div className="relative">
                  <div className="absolute inset-0 bg-cyan-400/20 rounded-full blur-xl group-hover:bg-cyan-400/30 transition" />
                  <div className="relative w-14 h-14 bg-gradient-to-br from-slate-800 to-slate-900 rounded-full flex items-center justify-center border border-cyan-500/30 shadow-lg shadow-cyan-500/10 group-hover:scale-110 transition-transform duration-300">
                    <Lock className="text-cyan-400" size={22} strokeWidth={2} />
                  </div>
                </div>
                <div className="bg-black/60 rounded-lg px-3 py-1.5 border border-white/10 opacity-0 group-hover:opacity-100 transition duration-300 group-hover:translate-y-0 translate-y-1">
                  <p className="text-[10px] font-bold text-white text-center tracking-wide">Premium</p>
                  <p className="text-[9px] text-slate-400 text-center">
                    {user && isFreeTier ? tr('Upgrade untuk buka') : tr('Log masuk untuk buka')}
                  </p>
                </div>
              </div>
            </>
          )}

          {/* Save button: small, hidden until hover (always faintly visible on touch screens) */}
          {!isLocked && (
            <button
              onClick={handleSaveToggle}
              disabled={isSaving}
              aria-label={localSavedState ? tr('Buang dari kegemaran') : tr('Simpan ke kegemaran')}
              className={`absolute top-2 right-2 z-10 w-7 h-7 rounded-full flex items-center justify-center transition duration-200 active:scale-90
                bg-black/25 hover:bg-black/45 text-white
                opacity-90 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100`}
            >
              <Heart
                size={13}
                strokeWidth={2.25}
                className={`transition duration-200 ${localSavedState ? 'fill-rose-500 text-rose-500 scale-110' : ''}`}
              />
            </button>
          )}

          <div className={`absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent transition-opacity duration-300 ${
            isLocked ? 'opacity-0' : 'opacity-0 group-hover:opacity-100'
          } pointer-events-none`}>

            <div className="absolute bottom-0 left-0 right-0 p-4 text-white text-center">
              <h3 className="text-lg font-bold mb-1 line-clamp-2 drop-shadow-lg">
                {prompt.title}
              </h3>
              {prompt.subtitle && (
                <p className="text-[11px] text-white/70 mb-2 line-clamp-2 drop-shadow">
                  {prompt.subtitle}
                </p>
              )}

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] px-2 py-1 bg-white/20 rounded-full font-medium">
                  {prompt.category}
                </span>
                {prompt.ai_model && (
                  <span className="text-[10px] px-2 py-0.5 bg-white/15 border border-white/20 rounded-full font-medium">
                    {prompt.ai_model}
                  </span>
                )}
                <span className="flex items-center gap-1 text-[10px] text-white/70">
                  <Copy size={10} />
                  {trf('{n} salinan', { n: prompt.copy_count || 0 })}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {!prompt.image_url && (
        <div className="relative p-4 flex flex-col gap-3 min-h-[180px]">
          {/* Top: category + save */}
          <div className="flex items-center justify-between gap-2 min-h-[28px]">
            <div className="flex items-center gap-1.5 min-w-0">
              {prompt.category && !['all', 'general', 'semua'].includes(prompt.category.toLowerCase()) && (
                <span className="text-[11px] font-medium px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full truncate">{prompt.category}</span>
              )}
              {prompt.ai_model && (
                <span className="text-[11px] font-medium px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full truncate">{prompt.ai_model}</span>
              )}
            </div>
            {!isLocked && (
              <button
                onClick={handleSaveToggle}
                disabled={isSaving}
                aria-label={localSavedState ? tr('Buang dari kegemaran') : tr('Simpan ke kegemaran')}
                className={`z-10 shrink-0 w-7 h-7 rounded-full flex items-center justify-center transition active:scale-90 ${
                  localSavedState ? 'text-rose-500' : 'text-gray-400 hover:text-gray-900 hover:bg-gray-100'
                }`}
              >
                <Heart size={15} strokeWidth={2} className={localSavedState ? 'fill-rose-500' : ''} />
              </button>
            )}
          </div>

          {/* Title + description */}
          <div>
            <h3 className="text-[15px] font-semibold text-gray-900 leading-snug line-clamp-2">{prompt.title}</h3>
            {prompt.subtitle && <p className="mt-1 text-xs text-gray-500 line-clamp-2">{prompt.subtitle}</p>}
          </div>

          {/* Prompt preview */}
          {prompt.content && !isLocked && (
            <div className="relative rounded-xl bg-gray-50 border border-gray-100 px-3 py-2.5">
              <p className="text-[12px] leading-relaxed text-gray-600 line-clamp-4 break-words">{prompt.content}</p>
            </div>
          )}

          {/* Footer: tags + copies */}
          <div className="mt-auto flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1 min-w-0 overflow-hidden">
              {prompt.tags[0] && <span className="text-[11px] text-gray-500 truncate">#{prompt.tags[0]}</span>}
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 text-[11px] text-gray-400 tabular-nums">
              <Copy size={11} />
              {trf('{n} salinan', { n: prompt.copy_count || 0 })}
            </span>
          </div>

          {isLocked && (
            <div className="absolute inset-0 rounded-2xl bg-white/90 flex flex-col items-center justify-center gap-2 p-4 text-center">
              <span className="w-11 h-11 rounded-full bg-gray-900 text-white flex items-center justify-center shadow-lg"><Lock size={18} /></span>
              <p className="text-[11px] font-semibold text-gray-900">Premium</p>
              <p className="text-[11px] text-gray-500">{user && isFreeTier ? tr('Upgrade untuk buka') : tr('Log masuk untuk buka')}</p>
            </div>
          )}
        </div>
      )}
      </div>
    </>
  );
});
