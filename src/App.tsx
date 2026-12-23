import { useEffect, useState } from 'react';
import { LandingView, type WorkspaceTab } from './components/LandingView';
import { WorkspaceShell } from './components/WorkspaceShell';
import { SupplierDashboard } from './components/SupplierDashboard';
import { BuyerMarketplace } from './components/BuyerMarketplace';
import { ImpactDashboard } from './components/ImpactDashboard';
import { ArchitectureView } from './components/ArchitectureView';
import { QrVoucherModal } from './components/QrVoucherModal';
import { SEED_STORAGE_KEY, createInitialSeedState } from './data/seed-data';
import {
  addInventoryItem,
  applyStripeSubscriptionEvent,
  createReservationAtomic,
  finalizeReservationPickup,
  publishInventoryLot,
  type AddInventoryInput,
} from './lib/store-logic';
import type {
  AppState,
  ListingMode,
  Reservation,
  SubscriptionPlan,
} from './types/agroflux';

function loadInitialState(): AppState {
  try {
    const raw = window.localStorage.getItem(SEED_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.currentUser && Array.isArray(parsed.inventory)) {
        return parsed;
      }
    }
  } catch {
    // Fallback to deterministic seed state
  }
  return createInitialSeedState();
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadInitialState());
  const [viewMode, setViewMode] = useState<'landing' | 'workspace'>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'workspace' : 'landing';
  });
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('supplier');
  const [activeVoucher, setActiveVoucher] = useState<Reservation | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SEED_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleEnterWorkspace = (tab: WorkspaceTab) => {
    setActiveTab(tab);
    setViewMode('workspace');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleAddLot = (input: AddInventoryInput) => {
    const res = addInventoryItem(state, input);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error };
    }
    setState(res.data.state);
    showToast(`Lot « ${res.data.item.name} » ajouté à l'inventaire.`);
    return { ok: true };
  };

  const handlePublishLot = (inventoryItemId: string, mode: ListingMode) => {
    const res = publishInventoryLot(state, inventoryItemId, mode);
    if (!res.ok || !res.data) {
      showToast(res.error ?? 'Publication impossible.');
      return;
    }
    setState(res.data.state);
    const label =
      mode === 'DONATION'
        ? 'en don gratuit (0% commission)'
        : `avec remise -${res.data.listing.discountPercent}%`;
    showToast(`« ${res.data.listing.title} » publié sur la marketplace ${label}.`);
  };

  const handleRemoveLot = (inventoryItemId: string) => {
    setState((prev) => ({
      ...prev,
      inventory: prev.inventory.filter((i) => i.id !== inventoryItemId),
      listings: prev.listings.filter((l) => l.inventoryItemId !== inventoryItemId),
    }));
    showToast('Lot expiré retiré de l’inventaire.');
  };

  const handleReserve = (
    listingId: string,
    quantityKg: number,
    buyerName: string
  ) => {
    const res = createReservationAtomic(state, listingId, quantityKg, buyerName);
    if (!res.ok || !res.data) {
      return { ok: false, error: res.error };
    }
    setState(res.data.state);
    showToast(
      `Réservation confirmée (${res.data.reservation.quantityKg} kg) — QR ${res.data.reservation.qrCodeToken}.`
    );
    return { ok: true, reservation: res.data.reservation };
  };

  const handleVerifyQr = async (qrCodeToken: string) => {
    // Execute server-side Zod-validated verification endpoint (non-blocking fallback if offline)
    try {
      await fetch('/api/reservations/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          qrCodeToken,
          actorId: state.currentUser.id,
        }),
      });
    } catch {
      // Local state still validates atomically below
    }

    const res = finalizeReservationPickup(state, qrCodeToken);
    if (!res.ok || !res.data) {
      return { ok: false, message: res.error ?? 'Code QR invalide.' };
    }
    setState(res.data.state);
    if (activeVoucher?.qrCodeToken === res.data.reservation.qrCodeToken) {
      setActiveVoucher(res.data.reservation);
    }
    if (res.idempotentReplay) {
      const msg = `Ce bon (${res.data.reservation.qrCodeToken}) était déjà validé — aucun double comptage appliqué.`;
      showToast(msg);
      return { ok: true, message: msg };
    }
    const msg = `Retrait validé (${res.data.reservation.quantityKg} kg · ${res.data.reservation.co2AvoidedKg} kg CO₂ évités comptabilisés).`;
    showToast(msg);
    return { ok: true, message: msg };
  };

  const handleSimulateStripePlan = async (
    plan: SubscriptionPlan,
    replayEventId?: string
  ) => {
    const eventId =
      replayEventId || `evt_afx_${plan.toLowerCase()}_${Date.now().toString(36)}`;
    const eventType = 'customer.subscription.updated';

    try {
      await fetch('/api/webhooks/stripe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: eventId,
          type: eventType,
          data: {
            object: {
              plan,
              customerId: state.currentUser.stripeCustomerId ?? 'cus_afx_demo',
            },
          },
        }),
      });
    } catch {
      // Proceed with local idempotency ledger
    }

    const res = applyStripeSubscriptionEvent(state, eventId, eventType, plan);
    if (!res.ok || !res.data) {
      return { ok: false, message: 'Échec de synchronisation du plan.' };
    }
    setState(res.data.state);
    if (res.idempotentReplay) {
      const msg = `Événement ${eventId} déjà traité — doublon ignoré (idempotence garantie).`;
      showToast(msg);
      return { ok: true, idempotentReplay: true, message: msg };
    }
    const msg = `Plan synchronisé sur ${plan} via webhook Stripe (${eventId}).`;
    showToast(msg);
    return { ok: true, idempotentReplay: false, message: msg };
  };

  const pendingPickupCount = state.reservations.filter(
    (r) => r.status === 'PENDING_PICKUP'
  ).length;

  return (
    <>
      {viewMode === 'landing' ? (
        <LandingView
          currentPlan={state.currentUser.subscriptionPlan}
          onEnterWorkspace={handleEnterWorkspace}
          onSelectPlan={(plan) => {
            void handleSimulateStripePlan(plan);
            handleEnterWorkspace('architecture');
          }}
        />
      ) : (
        <WorkspaceShell
          activeTab={activeTab}
          user={state.currentUser}
          pendingPickupCount={pendingPickupCount}
          onSelectTab={setActiveTab}
          onGoHome={() => setViewMode('landing')}
        >
          {activeTab === 'supplier' && (
            <SupplierDashboard
              user={state.currentUser}
              inventory={state.inventory}
              reservations={state.reservations}
              onAddLot={handleAddLot}
              onPublishLot={handlePublishLot}
              onRemoveLot={handleRemoveLot}
              onVerifyQr={handleVerifyQr}
              onOpenVoucher={setActiveVoucher}
            />
          )}
          {activeTab === 'buyer' && (
            <BuyerMarketplace
              listings={state.listings}
              reservations={state.reservations}
              onReserve={handleReserve}
              onOpenVoucher={setActiveVoucher}
            />
          )}
          {activeTab === 'impact' && (
            <ImpactDashboard
              monthlyHistory={state.monthlyHistory}
              reservations={state.reservations}
            />
          )}
          {activeTab === 'architecture' && (
            <ArchitectureView
              user={state.currentUser}
              webhookEvents={state.webhookEvents}
              onSimulateStripePlan={handleSimulateStripePlan}
            />
          )}
        </WorkspaceShell>
      )}

      <QrVoucherModal
        reservation={activeVoucher}
        onClose={() => setActiveVoucher(null)}
        onVerifyPickup={(token) => {
          void handleVerifyQr(token);
        }}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 max-w-md px-4 py-3 text-sm font-medium text-white bg-slate-900 border border-slate-800 rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </>
  );
}
