import type {
  AlertLevel,
  ProductCategory,
  Reservation,
  SubscriptionPlan,
} from '../types/agroflux';

export interface PlanDefinition {
  id: SubscriptionPlan;
  name: string;
  tagline: string;
  monthlyUsd: number | null;
  monthlyFcfaEstimate: number | null;
  commissionRate: number; // e.g. 0.08 = 8%
  monthlyLotLimit: number | null; // null = unlimited
  features: string[];
  recommended?: boolean;
}

export const PLAN_DEFINITIONS: Record<SubscriptionPlan, PlanDefinition> = {
  FREE: {
    id: 'FREE',
    name: 'Starter',
    tagline: 'Pour tester et écouler vos premiers surplus',
    monthlyUsd: 0,
    monthlyFcfaEstimate: 0,
    commissionRate: 0.08,
    monthlyLotLimit: 25,
    features: [
      "Jusqu'à 25 lots actifs par mois",
      'Marketplace B2B et bon de retrait QR Code',
      'Alertes DLC automatiques par couleur',
      "Compteur d'impact de base",
    ],
  },
  PRO: {
    id: 'PRO',
    name: 'Pro',
    tagline: 'Pour coopératives, grossistes et supermarchés',
    monthlyUsd: 79,
    monthlyFcfaEstimate: 48000,
    commissionRate: 0.04,
    monthlyLotLimit: null,
    recommended: true,
    features: [
      'Lots illimités et alertes DLC avancées',
      'Moteur de tarification dynamique par catégorie',
      'Export ESG certifié en CSV (Excel UTF-8)',
      'Gestion multi-entrepôts et équipe',
    ],
  },
  ENTERPRISE: {
    id: 'ENTERPRISE',
    name: 'Enterprise',
    tagline: 'Pour chaînes agroalimentaires et groupes',
    monthlyUsd: null,
    monthlyFcfaEstimate: null,
    commissionRate: 0.02,
    monthlyLotLimit: null,
    features: [
      'API ERP / POS et authentification SSO',
      'Audit carbone certifié et SLA garanti',
      'Routage prioritaire des dons vers les ONG',
      'Commission réduite à 2% sur les ventes',
    ],
  },
};

export const CATEGORY_LABELS: Record<ProductCategory, string> = {
  FRUITS: 'Fruits tropicaux',
  LEGUMES: 'Légumes frais',
  CEREALES: 'Céréales & grains',
  LAITIERS: 'Produits laitiers',
  TRANSFORMES: 'Transformés & jus',
};

/**
 * Weighted kg CO2e avoided per 1 kg of food saved from landfill/spoilage.
 * Derived from FAO West Africa agri-food lifecycle factors.
 */
export const CO2_FACTOR_BY_CATEGORY: Record<ProductCategory, number> = {
  FRUITS: 1.1,
  LEGUMES: 0.9,
  CEREALES: 1.6,
  LAITIERS: 4.8,
  TRANSFORMES: 2.2,
};

/**
 * Perishability sensitivity multiplier for dynamic discounting.
 */
const CATEGORY_URGENCY_MULTIPLIER: Record<ProductCategory, number> = {
  FRUITS: 1.1,
  LEGUMES: 1.1,
  CEREALES: 0.8,
  LAITIERS: 1.2,
  TRANSFORMES: 0.9,
};

export const CATEGORY_IMAGES: Record<ProductCategory, string> = {
  FRUITS: '/src/assets/images/cat_mangues_fruits_1798041836843.jpg',
  LEGUMES: '/src/assets/images/cat_legumes_tomates_1798041837339.jpg',
  CEREALES: '/src/assets/images/cat_cereales_grains_1798041836895.jpg',
  LAITIERS: '/src/assets/images/cat_laitiers_frais_1798041837519.jpg',
  TRANSFORMES: '',
};

export const HERO_WAREHOUSE_IMAGE =
  '/src/assets/images/hero_agro_warehouse_1798041837276.jpg';

/**
 * Returns whole days between referenceDate (default today UTC midnight) and expiryDate (YYYY-MM-DD).
 */
