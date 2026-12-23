import { useMemo, useState, type FormEvent } from 'react';
import { QrCode, X } from 'lucide-react';
import type {
  AlertLevel,
  MarketplaceListing,
  ProductCategory,
  Reservation,
} from '../types/agroflux';
import {
  CATEGORY_LABELS,
  calculatePlatformFee,
  estimateCo2AvoidedKg,
  formatFcfa,
  formatKg,
  getAlertLevel,
  getAlertMeta,
  getDaysUntilExpiry,
} from '../lib/pricing-engine';
import { ResilientImage } from './ResilientImage';

interface BuyerMarketplaceProps {
  listings: MarketplaceListing[];
  reservations: Reservation[];
  onReserve: (
    listingId: string,
    quantityKg: number,
    buyerName: string
  ) => { ok: boolean; error?: string; reservation?: Reservation };
  onOpenVoucher: (reservation: Reservation) => void;
}

type MarketSubTab = 'catalog' | 'reservations';

export function BuyerMarketplace({
  listings,
  reservations,
  onReserve,
  onOpenVoucher,
}: BuyerMarketplaceProps) {
  const [subTab, setSubTab] = useState<MarketSubTab>('catalog');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | AlertLevel>('ALL');
  const [onlyDonations, setOnlyDonations] = useState(false);

  // Atomic reservation modal state
  const [selectedListing, setSelectedListing] = useState<MarketplaceListing | null>(null);
  const [reserveQty, setReserveQty] = useState('50');
  const [buyerName, setBuyerName] = useState('Atelier Transformation Niger');
  const [reserveError, setReserveError] = useState<string | null>(null);

  const filteredListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings
      .filter((l) => l.remainingQuantityKg > 0)
      .filter((l) => {
        if (categoryFilter !== 'ALL' && l.category !== categoryFilter) return false;
        if (onlyDonations && !l.isDonation) return false;
        const level = getAlertLevel(l.expiryDate);
        if (urgencyFilter !== 'ALL' && level !== urgencyFilter) return false;
        if (
          q &&
          !l.title.toLowerCase().includes(q) &&
          !l.supplierName.toLowerCase().includes(q) &&
          !l.city.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => getDaysUntilExpiry(a.expiryDate) - getDaysUntilExpiry(b.expiryDate));
  }, [listings, categoryFilter, onlyDonations, urgencyFilter, search]);

  const openReserveModal = (listing: MarketplaceListing) => {
    setSelectedListing(listing);
    setReserveQty(String(Math.min(50, listing.remainingQuantityKg)));
    setReserveError(null);
  };

  const handleReserveSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    if (!buyerName.trim()) {
      setReserveError("Veuillez saisir le nom de votre organisation ou ONG.");
      return;
    }
    const qty = Number(reserveQty);
    const result = onReserve(selectedListing.id, qty, buyerName.trim());
    if (!result.ok) {
      setReserveError(result.error ?? 'Réservation impossible.');
      return;
    }
    setSelectedListing(null);
    if (result.reservation) {
      onOpenVoucher(result.reservation);
    }
  };

  const previewFee = useMemo(() => {
    if (!selectedListing) return null;
    const qty = Math.max(0, Number(reserveQty) || 0);
    const gross = selectedListing.isDonation
      ? 0
      : qty * selectedListing.finalUnitPriceFcfa;
    return {
      qty,
      fee: calculatePlatformFee(gross, selectedListing.supplierPlan, selectedListing.isDonation),
      co2: estimateCo2AvoidedKg(selectedListing.category, qty),
    };
  }, [selectedListing, reserveQty]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Marketplace B2B temps réel
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Surplus remisés et dons solidaires à Bamako et Kati · Réservation atomique anti-double-booking
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start"
          role="tablist"
          aria-label="Vue marketplace"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'catalog'}
            onClick={() => setSubTab('catalog')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'catalog' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Offres ({filteredListings.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'reservations'}
            onClick={() => setSubTab('reservations')}
            className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              subTab === 'reservations' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Mes réservations ({reservations.length})
          </button>
        </div>
      </div>

      {subTab === 'catalog' ? (
        <>
          {/* Filters */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
            <input
              type="search"
              aria-label="Rechercher une offre"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Produit, fournisseur, ville..."
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
            />
            <select
              aria-label="Filtrer par catégorie"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | ProductCategory)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
            >
              <option value="ALL">Toutes catégories</option>
              {(Object.keys(CATEGORY_LABELS) as ProductCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
            <select
              aria-label="Filtrer par urgence DLC"
              value={urgencyFilter}
              onChange={(e) => setUrgencyFilter(e.target.value as 'ALL' | AlertLevel)}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
            >
              <option value="ALL">Toutes urgences DLC</option>
              <option value="URGENT">Urgent (&lt; 48 h)</option>
              <option value="WARNING">À écouler (3–7 j)</option>
              <option value="SAFE">Stock sain (&gt; 7 j)</option>
            </select>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 px-2 select-none">
              <input
                type="checkbox"
                checked={onlyDonations}
                onChange={(e) => setOnlyDonations(e.target.checked)}
                className="w-4 h-4 accent-emerald-700 rounded"
              />
              Dons solidaires uniquement (0%)
            </label>
          </div>

          {/* Listing Grid */}
          {filteredListings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl py-14 px-6 text-center">
              <p className="text-sm font-medium text-slate-900">
                Aucune offre disponible avec ces critères.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryFilter('ALL');
                  setUrgencyFilter('ALL');
                  setOnlyDonations(false);
                }}
                className="mt-4 px-4 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                Réinitialiser les filtres
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {filteredListings.map((listing) => {
                const alertLevel = getAlertLevel(listing.expiryDate);
                const meta = getAlertMeta(alertLevel);
                const days = getDaysUntilExpiry(listing.expiryDate);
                const percentLeft = Math.round(
                  (listing.remainingQuantityKg / listing.initialQuantityKg) * 100
                );

                return (
                  <article
                    key={listing.id}
                    className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="flex flex-col flex-1">
                      <div className="aspect-[4/3] w-full bg-slate-100 overflow-hidden shrink-0">
                        <ResilientImage
                          src={listing.imageUrl}
                          alt={listing.title}
                          fallbackLabel={CATEGORY_LABELS[listing.category]}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-5 flex flex-col flex-1">
                        <div>
                          <p className="text-xs font-medium text-slate-500">
                            {CATEGORY_LABELS[listing.category]} · {listing.city} ·{' '}
                            <span className={meta.textClass}>
                              {meta.shortLabel} ({days <= 0 ? "Aujourd'hui" : `J-${days}`})
                            </span>
                          </p>
                          <h2 className="mt-1.5 text-base font-bold text-slate-900 leading-snug">
                            {listing.title}
                          </h2>
                          <p className="mt-1 text-xs text-slate-500">
                            {listing.supplierName} · Plan {listing.supplierPlan}
                          </p>
                        </div>

                        <div className="mt-auto pt-4">
                          <div className="pt-4 border-t border-slate-100 flex items-baseline justify-between gap-2">
                            <div>
                              {listing.isDonation ? (
                                <p className="text-lg font-extrabold text-emerald-700 font-mono">
                                  Don gratuit
                                </p>
                              ) : (
                                <div className="flex items-baseline gap-2">
                                  <span className="text-lg font-extrabold text-slate-900 font-mono tabular-nums">
                                    {formatFcfa(listing.finalUnitPriceFcfa)}
                                    <span className="text-xs font-sans font-normal text-slate-500">/kg</span>
                                  </span>
                                  {listing.discountPercent > 0 && (
                                    <span className="text-xs text-slate-400 line-through font-mono tabular-nums">
                                      {formatFcfa(listing.originalUnitPriceFcfa)}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                            <span className="text-xs font-semibold font-mono tabular-nums text-emerald-800">
                              {listing.isDonation ? '0% comm.' : `-${listing.discountPercent}%`}
                            </span>
                          </div>

                          <div className="mt-3">
                            <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                              <span>Disponible</span>
                              <span className="font-mono tabular-nums font-medium text-slate-900">
                                {formatKg(listing.remainingQuantityKg)} / {formatKg(listing.initialQuantityKg)}
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-emerald-600 rounded-full"
                                style={{ width: `${Math.max(4, Math.min(100, percentLeft))}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="px-5 pb-5">
                      <button
                        type="button"
                        onClick={() => openReserveModal(listing)}
                        className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {listing.isDonation ? 'Réserver ce don' : 'Réserver ce lot'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Reservations Tab */
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="py-3 px-4">Réservation &amp; lot</th>
                  <th className="py-3 px-4">Acheteur / ONG</th>
                  <th className="py-3 px-4 text-right">Quantité</th>
                  <th className="py-3 px-4 text-right">Montant</th>
                  <th className="py-3 px-4 text-right">Commission</th>
                  <th className="py-3 px-4">Statut</th>
                  <th className="py-3 px-4 text-right">Bon QR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-4 text-center text-slate-500">
                      Aucune réservation enregistrée pour le moment.
                    </td>
                  </tr>
                ) : (
                  reservations.map((res) => (
                    <tr key={res.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-900">{res.listingTitle}</p>
                        <p className="text-xs font-mono text-slate-500 mt-0.5">{res.qrCodeToken}</p>
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">{res.buyerName}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatKg(res.quantityKg)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {res.isDonation ? 'Don (0 FCFA)' : formatFcfa(res.grossAmountFcfa)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {Math.round(res.platformFeeRate * 100)}% ({formatFcfa(res.platformFeeFcfa)})
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            res.status === 'COMPLETED' ? 'text-emerald-800' : 'text-amber-800'
                          }`}
                        >
                          {res.status === 'COMPLETED' ? 'Retrait validé' : 'En attente QR'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenVoucher(res)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          Afficher QR
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Atomic Reservation Modal */}
      {selectedListing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reserve-modal-title"
          onClick={() => setSelectedListing(null)}
        >
          <div
            className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Réservation atomique · Stock disponible :{' '}
                  <span className="font-mono tabular-nums">{formatKg(selectedListing.remainingQuantityKg)}</span>
                </p>
                <h2 id="reserve-modal-title" className="text-lg font-bold text-slate-900 mt-0.5">
                  {selectedListing.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                aria-label="Fermer la réservation"
                className="p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleReserveSubmit} className="p-6 space-y-4" noValidate>
              <div>
                <label htmlFor="res-buyer" className="block text-xs font-semibold text-slate-700 mb-1">
                  Organisation acheteuse / ONG *
                </label>
                <input
                  id="res-buyer"
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                />
              </div>

              <div>
                <label htmlFor="res-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                  Quantité à réserver (kg) *
                </label>
                <input
                  id="res-qty"
                  type="number"
                  min="1"
                  max={selectedListing.remainingQuantityKg}
                  step="1"
                  value={reserveQty}
                  onChange={(e) => setReserveQty(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                />
              </div>

              {previewFee && (
                <dl className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-slate-500">Montant brut</dt>
                    <dd className="font-mono tabular-nums font-semibold text-slate-900">
                      {selectedListing.isDonation
                        ? '0 FCFA (Don solidaire)'
                        : formatFcfa(previewFee.fee.grossAmountFcfa)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-slate-500">
                      Commission ({Math.round(previewFee.fee.platformFeeRate * 100)}% · Plan {selectedListing.supplierPlan})
                    </dt>
                    <dd className="font-mono tabular-nums text-slate-700">
                      {formatFcfa(previewFee.fee.platformFeeFcfa)}
                    </dd>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-slate-200">
                    <dt className="text-slate-600 font-medium">Impact CO₂ estimé</dt>
                    <dd className="font-mono tabular-nums font-semibold text-emerald-700">
                      {formatKg(previewFee.co2)} évités
                    </dd>
                  </div>
                </dl>
              )}

              {reserveError && (
                <p className="text-xs font-medium text-rose-700" role="alert">
                  {reserveError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedListing(null)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
                >
                  Confirmer et générer le QR
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
