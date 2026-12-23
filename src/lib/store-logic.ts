import type {
  AppState,
  InventoryItem,
  ListingMode,
  MarketplaceListing,
  ProductCategory,
  Reservation,
  StripeWebhookEvent,
  SubscriptionPlan,
} from '../types/agroflux';
import {
  CATEGORY_IMAGES,
  PLAN_DEFINITIONS,
  calculatePlatformFee,
  estimateCo2AvoidedKg,
} from './pricing-engine';

export interface Result<T> {
  ok: boolean;
  data?: T;
  error?: string;
  idempotentReplay?: boolean;
}

export function generateQrToken(seedPrefix = 'AFX'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i++) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  const stamp = Date.now().toString(36).toUpperCase().slice(-4);
  return `${seedPrefix}-${stamp}-${part}`;
}

export interface AddInventoryInput {
  name: string;
  sku: string;
  category: ProductCategory;
  quantityKg: number;
  unitPriceFcfa: number;
  expiryDate: string;
  warehouseName: string;
  notes?: string;
}

export function addInventoryItem(
  state: AppState,
  input: AddInventoryInput
): Result<{ state: AppState; item: InventoryItem }> {
  const name = input.name.trim();
  if (!name) return { ok: false, error: 'Le nom du lot est requis.' };
  if (!Number.isFinite(input.quantityKg) || input.quantityKg <= 0) {
    return { ok: false, error: 'La quantité doit être supérieure à 0 kg.' };
  }
  if (!Number.isFinite(input.unitPriceFcfa) || input.unitPriceFcfa < 0) {
    return { ok: false, error: 'Le prix unitaire doit être positif ou nul.' };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiryDate)) {
    return { ok: false, error: 'La date limite (DLC) est invalide.' };
  }

  const limit = PLAN_DEFINITIONS[state.currentUser.subscriptionPlan].monthlyLotLimit;
  const activeCount = state.inventory.filter(
    (item) => item.supplierId === state.currentUser.id
  ).length;
  if (limit !== null && activeCount >= limit) {
    return {
      ok: false,
      error: `Limite de ${limit} lots atteinte pour le plan Starter. Passez au plan Pro pour des lots illimités.`,
    };
  }

  const item: InventoryItem = {
    id: `lot-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
    supplierId: state.currentUser.id,
    supplierName: state.currentUser.organizationName,
    supplierCity: state.currentUser.city,
    warehouseName: input.warehouseName.trim() || 'Entrepôt principal',
    sku: input.sku.trim().toUpperCase() || `AF-${Math.floor(1000 + Math.random() * 9000)}`,
    name,
    category: input.category,
    quantityKg: Math.round(input.quantityKg * 10) / 10,
    unitPriceFcfa: Math.round(input.unitPriceFcfa),
    expiryDate: input.expiryDate,
    createdAt: new Date().toISOString(),
    notes: input.notes?.trim() || undefined,
    isPublished: false,
  };

  return {
    ok: true,
    data: {
      item,
      state: {
        ...state,
        inventory: [item, ...state.inventory],
      },
    },
  };
}

/**
 * Mirrors 1-click publish action from Supplier dashboard onto Marketplace.
 */
export function publishInventoryLot(
  state: AppState,
  inventoryItemId: string,
  mode: ListingMode,
  customDiscountPercent?: number
): Result<{ state: AppState; listing: MarketplaceListing }> {
  const item = state.inventory.find((i) => i.id === inventoryItemId);
  if (!item) return { ok: false, error: 'Lot introuvable.' };
  if (item.quantityKg <= 0) {
    return { ok: false, error: 'Impossible de publier un lot épuisé.' };
  }

  const isDonation = mode === 'DONATION';
  let discountPercent = 0;
  if (isDonation) {
    discountPercent = 100;
  } else if (mode === 'DISCOUNT_30') {
    discountPercent = 30;
  } else if (mode === 'DISCOUNT_60') {
    discountPercent = 60;
  } else {
    discountPercent = Math.min(90, Math.max(0, Math.round(customDiscountPercent ?? 20)));
  }

  const finalUnitPriceFcfa = isDonation
    ? 0
    : Math.max(0, Math.round((item.unitPriceFcfa * (100 - discountPercent)) / 100));

  const supplierPlan =
    item.supplierId === state.currentUser.id
      ? state.currentUser.subscriptionPlan
      : 'PRO';

  const existing = state.listings.find((l) => l.inventoryItemId === item.id);
  const listing: MarketplaceListing = {
    id: existing ? existing.id : `lst-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
    inventoryItemId: item.id,
    supplierId: item.supplierId,
    supplierName: item.supplierName,
    supplierPlan,
    city: item.supplierCity,
    district: item.warehouseName,
    title: item.name,
    category: item.category,
    initialQuantityKg: item.quantityKg,
    remainingQuantityKg: existing ? Math.min(existing.remainingQuantityKg, item.quantityKg) : item.quantityKg,
    originalUnitPriceFcfa: item.unitPriceFcfa,
    finalUnitPriceFcfa,
    discountPercent,
    isDonation,
    expiryDate: item.expiryDate,
    publishedAt: new Date().toISOString(),
    imageUrl: CATEGORY_IMAGES[item.category],
  };

  const nextListings = existing
    ? state.listings.map((l) => (l.id === existing.id ? listing : l))
    : [listing, ...state.listings];

  const nextInventory = state.inventory.map((i) =>
    i.id === item.id ? { ...i, isPublished: true, publishedListingId: listing.id } : i
  );

  return {
    ok: true,
    data: {
      listing,
      state: {
        ...state,
        inventory: nextInventory,
        listings: nextListings,
      },
    },
  };
}