export function getDaysUntilExpiry(
  expiryDate: string,
  referenceDate: Date = new Date()
): number {
  const [year, month, day] = expiryDate.split('-').map(Number);
  if (!year || !month || !day) return 0;
  const expiryUtc = Date.UTC(year, month - 1, day);
  const refUtc = Date.UTC(
    referenceDate.getUTCFullYear(),
    referenceDate.getUTCMonth(),
    referenceDate.getUTCDate()
  );
  return Math.round((expiryUtc - refUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Classifies DLC alert level:
 * - EXPIRED: < 0 days
 * - URGENT: 0..2 days (< 48h window)
 * - WARNING: 3..7 days
 * - SAFE: > 7 days
 */
export function getAlertLevel(
  expiryDate: string,
  referenceDate: Date = new Date()
): AlertLevel {
  const days = getDaysUntilExpiry(expiryDate, referenceDate);
  if (days < 0) return 'EXPIRED';
  if (days <= 2) return 'URGENT';
  if (days <= 7) return 'WARNING';
  return 'SAFE';
}

export interface AlertMeta {
  level: AlertLevel;
  label: string;
  shortLabel: string;
  textClass: string;
  bgClass: string;
  borderClass: string;
  recommendedAction: string;
}

export function getAlertMeta(level: AlertLevel): AlertMeta {
  switch (level) {
    case 'SAFE':
      return {
        level,
        label: 'Stock sain (> 7 j)',
        shortLabel: 'Sain',
        textClass: 'text-emerald-800',
        bgClass: 'bg-emerald-50',
        borderClass: 'border-emerald-200',
        recommendedAction: 'Tarif normal (0%)',
      };
    case 'WARNING':
      return {
        level,
        label: 'À écouler (3–7 j)',
        shortLabel: 'Attention',
        textClass: 'text-amber-800',
        bgClass: 'bg-amber-50',
        borderClass: 'border-amber-200',
        recommendedAction: 'Remise -30% suggérée',
      };
    case 'URGENT':
      return {
        level,
        label: 'Urgent (< 48 h)',
        shortLabel: 'Urgent',
        textClass: 'text-rose-800',
        bgClass: 'bg-rose-50',
        borderClass: 'border-rose-200',
        recommendedAction: 'Remise -60% ou Don gratuit',
      };
    case 'EXPIRED':
      return {
        level,
        label: 'Expiré',
        shortLabel: 'Expiré',
        textClass: 'text-slate-600',
        bgClass: 'bg-slate-100',
        borderClass: 'border-slate-300',
        recommendedAction: 'Retirer du stock vendable',
      };
  }
}

export interface DynamicPricingRecommendation {
  alertLevel: AlertLevel;
  daysRemaining: number;
  suggestedDiscountPercent: number;
  suggestedUnitPriceFcfa: number;
  suggestDonation: boolean;
  rationale: string;
}

export function computeDynamicPricing(
  category: ProductCategory,
  originalUnitPriceFcfa: number,
  expiryDate: string,
  referenceDate: Date = new Date()
): DynamicPricingRecommendation {
  const daysRemaining = getDaysUntilExpiry(expiryDate, referenceDate);
  const alertLevel = getAlertLevel(expiryDate, referenceDate);
  const multiplier = CATEGORY_URGENCY_MULTIPLIER[category] ?? 1;

  if (alertLevel === 'EXPIRED') {
    return {
      alertLevel,
      daysRemaining,
      suggestedDiscountPercent: 100,
      suggestedUnitPriceFcfa: 0,
      suggestDonation: false,
      rationale: 'Date limite dépassée : retrait sanitaire obligatoire.',
    };
  }

  if (alertLevel === 'SAFE') {
    return {
      alertLevel,
      daysRemaining,
      suggestedDiscountPercent: 0,
      suggestedUnitPriceFcfa: Math.round(originalUnitPriceFcfa),
      suggestDonation: false,
      rationale: 'Rotation confortable : maintien du prix de gros standard.',
    };
  }

  if (alertLevel === 'WARNING') {
    const raw = Math.round(30 * multiplier);
    const discount = Math.min(45, Math.max(20, raw));
    const rounded = Math.round(discount / 5) * 5;
    const price = Math.max(0, Math.round((originalUnitPriceFcfa * (100 - rounded)) / 100));
    return {
      alertLevel,
      daysRemaining,
      suggestedDiscountPercent: rounded,
      suggestedUnitPriceFcfa: price,
      suggestDonation: false,
      rationale: `DLC entre 3 et 7 jours (${CATEGORY_LABELS[category]}) : remise dynamique -${rounded}% recommandée.`,
    };
  }

  // URGENT (0..2 days)
  const rawUrgent = Math.round(60 * multiplier);
  const discount = Math.min(75, Math.max(55, rawUrgent));
  const roundedUrgent = Math.round(discount / 5) * 5;
  const priceUrgent = Math.max(
    0,
    Math.round((originalUnitPriceFcfa * (100 - roundedUrgent)) / 100)
  );
  return {
    alertLevel,
    daysRemaining,
    suggestedDiscountPercent: roundedUrgent,
    suggestedUnitPriceFcfa: priceUrgent,
    suggestDonation: daysRemaining <= 1,
    rationale:
      daysRemaining <= 1
        ? 'Moins de 24 h restantes : privilégier un don solidaire ONG (0% commission) ou -' +
          `${roundedUrgent}%.`
        : `Fenêtre critique (< 48 h) : remise -${roundedUrgent}% ou don solidaire recommandé.`,
  };
}

export function getCommissionRate(
  plan: SubscriptionPlan,
  isDonation: boolean
): number {
  if (isDonation) return 0;
  return PLAN_DEFINITIONS[plan].commissionRate;
}

export interface FeeBreakdown {
  grossAmountFcfa: number;
  platformFeeRate: number;
  platformFeeFcfa: number;
  netSupplierFcfa: number;
}

export function calculatePlatformFee(
  grossAmountFcfa: number,
  plan: SubscriptionPlan,
  isDonation: boolean
): FeeBreakdown {
  if (isDonation || grossAmountFcfa <= 0) {
    return {
      grossAmountFcfa: 0,
      platformFeeRate: 0,
      platformFeeFcfa: 0,
      netSupplierFcfa: 0,
    };
  }
  const rate = getCommissionRate(plan, false);
  const fee = Math.round(grossAmountFcfa * rate);
  return {
    grossAmountFcfa: Math.round(grossAmountFcfa),
    platformFeeRate: rate,
    platformFeeFcfa: fee,
    netSupplierFcfa: Math.round(grossAmountFcfa) - fee,
  };
}

export function estimateCo2AvoidedKg(
  category: ProductCategory,
  quantityKg: number
): number {
  if (quantityKg <= 0) return 0;
  const factor = CO2_FACTOR_BY_CATEGORY[category] ?? 1.0;
  return Math.round(quantityKg * factor * 10) / 10;
}

export function formatFcfa(amount: number): string {
  return `${Math.round(amount).toLocaleString('fr-FR').replace(/\u202f/g, ' ')} FCFA`;
}

export function formatKg(kg: number): string {
  const formatted = Number.isInteger(kg)
    ? kg.toLocaleString('fr-FR').replace(/\u202f/g, ' ')
    : kg.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace(/\u202f/g, ' ');
  return `${formatted} kg`;
}

/**
 * Computes date offset YYYY-MM-DD relative to a reference date (UTC).
 */
export function addDaysIso(daysOffset: number, baseDate: Date = new Date()): string {
  const target = new Date(
    Date.UTC(
      baseDate.getUTCFullYear(),
      baseDate.getUTCMonth(),
      baseDate.getUTCDate() + daysOffset
    )
  );
  return target.toISOString().slice(0, 10);
}

/**
 * Generates an Excel-compatible ESG CSV string with UTF-8 BOM and semicolon separator.
 */
export function generateEsgCsv(reservations: Reservation[]): string {
  const headers = [
    'ID Réservation',
    'Statut',
    'Date création',
    'Date retrait',
    'Lot',
    'Catégorie',
    'Fournisseur',
    'Plan fournisseur',
    'Acheteur / ONG',
    'Quantité (kg)',
    'Type',
    'Montant brut (FCFA)',
    'Commission (%)',
    'Commission plateforme (FCFA)',
    'Net fournisseur (FCFA)',
    'CO2 évité (kg éq.)',
    'Code QR',
  ];

  const escapeCell = (value: string | number): string => {
    const str = String(value);
    if (str.includes(';') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = reservations.map((r) => [
    r.id,
    r.status,
    r.createdAt.slice(0, 10),
    r.completedAt ? r.completedAt.slice(0, 10) : '',
    r.listingTitle,
    CATEGORY_LABELS[r.category],
    r.supplierName,
    r.supplierPlan,
    r.buyerName,
    r.quantityKg,
    r.isDonation ? 'Don solidaire' : 'Vente remisée',
    r.grossAmountFcfa,
    Math.round(r.platformFeeRate * 100),
    r.platformFeeFcfa,
    r.netSupplierFcfa,
    r.co2AvoidedKg,
    r.qrCodeToken,
  ]);

  const lines = [headers, ...rows].map((row) =>
    row.map(escapeCell).join(';')
  );
  // Prepend UTF-8 BOM for Microsoft Excel French compatibility
  return '\uFEFF' + lines.join('\r\n');
}
