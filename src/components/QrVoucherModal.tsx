import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Check, Copy, MapPin, ShieldCheck, X } from 'lucide-react';
import type { Reservation } from '../types/agroflux';
import { formatFcfa, formatKg } from '../lib/pricing-engine';

interface QrVoucherModalProps {
  reservation: Reservation | null;
  onClose: () => void;
  onVerifyPickup?: (qrCodeToken: string) => void;
}

export function QrVoucherModal({
  reservation,
  onClose,
  onVerifyPickup,
}: QrVoucherModalProps) {
  const [copied, setCopied] = useState(false);

  if (!reservation) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reservation.qrCodeToken);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-voucher-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Bon de retrait numérique · {reservation.status === 'COMPLETED' ? 'Retrait validé' : 'En attente de retrait'}
            </p>
            <h2
              id="qr-voucher-title"
              className="text-lg font-bold text-slate-900 mt-1"
            >
              {reservation.listingTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le bon de retrait"
            className="p-2 -mr-2 -mt-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="px-6 py-6 flex flex-col items-center">
          <div className="p-4 bg-white border border-slate-200 rounded-xl">
            <QRCodeSVG
              value={JSON.stringify({
                token: reservation.qrCodeToken,
                reservationId: reservation.id,
                qtyKg: reservation.quantityKg,
              })}
              size={184}
              level="M"
              fgColor="#101917"
            />
          </div>

          <div className="mt-4 flex items-center gap-2">
            <code className="font-mono text-sm font-semibold text-slate-900 tracking-wide">
              {reservation.qrCodeToken}
            </code>
            <button
              type="button"
              onClick={handleCopy}
              aria-label="Copier le code QR"
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                  Copié
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copier
                </>
              )}
            </button>
          </div>

          <dl className="w-full mt-6 pt-5 border-t border-slate-200 space-y-2.5 text-sm">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Acheteur / ONG</dt>
              <dd className="font-medium text-slate-900 text-right">{reservation.buyerName}</dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Quantité réservée</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {formatKg(reservation.quantityKg)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">Montant total</dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900">
                {reservation.isDonation ? 'Don gratuit (0 FCFA)' : formatFcfa(reservation.grossAmountFcfa)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">
                Commission plateforme ({Math.round(reservation.platformFeeRate * 100)}%)
              </dt>
              <dd className="font-mono tabular-nums text-slate-700">
                {formatFcfa(reservation.platformFeeFcfa)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4">
              <dt className="text-slate-500">CO₂ évité estimé</dt>
              <dd className="font-mono tabular-nums font-medium text-emerald-700">
                {formatKg(reservation.co2AvoidedKg)}
              </dd>
            </div>
            <div className="flex items-start justify-between gap-4 pt-1">
              <dt className="text-slate-500 flex items-center gap-1.5 shrink-0">
                <MapPin className="w-4 h-4 text-slate-400" aria-hidden="true" />
                Point de retrait
              </dt>
              <dd className="text-slate-800 text-right">{reservation.pickupLocation}</dd>
            </div>
          </dl>

          <div className="w-full mt-6 flex flex-col sm:flex-row items-center gap-3">
            {reservation.status === 'PENDING_PICKUP' && onVerifyPickup ? (
              <button
                type="button"
                onClick={() => onVerifyPickup(reservation.qrCodeToken)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Valider le retrait QR
              </button>
            ) : (
              <div className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg">
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                Retrait confirmé et comptabilisé
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Fermer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
