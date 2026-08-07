import { useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { XCircle, ArrowLeft, RefreshCw, PhoneCall } from 'lucide-react';

export default function PaymentCancelPage() {
  const [searchParams] = useSearchParams();
  const reference = searchParams.get('reference') ?? '';

  useEffect(() => {
    document.title = 'Paiement annulé — PKI ANTIC';
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-gray-50 via-white to-orange-50 p-6 dark:from-neutral-950 dark:via-neutral-900 dark:to-orange-950">
      {/* Background glow */}
      <div className="pointer-events-none absolute -z-10 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-15 blur-3xl"
        style={{ background: 'radial-gradient(circle,#f97316,#fb923c)', top: '30%', left: '50%' }} />

      <div className="mx-auto w-full max-w-lg">
        {/* Icon */}
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-orange-400 to-amber-500 shadow-xl shadow-orange-200 dark:shadow-orange-900/40">
          <XCircle size={48} className="text-white drop-shadow" />
        </div>

        {/* Heading */}
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-4xl font-extrabold tracking-tight text-orange-600 dark:text-orange-400">
            Paiement annulé
          </h1>
          <p className="text-base text-gray-500 dark:text-gray-400">
            Vous avez annulé le processus de paiement. Votre demande de certificat reste en attente.
          </p>
        </div>

        {/* Info card */}
        <div className="mb-8 rounded-2xl border border-orange-100 bg-white/80 p-6 shadow-lg backdrop-blur dark:border-orange-800/30 dark:bg-neutral-800/60">
          <p className="mb-4 text-sm text-gray-600 dark:text-gray-300">
            <strong>Aucun montant n'a été débité.</strong> Vous pouvez relancer le paiement à tout moment depuis votre tableau de bord, rubrique <em>Mes demandes</em>.
          </p>
          {reference && (
            <p className="text-xs text-gray-400 dark:text-gray-500">
              Référence de session : <span className="font-mono">{reference}</span>
            </p>
          )}
          <div className="mt-4 flex items-start gap-2 rounded-lg bg-blue-50 p-3 dark:bg-blue-900/20">
            <PhoneCall size={14} className="mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
            <p className="text-xs text-blue-700 dark:text-blue-300">
              En cas de problème, contactez le support : <strong>support@antic.cm</strong> ou +237 222 20 44 44.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/requests"
            id="btn-retry-payment"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-orange-600"
          >
            <RefreshCw size={15} /> Relancer le paiement
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-3 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-200 dark:hover:bg-neutral-700"
          >
            <ArrowLeft size={14} /> Retour au tableau de bord
          </Link>
        </div>

        <p className="mt-8 text-center text-xs text-gray-400 dark:text-gray-600">
          © 2026 PKI Souverain · ANTIC Cameroun
        </p>
      </div>
    </div>
  );
}
