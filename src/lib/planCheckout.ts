import { supabase } from './supabase';
import { createClient } from '@supabase/supabase-js';

/* Lets a visitor pick a paid plan on the sales page and pay straight away:
   choose plan → register (or log in) → Stripe checkout. New accounts are still
   "pending approval", so checkout signs in just long enough to create the Stripe
   session, then signs out again. The webhook approves the account once paid. */

const KEY = 'pg_pending_plan';
const TTL = 24 * 60 * 60 * 1000;

export function setPendingPlan(slug: string) {
  try { localStorage.setItem(KEY, JSON.stringify({ slug, t: Date.now() })); } catch { /* ignore */ }
}

export function getPendingPlan(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { slug, t } = JSON.parse(raw);
    if (!slug || Date.now() - t > TTL) { localStorage.removeItem(KEY); return null; }
    return String(slug);
  } catch { return null; }
}

export function clearPendingPlan() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** Absolute URL for a route; works with both BrowserRouter and the HashRouter preview. */
function appUrl(path: string) {
  const { origin, pathname, hash } = window.location;
  return hash.startsWith('#/') ? `${origin}${pathname}#${path}` : `${origin}${path}`;
}

type CheckoutOptions = { returnTo: 'membership' | 'login'; tierName?: string };

/** Creates a Stripe Checkout session for a plan using the current session. Returns the Stripe URL. */
export async function createPlanCheckout(slug: string, opts: CheckoutOptions, accessToken?: string): Promise<string> {
  const { data: { session } } = await supabase.auth.getSession();
  const token = accessToken || session?.access_token;
  if (!token) throw new Error('NOT_SIGNED_IN');

  const q = `tier_slug=${encodeURIComponent(slug)}${opts.tierName ? `&tier_name=${encodeURIComponent(opts.tierName)}` : ''}`;
  const success_url = opts.returnTo === 'login' ? appUrl(`/checkout-success?session_id={CHECKOUT_SESSION_ID}&${q}`) : appUrl(`/membership?success=true&${q}`);
  const cancel_url = opts.returnTo === 'login' ? appUrl(`/login?plan=${encodeURIComponent(slug)}&canceled=1`) : appUrl('/membership?canceled=true');

  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/stripe-checkout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ tier_slug: slug, success_url, cancel_url }),
  });
  const data = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
  if (!res.ok || data.error || !data.url) throw new Error(data.error || 'CHECKOUT_FAILED');
  return data.url as string;
}

/**
 * For accounts that cannot use the app yet (new / pending approval):
 * sign in with the password just entered, create the checkout, sign out, go to Stripe.
 */
export async function checkoutWithCredentials(email: string, password: string, slug: string): Promise<void> {
  const checkoutAuth = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  await supabase.auth.signOut();
  const { data, error } = await checkoutAuth.auth.signInWithPassword({ email, password });
  if (error) {
    if (/confirm/i.test(error.message)) throw new Error('EMAIL_NOT_CONFIRMED');
    throw error;
  }
  try {
    const { error: paymentStatusError } = await checkoutAuth.rpc('mark_user_payment_pending', {
      p_tier_slug: slug,
    });
    if (paymentStatusError) throw new Error('PAYMENT_STATUS_FAILED');

    const url = await createPlanCheckout(slug, { returnTo: 'login' }, data.session?.access_token);
    if (!data.session) throw new Error('NOT_SIGNED_IN');
    sessionStorage.setItem('pg_checkout_auth', JSON.stringify({
      refresh_token: data.session.refresh_token,
      access_token: data.session.access_token,
      created_at: Date.now(),
    }));
    window.location.href = url;
  } catch (e) {
    await checkoutAuth.auth.signOut();
    throw e;
  }
}
