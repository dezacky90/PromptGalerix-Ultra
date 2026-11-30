import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import Stripe from 'npm:stripe@17.7.0';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
const stripeSecret = Deno.env.get('STRIPE_SECRET_KEY')!;
const stripe = new Stripe(stripeSecret, {
  appInfo: {
    name: 'PromptGalerix',
    version: '1.0.0',
  },
});

const stripeProductIds: Record<string, string> = {
  basic: 'prod_Vi5sv8ugrFFPUl',
  premium: 'prod_Vi5sDRZ0TYpVP9',
};

// Helper function to create responses with CORS headers
function corsResponse(body: string | object | null, status = 200) {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
  };

  // For 204 No Content, don't include Content-Type or body
  if (status === 204) {
    return new Response(null, { status, headers });
  }

  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json',
    },
  });
}

Deno.serve(async (req) => {
  try {
    if (req.method === 'OPTIONS') {
      return corsResponse({}, 204);
    }

    if (req.method !== 'POST') {
      return corsResponse({ error: 'Method not allowed' }, 405);
    }

    const body = await req.json();
    const { success_url, cancel_url, token_package_id, tier_slug } = body;
    let { price_id, mode } = body;

    // Membership plans: the server decides the price and mode from membership_tiers,
    // so the amount charged always matches the price shown on the site.
    let tierForCheckout: { id: string; slug: string; name: string } | null = null;
    if (tier_slug) {
      const resolved = await resolveTierPrice(String(tier_slug));
      if ('error' in resolved) return corsResponse({ error: resolved.error }, resolved.status);
      price_id = resolved.priceId;
      mode = resolved.mode;
      tierForCheckout = resolved.tier;
    }

    const error = validateParameters(
      { price_id, success_url, cancel_url, mode },
      {
        cancel_url: 'string',
        price_id: 'string',
        success_url: 'string',
        mode: { values: ['payment', 'subscription'] },
      },
    );

    if (error) {
      return corsResponse({ error }, 400);
    }

    if (body.guest_signup === true) {
      if (!tierForCheckout || !['basic', 'premium'].includes(tierForCheckout.slug) || mode !== 'subscription') {
        return corsResponse({ error: 'Plan unavailable' }, 400);
      }
      const claimToken = crypto.randomUUID() + crypto.randomUUID();
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(claimToken));
      const tokenHash = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription', payment_method_types: ['card'],
        line_items: [{ price: price_id, quantity: 1 }], success_url, cancel_url,
        metadata: { guest_signup: 'true', tier_id: tierForCheckout.id, tier_slug: tierForCheckout.slug, price_id },
        subscription_data: { metadata: { tier_id: tierForCheckout.id, tier_slug: tierForCheckout.slug } },
      });
      const { error: saveError } = await supabase.from('paid_signup_checkouts').insert({
        session_id: session.id, token_hash: tokenHash, tier_id: tierForCheckout.id,
      });
      if (saveError) {
        await stripe.checkout.sessions.expire(session.id);
        throw saveError;
      }
      return corsResponse({ sessionId: session.id, url: session.url, claimToken });
    }

    const authHeader = req.headers.get('Authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return corsResponse({ error: 'Authentication required' }, 401);
    }
    const {
      data: { user },
      error: getUserError,
    } = await supabase.auth.getUser(token);

    if (getUserError || !user) {
      return corsResponse({ error: 'Authentication required' }, 401);
    }

    const { data: customer, error: getCustomerError } = await supabase
      .from('stripe_customers')
      .select('customer_id')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .maybeSingle();

    if (getCustomerError) {
      console.error('Failed to fetch customer information from the database', getCustomerError);

      return corsResponse({ error: 'Failed to fetch customer information' }, 500);
    }

    let customerId;

    /**
     * In case we don't have a mapping yet, the customer does not exist and we need to create one.
     */
    if (!customer || !customer.customer_id) {
      const newCustomer = await stripe.customers.create({
        email: user.email,
        metadata: {
          userId: user.id,
        },
      });

      console.log(`Created new Stripe customer ${newCustomer.id} for user ${user.id}`);

      const { error: createCustomerError } = await supabase.from('stripe_customers').insert({
        user_id: user.id,
        customer_id: newCustomer.id,
      });

      if (createCustomerError) {
        console.error('Failed to save customer information in the database', createCustomerError);

        // Try to clean up both the Stripe customer and subscription record
        try {
          await stripe.customers.del(newCustomer.id);
          await supabase.from('stripe_subscriptions').delete().eq('customer_id', newCustomer.id);
        } catch (deleteError) {
          console.error('Failed to clean up after customer mapping error:', deleteError);
        }

        return corsResponse({ error: 'Failed to create customer mapping' }, 500);
      }

      if (mode === 'subscription') {
        const { error: createSubscriptionError } = await supabase.from('stripe_subscriptions').insert({
          customer_id: newCustomer.id,
          status: 'not_started',
        });

        if (createSubscriptionError) {
          console.error('Failed to save subscription in the database', createSubscriptionError);

          // Try to clean up the Stripe customer since we couldn't create the subscription
          try {
            await stripe.customers.del(newCustomer.id);
          } catch (deleteError) {
            console.error('Failed to delete Stripe customer after subscription creation error:', deleteError);
          }

          return corsResponse({ error: 'Unable to save the subscription in the database' }, 500);
        }
      }

      customerId = newCustomer.id;

      console.log(`Successfully set up new customer ${customerId} with subscription record`);
    } else {
      customerId = customer.customer_id;

      if (mode === 'subscription') {
        // Verify subscription exists for existing customer
        const { data: subscription, error: getSubscriptionError } = await supabase
          .from('stripe_subscriptions')
          .select('status')
          .eq('customer_id', customerId)
          .maybeSingle();

        if (getSubscriptionError) {
          console.error('Failed to fetch subscription information from the database', getSubscriptionError);

          return corsResponse({ error: 'Failed to fetch subscription information' }, 500);
        }

        if (!subscription) {
          // Create subscription record for existing customer if missing
          const { error: createSubscriptionError } = await supabase.from('stripe_subscriptions').insert({
            customer_id: customerId,
            status: 'not_started',
          });

          if (createSubscriptionError) {
            console.error('Failed to create subscription record for existing customer', createSubscriptionError);

            return corsResponse({ error: 'Failed to create subscription record for existing customer' }, 500);
          }
        }
      }
    }

    // create Checkout Session
    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [
        {
          price: price_id,
          quantity: 1,
        },
      ],
      mode,
      success_url,
      cancel_url,
      allow_promotion_codes: true,
      metadata: {
        user_id: user.id,
        ...(tierForCheckout ? { tier_slug: tierForCheckout.slug, tier_id: tierForCheckout.id } : {}),
      },
      ...(mode === 'subscription' && tierForCheckout
        ? { subscription_data: { metadata: { user_id: user.id, tier_slug: tierForCheckout.slug, tier_id: tierForCheckout.id } } }
        : {}),
    });

    console.log(`Created checkout session ${session.id} for customer ${customerId}`);

    // If this is a token package purchase, create a pending record
    if (token_package_id) {
      const { data: pkg } = await supabase
        .from('token_packages')
        .select('tokens, bonus_tokens, price_myr')
        .eq('id', token_package_id)
        .maybeSingle();

      if (pkg) {
        await supabase.from('token_purchases').insert({
          user_id: user.id,
          package_id: token_package_id,
          stripe_session_id: session.id,
          tokens_credited: pkg.tokens + pkg.bonus_tokens,
          amount_paid: pkg.price_myr,
          status: 'pending',
        });
      }
    }

    return corsResponse({ sessionId: session.id, url: session.url });
  } catch (error: any) {
    const configurationError = error.type === 'StripeAuthenticationError' || error.statusCode === 401;
    console.error('Checkout failed', { type: error.type, code: error.code, status: error.statusCode });
    return corsResponse({ error: configurationError ? 'STRIPE_CONFIGURATION_REQUIRED' : 'CHECKOUT_FAILED' }, configurationError ? 503 : 500);
  }
});