/**
 * Mirrors PostgreSQL RPC create_reservation_atomic(p_listing_id, p_quantity, p_qr_token).
 * Enforces anti-double-booking quantity lock and computes platform_fee from supplier plan.
 */
export function createReservationAtomic(
  state: AppState,
  listingId: string,
  quantityKg: number,
  buyerName: string,
  qrCodeToken: string = generateQrToken()
): Result<{ state: AppState; reservation: Reservation }> {
  const listing = state.listings.find((l) => l.id === listingId);
  if (!listing) {
    return { ok: false, error: 'Offre introuvable sur la marketplace.' };
  }
  if (!Number.isFinite(quantityKg) || quantityKg <= 0) {
    return { ok: false, error: 'La quantité réservée doit être supérieure à 0 kg.' };
  }
  if (quantityKg > listing.remainingQuantityKg) {
    return {
      ok: false,
      error: `Stock insuffisant : seulement ${listing.remainingQuantityKg} kg disponibles (protection anti-double-booking).`,
    };
  }

  const normalizedQty = Math.round(quantityKg * 10) / 10;
  const gross = listing.isDonation ? 0 : normalizedQty * listing.finalUnitPriceFcfa;
  const feeBreakdown = calculatePlatformFee(gross, listing.supplierPlan, listing.isDonation);
  const co2 = estimateCo2AvoidedKg(listing.category, normalizedQty);

  const reservation: Reservation = {
    id: `res-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`,
    listingId: listing.id,
    inventoryItemId: listing.inventoryItemId,
    listingTitle: listing.title,
    category: listing.category,
    supplierId: listing.supplierId,
    supplierName: listing.supplierName,
    supplierPlan: listing.supplierPlan,
    buyerId: state.currentUser.id,
    buyerName: buyerName.trim() || state.currentUser.organizationName,
    quantityKg: normalizedQty,
    unitPriceFcfa: listing.finalUnitPriceFcfa,
    grossAmountFcfa: feeBreakdown.grossAmountFcfa,
    platformFeeRate: feeBreakdown.platformFeeRate,
    platformFeeFcfa: feeBreakdown.platformFeeFcfa,
    netSupplierFcfa: feeBreakdown.netSupplierFcfa,
    isDonation: listing.isDonation,
    co2AvoidedKg: co2,
    qrCodeToken,
    status: 'PENDING_PICKUP',
    pickupLocation: `${listing.district}, ${listing.city}`,
    createdAt: new Date().toISOString(),
  };

  const nextRemaining = Math.round((listing.remainingQuantityKg - normalizedQty) * 10) / 10;
  const nextListings = state.listings.map((l) =>
    l.id === listing.id ? { ...l, remainingQuantityKg: nextRemaining } : l
  );

  return {
    ok: true,
    data: {
      reservation,
      state: {
        ...state,
        listings: nextListings,
        reservations: [reservation, ...state.reservations],
      },
    },
  };
}

/**
 * Mirrors PostgreSQL RPC finalize_reservation_pickup(p_qr_token, p_actor_id).
 * Strictly idempotent: calling it twice returns the completed reservation without double-counting impact_metrics.
 */
