import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  RotateCcw,
  Copy,
  Check,
  ChevronDown,
  Sparkles,
  Bot,
  User,
  Zap,
  MessageSquare,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  model?: string;
  timestamp: Date;
  error?: boolean;
}

interface AiModel {
  id: string;
  name: string;
  provider: string;
  description: string;
  tokenCost: number;
  color: string;
  gradient: string;
  badge: string;
  badgeColor: string;
  icon: string;
}

const AI_MODELS: AiModel[] = [
  {
    id: 'gpt-4o',
    name: 'ChatGPT',
    provider: 'OpenAI',
    description: 'GPT-4o — paling pintar, sesuai untuk analisis mendalam',
    tokenCost: 5,
    color: 'text-emerald-600',
    gradient: 'from-emerald-500 to-teal-500',
    badge: 'GPT-4o',
    badgeColor: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: '🤖',
  },
  {
    id: 'grok-3',
    name: 'Grok',
    provider: 'xAI',
    description: 'Grok 3 — pantas, cerdas, dengan Real-time web access',
    tokenCost: 5,
    color: 'text-gray-800',
    gradient: 'from-gray-700 to-gray-900',
    badge: 'Grok 3',
    badgeColor: 'bg-gray-100 text-gray-700 border-gray-200',
    icon: '⚡',
  },
  {
    id: 'gemini-2.0-flash',
    name: 'Gemini',
    provider: 'Google',
    description: 'Gemini 2.0 Flash — cepat, multimodal, pilihan terbaik',
    tokenCost: 3,
    color: 'text-blue-600',
    gradient: 'from-blue-500 via-cyan-500 to-teal-400',
    badge: 'Gemini 2.0',
    badgeColor: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: '✨',
  },
];

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={copy}
      className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition"
    >
      {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
    </button>
  );
}

