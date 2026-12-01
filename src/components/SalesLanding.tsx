import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight, Sparkles, Copy, Check, MousePointerClick, Wand2, LayoutGrid,
  GraduationCap, Heart, Layers, RefreshCw, Star, Menu, X, Infinity as InfinityIcon,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import fallback1 from '../assets/auth/roti.webp';
import fallback2 from '../assets/auth/purifier.webp';
import fallback3 from '../assets/auth/jus.webp';
import fallback4 from '../assets/auth/billboard.webp';
import fallback5 from '../assets/auth/biskut.webp';
import fashionShowcase from '../assets/Neutral_Studio_Fashion_Triptych_(1).png';
import cerealShowcase from '../assets/372B886E-09BE-499D-AC65-DC50DF0E3F2D.PNG';
import footballShowcase from '../assets/ChatGPT_Image_Sep_19,_2026,_08_36_24_PM.png';
import footballDetail from '../assets/ChatGPT_Image_Sep_19,_2026,_08_36_10_PM.png';
import footballHanger from '../assets/ChatGPT_Image_Sep_19,_2026,_08_36_31_PM.png';

import { tr, trf } from '../lib/i18n';
import { COPY_QUOTA, copyQuotaLabel } from '../lib/copyQuota';
import { formatRM } from '../lib/money';
import { PLAN_FEATURES } from '../lib/planFeatures';
import { setPendingPlan, clearPendingPlan } from '../lib/planCheckout';
import LanguageToggle from './LanguageToggle';
import { Wordmark } from './Wordmark';
type Showcase = { id: string; title: string; image_url: string; category: string; content?: string; ai_model?: string | null };
type Tier = { id: string; name: string; slug: string; price_myr: number; description: string; features: string[] | null; display_order: number; is_active?: boolean };

const FALLBACK: Showcase[] = [
  { id: 'f1', title: tr('Roti Canai Kari'), image_url: fallback1, category: 'Food' },
  { id: 'f2', title: tr('Iklan Air Purifier'), image_url: fallback2, category: 'Advertising' },
  { id: 'f3', title: tr('Jus Nenas'), image_url: fallback3, category: 'Product' },
  { id: 'f4', title: tr('Billboard Bakeri'), image_url: fallback4, category: 'Marketing' },
  { id: 'f5', title: tr('Biskut Terbang'), image_url: fallback5, category: 'Food' },
  { id: 'f6', title: tr('Fashion Editorial Triptych'), image_url: fashionShowcase, category: 'Fashion' },
  { id: 'f7', title: tr('Iklan Bijirin Strawberry'), image_url: cerealShowcase, category: 'Advertising' },
  { id: 'f8', title: tr('Jersi Bola Sepak Premium'), image_url: footballShowcase, category: 'Fashion' },
  { id: 'f9', title: tr('Detail Jersi Volta'), image_url: footballDetail, category: 'Product' },
  { id: 'f10', title: tr('Jersi Di Studio'), image_url: footballHanger, category: 'Product' },
];

const LOCAL_FALLBACKS = [fallback1, fallback2, fallback3, fallback4, fallback5];

const DEMO_PROMPTS = [
  'Professional food photography of roti canai with chicken curry, rustic wooden table, warm cinematic light, steam rising, 85mm, ultra detailed --ar 4:5',
  'Cinematic product poster, giant air purifier standing in a stormy landscape, dramatic rain, tagline "Purify the storm", 8k commercial style',
  'Hand holding a pineapple juice can, fresh pineapple slices, bright outdoor light, glossy product shot, Malaysian TV ad aesthetic',
];

const MODELS = ['Midjourney', 'ChatGPT', 'Nano Banana', 'Gemini', 'Grok', 'VEO', 'DALL·E', 'Stable Diffusion', 'Leonardo', 'Kling'];
const SHOWCASE_TYPES = ['Imej', 'Video', 'VibeCode', 'AI Music'];

const STATS = [
  { value: 1000, suffix: '+', label: tr('Prompt AI') },
  { value: 5000, suffix: '+', label: tr('Pengguna aktif') },
  { value: 50000, suffix: '+', label: tr('Prompt disalin') },
];

