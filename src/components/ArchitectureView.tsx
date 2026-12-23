import { useState } from 'react';
import { Check, Copy, Download, RefreshCw } from 'lucide-react';
import sqlSchema from '../../supabase/schema.sql?raw';
import { PLAN_DEFINITIONS, formatFcfa } from '../lib/pricing-engine';
import type { StripeWebhookEvent, SubscriptionPlan, UserProfile } from '../types/agroflux';

interface ArchitectureViewProps {
  user: UserProfile;
  webhookEvents: StripeWebhookEvent[];
  onSimulateStripePlan: (
    plan: SubscriptionPlan,
    eventId?: string
  ) => Promise<{ ok: boolean; idempotentReplay?: boolean; message: string }>;
}

export function ArchitectureView({
  user,
  webhookEvents,
  onSimulateStripePlan,
}: ArchitectureViewProps) {
  const [copiedSql, setCopiedSql] = useState(false);
  const [webhookStatus, setWebhookStatus] = useState<string | null>(null);
  const [busyPlan, setBusyPlan] = useState<SubscriptionPlan | null>(null);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(sqlSchema);
      setCopiedSql(true);
      setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      setCopiedSql(false);
    }
  };

  const handleDownloadSql = () => {
    const blob = new Blob([sqlSchema], { type: 'application/sql;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'agroflux-supabase-schema.sql';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const triggerPlanChange = async (plan: SubscriptionPlan, replayEventId?: string) => {
    setBusyPlan(plan);
    const res = await onSimulateStripePlan(plan, replayEventId);
    setWebhookStatus(res.message);
    setBusyPlan(null);
  };

  const lastEventId = webhookEvents[0]?.eventId;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Abonnements Stripe &amp; schéma SQL PostgreSQL
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Changez le plan fournisseur pour recalculer instantanément les commissions sur les nouvelles réservations et consultez le script SQL complet prêt pour Supabase.
        </p>
      </div>

      {/* Plan Switcher */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {(['FREE', 'PRO', 'ENTERPRISE'] as SubscriptionPlan[]).map((planKey) => {
          const plan = PLAN_DEFINITIONS[planKey];
          const active = user.subscriptionPlan === planKey;
          return (
            <article
              key={plan.id}
              className={`bg-white rounded-xl p-6 border flex flex-col justify-between ${
                active
                  ? 'border-emerald-600 ring-1 ring-emerald-600/20'
                  : 'border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold text-slate-900">{plan.name}</h2>
                  {active && (
                    <span className="text-xs font-semibold text-emerald-800">
                      Actif
                    </span>
                  )}
                </div>
                <p className="mt-2 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                  {plan.monthlyUsd === null ? 'Sur devis' : `${plan.monthlyUsd}$ / mois`}
                </p>
                <p className="text-xs font-mono tabular-nums text-emerald-800 mt-1">
                  Commission : {Math.round(plan.commissionRate * 100)}% · 0% sur dons
                  {plan.monthlyFcfaEstimate ? ` (${formatFcfa(plan.monthlyFcfaEstimate)})` : ''}
                </p>
                <ul className="mt-4 space-y-2 text-xs text-slate-600">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                disabled={active || busyPlan === plan.id}
                onClick={() => triggerPlanChange(plan.id)}
                className={`mt-5 w-full py-2 px-4 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 cursor-default'
                    : 'bg-slate-900 hover:bg-slate-800 text-white'
                }`}
              >
                {active
                  ? 'Plan sélectionné'
                  : busyPlan === plan.id
                  ? 'Synchronisation...'
                  : `Passer en ${plan.name}`}
              </button>
            </article>
          );
        })}
      </div>

      {/* Webhook Idempotency Log */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Journal d&apos;idempotence webhook (<code className="font-mono text-sm">stripe_webhook_events</code>)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chaque appel à <code className="font-mono">POST /api/webhooks/stripe</code> vérifie la clé unique <code className="font-mono">event_id</code> avant de mettre à jour <code className="font-mono">subscription_plan</code>.
            </p>
          </div>
          {lastEventId && (
            <button
              type="button"
              onClick={() => triggerPlanChange('FREE', lastEventId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Tester le rejeu idempotent
            </button>
          )}
        </div>

        {webhookStatus && (
          <p role="status" className="mt-3 text-xs font-medium text-emerald-800">
            {webhookStatus}
          </p>
        )}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-y border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-3">Event ID</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Plan</th>
                <th className="py-2.5 px-3">Statut</th>
                <th className="py-2.5 px-3 text-right">Horodatage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {webhookEvents.slice(0, 6).map((evt, idx) => (
                <tr key={`${evt.eventId}-${idx}`}>
                  <td className="py-2.5 px-3 font-mono text-slate-800">{evt.eventId}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-600">{evt.eventType}</td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900">{evt.planAfter}</td>
                  <td className="py-2.5 px-3 font-medium text-emerald-800">
                    {evt.status === 'PROCESSED' ? 'Traité' : 'Doublon ignoré'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                    {evt.processedAt.slice(0, 19).replace('T', ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* PostgreSQL / Supabase SQL Blueprint */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Migration PostgreSQL / Supabase (<code className="font-mono text-sm">supabase/schema.sql</code>)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tables, helper <code className="font-mono">get_my_role()</code>, Row Level Security strict, RPC atomique <code className="font-mono">FOR UPDATE</code> et validation QR idempotente.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedSql ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  SQL copié
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copier
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Télécharger .sql
            </button>
          </div>
        </div>
        <pre className="p-5 bg-[#0f1715] text-emerald-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[460px]">
          {sqlSchema}
        </pre>
      </section>
    </div>
  );
}
