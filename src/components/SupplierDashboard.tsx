import { useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Plus,
  QrCode,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AlertLevel,
  InventoryItem,
  ListingMode,
  ProductCategory,
  Reservation,
  UserProfile,
} from '../types/agroflux';
import {
  CATEGORY_LABELS,
  PLAN_DEFINITIONS,
  addDaysIso,
  computeDynamicPricing,
  formatFcfa,
  formatKg,
  getAlertLevel,
  getAlertMeta,
  getDaysUntilExpiry,
} from '../lib/pricing-engine';
import type { AddInventoryInput } from '../lib/store-logic';

interface SupplierDashboardProps {
  user: UserProfile;
  inventory: InventoryItem[];
  reservations: Reservation[];
  onAddLot: (input: AddInventoryInput) => { ok: boolean; error?: string };
  onPublishLot: (inventoryItemId: string, mode: ListingMode) => void;
  onRemoveLot: (inventoryItemId: string) => void;
  onVerifyQr: (qrCodeToken: string) => Promise<{ ok: boolean; message: string }>;
  onOpenVoucher: (reservation: Reservation) => void;
}

type FilterLevel = 'ALL' | AlertLevel;

export function SupplierDashboard({
  user,
  inventory,
  reservations,
  onAddLot,
  onPublishLot,
  onRemoveLot,
  onVerifyQr,
  onOpenVoucher,
}: SupplierDashboardProps) {
  const [filterLevel, setFilterLevel] = useState<FilterLevel>('ALL');
  const [search, setSearch] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // QR verification state
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);

  // Add lot form state
  const [lotName, setLotName] = useState('');
  const [lotSku, setLotSku] = useState('');
  const [lotCategory, setLotCategory] = useState<ProductCategory>('FRUITS');
  const [lotQty, setLotQty] = useState('150');
  const [lotPrice, setLotPrice] = useState('600');
  const [lotExpiry, setLotExpiry] = useState(addDaysIso(3));
  const [lotWarehouse, setLotWarehouse] = useState('Chambre froide Sotuba B');
  const [lotNotes, setLotNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const enrichedItems = useMemo(() => {
    return inventory
      .map((item) => {
        const alertLevel = getAlertLevel(item.expiryDate);
        const daysRemaining = getDaysUntilExpiry(item.expiryDate);
        const pricing = computeDynamicPricing(
          item.category,
          item.unitPriceFcfa,
          item.expiryDate
        );
        return { item, alertLevel, daysRemaining, pricing };
      })
      .sort((a, b) => a.daysRemaining - b.daysRemaining);
  }, [inventory]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedItems.filter(({ item, alertLevel }) => {
      if (filterLevel !== 'ALL' && alertLevel !== filterLevel) return false;
      if (
        q &&
        !item.name.toLowerCase().includes(q) &&
        !item.sku.toLowerCase().includes(q) &&
        !item.warehouseName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [enrichedItems, filterLevel, search]);

  const kpis = useMemo(() => {
    const activeLots = enrichedItems.filter(({ alertLevel }) => alertLevel !== 'EXPIRED').length;
    const atRiskKg = enrichedItems
      .filter(({ alertLevel }) => alertLevel === 'URGENT' || alertLevel === 'WARNING')
      .reduce((acc, { item }) => acc + item.quantityKg, 0);
    const totalStockValueFcfa = enrichedItems
      .filter(({ alertLevel }) => alertLevel !== 'EXPIRED')
      .reduce((acc, { item }) => acc + item.quantityKg * item.unitPriceFcfa, 0);
    const publishedCount = inventory.filter((i) => i.isPublished).length;
    return { activeLots, atRiskKg, totalStockValueFcfa, publishedCount };
  }, [enrichedItems, inventory]);

  const pendingPickups = useMemo(
    () => reservations.filter((r) => r.status === 'PENDING_PICKUP'),
    [reservations]
  );

  const plan = PLAN_DEFINITIONS[user.subscriptionPlan];

  const handleAddSubmit = (e: FormEvent) => {
    e.preventDefault();
    const res = onAddLot({
      name: lotName,
      sku: lotSku,
      category: lotCategory,
      quantityKg: Number(lotQty),
      unitPriceFcfa: Number(lotPrice),
      expiryDate: lotExpiry,
      warehouseName: lotWarehouse,
      notes: lotNotes,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Impossible d’ajouter ce lot.');
      return;
    }
    setFormError(null);
    setLotName('');
    setLotSku('');
    setLotNotes('');
    setShowAddModal(false);
  };

  const handleQrSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!qrInput.trim()) {
      setQrFeedback({ ok: false, message: 'Saisissez un code QR à vérifier.' });
      return;
    }
    setQrLoading(true);
    const result = await onVerifyQr(qrInput.trim());
    setQrFeedback(result);
    if (result.ok) setQrInput('');
    setQrLoading(false);
  };

  const countsByLevel = useMemo(() => {
    const counts: Record<FilterLevel, number> = {
      ALL: enrichedItems.length,
      URGENT: 0,
      WARNING: 0,
      SAFE: 0,
      EXPIRED: 0,
    };
    for (const row of enrichedItems) {
      counts[row.alertLevel]++;
    }
    return counts;
  }, [enrichedItems]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Gestion des stocks &amp; alertes DLC
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user.organizationName} · Commission actuelle {Math.round(plan.commissionRate * 100)}% ({plan.name}) · 0% sur les dons
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Ajouter un lot
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Lots actifs</p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {kpis.activeLots}
            {plan.monthlyLotLimit !== null && (
              <span className="text-sm font-normal text-slate-400"> / {plan.monthlyLotLimit}</span>
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis.publishedCount} publiés sur la marketplace
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Stock à risque (&le; 7 j)</p>
          <p className="mt-2 text-2xl font-extrabold text-rose-700 font-mono tabular-nums">
            {formatKg(kpis.atRiskKg)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {countsByLevel.URGENT} urgent{countsByLevel.URGENT > 1 ? 's' : ''} · {countsByLevel.WARNING} à surveiller
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Valeur brute en stock</p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {formatFcfa(kpis.totalStockValueFcfa)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Hors lots expirés</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Retraits QR en attente</p>
          <p className="mt-2 text-2xl font-extrabold text-amber-700 font-mono tabular-nums">
            {pendingPickups.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">À valider au quai de retrait</p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
          role="tablist"
          aria-label="Filtrer par alerte DLC"
        >
          {(
            [
              { id: 'ALL', label: `Tous (${countsByLevel.ALL})` },
              { id: 'URGENT', label: `Urgent (${countsByLevel.URGENT})` },
              { id: 'WARNING', label: `Attention (${countsByLevel.WARNING})` },
              { id: 'SAFE', label: `Sain (${countsByLevel.SAFE})` },
              { id: 'EXPIRED', label: `Expiré (${countsByLevel.EXPIRED})` },
            ] as { id: FilterLevel; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filterLevel === tab.id}
              onClick={() => setFilterLevel(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filterLevel === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="search"
          aria-label="Rechercher un lot, SKU ou entrepôt"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher un lot, SKU, entrepôt..."
          className="w-full md:w-72 px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
        />
      </div>

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <tr>
                <th className="py-3 px-4">Lot &amp; entrepôt</th>
                <th className="py-3 px-4">Statut DLC</th>
                <th className="py-3 px-4 text-right">Quantité</th>
                <th className="py-3 px-4 text-right">Prix / kg</th>
                <th className="py-3 px-4">Conseil tarifaire</th>
                <th className="py-3 px-4 text-right">Publication 1 clic</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-slate-500">
                    Aucun lot ne correspond à ce filtre. Essayez un autre statut ou ajoutez un lot.
                  </td>
                </tr>
              ) : (
                filteredItems.map(({ item, alertLevel, daysRemaining, pricing }) => {
                  const meta = getAlertMeta(alertLevel);
                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-4 min-w-[220px]">
                        <p className="font-semibold text-slate-900">{item.name}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">{item.sku}</span> · {CATEGORY_LABELS[item.category]} · {item.warehouseName}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-xs font-semibold border rounded ${meta.bgClass} ${meta.textClass} ${meta.borderClass}`}
                        >
                          {meta.shortLabel} ·{' '}
                          <span className="font-mono tabular-nums">
                            {daysRemaining < 0
                              ? `${daysRemaining} j`
                              : daysRemaining === 0
                              ? "Aujourd'hui"
                              : `J-${daysRemaining}`}
                          </span>
                        </span>
                        <p className="text-[11px] font-mono tabular-nums text-slate-400 mt-1">
                          {item.expiryDate}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                        {formatKg(item.quantityKg)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                        {formatFcfa(item.unitPriceFcfa)}
                      </td>
                      <td className="py-3.5 px-4 min-w-[180px]">
                        {item.isPublished ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Publié sur la marketplace
                          </span>
                        ) : (
                          <p className="text-xs text-slate-600">
                            {alertLevel === 'EXPIRED'
                              ? 'Retrait sanitaire requis'
                              : pricing.suggestedDiscountPercent === 0
                              ? 'Tarif normal (0%)'
                              : `Suggéré : -${pricing.suggestedDiscountPercent}% (${formatFcfa(pricing.suggestedUnitPriceFcfa)}/kg)`}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {alertLevel === 'EXPIRED' ? (
                          <button
                            type="button"
                            onClick={() => onRemoveLot(item.id)}
                            aria-label={`Retirer le lot expiré ${item.name}`}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Retirer
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onPublishLot(item.id, 'DISCOUNT_30')}
                              aria-label={`Publier ${item.name} à moins 30 pourcent`}
                              className="px-2.5 py-1.5 text-xs font-semibold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors font-mono tabular-nums"
                            >
                              -30%
                            </button>
                            <button
                              type="button"
                              onClick={() => onPublishLot(item.id, 'DISCOUNT_60')}
                              aria-label={`Publier ${item.name} à moins 60 pourcent`}
                              className="px-2.5 py-1.5 text-xs font-semibold text-rose-900 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-md transition-colors font-mono tabular-nums"
                            >
                              -60%
                            </button>
                            <button
                              type="button"
                              onClick={() => onPublishLot(item.id, 'DONATION')}
                              aria-label={`Publier ${item.name} en don gratuit`}
                              className="px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors"
                            >
                              Don
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* QR Pickup Verification Section */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <QrCode className="w-4 h-4 text-emerald-700" aria-hidden="true" />
              Validation de retrait par QR Code
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Vérifiez le code affiché sur le bon numérique de l&apos;acheteur ou de l&apos;ONG. La transaction passe en <code className="font-mono text-xs bg-slate-100 px-1 py-0.5 rounded">COMPLETED</code> de façon idempotente.
            </p>
            <form onSubmit={handleQrSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                aria-label="Code QR à valider"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value.toUpperCase())}
                placeholder="Ex. AFX-MNG1-K7P4Q2"
                className="flex-1 px-3.5 py-2 text-sm font-mono uppercase bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
              />
              <button
                type="submit"
                disabled={qrLoading}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                {qrLoading ? 'Validation...' : 'Valider le retrait'}
              </button>
            </form>
            {qrFeedback && (
              <p
                role="status"
                className={`mt-3 text-xs font-medium ${
                  qrFeedback.ok ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {qrFeedback.message}
              </p>
            )}
          </div>

          <div className="lg:col-span-6 lg:border-l lg:border-slate-200 lg:pl-6">
            <h3 className="text-xs font-semibold text-slate-500">
              Retraits en attente ({pendingPickups.length})
            </h3>
            {pendingPickups.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                Tous les retraits planifiés ont été validés.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {pendingPickups.slice(0, 4).map((res) => (
                  <li key={res.id} className="py-2.5 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {res.listingTitle}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {res.buyerName} · <span className="font-mono tabular-nums">{formatKg(res.quantityKg)}</span> ·{' '}
                        <code className="font-mono text-slate-700">{res.qrCodeToken}</code>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenVoucher(res)}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 underline underline-offset-4"
                    >
                      Voir QR
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {/* Add Lot Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-lot-title"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 id="add-lot-title" className="text-lg font-bold text-slate-900">
                Enregistrer un nouveau lot
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Fermer le formulaire"
                className="p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-6 space-y-4" noValidate>
              <div>
                <label htmlFor="lot-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Désignation du lot *
                </label>
                <input
                  id="lot-name"
                  type="text"
                  value={lotName}
                  onChange={(e) => setLotName(e.target.value)}
                  placeholder="Ex. Mangues Amélie calibre moyen"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="lot-category" className="block text-xs font-semibold text-slate-700 mb-1">
                    Catégorie
                  </label>
                  <select
                    id="lot-category"
                    value={lotCategory}
                    onChange={(e) => setLotCategory(e.target.value as ProductCategory)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  >
                    {(Object.keys(CATEGORY_LABELS) as ProductCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {CATEGORY_LABELS[cat]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="lot-sku" className="block text-xs font-semibold text-slate-700 mb-1">
                    Référence SKU
                  </label>
                  <input
                    id="lot-sku"
                    type="text"
                    value={lotSku}
                    onChange={(e) => setLotSku(e.target.value)}
                    placeholder="Ex. MNG-AME-301"
                    className="w-full px-3.5 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="lot-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                    Quantité (kg) *
                  </label>
                  <input
                    id="lot-qty"
                    type="number"
                    min="1"
                    step="0.5"
                    value={lotQty}
                    onChange={(e) => setLotQty(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label htmlFor="lot-price" className="block text-xs font-semibold text-slate-700 mb-1">
                    Prix / kg (FCFA) *
                  </label>
                  <input
                    id="lot-price"
                    type="number"
                    min="0"
                    step="10"
                    value={lotPrice}
                    onChange={(e) => setLotPrice(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>
                <div>
                  <label htmlFor="lot-expiry" className="block text-xs font-semibold text-slate-700 mb-1">
                    Date limite (DLC) *
                  </label>
                  <input
                    id="lot-expiry"
                    type="date"
                    value={lotExpiry}
                    onChange={(e) => setLotExpiry(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lot-warehouse" className="block text-xs font-semibold text-slate-700 mb-1">
                  Entrepôt / chambre froide
                </label>
                <input
                  id="lot-warehouse"
                  type="text"
                  value={lotWarehouse}
                  onChange={(e) => setLotWarehouse(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                />
              </div>

              <div>
                <label htmlFor="lot-notes" className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes qualité (optionnel)
                </label>
                <input
                  id="lot-notes"
                  type="text"
                  value={lotNotes}
                  onChange={(e) => setLotNotes(e.target.value)}
                  placeholder="Conditionnement, calibrage, température..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                />
              </div>

              {formError && (
                <p className="text-xs font-medium text-rose-700" role="alert">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                >
                  Enregistrer le lot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
