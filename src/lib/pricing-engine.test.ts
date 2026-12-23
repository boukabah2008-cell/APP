import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculatePlatformFee,
  computeDynamicPricing,
  estimateCo2AvoidedKg,
  generateEsgCsv,
  getAlertLevel,
  getDaysUntilExpiry,
} from './pricing-engine';
import type { Reservation } from '../types/agroflux';

const REF_DATE = new Date('2026-06-15T12:00:00Z');

test('getDaysUntilExpiry and getAlertLevel classify DLC accurately', () => {
  assert.equal(getDaysUntilExpiry('2026-06-14', REF_DATE), -1);
  assert.equal(getAlertLevel('2026-06-14', REF_DATE), 'EXPIRED');

  assert.equal(getDaysUntilExpiry('2026-06-16', REF_DATE), 1);
  assert.equal(getAlertLevel('2026-06-16', REF_DATE), 'URGENT');
  assert.equal(getAlertLevel('2026-06-17', REF_DATE), 'URGENT');

  assert.equal(getDaysUntilExpiry('2026-06-18', REF_DATE), 3);
  assert.equal(getAlertLevel('2026-06-18', REF_DATE), 'WARNING');
  assert.equal(getAlertLevel('2026-06-22', REF_DATE), 'WARNING');

  assert.equal(getDaysUntilExpiry('2026-06-25', REF_DATE), 10);
  assert.equal(getAlertLevel('2026-06-25', REF_DATE), 'SAFE');
});

test('computeDynamicPricing recommends progressive discounts by urgency and category', () => {
  const safe = computeDynamicPricing('CEREALES', 1000, '2026-07-01', REF_DATE);
  assert.equal(safe.suggestedDiscountPercent, 0);
  assert.equal(safe.suggestedUnitPriceFcfa, 1000);

  const warningFruits = computeDynamicPricing('FRUITS', 1000, '2026-06-20', REF_DATE);
  assert.equal(warningFruits.alertLevel, 'WARNING');
  assert.ok(warningFruits.suggestedDiscountPercent >= 25 && warningFruits.suggestedDiscountPercent <= 45);
  assert.ok(warningFruits.suggestedUnitPriceFcfa < 1000);

  const urgentDairy = computeDynamicPricing('LAITIERS', 1000, '2026-06-16', REF_DATE);
  assert.equal(urgentDairy.alertLevel, 'URGENT');
  assert.equal(urgentDairy.suggestDonation, true);
  assert.ok(urgentDairy.suggestedDiscountPercent >= 60);
});

test('calculatePlatformFee applies tier rates and enforces 0% fee on donations', () => {
  const free = calculatePlatformFee(100000, 'FREE', false);
  assert.equal(free.platformFeeRate, 0.08);
  assert.equal(free.platformFeeFcfa, 8000);
  assert.equal(free.netSupplierFcfa, 92000);

  const pro = calculatePlatformFee(100000, 'PRO', false);
  assert.equal(pro.platformFeeRate, 0.04);
  assert.equal(pro.platformFeeFcfa, 4000);
  assert.equal(pro.netSupplierFcfa, 96000);

  const ent = calculatePlatformFee(100000, 'ENTERPRISE', false);
  assert.equal(ent.platformFeeRate, 0.02);
  assert.equal(ent.platformFeeFcfa, 2000);
  assert.equal(ent.netSupplierFcfa, 98000);

  const donation = calculatePlatformFee(100000, 'FREE', true);
  assert.equal(donation.platformFeeRate, 0);
  assert.equal(donation.platformFeeFcfa, 0);
  assert.equal(donation.grossAmountFcfa, 0);
  assert.equal(donation.netSupplierFcfa, 0);
});

test('estimateCo2AvoidedKg applies weighted category factors', () => {
  assert.equal(estimateCo2AvoidedKg('LAITIERS', 10), 48);
  assert.equal(estimateCo2AvoidedKg('FRUITS', 100), 110);
  assert.equal(estimateCo2AvoidedKg('LEGUMES', 0), 0);
});

test('generateEsgCsv includes UTF-8 BOM and semicolon delimiter', () => {
  const sample: Reservation[] = [
    {
      id: 'res-1',
      listingId: 'lst-1',
      inventoryItemId: 'lot-1',
      listingTitle: 'Mangues Kent; export',
      category: 'FRUITS',
      supplierId: 'sup-1',
      supplierName: 'Coop Djoliba',
      supplierPlan: 'PRO',
      buyerId: 'buy-1',
      buyerName: 'ONG Sahel',
      quantityKg: 100,
      unitPriceFcfa: 0,
      grossAmountFcfa: 0,
      platformFeeRate: 0,
      platformFeeFcfa: 0,
      netSupplierFcfa: 0,
      isDonation: true,
      co2AvoidedKg: 110,
      qrCodeToken: 'AFX-TEST-123456',
      status: 'COMPLETED',
      pickupLocation: 'Sotuba, Bamako',
      createdAt: '2026-06-15T08:00:00Z',
      completedAt: '2026-06-15T10:00:00Z',
    },
  ];
  const csv = generateEsgCsv(sample);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes('"Mangues Kent; export"'));
  assert.ok(csv.includes('Don solidaire'));
});
