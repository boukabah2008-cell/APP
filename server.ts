import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { z } from 'zod';
import {
  calculatePlatformFee,
  computeDynamicPricing,
} from './src/lib/pricing-engine.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();

// In-memory idempotency ledger mirroring stripe_webhook_events & verified QR pickups
const processedStripeEvents = new Set<string>();
const verifiedQrTokens = new Map<string, { actorId: string; completedAt: string }>();

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'agroflux-api', timestamp: new Date().toISOString() });
});

const pricingQuoteSchema = z.object({
  category: z.enum(['FRUITS', 'LEGUMES', 'CEREALES', 'LAITIERS', 'TRANSFORMES']),
  originalUnitPriceFcfa: z.number().nonnegative(),
  quantityKg: z.number().positive(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  supplierPlan: z.enum(['FREE', 'PRO', 'ENTERPRISE']),
  isDonation: z.boolean().optional().default(false),
});

app.post('/api/pricing/quote', (req, res) => {
  const parsed = pricingQuoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Données de tarification invalides', details: parsed.error.flatten() });
    return;
  }
  const { category, originalUnitPriceFcfa, quantityKg, expiryDate, supplierPlan, isDonation } = parsed.data;
  const recommendation = computeDynamicPricing(category, originalUnitPriceFcfa, expiryDate);
  const gross = isDonation ? 0 : quantityKg * recommendation.suggestedUnitPriceFcfa;
  const feeBreakdown = calculatePlatformFee(gross, supplierPlan, isDonation);

  res.json({ recommendation, feeBreakdown });
});

const verifyReservationSchema = z.object({
  qrCodeToken: z.string().trim().min(4).max(64),
  actorId: z.string().trim().min(2).max(120),
});

/**
 * Mirrors POST /api/reservations/verify -> RPC finalize_reservation_pickup(p_qr_token, p_actor_id)
 */
app.post('/api/reservations/verify', (req, res) => {
  const parsed = verifyReservationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Requête de validation QR invalide', details: parsed.error.flatten() });
    return;
  }

  const normalizedToken = parsed.data.qrCodeToken.toUpperCase();
  const existing = verifiedQrTokens.get(normalizedToken);
  if (existing) {
    res.json({
      ok: true,
      idempotentReplay: true,
      status: 'COMPLETED',
      qrCodeToken: normalizedToken,
      completedAt: existing.completedAt,
    });
    return;
  }

  const completedAt = new Date().toISOString();
  verifiedQrTokens.set(normalizedToken, {
    actorId: parsed.data.actorId,
    completedAt,
  });

  res.json({
    ok: true,
    idempotentReplay: false,
    status: 'COMPLETED',
    qrCodeToken: normalizedToken,
    completedAt,
  });
});

const stripeWebhookSchema = z.object({
  id: z.string().trim().min(4),
  type: z.enum([
    'customer.subscription.created',
    'customer.subscription.updated',
    'customer.subscription.deleted',
  ]),
  data: z.object({
    object: z.object({
      plan: z.enum(['FREE', 'PRO', 'ENTERPRISE']),
      customerId: z.string().optional(),
    }),
  }),
});

/**
 * Mirrors POST /api/webhooks/stripe with signature presence check + DB idempotency lock.
 */
app.post('/api/webhooks/stripe', (req, res) => {
  const signature = req.header('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  // Enforce strict signature header when STRIPE_WEBHOOK_SECRET is configured
  if (webhookSecret && !signature) {
    res.status(400).json({ error: 'En-tête stripe-signature manquant' });
    return;
  }

  const parsed = stripeWebhookSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Charge utile Stripe invalide', details: parsed.error.flatten() });
    return;
  }

  const { id: eventId, type: eventType, data } = parsed.data;
  if (processedStripeEvents.has(eventId)) {
    res.json({
      received: true,
      idempotentReplay: true,
      eventId,
      status: 'DUPLICATE_SKIPPED',
    });
    return;
  }

  processedStripeEvents.add(eventId);
  const nextPlan = eventType === 'customer.subscription.deleted' ? 'FREE' : data.object.plan;

  res.json({
    received: true,
    idempotentReplay: false,
    eventId,
    eventType,
    subscriptionPlan: nextPlan,
    status: 'PROCESSED',
    processedAt: new Date().toISOString(),
  });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AgroFlux server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AgroFlux server:', err);
  process.exit(1);
});