type TierRow = {
  id: string;
  slug: string;
  name: string;
  price_myr: number | string;
  stripe_price_id: string | null;
  stripe_payment_mode: 'payment' | 'subscription' | null;
  is_active: boolean | null;
  is_sold_out: boolean | null;
  admin_only?: boolean | null;
};

/**
 * Finds the Stripe price for a membership tier. If the tier has no Stripe price yet,
 * or the Stripe price no longer matches the tier (amount, currency, one-time vs monthly),
 * a new Stripe price is created and saved, so changing a price in the database is enough.
 */
async function resolveTierPrice(slug: string): Promise<
  { priceId: string; mode: 'payment' | 'subscription'; tier: { id: string; slug: string; name: string } } | { error: string; status: number }
> {
  const { data: tier, error } = await supabase
    .from('membership_tiers')
    .select('*')
    .eq('slug', slug)
    .maybeSingle<TierRow>();

  if (error || !tier) return { error: 'Plan not found', status: 404 };
  if (tier.is_active === false) return { error: 'Plan is not available', status: 400 };
  if (tier.is_sold_out) return { error: 'Plan is sold out', status: 400 };
  if (tier.admin_only || tier.slug === 'lifetime') return { error: 'This plan can only be given by an admin', status: 403 };

  const amount = Math.round(Number(tier.price_myr) * 100);
  if (!amount || amount <= 0) return { error: 'This plan is free', status: 400 };

  const mode: 'payment' | 'subscription' = tier.stripe_payment_mode === 'subscription' ? 'subscription' : 'payment';

  let productId: string | null = stripeProductIds[slug] ?? null;
  if (tier.stripe_price_id) {
    try {
      const existing = await stripe.prices.retrieve(tier.stripe_price_id);
      const existingProductId = typeof existing.product === 'string' ? existing.product : existing.product?.id ?? null;
      productId = productId ?? existingProductId;
      const matches =
        existingProductId === productId && existing.active &&
        existing.currency === 'myr' &&
        existing.unit_amount === amount &&
        (mode === 'subscription' ? existing.recurring?.interval === 'month' : !existing.recurring);
      if (matches) {
        const { error: mappingError } = await supabase.from('stripe_price_to_tier').upsert({ stripe_price_id: existing.id, tier_id: tier.id }, { onConflict: 'stripe_price_id' });
        if (mappingError) throw mappingError;
        return { priceId: existing.id, mode, tier: { id: tier.id, slug: tier.slug, name: tier.name } };
      }
    } catch (e) {
      console.warn(`Stored Stripe price ${tier.stripe_price_id} for ${slug} could not be used:`, (e as Error).message);
    }
  }

  if (!productId) {
    const product = await stripe.products.create({
      name: `PromptGalerix ${tier.name}`,
      metadata: { tier_id: tier.id, tier_slug: tier.slug },
    });
    productId = product.id;
  }

  const price = await stripe.prices.create({
    product: productId,
    currency: 'myr',
    unit_amount: amount,
    ...(mode === 'subscription' ? { recurring: { interval: 'month' as const } } : {}),
    metadata: { tier_id: tier.id, tier_slug: tier.slug },
  });
  console.log(`Created Stripe price ${price.id} (${amount / 100} MYR, ${mode}) for tier ${slug}`);

  // Save it, and keep the mapping so the webhook can find the tier for this price.
  // Old prices stay in stripe_price_to_tier so existing subscribers keep working.
  const { error: priceSaveError } = await supabase.from('membership_tiers').update({ stripe_price_id: price.id }).eq('id', tier.id);
  if (priceSaveError) throw priceSaveError;
  const { error: mappingError } = await supabase.from('stripe_price_to_tier').upsert({ stripe_price_id: price.id, tier_id: tier.id }, { onConflict: 'stripe_price_id' });
  if (mappingError) throw mappingError;

  return { priceId: price.id, mode, tier: { id: tier.id, slug: tier.slug, name: tier.name } };
}

type ExpectedType = 'string' | { values: string[] };
type Expectations<T> = { [K in keyof T]: ExpectedType };

function validateParameters<T extends Record<string, any>>(values: T, expected: Expectations<T>): string | undefined {
  for (const parameter in values) {
    const expectation = expected[parameter];
    const value = values[parameter];

    if (expectation === 'string') {
      if (value == null) {
        return `Missing required parameter ${parameter}`;
      }
      if (typeof value !== 'string') {
        return `Expected parameter ${parameter} to be a string got ${JSON.stringify(value)}`;
      }
    } else {
      if (!expectation.values.includes(value)) {
        return `Expected parameter ${parameter} to be one of ${expectation.values.join(', ')}`;
      }
    }
  }

  return undefined;
}
