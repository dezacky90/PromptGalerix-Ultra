import { supabase } from './supabase';

// Keeps the affiliate code from a ?ref=CODE link until the visitor signs up,
// then links the new account to that affiliate (see claim_referral in Supabase).
const KEY = 'pg_ref';
const TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

function readRefFromUrl(): string | null {
  try {
    const fromSearch = new URLSearchParams(window.location.search).get('ref');
    if (fromSearch) return fromSearch;
    const hash = window.location.hash;
    const q = hash.indexOf('?');
    if (q >= 0) return new URLSearchParams(hash.slice(q + 1)).get('ref');
  } catch { /* ignore */ }
  return null;
}

export function captureReferralFromUrl() {
  const code = readRefFromUrl()?.trim();
  if (!code || !/^[A-Za-z0-9_-]{3,40}$/.test(code)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch { /* ignore */ }
}

export function getPendingReferral(): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const { code, at } = JSON.parse(raw);
    if (!code || Date.now() - at > TTL_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return code;
  } catch {
    return null;
  }
}

let claiming = false;
export async function claimPendingReferral() {
  if (claiming) return;
  const code = getPendingReferral();
  claiming = true;
  try {
    // With no local code, the server still checks the code saved at sign-up
    // (user metadata), so a referral survives confirming email on another device.
    const { data, error } = await supabase.rpc('claim_referral', { p_referral_code: code });
    if (!error && data && (data.success || data.error)) {
      // Any definite answer (linked, invalid code, self referral) ends the pending code
      try { localStorage.removeItem(KEY); } catch { /* ignore */ }
    }
  } catch { /* ignore */ }
  finally { claiming = false; }
}
