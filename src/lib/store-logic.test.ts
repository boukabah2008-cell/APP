import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seed-data';
import {
  addInventoryItem,
  applyStripeSubscriptionEvent,
  createReservationAtomic,
  finalizeReservationPickup,
  publishInventoryLot,
} from './store-logic';

test('addInventoryItem validates required fields and adds valid lot', () => {
  const state = createInitialSeedState();
  const invalid = addInventoryItem(state, {
    name: '   ',
    sku: 'TEST',
    category: 'FRUITS',
    quantityKg: 50,
    unitPriceFcfa: 500,
    expiryDate: '2026-12-30',
    warehouseName: 'Sotuba',
  });
  assert.equal(invalid.ok, false);

  const valid = addInventoryItem(state, {
    name: 'Bananes douces Sikasso',
    sku: 'BAN-10',
    category: 'FRUITS',
    quantityKg: 120,
    unitPriceFcfa: 450,
    expiryDate: '2026-12-30',
    warehouseName: 'Sotuba',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.data?.state.inventory.length, state.inventory.length + 1);
});

test('publishInventoryLot publishes lot with 1-click discount or donation', () => {
  const state = createInitialSeedState();
  const unpublished = state.inventory.find((i) => !i.isPublished)!;
  const pubRes = publishInventoryLot(state, unpublished.id, 'DISCOUNT_60');
  assert.equal(pubRes.ok, true);
  assert.equal(pubRes.data?.listing.discountPercent, 60);
  assert.equal(pubRes.data?.listing.isDonation, false);

  const donRes = publishInventoryLot(pubRes.data!.state, unpublished.id, 'DONATION');
  assert.equal(donRes.ok, true);
  assert.equal(donRes.data?.listing.finalUnitPriceFcfa, 0);
  assert.equal(donRes.data?.listing.isDonation, true);
});

test('createReservationAtomic prevents double-booking and computes server fee', () => {
  const state = createInitialSeedState();
  const target = state.listings.find((l) => !l.isDonation && l.remainingQuantityKg >= 50)!;

  const overbook = createReservationAtomic(
    state,
    target.id,
    target.remainingQuantityKg + 100,
    'Acheteur Test'
  );
  assert.equal(overbook.ok, false);

  const okRes = createReservationAtomic(state, target.id, 50, 'Restaurant Test', 'AFX-UNIT-01');
  assert.equal(okRes.ok, true);
  assert.equal(okRes.data?.reservation.qrCodeToken, 'AFX-UNIT-01');
  const updatedListing = okRes.data!.state.listings.find((l) => l.id === target.id)!;
  assert.equal(updatedListing.remainingQuantityKg, target.remainingQuantityKg - 50);
  assert.equal(
    okRes.data?.reservation.platformFeeFcfa,
    Math.round(50 * target.finalUnitPriceFcfa * okRes.data!.reservation.platformFeeRate)
  );
});

test('finalizeReservationPickup is strictly idempotent and updates impact metrics once', () => {
  const state = createInitialSeedState();
  const pending = state.reservations.find((r) => r.status === 'PENDING_PICKUP')!;
  const beforeTotalSaved = state.monthlyHistory.reduce((s, m) => s + m.foodSavedKg, 0);

  const first = finalizeReservationPickup(state, pending.qrCodeToken, '2026-12-23T10:00:00Z');
  assert.equal(first.ok, true);
  assert.equal(first.idempotentReplay, false);
  const afterFirst = first.data!.state.monthlyHistory.reduce((s, m) => s + m.foodSavedKg, 0);
  assert.equal(Math.round((afterFirst - beforeTotalSaved) * 10) / 10, pending.quantityKg);

  // Replay exact same QR token
  const second = finalizeReservationPickup(
    first.data!.state,
    pending.qrCodeToken,
    '2026-12-23T10:05:00Z'
  );
  assert.equal(second.ok, true);
  assert.equal(second.idempotentReplay, true);
  const afterSecond = second.data!.state.monthlyHistory.reduce((s, m) => s + m.foodSavedKg, 0);
  assert.equal(afterSecond, afterFirst);
});

test('applyStripeSubscriptionEvent enforces idempotency and updates supplier listings plan', () => {
  const state = createInitialSeedState();
  const first = applyStripeSubscriptionEvent(
    state,
    'evt_unique_upgrade_ent',
    'customer.subscription.updated',
    'ENTERPRISE'
  );
  assert.equal(first.ok, true);
  assert.equal(first.idempotentReplay, false);
  assert.equal(first.data?.state.currentUser.subscriptionPlan, 'ENTERPRISE');

  const replay = applyStripeSubscriptionEvent(
    first.data!.state,
    'evt_unique_upgrade_ent',
    'customer.subscription.updated',
    'FREE'
  );
  assert.equal(replay.ok, true);
  assert.equal(replay.idempotentReplay, true);
  // Plan must remain ENTERPRISE because replay was skipped
  assert.equal(replay.data?.state.currentUser.subscriptionPlan, 'ENTERPRISE');
});
