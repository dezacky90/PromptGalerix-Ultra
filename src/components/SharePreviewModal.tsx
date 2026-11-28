import { X, Copy, Share2, Facebook, Instagram, Send, MessageCircle, QrCode, Download } from 'lucide-react';
import { useState, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Prompt } from '../lib/supabase';

import { tr, trf } from '../lib/i18n';
interface SharePreviewModalProps {
  prompt: Prompt;
  isOpen: boolean;
  onClose: () => void;
}

export function SharePreviewModal({ prompt, isOpen, onClose }: SharePreviewModalProps) {
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [showQR, setShowQR] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  if (!isOpen) return null;

  const qrUrl = `${window.location.origin}/p/${prompt.id}`;
  const shareUrl = `${window.location.origin}/prompt/${prompt.id}`;
  const shareText = `${tr('Check out this prompt')}: ${prompt.title}`;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy prompt:', err);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  const shareToSocial = (platform: string) => {
    let url = '';

    switch (platform) {
      case 'facebook':
        url = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;
        break;
      case 'instagram':
        alert(tr('Instagram sharing is available through the mobile app. Link has been copied to clipboard!'));
        navigator.clipboard.writeText(shareUrl);
        return;
      case 'telegram':
        url = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`;
        break;
      case 'whatsapp':
        url = `https://wa.me/?text=${encodeURIComponent(shareText + ' ' + shareUrl)}`;
        break;
    }

    if (url) {
      window.open(url, '_blank', 'width=600,height=400');
    }
  };

  const handleDownloadQR = () => {
    const svg = qrRef.current?.querySelector('svg');
    if (!svg) return;

    const svgData = new XMLSerializer().serializeToString(svg);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();

    canvas.width = 512;
    canvas.height = 512;

    img.onload = () => {
      ctx?.drawImage(img, 0, 0);
      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = `qr-code-${prompt.title.replace(/\s+/g, '-').toLowerCase()}.png`;
          link.click();
          URL.revokeObjectURL(url);
        }
      });
    };

    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
  };

  const socials = [
    { key: 'whatsapp' as const, label: 'WhatsApp', icon: MessageCircle },
    { key: 'facebook' as const, label: 'Facebook', icon: Facebook },
    { key: 'instagram' as const, label: 'Instagram', icon: Instagram },
    { key: 'telegram' as const, label: 'Telegram', icon: Send },
  ];

  return (
    <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center sm:p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[92vh] overflow-y-auto bg-white sm:rounded-3xl rounded-t-3xl shadow-2xl animate-scale-in">
        {prompt.image_url ? (
          <div className="relative overflow-hidden" style={{ backgroundColor: '#111113' }}>
            {/* blurred fill so the full image never gets cropped */}
            <img src={prompt.image_url} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl" />
            <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.35)' }} />
            <img
              src={prompt.image_url}
              alt={prompt.title}
              className="relative block mx-auto w-auto max-w-full h-auto max-h-[46vh] object-contain"
            />
            <button
              onClick={onClose}
              className="absolute top-3 right-3 w-9 h-9 rounded-full bg-black/50 backdrop-blur text-white hover:bg-black/70 flex items-center justify-center transition-colors"
              aria-label={tr('Tutup')}
            >
              <X size={17} />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between px-5 pt-5">
            <Share2 size={18} className="text-gray-700" />
            <button onClick={onClose} className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center" aria-label={tr('Tutup')}>
              <X size={17} className="text-gray-500" />
            </button>
          </div>
        )}

        <div className="p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[17px] font-semibold text-gray-900 tracking-tight truncate">{prompt.title}</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                {prompt.category} · {trf('{n} salinan', { n: (prompt.copy_count || 0).toLocaleString('en-US') })}
              </p>
            </div>
          </div>

          <button
            onClick={handleCopyPrompt}
            className={`mt-4 w-full h-11 rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2 ${
              copied ? 'bg-emerald-600 text-white' : 'bg-gray-900 text-white hover:bg-gray-800'
            }`}
          >
            <Copy size={16} /> {copied ? tr('Prompt disalin') : tr('Salin prompt')}
          </button>

          <p className="text-[11px] font-medium text-gray-400 mt-5 mb-2">{tr('Kongsi ke')}</p>
          <div className="grid grid-cols-4 gap-2">
            {socials.map((sc) => {
              const Icon = sc.icon;
              return (
                <button
                  key={sc.key}
                  onClick={() => shareToSocial(sc.key)}
                  className="flex flex-col items-center gap-1.5 py-2.5 rounded-xl hover:bg-gray-50 transition-colors"
                  title={sc.label}
                >
                  <span className="w-10 h-10 rounded-full bg-gray-100 text-gray-700 flex items-center justify-center">
                    <Icon size={18} />
                  </span>
                  <span className="text-[11px] text-gray-600">{sc.label}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex items-center gap-2">
            <div className="flex-1 min-w-0 h-10 flex items-center px-3 rounded-xl bg-gray-50 border border-gray-100 text-xs text-gray-500 truncate">
              {shareUrl}
            </div>
            <button
              onClick={handleCopyLink}
              className="h-10 px-3 rounded-xl border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50 flex items-center gap-1.5 shrink-0"
            >
              <Copy size={14} /> {linkCopied ? tr('Disalin') : tr('Salin pautan')}
            </button>
            <button
              onClick={() => setShowQR(!showQR)}
              className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                showQR ? 'border-gray-900 text-gray-900' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
              title={showQR ? tr('Sembunyi kod QR') : tr('Tunjuk kod QR')}
              aria-label={tr('Kod QR')}
            >
              <QrCode size={16} />
            </button>
          </div>

          {showQR && (
            <div className="mt-3 rounded-2xl border border-gray-100 p-4 flex items-center gap-4">
              <div ref={qrRef} className="shrink-0 rounded-lg overflow-hidden">
                <QRCodeSVG value={qrUrl} size={112} level="H" includeMargin={true} bgColor="#ffffff" fgColor="#000000" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-gray-900">{tr('Imbas untuk buka')}</p>
                <p className="text-xs text-gray-500 mt-0.5">{tr('Buka prompt ini terus di telefon.')}</p>
                <button
                  onClick={handleDownloadQR}
                  className="mt-2.5 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-gray-100 text-xs font-medium text-gray-700 hover:bg-gray-200"
                >
                  <Download size={13} /> {tr('Muat turun QR')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
