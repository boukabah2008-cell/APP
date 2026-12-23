import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import type {
  ImpactMetrics,
  ProductCategory,
  Reservation,
} from '../types/agroflux';
import {
  CATEGORY_LABELS,
  formatFcfa,
  formatKg,
  generateEsgCsv,
} from '../lib/pricing-engine';

interface ImpactDashboardProps {
  monthlyHistory: ImpactMetrics[];
  reservations: Reservation[];
}

const MONTH_LABELS: Record<string, string> = {
  '01': 'Jan',
  '02': 'Fév',
  '03': 'Mar',
  '04': 'Avr',
  '05': 'Mai',
  '06': 'Juin',
  '07': 'Juil',
  '08': 'Aoû',
  '09': 'Sep',
  '10': 'Oct',
  '11': 'Nov',
  '12': 'Déc',
};

const BAR_COLORS = ['#059669', '#0f766e', '#d97706', '#0284c7', '#475569'];

export function ImpactDashboard({
  monthlyHistory,
  reservations,
}: ImpactDashboardProps) {
  const totals = useMemo(() => {
    return monthlyHistory.reduce(
      (acc, m) => ({
        foodSavedKg: Math.round((acc.foodSavedKg + m.foodSavedKg) * 10) / 10,
        co2AvoidedKg: Math.round((acc.co2AvoidedKg + m.co2AvoidedKg) * 10) / 10,
        revenueRecoveredFcfa: acc.revenueRecoveredFcfa + m.revenueRecoveredFcfa,
        donationsKg: Math.round((acc.donationsKg + m.donationsKg) * 10) / 10,
      }),
      { foodSavedKg: 0, co2AvoidedKg: 0, revenueRecoveredFcfa: 0, donationsKg: 0 }
    );
  }, [monthlyHistory]);

  const chartData = useMemo(() => {
    return [...monthlyHistory]
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => {
        const [, mm] = m.month.split('-');
        return {
          label: `${MONTH_LABELS[mm] ?? mm} ${m.month.slice(2, 4)}`,
          foodSavedKg: m.foodSavedKg,
          co2AvoidedKg: m.co2AvoidedKg,
          revenueFcfaK: Math.round(m.revenueRecoveredFcfa / 1000),
          donationsKg: m.donationsKg,
        };
      });
  }, [monthlyHistory]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<ProductCategory, number>();
    for (const r of reservations) {
      if (r.status === 'COMPLETED' || r.status === 'PENDING_PICKUP') {
        map.set(r.category, (map.get(r.category) ?? 0) + r.co2AvoidedKg);
      }
    }
    return (Array.from(map.entries()) as [ProductCategory, number][]).map(
      ([cat, co2Kg]) => ({
        name: CATEGORY_LABELS[cat],
        co2Kg: Math.round(co2Kg * 10) / 10,
      })
    );
  }, [reservations]);

  const handleExportCsv = () => {
    const csv = generateEsgCsv(reservations);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agroflux-rapport-esg-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Impact &amp; reporting ESG
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Suivi consolidé des volumes sauvés, des émissions CO₂ évitées et de la valeur récupérée en FCFA.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          Exporter CSV ESG (UTF-8)
        </button>
      </div>

      {/* KPI Totals */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Nourriture sauvée</p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {formatKg(totals.foodSavedKg)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Dont {formatKg(totals.donationsKg)} en dons ONG
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">CO₂ évité (pondéré)</p>
          <p className="mt-2 text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
            {formatKg(totals.co2AvoidedKg)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Facteurs FAO par filière</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Valeur nette récupérée</p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {formatFcfa(totals.revenueRecoveredFcfa)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Après commission plateforme</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Transactions tracées</p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 font-mono tabular-nums">
            {reservations.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {reservations.filter((r) => r.status === 'COMPLETED').length} retraits QR validés
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-bold text-slate-900">
            Nourriture sauvée &amp; CO₂ évité (kg / mois)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Incrémenté automatiquement lors de la validation des QR Codes
          </p>
          <div className="h-72 w-full mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="foodSavedKg" name="Sauvé (kg)" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="co2AvoidedKg" name="CO₂ évité (kg)" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-bold text-slate-900">
            Valeur récupérée (milliers de FCFA / mois)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chiffre d&apos;affaires net récupéré sur les lots proches DLC
          </p>
          <div className="h-72 w-full mt-5">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #e2e8f0',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="revenueFcfaK"
                  name="Récupéré (k FCFA)"
                  stroke="#059669"
                  strokeWidth={2}
                  fill="url(#revGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Category CO2 Breakdown */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-bold text-slate-900">
          CO₂ évité par catégorie (transactions récentes)
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Les produits laitiers pèsent 4,8 kg CO₂e/kg contre 0,9 kg pour les légumes frais
        </p>
        <div className="h-56 w-full mt-5">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryBreakdown}
              layout="vertical"
              margin={{ top: 0, right: 20, left: 20, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="name" width={130} tick={{ fontSize: 12, fill: '#1e293b' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  borderRadius: 8,
                  border: '1px solid #e2e8f0',
                  fontSize: 12,
                }}
              />
              <Bar dataKey="co2Kg" name="CO₂ évité (kg)" radius={[0, 4, 4, 0]}>
                {categoryBreakdown.map((entry, idx) => (
                  <Cell key={entry.name} fill={BAR_COLORS[idx % BAR_COLORS.length]} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
