import { useState, type FormEvent } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import {
  HERO_WAREHOUSE_IMAGE,
  PLAN_DEFINITIONS,
  formatFcfa,
} from '../lib/pricing-engine';
import type { SubscriptionPlan } from '../types/agroflux';
import { ResilientImage } from './ResilientImage';

export type WorkspaceTab = 'supplier' | 'buyer' | 'impact' | 'architecture';

interface LandingViewProps {
  currentPlan: SubscriptionPlan;
  onEnterWorkspace: (tab: WorkspaceTab) => void;
  onSelectPlan: (plan: SubscriptionPlan) => void;
}

export function LandingView({
  currentPlan,
  onEnterWorkspace,
  onSelectPlan,
}: LandingViewProps) {
  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('Fournisseur / Coopérative');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleLeadSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!orgName.trim()) {
      setFormError("Veuillez renseigner le nom de votre organisation.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError("Veuillez saisir une adresse e-mail professionnelle valide.");
      return;
    }
    setFormError(null);
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-[#f6f8f7] text-[#101917]">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#f6f8f7]/95 backdrop-blur-sm border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Agro<span className="text-emerald-700">Flux</span>
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#fonctionnement"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Fonctionnement
            </a>
            <a
              href="#tarifs"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Tarifs
            </a>
            <a
              href="#impact-b2b"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Impact
            </a>
            <a
              href="#demo"
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onEnterWorkspace('supplier')}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Ouvrir l&apos;app
          </button>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-emerald-800">
                Coopératives, grossistes &amp; transformateurs · Afrique de l&apos;Ouest
              </p>
              <h1 className="mt-4 text-[clamp(2.25rem,4vw,3.5rem)] leading-[1.08] font-extrabold tracking-tight text-slate-900">
                Transformez vos surplus périssables en trésorerie et impact mesuré.
              </h1>
              <p className="mt-5 text-base lg:text-lg text-slate-600 leading-relaxed max-w-xl">
                AgroFlux suit vos dates limites de consommation, recommande automatiquement la meilleure remise selon la catégorie et connecte vos lots en un clic aux acheteurs professionnels et ONG de Bamako.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('supplier')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                >
                  Accéder à l&apos;espace fournisseur
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('buyer')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                >
                  Explorer la marketplace
                </button>
              </div>

              <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-medium">
                <span className="text-emerald-800">Vert (&gt; 7 j) : tarif normal</span>
                <span className="text-amber-800">Ambre (3–7 j) : remise -30% suggérée</span>
                <span className="text-rose-800">Rouge (&lt; 48 h) : -60% ou don gratuit</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[320px] lg:min-h-[440px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <ResilientImage
                  src={HERO_WAREHOUSE_IMAGE}
                  alt="Entrepôt coopératif agroalimentaire à Bamako avec cagettes de mangues, tomates et sacs de céréales"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Full-width 4-column ROI proof strip below the hero split */}
          <div
            id="impact-b2b"
            className="mt-14 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8"
          >
            <div>
              <p className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                12,6 t
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Denrées sauvées en 6 mois (pilote Bamako)
              </p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-emerald-700 font-mono tabular-nums">
                4,05 M
              </p>
              <p className="mt-1 text-sm text-slate-600">
                FCFA de trésorerie récupérée par les fournisseurs
              </p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                16,9 t
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Équivalent CO₂ évité (facteurs pondérés FAO)
              </p>
            </div>
            <div>
              <p className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                0 %
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Commission prélevée sur les dons solidaires ONG
              </p>
            </div>
          </div>
        </section>

        {/* How it works — Editorial numbered asymmetric bento */}
        <section
          id="fonctionnement"
          className="bg-white border-y border-slate-200 py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-emerald-700">
                Chaîne opérationnelle complète
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Du contrôle de date limite jusqu&apos;à la validation du retrait par QR Code.
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-3 gap-6">
              <article className="lg:col-span-2 bg-[#f6f8f7] border border-slate-200 rounded-xl p-7 flex flex-col justify-between">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    01. Pilotage des lots et tarification dynamique
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed max-w-xl">
                    Enregistrez vos récoltes et arrivages avec leur chambre froide et leur DLC. Le moteur de tarification ajuste la remise recommandée selon l&apos;urgence et la sensibilité de la catégorie (laitiers, fruits tropicaux, légumes frais, céréales).
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-slate-200 flex flex-wrap gap-6 text-xs text-slate-600">
                  <div>
                    <span className="font-semibold text-emerald-800">Stock sain (&gt; 7 j)</span>
                    <span className="block mt-0.5">Maintien du tarif de gros</span>
                  </div>
                  <div>
                    <span className="font-semibold text-amber-800">À écouler (3–7 j)</span>
                    <span className="block mt-0.5">Publication 1 clic à -30%</span>
                  </div>
                  <div>
                    <span className="font-semibold text-rose-800">Urgent (&lt; 48 h)</span>
                    <span className="block mt-0.5">-60% ou routage don ONG</span>
                  </div>
                </div>
              </article>

              <article className="bg-[#f6f8f7] border border-slate-200 rounded-xl p-7">
                <h3 className="text-lg font-bold text-slate-900">
                  02. Réservation atomique
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  Les achats sur la marketplace s&apos;exécutent sous verrou SQL <code className="font-mono text-xs bg-white px-1.5 py-0.5 border border-slate-200 rounded">FOR UPDATE</code> : aucun double-booking possible, et la commission est calculée côté serveur.
                </p>
              </article>

              <article className="bg-[#f6f8f7] border border-slate-200 rounded-xl p-7">
                <h3 className="text-lg font-bold text-slate-900">
                  03. Retrait QR idempotent
                </h3>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  Chaque acheteur reçoit un bon numérique avec code QR unique. Sa validation au quai passe la commande en <code className="font-mono text-xs bg-white px-1.5 py-0.5 border border-slate-200 rounded">COMPLETED</code> sans risque de double comptage.
                </p>
              </article>

              <article className="lg:col-span-2 bg-[#f6f8f7] border border-slate-200 rounded-xl p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                <div className="max-w-lg">
                  <h3 className="text-lg font-bold text-slate-900">
                    04. Comptabilité ESG prête pour audit
                  </h3>
                  <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                    Suivez chaque mois vos kilogrammes sauvés, votre CO₂ évité pondéré et votre trésorerie récupérée en FCFA. Exportez vos justificatifs en CSV UTF-8 BOM compatible Microsoft Excel.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onEnterWorkspace('architecture')}
                  className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 underline underline-offset-4"
                >
                  Consulter le schéma SQL &amp; API
                </button>
              </article>
            </div>
          </div>
        </section>

        {/* Pricing section */}
        <section id="tarifs" className="max-w-7xl mx-auto px-6 py-16 lg:py-20">
          <div className="max-w-2xl">
            <p className="text-sm font-medium text-emerald-700">
              Modèle économique transparent
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Des commissions alignées sur votre volume, 0% sur les dons solidaires.
            </h2>
            <p className="mt-3 text-sm text-slate-600">
              Abonnements gérés via Stripe Billing avec webhooks idempotents. Compatibilité Mobile Money (Orange Money / Moov Money) prévue pour la facturation locale.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
            {(['FREE', 'PRO', 'ENTERPRISE'] as SubscriptionPlan[]).map((planKey) => {
              const plan = PLAN_DEFINITIONS[planKey];
              const isCurrent = currentPlan === planKey;
              return (
                <article
                  key={plan.id}
                  className={`bg-white rounded-xl p-7 flex flex-col justify-between border ${
                    plan.recommended
                      ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                      : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{plan.name}</h3>
                      {plan.recommended && (
                        <span className="text-xs font-semibold text-emerald-800">
                          Le plus rentable
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500">{plan.tagline}</p>

                    <div className="mt-5 pb-5 border-b border-slate-100">
                      <p className="text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                        {plan.monthlyUsd === null ? 'Sur devis' : `${plan.monthlyUsd}$`}
                        {plan.monthlyUsd !== null && (
                          <span className="text-sm font-sans font-normal text-slate-500">
                            {' '}/ mois
                          </span>
                        )}
                      </p>
                      <p className="mt-1 text-xs font-medium text-emerald-800 font-mono tabular-nums">
                        + {Math.round(plan.commissionRate * 100)}% commission / vente
                        {plan.monthlyFcfaEstimate !== null && plan.monthlyFcfaEstimate > 0
                          ? ` · env. ${formatFcfa(plan.monthlyFcfaEstimate)}`
                          : ''}
                      </p>
                    </div>

                    <ul className="mt-5 space-y-3 text-sm text-slate-600">
                      {plan.features.map((feat) => (
                        <li key={feat} className="flex items-start gap-2.5">
                          <Check
                            className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPlan(plan.id)}
                    className={`mt-8 w-full py-2.5 px-4 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      plan.recommended
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {isCurrent ? `Plan actif (${plan.name})` : `Activer le plan ${plan.name}`}
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        {/* Lead Capture & Attribution */}
        <section
          id="demo"
          className="bg-white border-t border-slate-200 py-16 lg:py-20"
        >
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            <div className="lg:col-span-6">
              <p className="text-sm font-medium text-emerald-700">
                Retour terrain · Coopérative partenaire
              </p>
              <blockquote className="mt-4 text-xl sm:text-2xl font-semibold text-slate-900 leading-snug">
                « En deux mois sur la zone de Sotuba, nous avons divisé par trois les pertes de mangues et tomates sur fin de maturation tout en cédant 480 kg aux cantines solidaires. »
              </blockquote>
              <p className="mt-4 text-sm text-slate-600">
                <strong className="font-semibold text-slate-900">Aminata Traoré</strong> · Directrice des opérations, Coopérative Djoliba Agro, Bamako
              </p>
            </div>

            <div className="lg:col-span-6 bg-[#f6f8f7] border border-slate-200 rounded-xl p-7">
              <h2 className="text-lg font-bold text-slate-900">
                Demander une démonstration B2B
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Nos équipes vous accompagnent pour connecter vos entrepôts et acheteurs locaux.
              </p>

              {submitted ? (
                <div className="mt-5 p-4 bg-emerald-50 border border-emerald-200 rounded-lg text-sm text-emerald-900">
                  <p className="font-semibold">Demande enregistrée pour {orgName}.</p>
                  <p className="mt-1">
                    Nous vous contacterons à <strong>{email}</strong> sous 24 heures ouvrées.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleLeadSubmit} className="mt-5 space-y-4" noValidate>
                  <div>
                    <label
                      htmlFor="lead-org"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Organisation / Coopérative
                    </label>
                    <input
                      id="lead-org"
                      type="text"
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Ex. Coopérative Baguinéda Frais"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="lead-email"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        E-mail professionnel
                      </label>
                      <input
                        id="lead-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="contact@votre-cooperative.ml"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="lead-role"
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                      >
                        Profil
                      </label>
                      <select
                        id="lead-role"
                        value={role}
                        onChange={(e) => setRole(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-700"
                      >
                        <option>Fournisseur / Coopérative</option>
                        <option>Grossiste / Supermarché</option>
                        <option>Transformateur / Restaurant</option>
                        <option>ONG / Épicerie solidaire</option>
                      </select>
                    </div>
                  </div>
                  {formError && (
                    <p className="text-xs font-medium text-rose-700" role="alert">
                      {formError}
                    </p>
                  )}
                  <button
                    type="submit"
                    className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Planifier un échange
                  </button>
                </form>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#f6f8f7] border-t border-slate-200 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p className="font-semibold text-slate-800">AgroFlux</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => onEnterWorkspace('supplier')}
              className="hover:text-slate-900 transition-colors"
            >
              Fournisseur
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('buyer')}
              className="hover:text-slate-900 transition-colors"
            >
              Marketplace
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('impact')}
              className="hover:text-slate-900 transition-colors"
            >
              Impact ESG
            </button>
            <button
              type="button"
              onClick={() => onEnterWorkspace('architecture')}
              className="hover:text-slate-900 transition-colors"
            >
              SQL &amp; API
            </button>
          </div>
          <p>© 2026 AgroFlux · Bamako, Mali</p>
        </div>
      </footer>
    </div>
  );
}
