import type { ReactNode } from 'react';
import {
  BarChart3,
  Boxes,
  Database,
  Home,
  ShoppingBasket,
} from 'lucide-react';
import type { UserProfile } from '../types/agroflux';
import { PLAN_DEFINITIONS } from '../lib/pricing-engine';
import type { WorkspaceTab } from './LandingView';

interface WorkspaceShellProps {
  activeTab: WorkspaceTab;
  user: UserProfile;
  pendingPickupCount: number;
  onSelectTab: (tab: WorkspaceTab) => void;
  onGoHome: () => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: WorkspaceTab; label: string; shortLabel: string; icon: typeof Boxes }[] = [
  { id: 'supplier', label: 'Stocks & DLC', shortLabel: 'Stocks', icon: Boxes },
  { id: 'buyer', label: 'Marketplace B2B', shortLabel: 'Marché', icon: ShoppingBasket },
  { id: 'impact', label: 'Impact & ESG', shortLabel: 'Impact', icon: BarChart3 },
  { id: 'architecture', label: 'Plans & SQL', shortLabel: 'SQL', icon: Database },
];

export function WorkspaceShell({
  activeTab,
  user,
  pendingPickupCount,
  onSelectTab,
  onGoHome,
  children,
}: WorkspaceShellProps) {
  const plan = PLAN_DEFINITIONS[user.subscriptionPlan];
  const currentTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'AgroFlux';

  return (
    <div className="min-h-screen bg-[#f6f8f7] text-[#101917] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button
            type="button"
            onClick={onGoHome}
            className="text-xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap"
          >
            Agro<span className="text-emerald-700">Flux</span>
          </button>
        </div>

        <nav aria-label="Navigation espace de travail" className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-700' : 'text-slate-400'}`}
                    aria-hidden="true"
                  />
                  {item.label}
                </span>
                {item.id === 'buyer' && pendingPickupCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-800">
                    {pendingPickupCount}
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onGoHome}
              className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              Page d&apos;accueil
            </button>
          </div>
        </nav>

        <div className="p-4 border-t border-slate-200 bg-slate-50/70">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {user.organizationName}
          </p>
          <p className="text-xs text-slate-500 truncate mt-0.5">
            {user.fullName} · {user.city}
          </p>
          <p className="text-xs font-mono tabular-nums text-emerald-800 mt-2">
            Plan {plan.name} · {Math.round(plan.commissionRate * 100)}% comm.
          </p>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col pb-16 lg:pb-0">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              className="lg:hidden text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
            >
              Agro<span className="text-emerald-700">Flux</span>
            </button>
            <span className="hidden sm:inline text-slate-300 lg:hidden" aria-hidden="true">
              /
            </span>
            <p className="text-sm font-medium text-slate-500 truncate">
              <span className="hidden lg:inline">Espace B2B</span>
              <span className="hidden lg:inline mx-2 text-slate-300" aria-hidden="true">/</span>
              <span className="text-slate-900 font-semibold">{currentTitle}</span>
            </p>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 shrink-0">
            <span className="font-mono tabular-nums">
              Plan {plan.name} ({Math.round(plan.commissionRate * 100)}%)
            </span>
            {activeTab !== 'architecture' && (
              <button
                type="button"
                onClick={() => onSelectTab('architecture')}
                className="px-3 py-1.5 font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                Changer de plan
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (56px height = ~6.6% of 844px mobile viewport) */}
      <nav
        aria-label="Navigation mobile"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-slate-200 grid grid-cols-4"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                active ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span className="whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
