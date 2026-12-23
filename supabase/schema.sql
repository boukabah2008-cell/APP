-- =============================================================================
-- AgroFlux B2B SaaS — PostgreSQL / Supabase Migration Complète
-- Inclut : Tables, Index, Helper RLS get_my_role(), Row Level Security strict,
--          RPC atomique anti-double-booking & RPC idempotente de retrait QR.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Types ENUM
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('SUPPLIER', 'BUYER', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE subscription_plan AS ENUM ('FREE', 'PRO', 'ENTERPRISE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE product_category AS ENUM ('FRUITS', 'LEGUMES', 'CEREALES', 'LAITIERS', 'TRANSFORMES');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE reservation_status AS ENUM ('PENDING_PICKUP', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2. Tables principales
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  organization_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  city TEXT NOT NULL DEFAULT 'Bamako',
  district TEXT,
  role user_role NOT NULL DEFAULT 'BUYER',
  subscription_plan subscription_plan NOT NULL DEFAULT 'FREE',
  stripe_customer_id TEXT UNIQUE,
  stripe_subscription_id TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  warehouse_name TEXT NOT NULL,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  category product_category NOT NULL,
  quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg >= 0),
  unit_price_fcfa INTEGER NOT NULL CHECK (unit_price_fcfa >= 0),
  expiry_date DATE NOT NULL,
  notes TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_supplier_expiry
  ON public.inventory_items(supplier_id, expiry_date);

CREATE TABLE IF NOT EXISTS public.marketplace_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inventory_item_id UUID NOT NULL UNIQUE REFERENCES public.inventory_items(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category product_category NOT NULL,
  city TEXT NOT NULL DEFAULT 'Bamako',
  district TEXT,
  initial_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (initial_quantity_kg > 0),
  remaining_quantity_kg NUMERIC(12, 2) NOT NULL CHECK (remaining_quantity_kg >= 0),
  original_unit_price_fcfa INTEGER NOT NULL CHECK (original_unit_price_fcfa >= 0),
  final_unit_price_fcfa INTEGER NOT NULL CHECK (final_unit_price_fcfa >= 0),
  discount_percent INTEGER NOT NULL CHECK (discount_percent BETWEEN 0 AND 100),
  is_donation BOOLEAN NOT NULL DEFAULT FALSE,
  expiry_date DATE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_listings_active_expiry
  ON public.marketplace_listings(is_active, expiry_date)
  WHERE remaining_quantity_kg > 0;

CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.marketplace_listings(id) ON DELETE RESTRICT,
  inventory_item_id UUID NOT NULL REFERENCES public.inventory_items(id) ON DELETE RESTRICT,
  supplier_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg > 0),
  unit_price_fcfa INTEGER NOT NULL CHECK (unit_price_fcfa >= 0),
  gross_amount_fcfa INTEGER NOT NULL CHECK (gross_amount_fcfa >= 0),
  platform_fee_rate NUMERIC(5, 4) NOT NULL CHECK (platform_fee_rate BETWEEN 0 AND 0.25),
  platform_fee INTEGER NOT NULL CHECK (platform_fee >= 0),
  net_supplier_fcfa INTEGER NOT NULL CHECK (net_supplier_fcfa >= 0),
  is_donation BOOLEAN NOT NULL DEFAULT FALSE,
  co2_avoided_kg NUMERIC(12, 2) NOT NULL DEFAULT 0,
  qr_code_token TEXT NOT NULL UNIQUE,
  status reservation_status NOT NULL DEFAULT 'PENDING_PICKUP',
  pickup_location TEXT NOT NULL,
  verified_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_reservations_qr_token ON public.reservations(qr_code_token);
CREATE INDEX IF NOT EXISTS idx_reservations_supplier ON public.reservations(supplier_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_reservations_buyer ON public.reservations(buyer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.impact_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role user_role NOT NULL,
  period_month TEXT NOT NULL, -- format YYYY-MM
  food_saved_kg NUMERIC(14, 2) NOT NULL DEFAULT 0,
  co2_avoided_kg NUMERIC(14, 2) NOT NULL DEFAULT 0,
  revenue_recovered_fcfa BIGINT NOT NULL DEFAULT 0,
  donations_kg NUMERIC(14, 2) NOT NULL DEFAULT 0,
  platform_fees_fcfa BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, period_month)
);

CREATE TABLE IF NOT EXISTS public.stripe_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Helper de rôle pour les politiques RLS (SECURITY DEFINER stable)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.users WHERE id = auth.uid();
$$;

-- 4. Activation et politiques Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marketplace_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.impact_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stripe_webhook_events ENABLE ROW LEVEL SECURITY;

-- users : lecture/MAJ de son propre profil ; ADMIN lit tout
CREATE POLICY users_select_self ON public.users
  FOR SELECT USING (id = auth.uid() OR public.get_my_role() = 'ADMIN');

CREATE POLICY users_update_self ON public.users
  FOR UPDATE USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- inventory_items : strictement privé au fournisseur propriétaire
CREATE POLICY inventory_owner_all ON public.inventory_items
  FOR ALL USING (supplier_id = auth.uid() OR public.get_my_role() = 'ADMIN')
  WITH CHECK (supplier_id = auth.uid() OR public.get_my_role() = 'ADMIN');

-- marketplace_listings : visible par tous les authentifiés si actif, écriture par le fournisseur propriétaire
CREATE POLICY listings_read_active ON public.marketplace_listings
  FOR SELECT USING (is_active = TRUE OR supplier_id = auth.uid() OR public.get_my_role() = 'ADMIN');

CREATE POLICY listings_write_owner ON public.marketplace_listings
  FOR ALL USING (supplier_id = auth.uid() OR public.get_my_role() = 'ADMIN')
  WITH CHECK (supplier_id = auth.uid() OR public.get_my_role() = 'ADMIN');

-- reservations : visibles uniquement par l'acheteur, le fournisseur concerné ou ADMIN
CREATE POLICY reservations_select_parties ON public.reservations
  FOR SELECT USING (
    buyer_id = auth.uid()
    OR supplier_id = auth.uid()
    OR public.get_my_role() = 'ADMIN'
  );

-- impact_metrics : lecture de ses propres indicateurs
CREATE POLICY impact_select_self ON public.impact_metrics
  FOR SELECT USING (user_id = auth.uid() OR public.get_my_role() = 'ADMIN');

-- stripe_webhook_events : accès strictement réservé au service_role (aucune policy publique)
REVOKE ALL ON public.stripe_webhook_events FROM anon, authenticated;

-- 5. RPC atomique anti-double-booking avec verrou FOR UPDATE & calcul serveur de platform_fee
CREATE OR REPLACE FUNCTION public.create_reservation_atomic(
  p_listing_id UUID,
  p_quantity NUMERIC,
  p_qr_token TEXT
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_listing public.marketplace_listings%ROWTYPE;
  v_supplier_plan subscription_plan;
  v_fee_rate NUMERIC(5, 4);
  v_gross INTEGER;
  v_fee INTEGER;
  v_net INTEGER;
  v_co2_factor NUMERIC(6, 2);
  v_reservation public.reservations%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'La quantité réservée doit être supérieure à 0';
  END IF;

  -- Verrou exclusif FOR UPDATE sur la ligne marketplace_listings
  SELECT * INTO v_listing
  FROM public.marketplace_listings
  WHERE id = p_listing_id AND is_active = TRUE
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Offre introuvable ou inactive';
  END IF;

  IF v_listing.remaining_quantity_kg < p_quantity THEN
    RAISE EXCEPTION 'Stock insuffisant (% kg disponibles)', v_listing.remaining_quantity_kg;
  END IF;

  -- Récupération côté serveur du plan d'abonnement fournisseur (jamais fourni par le client)
  SELECT subscription_plan INTO v_supplier_plan
  FROM public.users
  WHERE id = v_listing.supplier_id;

  IF v_listing.is_donation THEN
    v_gross := 0;
    v_fee_rate := 0;
    v_fee := 0;
    v_net := 0;
  ELSE
    v_fee_rate := CASE v_supplier_plan
      WHEN 'FREE' THEN 0.08
      WHEN 'PRO' THEN 0.04
      WHEN 'ENTERPRISE' THEN 0.02
      ELSE 0.08
    END;
    v_gross := ROUND(p_quantity * v_listing.final_unit_price_fcfa);
    v_fee := ROUND(v_gross * v_fee_rate);
    v_net := v_gross - v_fee;
  END IF;

  v_co2_factor := CASE v_listing.category
    WHEN 'FRUITS' THEN 1.1
    WHEN 'LEGUMES' THEN 0.9
    WHEN 'CEREALES' THEN 1.6
    WHEN 'LAITIERS' THEN 4.8
    WHEN 'TRANSFORMES' THEN 2.2
    ELSE 1.0
  END;

  UPDATE public.marketplace_listings
  SET remaining_quantity_kg = remaining_quantity_kg - p_quantity
  WHERE id = v_listing.id;

  INSERT INTO public.reservations (
    listing_id, inventory_item_id, supplier_id, buyer_id,
    quantity_kg, unit_price_fcfa, gross_amount_fcfa,
    platform_fee_rate, platform_fee, net_supplier_fcfa,
    is_donation, co2_avoided_kg, qr_code_token,
    status, pickup_location
  )
  VALUES (
    v_listing.id, v_listing.inventory_item_id, v_listing.supplier_id, auth.uid(),
    p_quantity, v_listing.final_unit_price_fcfa, v_gross,
    v_fee_rate, v_fee, v_net,
    v_listing.is_donation, ROUND(p_quantity * v_co2_factor, 2), p_qr_token,
    'PENDING_PICKUP', COALESCE(v_listing.district || ', ' || v_listing.city, v_listing.city)
  )
  RETURNING * INTO v_reservation;

  RETURN v_reservation;
END;
$$;

-- 6. RPC idempotente de finalisation de retrait QR Code + incrément impact_metrics
CREATE OR REPLACE FUNCTION public.finalize_reservation_pickup(
  p_qr_token TEXT,
  p_actor_id UUID
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res public.reservations%ROWTYPE;
  v_actor_role user_role;
  v_month TEXT := TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
BEGIN
  SELECT role INTO v_actor_role FROM public.users WHERE id = p_actor_id;

  SELECT * INTO v_res
  FROM public.reservations
  WHERE UPPER(qr_code_token) = UPPER(TRIM(p_qr_token))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Réservation introuvable pour ce QR Code';
  END IF;

  IF v_res.supplier_id <> p_actor_id AND v_actor_role <> 'ADMIN' THEN
    RAISE EXCEPTION 'Seul le fournisseur propriétaire peut valider ce retrait';
  END IF;

  IF v_res.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Réservation annulée';
  END IF;

  -- Idempotence stricte : aucun double comptage si déjà COMPLETED
  IF v_res.status = 'COMPLETED' THEN
    RETURN v_res;
  END IF;

  UPDATE public.reservations
  SET status = 'COMPLETED',
      verified_by = p_actor_id,
      completed_at = NOW()
  WHERE id = v_res.id
  RETURNING * INTO v_res;

  UPDATE public.inventory_items
  SET quantity_kg = GREATEST(0, quantity_kg - v_res.quantity_kg),
      updated_at = NOW()
  WHERE id = v_res.inventory_item_id;

  -- Incrément impact fournisseur
  INSERT INTO public.impact_metrics (
    user_id, role, period_month, food_saved_kg, co2_avoided_kg,
    revenue_recovered_fcfa, donations_kg, platform_fees_fcfa
  ) VALUES (
    v_res.supplier_id, 'SUPPLIER', v_month, v_res.quantity_kg, v_res.co2_avoided_kg,
    v_res.net_supplier_fcfa, CASE WHEN v_res.is_donation THEN v_res.quantity_kg ELSE 0 END, v_res.platform_fee
  )
  ON CONFLICT (user_id, period_month) DO UPDATE SET
    food_saved_kg = public.impact_metrics.food_saved_kg + EXCLUDED.food_saved_kg,
    co2_avoided_kg = public.impact_metrics.co2_avoided_kg + EXCLUDED.co2_avoided_kg,
    revenue_recovered_fcfa = public.impact_metrics.revenue_recovered_fcfa + EXCLUDED.revenue_recovered_fcfa,
    donations_kg = public.impact_metrics.donations_kg + EXCLUDED.donations_kg,
    platform_fees_fcfa = public.impact_metrics.platform_fees_fcfa + EXCLUDED.platform_fees_fcfa,
    updated_at = NOW();

  -- Incrément impact acheteur / ONG
  INSERT INTO public.impact_metrics (
    user_id, role, period_month, food_saved_kg, co2_avoided_kg,
    revenue_recovered_fcfa, donations_kg, platform_fees_fcfa
  ) VALUES (
    v_res.buyer_id, 'BUYER', v_month, v_res.quantity_kg, v_res.co2_avoided_kg,
    0, CASE WHEN v_res.is_donation THEN v_res.quantity_kg ELSE 0 END, 0
  )
  ON CONFLICT (user_id, period_month) DO UPDATE SET
    food_saved_kg = public.impact_metrics.food_saved_kg + EXCLUDED.food_saved_kg,
    co2_avoided_kg = public.impact_metrics.co2_avoided_kg + EXCLUDED.co2_avoided_kg,
    donations_kg = public.impact_metrics.donations_kg + EXCLUDED.donations_kg,
    updated_at = NOW();

  RETURN v_res;
END;
$$;
