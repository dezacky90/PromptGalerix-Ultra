export type PremiumFeature = 'affiliate_program' | 'my_gallerix' | 'contributor_access';

export interface PremiumFeatureConfig {
  id: PremiumFeature;
  name: string;
  description: string;
  icon: string;
  requiredTiers: string[];
  comingSoon: boolean;
}

export const PREMIUM_FEATURES: Record<PremiumFeature, PremiumFeatureConfig> = {
  affiliate_program: {
    id: 'affiliate_program',
    name: 'Affiliate Program',
    description: 'Earn commission by referring new members',
    icon: 'DollarSign',
    requiredTiers: ['free', 'basic', 'premium', 'lifetime', 'yearly', 'company'],
    comingSoon: false,
  },
  my_gallerix: {
    id: 'my_gallerix',
    name: 'My Gallerix',
    description: 'Create and showcase your prompt collection',
    icon: 'ImageIcon',
    requiredTiers: ['basic', 'premium', 'lifetime', 'yearly', 'company'],
    comingSoon: true,
  },
  contributor_access: {
    id: 'contributor_access',
    name: 'Contributor',
    description: 'Submit your own prompts to the gallery',
    icon: 'Users',
    requiredTiers: ['basic', 'premium', 'lifetime', 'yearly', 'company'],
    comingSoon: true,
  },
};

export function checkPremiumFeatureAccess(
  feature: PremiumFeature,
  userTierSlug?: string
): boolean {
  if (!userTierSlug) return false;

  const featureConfig = PREMIUM_FEATURES[feature];
  return featureConfig.requiredTiers.includes(userTierSlug);
}

export function getPremiumFeaturesList(): PremiumFeatureConfig[] {
  return Object.values(PREMIUM_FEATURES);
}

export function getLockedFeatureMessage(feature: PremiumFeature): string {
  const featureConfig = PREMIUM_FEATURES[feature];
  const requiredTiersDisplay = featureConfig.requiredTiers
    .filter(tier => tier !== 'free')
    .map(tier => tier.charAt(0).toUpperCase() + tier.slice(1))
    .join(', ');
  return `${featureConfig.name} is a premium feature. Upgrade to ${requiredTiersDisplay} to unlock this feature.`;
}