export function finalizeReservationPickup(
  state: AppState,
  qrCodeToken: string,
  nowIso: string = new Date().toISOString()
): Result<{ state: AppState; reservation: Reservation }> {
  const token = qrCodeToken.trim().toUpperCase();
  if (!token) {
    return { ok: false, error: 'Veuillez saisir un code QR valide.' };
  }

  const reservation = state.reservations.find(
    (r) => r.qrCodeToken.toUpperCase() === token
  );
  if (!reservation) {
    return { ok: false, error: `Aucune réservation trouvée pour le code ${token}.` };
  }

  if (reservation.status === 'CANCELLED') {
    return { ok: false, error: 'Cette réservation a été annulée et ne peut pas être validée.' };
  }

  // Idempotent guard: already completed
  if (reservation.status === 'COMPLETED') {
    return {
      ok: true,
      idempotentReplay: true,
      data: {
        state,
        reservation,
      },
    };
  }

  const updatedReservation: Reservation = {
    ...reservation,
    status: 'COMPLETED',
    completedAt: nowIso,
  };

  const month = nowIso.slice(0, 7);
  const existingMonthIdx = state.monthlyHistory.findIndex((m) => m.month === month);
  const nextMonthlyHistory = [...state.monthlyHistory];

  if (existingMonthIdx >= 0) {
    const current = nextMonthlyHistory[existingMonthIdx];
    nextMonthlyHistory[existingMonthIdx] = {
      ...current,
      foodSavedKg: Math.round((current.foodSavedKg + reservation.quantityKg) * 10) / 10,
      co2AvoidedKg: Math.round((current.co2AvoidedKg + reservation.co2AvoidedKg) * 10) / 10,
      revenueRecoveredFcfa: current.revenueRecoveredFcfa + reservation.netSupplierFcfa,
      donationsKg:
        Math.round(
          (current.donationsKg + (reservation.isDonation ? reservation.quantityKg : 0)) * 10
        ) / 10,
      platformFeesFcfa: current.platformFeesFcfa + reservation.platformFeeFcfa,
    };
  } else {
    nextMonthlyHistory.push({
      supplierId: reservation.supplierId,
      month,
      foodSavedKg: reservation.quantityKg,
      co2AvoidedKg: reservation.co2AvoidedKg,
      revenueRecoveredFcfa: reservation.netSupplierFcfa,
      donationsKg: reservation.isDonation ? reservation.quantityKg : 0,
      platformFeesFcfa: reservation.platformFeeFcfa,
    });
  }

  const nextReservations = state.reservations.map((r) =>
    r.id === reservation.id ? updatedReservation : r
  );

  // Decrement source inventory item remaining display
  const nextInventory = state.inventory.map((item) =>
    item.id === reservation.inventoryItemId
      ? {
          ...item,
          quantityKg: Math.max(
            0,
            Math.round((item.quantityKg - reservation.quantityKg) * 10) / 10
          ),
        }
      : item
  );

  return {
    ok: true,
    idempotentReplay: false,
    data: {
      reservation: updatedReservation,
      state: {
        ...state,
        inventory: nextInventory,
        reservations: nextReservations,
        monthlyHistory: nextMonthlyHistory,
      },
    },
  };
}

/**
 * Mirrors Stripe webhook idempotency lock (stripe_webhook_events) + plan sync.
 */
export function applyStripeSubscriptionEvent(
  state: AppState,
  eventId: string,
  eventType: string,
  newPlan: SubscriptionPlan,
  nowIso: string = new Date().toISOString()
): Result<{ state: AppState; event: StripeWebhookEvent }> {
  const alreadyProcessed = state.webhookEvents.some((e) => e.eventId === eventId);
  if (alreadyProcessed) {
    const duplicateLog: StripeWebhookEvent = {
      eventId,
      eventType,
      planAfter: state.currentUser.subscriptionPlan,
      processedAt: nowIso,
      status: 'DUPLICATE_SKIPPED',
    };
    return {
      ok: true,
      idempotentReplay: true,
      data: {
        event: duplicateLog,
        state,
      },
    };
  }

  const event: StripeWebhookEvent = {
    eventId,
    eventType,
    planAfter: newPlan,
    processedAt: nowIso,
    status: 'PROCESSED',
  };

  // Update supplier plan on current user & their own active listings
  const nextListings = state.listings.map((l) =>
    l.supplierId === state.currentUser.id ? { ...l, supplierPlan: newPlan } : l
  );

  return {
    ok: true,
    idempotentReplay: false,
    data: {
      event,
      state: {
        ...state,
        currentUser: {
          ...state.currentUser,
          subscriptionPlan: newPlan,
          stripeSubscriptionId:
            newPlan === 'FREE' ? null : `sub_afx_${newPlan.toLowerCase()}_2026`,
        },
        listings: nextListings,
        webhookEvents: [event, ...state.webhookEvents],
      },
    },
  };
}
