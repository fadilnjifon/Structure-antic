import { useEffect, useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { CheckCircle, Download, ArrowRight, Shield, Clock } from 'lucide-react';

function GlowOrb({ color }: { color: string }) {
  return (
    <div
      className="pointer-events-none absolute -z-10 rounded-full opacity-20 blur-3xl"
      style={{ background: color, width: 400, height: 400, top: '-80px', left: '50%', transform: 'translateX(-50%)' }}
    />
  );
}

export default function PaymentSuccessPage() {
  const [searchParams] = useSearchParams();
  const [downloadAttempted, setDownloadAttempted] = useState(false);

  const reference  = searchParams.get('reference')  ?? '';
  const paymentId  = searchParams.get('paymentId')  ?? '';
  const amount     = searchParams.get('amount')     ?? '';
  const currency   = searchParams.get('currency')   ?? 'XAF';

  useEffect(() => {
    document.title = 'Paiement réussi — PKI ANTIC';
  }, []);

  const handleDownloadReceipt = async () => {
    if (!paymentId) return;
    setDownloadAttempted(true);
    try {
      const token = localStorage.getItem('accessToken');
      const res = await fetch(`/api/v1/payments/${paymentId}/receipt`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Téléchargement échoué');
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = `recu_paiement_${reference || paymentId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      alert('Impossible de télécharger le reçu. Veuillez réessayer depuis votre tableau de bord.');
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-6 dark:from-neutral-950 dark:via-neutral-900 dark:to-emerald-950">
      <GlowOrb color="linear-gradient(135deg,#10b981,#059669)" />

      <div className="mx-auto w-full max-w-lg">
        {/* Icon */}
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 shadow-xl shadow-emerald-200 dark:shadow-emerald-900/40">
          <CheckCircle size={48} className="text-white drop-shadow" />
        </div>

        {/* Heading */}
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-4xl font-extrabold tracking-tight text-emerald-700 dark:text-emerald-300">
            Paiement réussi !
          </h1>
          <p className="text-base text-gray-500 dark:text-gray-400">
            Votre paiement a été confirmé. Votre demande de certificat est maintenant en cours de traitement.
          </p>
        </div>

        {/* Detail card */}
        <div className="mb-8 rounded-2xl border border-emerald-100 bg-white/80 p-6 shadow-lg backdrop-blur dark:border-emerald-800/30 dark:bg-neutral-800/60">
          <div className="mb-4 flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
            <Shield size={14} /> Détails de la transaction
          </div>
          <dl className="space-y-3 text-sm">
            {reference && (
              <div className="flex items-center justify-between">
                <dt className="text-gray-500 dark:text-gray-400">Référence CAMPOST</dt>
                <dd className="font-mono font-semibold text-gray-800 dark:text-gray-100">{reference}</dd>
              </div>
            )}
            {amount && (
              <div className="flex items-center justify-between">
                <dt className="text-gray-500 dark:text-gray-400">Montant payé</dt>
                <dd className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {Number(amount).toLocaleString('fr-FR')} {currency}
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between">
              <dt className="text-gray-500 dark:text-gray-400">Statut</dt>
              <dd className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> CONFIRMÉ
              </dd>
            </div>
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 dark:bg-amber-900/20">
              <Clock size={14} className="mt-0.5 flex-shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Votre certificat sera généré et disponible dans votre espace sous 24–48 h ouvrées.
              </p>
            </div>
          </dl>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          {paymentId && (
            <button
              id="btn-download-receipt"
              onClick={handleDownloadReceipt}
              disabled={downloadAttempted}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Download size={16} /> Télécharger le reçu PDF
            </button>
          )}
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-3 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-200 dark:hover:bg-neutral-700"
          >
            Tableau de bord <ArrowRight size={14} />
          </Link>
        </div>

        <p className="mt-8 text-center text-xs text-gray-400 dark:text-gray-600">
          © 2026 PKI Souverain · ANTIC Cameroun
        </p>
      </div>
    </div>
  );
}
