import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};
const respond = (body: object, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...headers, 'Content-Type': 'application/json' },
});

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return respond({ error: 'Invalid request' }, 405);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const auth = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });
  let lockedSession: string | null = null;
  try {
    const { session_id, claim_token, password, full_name, phone_number, referral_code } = await req.json();
    if (typeof session_id !== 'string' || !session_id.startsWith('cs_') || typeof claim_token !== 'string' || claim_token.length !== 72) return respond({ error: 'Invalid payment' }, 403);
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(claim_token));
    const tokenHash = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
    const { data: claim, error: claimError } = await db.from('paid_signup_checkouts').select('*').eq('session_id', session_id).eq('token_hash', tokenHash).maybeSingle();
    if (claimError) throw claimError;
    if (!claim) return respond({ error: 'Invalid payment' }, 403);
    const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!);
    const checkout = await stripe.checkout.sessions.retrieve(session_id);
    if (checkout.metadata?.guest_signup !== 'true' || checkout.metadata?.tier_id !== claim.tier_id || checkout.mode !== 'subscription') return respond({ error: 'Invalid payment' }, 403);
    if (checkout.status !== 'complete' || checkout.payment_status !== 'paid') return respond({ confirmed: false });
    const email = checkout.customer_details?.email?.trim().toLowerCase();
    const customerId = typeof checkout.customer === 'string' ? checkout.customer : checkout.customer?.id;
    const subscriptionId = typeof checkout.subscription === 'string' ? checkout.subscription : checkout.subscription?.id;
    if (!email || !customerId || !subscriptionId) throw new Error('Payment details unavailable');
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    if (subscription.status !== 'active') return respond({ confirmed: false });
    const priceId = subscription.items.data[0]?.price.id;
    if (!priceId || priceId !== checkout.metadata.price_id) return respond({ error: 'Invalid payment' }, 403);
    if (password === undefined) return respond({
      confirmed: true, email, tier_slug: checkout.metadata.tier_slug,
      full_name: checkout.customer_details?.name || '',
      phone_number: checkout.customer_details?.phone || '',
    });
    if (typeof password !== 'string' || password.length < 6 || password.length > 128 || typeof full_name !== 'string' || !full_name.trim() || full_name.length > 150 || typeof phone_number !== 'string' || !phone_number.trim() || phone_number.length > 40) return respond({ error: 'INVALID_DETAILS' }, 400);
    if (!claim.completed_at) {
      const { data: locked, error: lockError } = await db.from('paid_signup_checkouts').update({ processing_at: new Date().toISOString() }).eq('session_id', session_id).is('completed_at', null).or(`processing_at.is.null,processing_at.lt.${new Date(Date.now() - 120000).toISOString()}`).select('session_id').maybeSingle();
      if (lockError) throw lockError;
      if (!locked) return respond({ error: 'REGISTRATION_PROCESSING' }, 409);
      lockedSession = session_id;
    }
    let { data: login, error: loginError } = await auth.auth.signInWithPassword({ email, password });
    if (claim.completed_at && (loginError || login.user?.id !== claim.user_id)) return respond({ error: 'INVALID_CREDENTIALS' }, 403);
    if (loginError && !claim.completed_at) {
      const { error: createError } = await db.auth.admin.createUser({
        email, password, email_confirm: true,
        app_metadata: { payment_verified: true, paid_signup_session: session_id },
        user_metadata: { selected_plan: checkout.metadata.tier_slug, full_name: full_name.trim(), phone_number: phone_number.trim(), ...(typeof referral_code === 'string' && referral_code.length <= 100 ? { referral_code } : {}) },
      });
      if (createError) return respond({ error: createError.code === 'weak_password' ? 'WEAK_PASSWORD' : 'ACCOUNT_DETAILS_REQUIRED' }, 400);
      ({ data: login, error: loginError } = await auth.auth.signInWithPassword({ email, password }));
    }
    if (loginError || !login.session || !login.user) throw new Error('Unable to sign in');
    if (!claim.completed_at) {
      const { data: existingCustomer, error: customerLookupError } = await db.from('stripe_customers').select('customer_id').eq('user_id', login.user.id).maybeSingle();
      if (customerLookupError) throw customerLookupError;
      if (existingCustomer && existingCustomer.customer_id !== customerId) return respond({ error: 'PAYMENT_LINK_REQUIRED' }, 409);
      if (!existingCustomer) {
        const { error: customerError } = await db.from('stripe_customers').insert({ user_id: login.user.id, customer_id: customerId });
        if (customerError) throw customerError;
      }
      const { error: syncError } = await db.rpc('sync_subscription_to_membership', { p_customer_id: customerId, p_price_id: priceId, p_status: subscription.status, p_current_period_end: subscription.current_period_end });
      if (syncError) throw syncError;
      const { error: approveError } = await db.rpc('approve_paid_customer', { p_customer_id: customerId });
      if (approveError) throw approveError;
      const { error: completedError } = await db.from('paid_signup_checkouts').update({ user_id: login.user.id, completed_at: new Date().toISOString(), processing_at: null }).eq('session_id', session_id);
      if (completedError) throw completedError;
      lockedSession = null;
    }
    return respond({ confirmed: true, access_token: login.session.access_token, refresh_token: login.session.refresh_token });
  } catch (error) {
    console.error('Paid registration failed', { type: (error as { type?: string }).type });
    return respond({ error: 'REGISTRATION_FAILED' }, 500);
  } finally {
    if (lockedSession) await db.from('paid_signup_checkouts').update({ processing_at: null }).eq('session_id', lockedSession).is('completed_at', null);
  }
});
