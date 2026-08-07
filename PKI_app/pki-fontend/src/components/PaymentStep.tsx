import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CreditCard, CheckCircle, Clock, AlertTriangle, Download, ExternalLink, RefreshCw
} from 'lucide-react';
import { paymentService, PaymentInit } from '../services/api';
import { notify } from '../utils/notify';

interface PaymentStepProps {
  certificateRequestId: string;
  paymentType?: 'INITIAL' | 'RENEWAL';
  onPaymentSuccess: (paymentId: string) => void;
  onCancel?: () => void;
}

type PaymentStatus = 'idle' | 'initializing' | 'awaiting' | 'polling' | 'success' | 'failed' | 'error';

export default function PaymentStep({
  certificateRequestId,
  paymentType = 'INITIAL',
  onPaymentSuccess,
  onCancel,
}: PaymentStepProps) {
  const [status, setStatus] = useState<PaymentStatus>('idle');
  const [paymentData, setPaymentData] = useState<PaymentInit | null>(null);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pollCount, setPollCount] = useState(0);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const MAX_POLLS = 60; // 5 minutes max

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const startPolling = useCallback((pid: string) => {
    stopPolling();
    setStatus('polling');
    let count = 0;

    pollRef.current = setInterval(async () => {
      count++;
      setPollCount(count);
      try {
        const payment = await paymentService.checkStatus(pid);
        if (payment.status === 'SUCCESS') {
          stopPolling();
          setStatus('success');
          notify('success', 'Paiement confirmé ! Vous pouvez continuer.');
          onPaymentSuccess(pid);
        } else if (payment.status === 'FAILED') {
          stopPolling();
          setStatus('failed');
          setErrorMsg('Le paiement a échoué. Veuillez réessayer.');
        } else if (count >= MAX_POLLS) {
          stopPolling();
          setStatus('failed');
          setErrorMsg('Délai de paiement dépassé. Contactez le support si vous avez déjà payé.');
        }
      } catch {
        // Ne pas arrêter le polling sur une erreur réseau transitoire
        if (count >= MAX_POLLS) {
          stopPolling();
          setStatus('error');
          setErrorMsg('Erreur de vérification du paiement.');
        }
      }
    }, 5000); // Vérification toutes les 5 secondes
  }, [stopPolling, onPaymentSuccess]);

  const initiatePayment = async () => {
    setErrorMsg(null);
    setStatus('initializing');
    try {
      const data = await paymentService.initPayment(certificateRequestId, paymentType);
      setPaymentData(data);
      setStatus('awaiting');
    } catch (err: any) {
      setStatus('error');
      setErrorMsg(
        err?.response?.data?.message || err?.response?.data?.error
        || 'Impossible d\'initier le paiement. Réessayez.'
      );
    }
  };

  const openPaymentAndPoll = () => {
    if (!paymentData) return;
    // Ouvre l'URL de paiement CAMPOST dans un nouvel onglet
    window.open(paymentData.paymentUrl, '_blank', 'noopener,noreferrer');
    startPolling(paymentData.paymentId);
  };

  const downloadReceipt = async () => {
    if (!paymentData) return;
    setDownloadingReceipt(true);
    try {
      await paymentService.downloadReceipt(paymentData.paymentId);
    } catch {
      notify('error', 'Impossible de télécharger le reçu.');
    } finally {
      setDownloadingReceipt(false);
    }
  };

  const reset = () => {
    stopPolling();
    setStatus('idle');
    setPaymentData(null);
    setErrorMsg(null);
    setPollCount(0);
  };

  const amountFormatted = paymentData
    ? new Intl.NumberFormat('fr-CM', { style: 'currency', currency: 'XAF', minimumFractionDigits: 0 })
        .format(paymentData.amount)
    : '—';

  return (
    <div className="pki-card p-6">
      {/* Header */}
      <div className="section-title mb-4">
        <div className="flex items-center gap-2">
          <CreditCard size={16} className="text-blue-500" />
          <span>Paiement CAMPOST obligatoire</span>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
          status === 'success'
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            : status === 'polling'
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
            : status === 'failed' || status === 'error'
            ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
            : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
        }`}>
          {status === 'success' ? 'Payé ✓'
           : status === 'polling' ? 'Vérification…'
           : status === 'awaiting' ? 'En attente'
           : status === 'failed' || status === 'error' ? 'Échec'
           : 'En attente de paiement'}
        </span>
      </div>

      <p className="mb-5 text-sm text-slate-500 dark:text-slate-400">
        {paymentType === 'RENEWAL'
          ? 'Le renouvellement de votre certificat est soumis au paiement des frais définis par l\'ANTIC. Le renouvellement ne sera activé qu\'après confirmation du paiement.'
          : 'La soumission de votre dossier est soumise au paiement des frais de certificat définis par le SuperAdmin. La demande ne sera enregistrée qu\'après confirmation du paiement.'}
      </p>

      {/* Idle : bouton initier */}
      {status === 'idle' && (
        <button className="btn btn-primary" onClick={initiatePayment}>
          <CreditCard size={15} />
          Initier le paiement
        </button>
      )}

      {/* Initializing */}
      {status === 'initializing' && (
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
          Préparation du paiement…
        </div>
      )}

      {/* Awaiting : affiche les détails + bouton payer */}
      {(status === 'awaiting' || status === 'polling') && paymentData && (
        <div className="space-y-4">
          {/* Récapitulatif */}
          <div className="rounded-xl border border-blue-200 bg-blue-50 dark:border-blue-800/40 dark:bg-blue-950/20 p-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Référence CAMPOST :</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{paymentData.campostReference}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Montant à régler :</span>
              <span className="text-xl font-extrabold text-blue-700 dark:text-blue-300">{amountFormatted}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Type :</span>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">
                {paymentType === 'RENEWAL' ? 'Renouvellement' : 'Première demande'}
              </span>
            </div>
          </div>

          {status === 'awaiting' && (
            <button className="btn btn-green w-full justify-center text-base py-3" onClick={openPaymentAndPoll}>
              <ExternalLink size={16} />
              Payer via CAMPOST
            </button>
          )}

          {status === 'polling' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800/40 dark:bg-amber-950/20 p-4">
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                    Vérification du paiement en cours…
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                    Vérification {pollCount}/{MAX_POLLS} — Cette page se met à jour automatiquement.
                  </p>
                </div>
              </div>
              <div className="mt-3 border-t border-amber-200 dark:border-amber-800/40 pt-3">
                <p className="text-xs text-amber-700 dark:text-amber-400">
                  Vous avez déjà payé ? Attendez quelques secondes pour la confirmation.
                  Si le problème persiste, notez votre référence <strong>{paymentData.campostReference}</strong> et contactez le support.
                </p>
              </div>
            </div>
          )}

          {status === 'awaiting' && (
            <p className="text-xs text-slate-400 dark:text-slate-500">
              <Clock size={11} className="inline mr-1" />
              Après paiement, la page se met à jour automatiquement. Ne fermez pas cette fenêtre.
            </p>
          )}
        </div>
      )}

      {/* Success */}
      {status === 'success' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-800/40 dark:bg-emerald-950/30 p-4">
            <CheckCircle size={20} className="shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-800 dark:text-emerald-300">Paiement confirmé !</p>
              <p className="text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                Référence : <span className="font-mono font-bold">{paymentData?.campostReference}</span>
              </p>
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                Montant réglé : <span className="font-bold">{amountFormatted}</span>
              </p>
            </div>
          </div>
          <button
            className="btn btn-primary"
            onClick={downloadReceipt}
            disabled={downloadingReceipt}
          >
            <Download size={14} />
            {downloadingReceipt ? 'Génération…' : 'Télécharger le reçu PDF'}
          </button>
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            Vous pouvez maintenant finaliser votre demande.
          </p>
        </div>
      )}

      {/* Failed / Error */}
      {(status === 'failed' || status === 'error') && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 dark:border-red-800/40 dark:bg-red-950/30 p-4">
            <AlertTriangle size={20} className="shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
            <div>
              <p className="font-semibold text-red-800 dark:text-red-300">Paiement non confirmé</p>
              <p className="text-sm text-red-700 dark:text-red-400 mt-0.5">{errorMsg}</p>
            </div>
          </div>
          <button className="btn btn-primary" onClick={reset}>
            <RefreshCw size={14} /> Réessayer
          </button>
        </div>
      )}

      {onCancel && status !== 'success' && status !== 'polling' && (
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
          <button
            className="text-sm text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300"
            onClick={onCancel}
          >
            ← Annuler et revenir
          </button>
        </div>
      )}
    </div>
  );
}
