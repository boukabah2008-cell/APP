export type SubscriptionPlan = 'FREE' | 'PRO' | 'ENTERPRISE';

export type UserRole = 'SUPPLIER' | 'BUYER' | 'ADMIN';

export type AlertLevel = 'SAFE' | 'WARNING' | 'URGENT' | 'EXPIRED';

export type ProductCategory =
  | 'FRUITS'
  | 'LEGUMES'
  | 'CEREALES'
  | 'LAITIERS'
  | 'TRANSFORMES';

export type ListingMode = 'DISCOUNT_30' | 'DISCOUNT_60' | 'DONATION' | 'CUSTOM';

export type ReservationStatus = 'PENDING_PICKUP' | 'COMPLETED' | 'CANCELLED';

export interface UserProfile {
  id: string;
  organizationName: string;
  fullName: string;
  email: string;
  city: string;
  district: string;
  role: UserRole;
  subscriptionPlan: SubscriptionPlan;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export interface InventoryItem {
  id: string;
  supplierId: string;
  supplierName: string;
  supplierCity: string;
  warehouseName: string;
  sku: string;
  name: string;
  category: ProductCategory;
  quantityKg: number;
  unitPriceFcfa: number;
  expiryDate: string; // ISO date YYYY-MM-DD
  createdAt: string;
  notes?: string;
  isPublished: boolean;
  publishedListingId?: string;
}

export interface MarketplaceListing {
  id: string;
  inventoryItemId: string;
  supplierId: string;
  supplierName: string;
  supplierPlan: SubscriptionPlan;
  city: string;
  district: string;
  title: string;
  category: ProductCategory;
  initialQuantityKg: number;
  remainingQuantityKg: number;
  originalUnitPriceFcfa: number;
  finalUnitPriceFcfa: number;
  discountPercent: number;
  isDonation: boolean;
  expiryDate: string;
  publishedAt: string;
  imageUrl?: string;
}

export interface Reservation {
  id: string;
  listingId: string;
  inventoryItemId: string;
  listingTitle: string;
  category: ProductCategory;
  supplierId: string;
  supplierName: string;
  supplierPlan: SubscriptionPlan;
  buyerId: string;
  buyerName: string;
  quantityKg: number;
  unitPriceFcfa: number;
  grossAmountFcfa: number;
  platformFeeRate: number;
  platformFeeFcfa: number;
  netSupplierFcfa: number;
  isDonation: boolean;
  co2AvoidedKg: number;
  qrCodeToken: string;
  status: ReservationStatus;
  pickupLocation: string;
  createdAt: string;
  completedAt?: string;
}

export interface ImpactMetrics {
  supplierId: string;
  month: string; // YYYY-MM
  foodSavedKg: number;
  co2AvoidedKg: number;
  revenueRecoveredFcfa: number;
  donationsKg: number;
  platformFeesFcfa: number;
}

export interface StripeWebhookEvent {
  eventId: string;
  eventType: string;
  planAfter: SubscriptionPlan;
  processedAt: string;
  status: 'PROCESSED' | 'DUPLICATE_SKIPPED';
}

export interface AppState {
  currentUser: UserProfile;
  inventory: InventoryItem[];
  listings: MarketplaceListing[];
  reservations: Reservation[];
  monthlyHistory: ImpactMetrics[];
  webhookEvents: StripeWebhookEvent[];
}