/* Reveal elements as they scroll into view */
function useReveal(root: React.RefObject<HTMLElement>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }),
      { rootMargin: '0px 0px 160px', threshold: 0.08 },
    );
    const seen = new WeakSet<Element>();
    const scan = () => el.querySelectorAll<HTMLElement>('[data-reveal]').forEach((i) => {
      if (!seen.has(i)) { seen.add(i); io.observe(i); }
    });
    scan();
    // Sections that load later (pricing, gallery) are picked up too
    const mo = new MutationObserver(scan);
    mo.observe(el, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); };
  }, [root]);
}

function CountUp({ to, suffix }: { to: number; suffix: string }) {
  const [n, setN] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1400);
        setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to]);
  return <span ref={ref} className="tabular-nums">{n.toLocaleString('en-US')}{suffix}</span>;
}

/* Floating prompt card that types a prompt, then "copies" it */
function TypingPromptCard({ prompts }: { prompts: string[] }) {
  const [idx, setIdx] = useState(0);
  const [len, setLen] = useState(0);
  const [copied, setCopied] = useState(false);
  const text = prompts[idx % prompts.length] || '';

  useEffect(() => {
    if (len < text.length) {
      const t = setTimeout(() => setLen((l) => Math.min(text.length, l + 2)), 28);
      return () => clearTimeout(t);
    }
    const t1 = setTimeout(() => setCopied(true), 700);
    const t2 = setTimeout(() => { setCopied(false); setLen(0); setIdx((i) => i + 1); }, 2600);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, [len, text]);

  return (
    <div className="sl-glass rounded-2xl p-4 w-[300px] sm:w-[340px] shadow-[0_20px_60px_rgba(0,0,0,0.5)]">
      <div className="flex items-center justify-between mb-3">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-cyan-300">
          <Sparkles size={12} /> Prompt
        </span>
        <span className="flex gap-1">
          <span className="w-2 h-2 rounded-full bg-white/20" />
          <span className="w-2 h-2 rounded-full bg-white/20" />
          <span className="w-2 h-2 rounded-full bg-cyan-400/80" />
        </span>
      </div>
      <p className="font-mono text-[12px] leading-relaxed text-white/85 h-[92px] overflow-hidden">
        {text.slice(0, len)}
        <span className="sl-caret" />
      </p>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-[11px] text-white/40">{tr('Satu klik')}</span>
        <span className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold transition duration-300 ${
          copied ? 'bg-emerald-400 text-gray-950 scale-105' : 'bg-white text-gray-950'
        }`}>
          {copied ? <><Check size={13} strokeWidth={3} /> {tr('Disalin')}</> : <><Copy size={13} /> {tr('Salin')}</>}
        </span>
      </div>
    </div>
  );
}

function ShowcaseImage({
  src,
  alt,
  fallback,
  className,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  fallback: string;
  className: string;
  loading?: 'eager' | 'lazy';
}) {
  const [displaySrc, setDisplaySrc] = useState(src);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setDisplaySrc(src);
    setLoaded(false);
  }, [src]);

  return (
    <>
      <img src={fallback} alt="" aria-hidden className={`${className} transition-opacity duration-500 ${loaded ? 'opacity-0' : 'opacity-100'}`} />
      <img
        src={displaySrc}
        alt={alt}
        loading={loading}
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => {
          if (displaySrc !== fallback) setDisplaySrc(fallback);
          else setLoaded(true);
        }}
        className={`${className} transition-opacity duration-500 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </>
  );
}

function ImageColumn({ items, duration, reverse }: { items: Showcase[]; duration: number; reverse?: boolean }) {
  const doubled = [...items, ...items];
  return (
    <div className="relative overflow-hidden h-full">
      <div className={`flex flex-col gap-3 ${reverse ? 'sl-marquee-down' : 'sl-marquee-up'}`} style={{ animationDuration: `${duration}s` }}>
        {doubled.map((p, i) => (
          <div key={`${p.id}-${i}`} className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-white/5 ring-1 ring-white/10">
            <ShowcaseImage
              src={p.image_url}
              alt=""
              fallback={LOCAL_FALLBACKS[i % LOCAL_FALLBACKS.length]}
              loading={i < 2 ? 'eager' : 'lazy'}
              className="absolute inset-0 w-full h-full object-cover"
            />
            <span className="absolute left-2 bottom-2 text-[10px] font-medium text-white/90 bg-black/45 backdrop-blur px-2 py-0.5 rounded-full">{p.category}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SalesLanding() {
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement>(null);
  const [showcase, setShowcase] = useState<Showcase[]>(FALLBACK);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  useReveal(rootRef);

  useEffect(() => {
    let alive = true;
    supabase
      .from('prompts')
      .select('id,title,image_url,category,content,ai_model,copy_count')
      .order('copy_count', { ascending: false })
      .limit(30)
      .then(({ data }) => {
        const withImg = ((data as Showcase[]) || []).filter((p) => p.image_url);
        if (alive && withImg.length >= 4) setShowcase(withImg);
      })
      .catch((error) => {
        console.error('Unable to load showcase prompts:', error);
      });
    supabase
      .from('membership_tiers')
      .select('*')
      .order('display_order', { ascending: true })
      .then(({ data }) => {
        if (alive && data) setTiers((data as Tier[]).filter((t) => t.is_active !== false && !(t as Tier & { admin_only?: boolean }).admin_only && t.slug !== 'company' && t.slug !== 'lifetime'));
      })
      .catch((error) => {
        console.error('Unable to load membership tiers:', error);
      });
    return () => { alive = false; };
  }, []);

  // Spread images over 3 columns, repeating if there are only a few
  const columns = useMemo(() => {
    const pool = showcase.length >= 9 ? showcase : [...showcase, ...showcase, ...showcase].slice(0, 12);
    const cols: Showcase[][] = [[], [], []];
    pool.forEach((p, i) => cols[i % 3].push(p));
    return cols;
  }, [showcase]);

  const typingPrompts = useMemo(() => {
    const fromDb = showcase.map((p) => p.content).filter((c): c is string => !!c && c.length > 40).slice(0, 4);
    return fromDb.length >= 2 ? fromDb.map((c) => (c.length > 210 ? c.slice(0, 207) + '…' : c)) : DEMO_PROMPTS;
  }, [showcase]);

  const goRegister = () => navigate('/register');
  const goLogin = () => navigate('/login');
  // Paid plan: remember it and go straight to sign-up → Stripe checkout.
  const choosePlan = (slug: string) => {
    if (slug === 'free') { clearPendingPlan(); navigate('/register'); return; }
    setPendingPlan(slug);
    navigate(`/register?plan=${encodeURIComponent(slug)}`);
  };
  const scrollTo = (id: string) => { setMenuOpen(false); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };

  const features = [
    { icon: LayoutGrid, title: tr('Galeri prompt lengkap'), text: tr('Ribuan prompt untuk gambar produk, poster, makanan, fesyen dan video.'), wide: true },
    { icon: MousePointerClick, title: tr('Salin satu klik'), text: tr('Tekan kad, prompt terus disalin. Tampal di AI kegemaran anda.') },
    { icon: GraduationCap, title: tr('Kelas video'), text: tr('Belajar dari asas sampai mahir, langkah demi langkah.') },
    { icon: Layers, title: tr('Ikut kategori & model'), text: tr('Tapis ikut Food, Product, Video, Coding dan model AI.') },
    { icon: RefreshCw, title: tr('Prompt baharu selalu'), text: tr('Koleksi sentiasa bertambah dengan gaya yang sedang trending.') },
    { icon: Heart, title: tr('Simpan kegemaran'), text: tr('Kumpul prompt pilihan anda dalam satu tempat.'), wide: true },
  ];

  const steps = [
    { icon: LayoutGrid, title: tr('Pilih prompt'), text: tr('Layari galeri dan pilih gaya gambar yang anda mahu.') },
    { icon: Copy, title: tr('Salin satu klik'), text: tr('Tekan sekali, prompt lengkap terus disalin.') },
    { icon: Wand2, title: 'Tampal & jana', text: tr('Tampal di ChatGPT, Midjourney atau Gemini. Siap dalam saat.') },
  ];

  return (
    <div ref={rootRef} className="sl-root relative min-h-screen bg-[#05070d] text-white overflow-x-clip">
      {/* Ambient background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="sl-grid absolute inset-0" />
        <div className="sl-orb absolute -top-40 left-[10%] w-[620px] h-[620px] rounded-full bg-blue-600/25 blur-[120px]" />
        <div className="sl-orb sl-orb-2 absolute top-[30%] right-[-10%] w-[520px] h-[520px] rounded-full bg-cyan-400/15 blur-[120px]" />
      </div>

      {/* Nav */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#05070d]/70 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center gap-6">
          <button onClick={() => scrollTo('top')} className="flex items-center gap-2.5 shrink-0">
            <span className="w-8 h-8 rounded-lg bg-white flex items-center justify-center">
              <Sparkles size={16} className="text-gray-950" strokeWidth={2.5} />
            </span>
            <span className="font-semibold tracking-tight"><Wordmark tone="dark" /></span>
          </button>
          <nav className="hidden md:flex items-center gap-1 text-sm text-white/60">
            {[['galeri', tr('Galeri')], ['cara', tr('Cara guna')], ['ciri', tr('Ciri')], ['harga', tr('Harga')]].map(([id, label]) => (
              <button key={id} onClick={() => scrollTo(id)} className="h-9 px-3 rounded-full hover:text-white hover:bg-white/5 transition-colors">{label}</button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <LanguageToggle variant="dark" className="hidden sm:inline-flex" />
            <button onClick={goLogin} className="hidden sm:inline-flex h-9 px-4 rounded-full text-sm text-white/80 hover:text-white hover:bg-white/5 transition-colors items-center">{tr('Log masuk')}</button>
            <button onClick={goRegister} className="inline-flex h-9 px-3.5 sm:px-4 rounded-full bg-white text-gray-950 text-sm font-semibold items-center gap-1.5 whitespace-nowrap hover:bg-cyan-50 transition-colors">
              {tr('Cuba percuma')} <ArrowRight size={14} className="hidden sm:block" />
            </button>
            <button onClick={() => setMenuOpen((v) => !v)} className="md:hidden w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/5" aria-label={tr('Menu')}>
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <div className="md:hidden border-t border-white/5 px-5 py-3 grid gap-1 text-sm">
            {[['galeri', tr('Galeri')], ['cara', tr('Cara guna')], ['ciri', tr('Ciri')], ['harga', tr('Harga')]].map(([id, label]) => (
              <button key={id} onClick={() => scrollTo(id)} className="h-10 text-left px-2 rounded-lg text-white/80 hover:bg-white/5">{label}</button>
            ))}
            <button onClick={goLogin} className="h-10 text-left px-2 rounded-lg text-white/80 hover:bg-white/5">{tr('Log masuk')}</button>
            <div className="flex items-center justify-between px-2 h-10"><span className="text-white/60">{tr('Bahasa')}</span><LanguageToggle variant="dark" /></div>
          </div>
        )}
      </header>

      {/* Hero */}
      <section id="top" className="relative max-w-7xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 lg:pt-10 pb-16 grid lg:grid-cols-[1.15fr_1fr] gap-10 lg:gap-8 items-center">
        <div className="relative z-10 text-center lg:text-left">
          <span data-reveal className="sl-reveal inline-flex items-center gap-2 h-8 px-3.5 rounded-full border border-white/10 bg-white/5 text-xs text-white/80 mb-6">
            <span className="relative flex w-2 h-2">
              <span className="absolute inset-0 rounded-full bg-cyan-400 animate-ping opacity-75" />
              <span className="relative w-2 h-2 rounded-full bg-cyan-400" />
            </span>
            Unlimited prompt copy
          </span>
          <h1 data-reveal className="sl-reveal text-[40px] sm:text-6xl lg:text-[54px] xl:text-[62px] font-semibold leading-[1.04] tracking-tight mb-5" style={{ textWrap: 'balance' } as React.CSSProperties}>
            One Library.
            <span className="block sl-gradient-text">Everything You Want to Create.</span>
          </h1>
          <p data-reveal className="sl-reveal text-base sm:text-lg text-white/60 max-w-xl mx-auto lg:mx-0 mb-8 leading-relaxed">
            {tr('Daripada gambar, poster, video, infografik hingga website. Semuanya dalam satu AI Prompt Library.')}
          </p>
          <div data-reveal className="sl-reveal flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 mb-10">
            <button onClick={goRegister} className="sl-cta group w-full sm:w-auto h-12 px-7 rounded-full bg-white text-gray-950 font-semibold inline-flex items-center justify-center gap-2">
              {tr('Cuba sekarang, percuma')} <ArrowRight size={17} className="group-hover:translate-x-0.5 transition-transform" />
            </button>
            <button onClick={goLogin} className="w-full sm:w-auto h-12 px-7 rounded-full border border-white/15 text-white/90 hover:bg-white/5 font-medium inline-flex items-center justify-center gap-2 transition-colors">
              {tr('Log masuk')}
            </button>
          </div>
          <div data-reveal className="sl-reveal grid grid-cols-3 gap-4 max-w-md mx-auto lg:mx-0">
            {STATS.map((s) => (
              <div key={s.label} className="text-center lg:text-left">
                <div className="text-2xl sm:text-[28px] font-semibold"><CountUp to={s.value} suffix={s.suffix} /></div>
                <div className="text-xs text-white/50 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Motion wall */}
        <div className="relative h-[460px] sm:h-[560px] lg:h-[640px]">
          <div className="sl-wall-mask absolute -inset-x-6 -inset-y-10 overflow-hidden">
          <div className="sl-wall absolute inset-x-6 inset-y-10 grid grid-cols-3 gap-3">
            <ImageColumn items={columns[0]} duration={38} />
            <ImageColumn items={columns[1]} duration={46} reverse />
            <ImageColumn items={columns[2]} duration={34} />
          </div>
          </div>
          <div className="absolute left-1/2 -translate-x-1/2 lg:left-auto lg:translate-x-0 lg:-left-10 bottom-8 sl-float">
            <TypingPromptCard prompts={typingPrompts} />
          </div>
        </div>
      </section>

      {/* Model strip */}
      <section className="relative border-y border-white/5 py-6 overflow-hidden">
        <p className="text-center text-xs text-white/40 mb-4">{tr('Berfungsi dengan AI kegemaran anda')}</p>
        <div className="sl-fade-x overflow-hidden">
          <div className="sl-marquee-x flex gap-3 w-max">
            {[...MODELS, ...MODELS].map((m, i) => (
              <span key={i} className="h-9 px-4 rounded-full border border-white/10 bg-white/[0.03] text-sm text-white/70 inline-flex items-center whitespace-nowrap">{m}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Gallery */}
      <section id="galeri" className="relative py-20 sm:py-24">
        <div data-reveal className="sl-reveal max-w-3xl mx-auto px-5 text-center mb-10">
          <h2 className="text-3xl sm:text-[44px] font-semibold tracking-tight leading-[1.08] mb-3">{tr('Lebih daripada gambar. Cipta apa sahaja.')}</h2>
          <p className="text-white/55">{tr('Terokai prompt untuk imej, video, VibeCode dan AI Music — sedia untuk disalin dan digunakan.')}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            {SHOWCASE_TYPES.map((type, i) => (
              <span key={type} className={`inline-flex items-center h-8 px-3.5 rounded-full border text-xs font-medium ${i === 0 ? 'border-cyan-300/30 bg-cyan-300/10 text-cyan-200' : 'border-white/10 bg-white/[0.03] text-white/65'}`}>
                {tr(type)}
              </span>
            ))}
          </div>
        </div>
        <div className="sl-fade-x space-y-3 overflow-hidden">
          {[0, 1].map((row) => {
            const list = row === 0 ? showcase : [...showcase].reverse();
            return (
              <div key={row} className={`flex gap-3 w-max ${row === 0 ? 'sl-marquee-x-slow' : 'sl-marquee-x-rev'}`}>
                {[...list, ...list].map((p, i) => (
                  <button key={`${p.id}-${i}`} onClick={goRegister} className="group relative w-[200px] sm:w-[240px] aspect-[4/5] rounded-2xl overflow-hidden ring-1 ring-white/10 shrink-0 text-left">
                    <ShowcaseImage
                      src={p.image_url}
                      alt={p.title}
                      fallback={LOCAL_FALLBACKS[i % LOCAL_FALLBACKS.length]}
                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <span className="absolute left-3 right-3 bottom-3 translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100 transition duration-300">
                      <span className="block text-sm font-semibold leading-tight">{p.title}</span>
                      <span className="inline-flex items-center gap-1 mt-1.5 text-[11px] text-cyan-300"><Copy size={11} /> {tr('Salin prompt')}</span>
                    </span>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section id="cara" className="relative py-20 sm:py-24 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal className="sl-reveal text-center mb-14">
            <h2 className="text-3xl sm:text-[44px] font-semibold tracking-tight leading-[1.08] mb-3">{tr('Tiga langkah. Satu minit.')}</h2>
            <p className="text-white/55">{tr('Tak perlu belajar tulis prompt dari kosong.')}</p>
          </div>
          <div className="relative grid md:grid-cols-3 gap-5">
            <div aria-hidden className="hidden md:block absolute top-9 left-[16%] right-[16%] h-px bg-white/10 overflow-hidden">
              <div className="sl-beam h-full w-1/3 bg-gradient-to-r from-transparent via-cyan-400 to-transparent" />
            </div>
            {steps.map((s, i) => {
              const Icon = s.icon;
              return (
                <div key={s.title} data-reveal className="sl-reveal relative text-center" style={{ transitionDelay: `${i * 120}ms` }}>
                  <div className="relative mx-auto w-[72px] h-[72px] rounded-2xl sl-glass flex items-center justify-center mb-5">
                    <Icon size={26} className="text-cyan-300" strokeWidth={1.75} />
                    <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-white text-gray-950 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                  </div>
                  <h3 className="text-lg font-semibold mb-1.5">{s.title}</h3>
                  <p className="text-sm text-white/55 max-w-xs mx-auto">{s.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Features bento */}
      <section id="ciri" className="relative py-20 sm:py-24 border-t border-white/5">
        <div className="max-w-6xl mx-auto px-5 sm:px-8">
          <div data-reveal className="sl-reveal text-center mb-12">
            <h2 className="text-3xl sm:text-[44px] font-semibold tracking-tight leading-[1.08] mb-3">{tr('Semua yang anda perlukan')}</h2>
            <p className="text-white/55">{tr('Satu platform untuk semua keperluan AI kreatif anda.')}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((f, i) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  data-reveal
                  onMouseMove={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
                    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
                  }}
                  className={`sl-reveal sl-spot relative rounded-2xl p-6 border border-white/10 bg-white/[0.03] overflow-hidden ${f.wide ? 'lg:col-span-2' : ''}`}
                  style={{ transitionDelay: `${(i % 4) * 80}ms` }}
                >
                  <span className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-5">
                    <Icon size={19} className="text-cyan-300" strokeWidth={1.75} />
                  </span>
                  <h3 className="font-semibold mb-1.5">{f.title}</h3>
                  <p className="text-sm text-white/55 leading-relaxed">{f.text}</p>
                  {f.wide && i === 0 && (
                    <div className="mt-5 flex -space-x-3">
                      {showcase.slice(0, 5).map((p, i) => (
                        <ShowcaseImage
                          key={p.id}
                          src={p.image_url}
                          alt=""
                          fallback={LOCAL_FALLBACKS[i % LOCAL_FALLBACKS.length]}
                          className="w-12 h-12 rounded-xl object-cover ring-2 ring-[#05070d]"
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing */}
      {tiers.length > 0 && (
        <section id="harga" className="relative py-20 sm:py-24 border-t border-white/5">
          <div className="max-w-5xl mx-auto px-5 sm:px-8">
            <div data-reveal className="sl-reveal text-center mb-12">
              <h2 className="text-3xl sm:text-[44px] font-semibold tracking-tight leading-[1.08] mb-3">{tr('Mula percuma. Naik taraf bila sedia.')}</h2>
              <p className="text-white/55">{tr('Tiada kad kredit diperlukan untuk mendaftar.')}</p>
            </div>
            <div className={`grid gap-4 ${tiers.length >= 3 ? 'md:grid-cols-3' : 'md:grid-cols-2 max-w-3xl mx-auto'}`}>
              {tiers.map((t, i) => {
                const featured = i === tiers.length - 1 && t.slug !== 'free';
                return (
                  <div key={t.id} data-reveal className={`sl-reveal relative rounded-2xl p-6 flex flex-col ${featured ? 'sl-border-glow bg-white/[0.05]' : 'border border-white/10 bg-white/[0.03]'}`} style={{ transitionDelay: `${i * 100}ms` }}>
                    <div className="flex items-center justify-between gap-2 mb-2 min-h-[24px]">
                      <p className="text-sm font-medium text-white/70">{t.name}</p>
                      {featured && (
                        <span className="inline-flex items-center gap-1 h-6 px-2.5 rounded-full bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/30 text-[11px] font-semibold whitespace-nowrap"><Star size={11} fill="currentColor" /> {tr('Paling berbaloi')}</span>
                      )}
                    </div>
                    <p className="text-4xl font-semibold tracking-tight mb-1">{formatRM(t.price_myr)}{t.slug !== 'free' && <span className="text-base font-normal text-white/50 ml-1">{tr('/bulan')}</span>}</p>
                    <p className="text-sm text-white/50 mb-5 min-h-[20px]">{t.slug === 'free' ? tr('Percuma selamanya') : tr(t.description)}</p>
                    {copyQuotaLabel(t.slug) && (
                      <div className={`flex items-center gap-2.5 rounded-xl px-3.5 h-11 mb-5 text-sm font-semibold ${featured ? 'bg-cyan-400/10 text-cyan-200 ring-1 ring-cyan-300/30' : 'bg-white/5 text-white ring-1 ring-white/10'}`}>
                        {COPY_QUOTA[t.slug] === null ? <InfinityIcon size={16} strokeWidth={2.5} /> : <Copy size={15} strokeWidth={2.25} />}
                        {copyQuotaLabel(t.slug)}
                      </div>
                    )}
                    <ul className="space-y-2.5 mb-6 flex-1">
                      {(PLAN_FEATURES[t.slug] || (t.features || []).slice(0, 4)).map((f) => (
                        <li key={f} className="flex items-start gap-2.5 text-sm text-white/75">
                          <Check size={15} className="text-cyan-300 mt-0.5 shrink-0" strokeWidth={2.5} /> {tr(f)}
                        </li>
                      ))}
                    </ul>
                    <button onClick={() => choosePlan(t.slug)} className={`h-11 rounded-xl text-sm font-semibold transition-colors ${featured ? 'bg-white text-gray-950 hover:bg-cyan-50' : 'border border-white/15 text-white hover:bg-white/5'}`}>
                      {t.slug === 'free' ? tr('Daftar percuma') : trf('Pilih {name}', { name: t.name })}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Final CTA */}
      <section className="relative py-20 sm:py-28 border-t border-white/5 overflow-hidden">
        <div aria-hidden className="absolute inset-0 opacity-30">
          <div className="sl-wall-flat absolute inset-y-0 left-0 right-0 flex gap-3 justify-center">
            {showcase.slice(0, 8).map((p, i) => (
              <ShowcaseImage
                key={p.id}
                src={p.image_url}
                alt=""
                fallback={LOCAL_FALLBACKS[i % LOCAL_FALLBACKS.length]}
                className="w-40 h-full object-cover rounded-2xl"
              />
            ))}
          </div>
          <div className="absolute inset-0 bg-[#05070d]/80" />
        </div>
        <div data-reveal className="sl-reveal relative max-w-2xl mx-auto px-5 text-center">
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.05] mb-4">{tr('Gambar seterusnya anda, satu klik je lagi.')}</h2>
          <p className="text-white/60 mb-8">{tr('Daftar dalam 30 saat dan terus akses galeri prompt.')}</p>
          <button onClick={goRegister} className="sl-cta group h-12 px-8 rounded-full bg-white text-gray-950 font-semibold inline-flex items-center gap-2">
            {tr('Daftar percuma sekarang')} <ArrowRight size={17} className="group-hover:translate-x-0.5 transition-transform" />
          </button>
        </div>
      </section>

      <footer className="relative border-t border-white/5 py-8 px-5 text-center text-xs text-white/40">
        © {new Date().getFullYear()} PromptGalerix Ultra · {tr('Dibina untuk komuniti AI Malaysia')}
      </footer>
    </div>
  );
}