function ModelPicker({
  selected,
  onSelect,
}: {
  selected: AiModel;
  onSelect: (m: AiModel) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen(o => !o)}
        className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition hover:shadow-sm ${selected.badgeColor}`}
      >
        <span>{selected.icon}</span>
        <span>{selected.name}</span>
        <span className="opacity-60 text-[10px] font-medium">{selected.badge}</span>
        <ChevronDown size={11} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-2 w-72 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden z-50">
          {AI_MODELS.map(m => (
            <button
              key={m.id}
              onClick={() => { onSelect(m); setOpen(false); }}
              className={`w-full flex items-start gap-3 px-4 py-3 text-left hover:bg-gray-50 transition-colors ${selected.id === m.id ? 'bg-gray-50' : ''}`}
            >
              <span className="text-xl mt-0.5">{m.icon}</span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-0.5">
                  <span className="font-bold text-gray-900 text-sm">{m.name}</span>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full border font-semibold ${m.badgeColor}`}>{m.badge}</span>
                  {selected.id === m.id && <Check size={12} className="text-emerald-500 ml-auto" />}
                </div>
                <p className="text-[11px] text-gray-500 leading-snug">{m.description}</p>
                <div className="flex items-center gap-1 mt-1">
                  <Zap size={9} className="text-amber-500" strokeWidth={2.5} />
                  <span className="text-[10px] text-amber-600 font-semibold">{m.tokenCost} token/mesej</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function MessageBubble({ msg, modelInfo }: { msg: Message; modelInfo?: AiModel }) {
  const isUser = msg.role === 'user';

  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'} mb-4`}>
      {/* Avatar */}
      <div className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center text-sm shadow-sm ${
        isUser
          ? 'bg-gradient-to-br from-blue-500 to-cyan-500'
          : msg.error
          ? 'bg-red-100 border border-red-200'
          : `bg-gradient-to-br ${modelInfo?.gradient ?? 'from-gray-600 to-gray-800'}`
      }`}>
        {isUser ? (
          <User size={14} className="text-white" />
        ) : msg.error ? (
          <AlertCircle size={14} className="text-red-500" />
        ) : (
          <span className="text-sm leading-none">{modelInfo?.icon ?? '🤖'}</span>
        )}
      </div>

      {/* Bubble */}
      <div className={`group max-w-[78%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
        {!isUser && (
          <div className="flex items-center gap-1.5 px-1">
            <span className="text-[10px] font-semibold text-gray-400">{modelInfo?.name ?? 'AI'}</span>
            <span className="text-[10px] text-gray-300">{modelInfo?.badge}</span>
          </div>
        )}

        <div className={`relative px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
          isUser
            ? 'bg-gradient-to-br from-blue-600 to-cyan-600 text-white rounded-tr-sm shadow-md shadow-blue-500/20'
            : msg.error
            ? 'bg-red-50 text-red-700 border border-red-200 rounded-tl-sm'
            : 'bg-white text-gray-800 border border-gray-100 rounded-tl-sm shadow-sm'
        }`}>
          {msg.content}
        </div>

        <div className={`flex items-center gap-1 px-1 opacity-0 group-hover:opacity-100 transition-opacity ${isUser ? 'flex-row-reverse' : ''}`}>
          {!isUser && !msg.error && <CopyButton text={msg.content} />}
          <span className="text-[10px] text-gray-400">
            {msg.timestamp.toLocaleTimeString('ms-MY', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </div>
      </div>
    </div>
  );
}

function TypingIndicator({ model }: { model: AiModel }) {
  return (
    <div className="flex gap-3 mb-4">
      <div className={`flex-shrink-0 w-8 h-8 rounded-xl flex items-center justify-center text-sm shadow-sm bg-gradient-to-br ${model.gradient}`}>
        <span>{model.icon}</span>
      </div>
      <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm px-4 py-3 shadow-sm">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
          <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
        </div>
      </div>
    </div>
  );
}

const SUGGESTED_PROMPTS = [
  'Jelaskan konsep machine learning dengan mudah',
  'Tulis caption Instagram untuk produk kecantikan',
  'Bantu saya buat email profesional kepada klien',
  'Apakah trend AI terbaru pada 2025?',
];

export function AiChat() {
  const { user, tokenBalance } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState<AiModel>(AI_MODELS[2]); // Gemini default
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const balance = tokenBalance?.balance ?? 0;

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading, scrollToBottom]);

  const handleSend = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;

    if (balance < selectedModel.tokenCost) return;

    const userMsg: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
      const { data: { session } } = await supabase.auth.getSession();

      const response = await fetch(`${supabaseUrl}/functions/v1/ai-chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token ?? anonKey}`,
          'Apikey': anonKey,
        },
        body: JSON.stringify({
          model: selectedModel.id,
          messages: [
            ...messages.map(m => ({ role: m.role, content: m.content })),
            { role: 'user', content },
          ],
          userId: user?.id,
          tokenCost: selectedModel.tokenCost,
        }),
      });

      const json = await response.json();

      if (!response.ok || json.error) {
        throw new Error(json.error ?? 'Ralat semasa berkomunikasi dengan AI');
      }

      const assistantMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: json.reply,
        model: selectedModel.id,
        timestamp: new Date(),
      };
      setMessages(prev => [...prev, assistantMsg]);
    } catch (err) {
      const errMsg: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: err instanceof Error ? err.message : 'Ralat tidak dijangka. Sila cuba lagi.',
        model: selectedModel.id,
        timestamp: new Date(),
        error: true,
      };
      setMessages(prev => [...prev, errMsg]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => setMessages([]);

  const hasMessages = messages.length > 0;

  return (
    <div className="flex flex-col h-full bg-gray-50">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-white border-b border-gray-100">
        <ModelPicker selected={selectedModel} onSelect={setSelectedModel} />

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-full">
            <Zap size={10} className="text-amber-500" strokeWidth={2.5} />
            <span className="text-[11px] font-bold text-amber-700">{balance.toLocaleString()}</span>
          </div>
          {hasMessages && (
            <button
              onClick={clearChat}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-gray-500 hover:text-gray-700 hover:bg-gray-100 transition text-xs"
            >
              <RotateCcw size={12} />
              Bersih
            </button>
          )}
        </div>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {!hasMessages ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[300px] text-center pb-8">
            <div className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${selectedModel.gradient} flex items-center justify-center mb-4 shadow-lg`}>
              <span className="text-2xl">{selectedModel.icon}</span>
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-1">
              {selectedModel.name}
            </h3>
            <p className="text-sm text-gray-500 mb-6 max-w-xs">
              {selectedModel.description}
            </p>

            <div className="grid grid-cols-1 gap-2 w-full max-w-sm">
              {SUGGESTED_PROMPTS.map(p => (
                <button
                  key={p}
                  onClick={() => handleSend(p)}
                  className="text-left px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 transition leading-snug"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map(msg => (
              <MessageBubble
                key={msg.id}
                msg={msg}
                modelInfo={AI_MODELS.find(m => m.id === (msg.model ?? selectedModel.id))}
              />
            ))}
            {loading && <TypingIndicator model={selectedModel} />}
            <div ref={messagesEndRef} />
          </>
        )}
      </div>

      {/* Input bar */}
      <div className="bg-white border-t border-gray-100 px-4 py-3">
        {balance < selectedModel.tokenCost && (
          <div className="flex items-center gap-2 mb-2 px-3 py-2 bg-red-50 border border-red-200 rounded-xl">
            <AlertCircle size={13} className="text-red-500 flex-shrink-0" />
            <span className="text-xs text-red-600">Token tidak mencukupi. Top up untuk teruskan.</span>
          </div>
        )}

        <div className="flex items-end gap-2">
          <div className="flex-1 relative bg-gray-50 border border-gray-200 rounded-2xl focus-within:border-blue-400 focus-within:bg-white transition">
            <textarea
              ref={inputRef}
              value={input}
              onChange={e => {
                setInput(e.target.value);
                e.target.style.height = 'auto';
                e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px';
              }}
              onKeyDown={handleKeyDown}
              placeholder={`Tanya ${selectedModel.name} sesuatu...`}
              disabled={loading || balance < selectedModel.tokenCost}
              rows={1}
              className="w-full resize-none bg-transparent px-4 py-3 text-sm text-gray-800 placeholder-gray-400 outline-none leading-relaxed"
              style={{ maxHeight: '120px' }}
            />
          </div>

          <button
            onClick={() => handleSend()}
            disabled={!input.trim() || loading || balance < selectedModel.tokenCost}
            className={`flex-shrink-0 w-11 h-11 rounded-2xl flex items-center justify-center transition ${
              !input.trim() || loading || balance < selectedModel.tokenCost
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : `bg-gradient-to-br ${selectedModel.gradient} text-white shadow-lg hover:shadow-xl hover:scale-105 active:scale-95`
            }`}
          >
            {loading ? (
              <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            ) : (
              <Send size={16} strokeWidth={2.5} />
            )}
          </button>
        </div>

        <div className="flex items-center justify-between mt-2 px-1">
          <span className="text-[10px] text-gray-400">Enter hantar · Shift+Enter baris baru</span>
          <div className="flex items-center gap-1">
            <Zap size={9} className="text-amber-400" strokeWidth={2.5} />
            <span className="text-[10px] text-amber-600 font-semibold">{selectedModel.tokenCost} token/mesej</span>
          </div>
        </div>
      </div>
    </div>
  );
}
