import { tr, trf } from './i18n';

/* Prompt copy allowance per plan, shown as the headline line on each pricing card. */
export const COPY_QUOTA: Record<string, number | null> = {
  free: 10,
  basic: 300,
  premium: null, // unlimited
  lifetime: null,
};

export function copyQuotaLabel(slug: string | undefined | null): string | null {
  const key = String(slug || '').toLowerCase();
  if (!(key in COPY_QUOTA)) return null;
  const n = COPY_QUOTA[key];
  return n === null ? tr('Copy prompt tanpa had') : trf('{n} copy prompt', { n });
}
