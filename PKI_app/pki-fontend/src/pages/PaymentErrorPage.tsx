import { useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { AlertTriangle, RefreshCw, ArrowLeft, LifeBuoy } from 'lucide-react';

const ERROR_REASONS: Record<string, string> = {
  insufficient_funds: 'Fonds insuffisants sur votre compte mobile.',
  timeout:            'Le délai de la transaction a expiré.',
  declined:           'La transaction a été refusée par l\'opérateur.',
  cancelled:          'Le paiement a été annulé par l\'opérateur.',
};

export default function PaymentErrorPage() {
  const [searchParams] = useSearchParams();

  const reference = searchParams.get('reference') ?? '';
  const code      = searchParams.get('code')      ?? '';
  const reason    = ERROR_REASONS[code] ?? searchParams.get('reason') ?? 'Une erreur inattendue s\'est produite lors du traitement de votre paiement.';

  useEffect(() => {
    document.title = 'Erreur de paiement — PKI ANTIC';
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-red-50 via-white to-rose-50 p-6 dark:from-neutral-950 dark:via-neutral-900 dark:to-rose-950">
      {/* Background glow */}
      <div className="pointer-events-none absolute -z-10 h-96 w-96 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-15 blur-3xl"
        style={{ background: 'radial-gradient(circle,#ef4444,#f43f5e)', top: '30%', left: '50%' }} />

      <div className="mx-auto w-full max-w-lg">
        {/* Icon */}
        <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-red-400 to-rose-600 shadow-xl shadow-red-200 dark:shadow-rose-900/40">
          <AlertTriangle size={48} className="text-white drop-shadow" />
        </div>

        {/* Heading */}
        <div className="mb-8 text-center">
          <h1 className="mb-2 text-4xl font-extrabold tracking-tight text-red-600 dark:text-red-400">
            Échec du paiement
          </h1>
          <p className="text-base text-gray-500 dark:text-gray-400">
            Votre paiement n'a pas pu être traité. Aucun montant n'a été débité.
          </p>
        </div>

        {/* Error card */}
        <div className="mb-8 rounded-2xl border border-red-100 bg-white/80 p-6 shadow-lg backdrop-blur dark:border-red-800/30 dark:bg-neutral-800/60">
          <div className="mb-4 flex items-start gap-3 rounded-lg bg-red-50 p-4 dark:bg-red-900/20">
            <AlertTriangle size={16} className="mt-0.5 flex-shrink-0 text-red-500" />
            <div>
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">Raison de l'échec</p>
              <p className="mt-1 text-sm text-red-600 dark:text-red-400">{reason}</p>
            </div>
          </div>

          {reference && (
            <p className="mb-4 text-xs text-gray-400 dark:text-gray-500">
              Référence de session : <span className="font-mono">{reference}</span>
            </p>
          )}

          <ul className="space-y-2 text-sm text-gray-600 dark:text-gray-300">
            <li className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gray-400" />
              Vérifiez le solde de votre compte Mobile Money ou carte bancaire.
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gray-400" />
              Vérifiez que votre numéro de téléphone est bien enregistré auprès de l'opérateur.
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-1 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-gray-400" />
              Réessayez depuis votre tableau de bord, rubrique <em>Mes demandes</em>.
            </li>
          </ul>

          <div className="mt-4 flex items-start gap-2 rounded-lg bg-blue-50 p-3 dark:bg-blue-900/20">
            <LifeBuoy size={14} className="mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
            <p className="text-xs text-blue-700 dark:text-blue-300">
              Si le problème persiste, contactez le support : <strong>support@antic.cm</strong> · +237 222 20 44 44.
            </p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
          <Link
            to="/requests"
            id="btn-retry-after-error"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-red-700"
          >
            <RefreshCw size={15} /> Réessayer le paiement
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
