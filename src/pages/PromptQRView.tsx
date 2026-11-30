import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { X, Copy, Facebook, Instagram, MessageCircle, Send } from 'lucide-react';
import { supabase, Prompt } from '../lib/supabase';
import { useCopyQuota } from '../hooks/useCopyQuota';
import { CopyLimitModal } from '../components/CopyLimitModal';

export function PromptQRView() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const { canCopy, showLimitModal, setShowLimitModal, quotaInfo } = useCopyQuota();

  useEffect(() => {
    if (id) {
      fetchPrompt(id);
      incrementViewCount(id);
    }
  }, [id]);

  async function fetchPrompt(promptId: string) {
    try {
      const { data, error } = await supabase
        .from('prompts')
        .select('*')
        .eq('id', promptId)
        .maybeSingle();

      if (error) {
        console.error('Error fetching prompt:', error);
        setNotFound(true);
        setLoading(false);
        return;
      }

      if (!data) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      setPrompt(data);
      setLoading(false);
    } catch (err) {
      console.error('Error:', err);
      setNotFound(true);
      setLoading(false);
    }
  }

  async function incrementViewCount(promptId: string) {
    try {
      await supabase.rpc('increment_prompt_views', { prompt_id: promptId });
    } catch (err) {
      console.error('Failed to increment view count:', err);
    }
  }

  const handleCopyPrompt = async () => {
    if (!prompt) return;

    const allowed = await canCopy();
    if (!allowed) return;

    try {
      await navigator.clipboard.writeText(prompt.content);
      setCopied(true);

      await supabase.rpc('increment_copy_count', { prompt_id: prompt.id });

      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy prompt:', err);
    }
  };

  const handleCopyLink = async () => {
    try {
      const shareUrl = `${window.location.origin}/p/${id}`;
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  const shareToSocial = (platform: string) => {
    const shareUrl = `${window.location.origin}/p/${id}`;
    const shareText = prompt ? `Check out this prompt: ${prompt.title}` : 'Check out this prompt';
    let url = '';

    switch (platform) {
      case 'facebook':
        url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
        break;
      case 'instagram':
        alert('Instagram sharing is available through the mobile app. Link has been copied to clipboard!');
        navigator.clipboard.writeText(shareUrl);
        return;
      case 'whatsapp':
        url = `https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`;
        break;
      case 'telegram':
        url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
        break;
    }

    if (url) {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleClose = () => {
    navigate('/');
  };

  if (loading) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-blue-500 border-t-transparent"></div>
      </div>
    );
  }

  if (notFound || !prompt) {
    return (
      <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full p-8 text-center animate-fadeIn">
          <div className="text-6xl mb-4">😕</div>
          <h1 className="text-2xl font-bold text-gray-800 mb-2">Prompt Not Found</h1>
          <p className="text-gray-600 mb-6">The prompt you're looking for doesn't exist or has been removed.</p>
          <button
            onClick={handleClose}
            className="px-6 py-3 bg-blue-600 text-white rounded-full hover:bg-blue-700 transition-colors font-medium"
          >
            Go to Home
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
    <CopyLimitModal
      open={showLimitModal}
      onClose={() => setShowLimitModal(false)}
      used={quotaInfo?.used ?? 0}
      limit={quotaInfo?.limit ?? null}
      tierSlug={quotaInfo?.tier_slug ?? 'free'}
    />
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fadeIn"
      onClick={handleClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden animate-slideUp"
        onClick={(e) => e.stopPropagation()}
      >
        {prompt.image_url && (
          <div className="relative w-full aspect-[16/9] bg-gray-100">
            <img
              src={prompt.image_url}
              alt={prompt.title}
              className="w-full h-full object-cover"
            />
            <button
              onClick={handleClose}
              className="absolute top-4 right-4 w-10 h-10 bg-white/95 backdrop-blur-sm hover:bg-white rounded-full flex items-center justify-center transition shadow-lg hover:scale-110"
            >
              <X size={20} className="text-gray-700" />
            </button>
          </div>
        )}

        <div className="p-6">
          {!prompt.image_url && (
            <div className="flex items-center justify-end mb-4">
              <button
                onClick={handleClose}
                className="w-10 h-10 hover:bg-gray-100 rounded-full flex items-center justify-center transition-colors"
              >
                <X size={20} className="text-gray-500" />
              </button>
            </div>
          )}

          <h2 className="text-xl font-bold text-gray-900 mb-1">
            {prompt.title}
          </h2>

          <p className="text-sm text-gray-500 mb-6">
            {prompt.view_count || 0} people viewed this with {prompt.category}
          </p>

          <button
            onClick={handleCopyPrompt}
            className={`w-full py-4 rounded-2xl font-semibold transition flex items-center justify-center gap-2 mb-6 shadow-md hover:shadow-lg transform active:scale-95 ${
              copied
                ? 'bg-green-600 text-white'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            <Copy size={20} />
            {copied ? 'Copied to Clipboard!' : 'Copy Prompt'}
          </button>

          <div className="flex items-center justify-center gap-3 mb-6">
            <button
              onClick={() => shareToSocial('facebook')}
              className="w-12 h-12 bg-gray-900 hover:bg-gray-800 rounded-full flex items-center justify-center transition hover:scale-110 active:scale-95"
              title="Share on Facebook"
            >
              <Facebook size={20} className="text-white" />
            </button>

            <button
              onClick={() => shareToSocial('instagram')}
              className="w-12 h-12 bg-gray-900 hover:bg-gray-800 rounded-full flex items-center justify-center transition hover:scale-110 active:scale-95"
              title="Share on Instagram"
            >
              <Instagram size={20} className="text-white" />
            </button>

            <button
              onClick={() => shareToSocial('whatsapp')}
              className="w-12 h-12 bg-gray-900 hover:bg-gray-800 rounded-full flex items-center justify-center transition hover:scale-110 active:scale-95"
              title="Share on WhatsApp"
            >
              <MessageCircle size={20} className="text-white" />
            </button>

            <button
              onClick={() => shareToSocial('telegram')}
              className="w-12 h-12 bg-gray-900 hover:bg-gray-800 rounded-full flex items-center justify-center transition hover:scale-110 active:scale-95"
              title="Share on Telegram"
            >
              <Send size={20} className="text-white" />
            </button>
          </div>

          <div className="flex items-center gap-2 bg-gray-50 rounded-2xl p-3 border border-gray-200">
            <div className="flex-1 text-xs text-gray-600 truncate font-mono">
              {window.location.href}
            </div>
            <button
              onClick={handleCopyLink}
              className={`px-4 py-2 rounded-xl font-medium transition flex items-center gap-1.5 shadow-sm active:scale-95 ${
                linkCopied
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-900 text-white hover:bg-gray-800'
              }`}
            >
              <Copy size={14} />
              <span className="text-xs font-semibold">{linkCopied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
