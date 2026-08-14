import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CreditCard, CheckCircle, Clock, AlertTriangle, Download, RefreshCw, Smartphone, Wallet
} from 'lucide-react';
import { paymentService, DirectPaymentInit } from '../services/api';
import { notify } from '../utils/notify';

interface PaymentStepProps {
  certificateRequestId: string;
  paymentType?: 'INITIAL' | 'RENEWAL';
  onPaymentSuccess: (paymentId: string) => void;
  onCancel?: () => void;
}

type Provider = 'CAMPOST_MM' | 'OM' | 'MOMO' | 'EU_MOBILE' | 'CARD';
type PaymentStatus =
  | 'idle'
  | 'submitting'
  | 'pending_ussd'
  | 'polling'
  | 'success'
  | 'failed'
  | 'error';

interface ProviderOption {
  code: Provider;
  label: string;
  logo: string;      // emoji ou initiales
  color: string;     // classe CSS Tailwind pour le fond de la carte
  border: string;    // classe CSS pour la bordure sélectionnée
}

const PROVIDERS: ProviderOption[] = [
  {
    code: 'CAMPOST_MM',
    label: 'CAMPOST Mobile Money',
    logo: '🏦',
    color: 'bg-blue-50 dark:bg-blue-950/30',
    border: 'border-blue-500 ring-2 ring-blue-400',
  },
  {
    code: 'OM',
    label: 'Orange Money',
    logo: '🟠',
    color: 'bg-orange-50 dark:bg-orange-950/30',
    border: 'border-orange-500 ring-2 ring-orange-400',
  },
  {
    code: 'MOMO',
    label: 'MTN Mobile Money',
    logo: '🟡',
    color: 'bg-yellow-50 dark:bg-yellow-950/30',
    border: 'border-yellow-500 ring-2 ring-yellow-400',
  },
  {
    code: 'EU_MOBILE',
    label: 'Express Union Mobile',
    logo: '🔵',
    color: 'bg-cyan-50 dark:bg-cyan-950/30',
    border: 'border-cyan-500 ring-2 ring-cyan-400',
  },
  {
    code: 'CARD',
    label: 'Carte bancaire (Visa / Mastercard)',
    logo: '💳',
    color: 'bg-slate-50 dark:bg-slate-800/40',
    border: 'border-slate-500 ring-2 ring-slate-400',
  },
];

export default function PaymentStep({
  certificateRequestId,
  paymentType = 'INITIAL',
  onPaymentSuccess,
  onCancel,
}: PaymentStepProps) {
  const [status, setStatus] = useState<PaymentStatus>('idle');
  const [selectedProvider, setSelectedProvider] = useState<Provider>('CAMPOST_MM');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [paymentData, setPaymentData] = useState<DirectPaymentInit | null>(null);
  const [downloadingReceipt, setDownloadingReceipt] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pollCount, setPollCount] = useState(0);
  const [countdown, setCountdown] = useState(300); // 5 minutes en secondes
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const MAX_POLLS = 60;

  const stopPolling = useCallback(() => {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    if (countdownRef.current) { clearInterval(countdownRef.current); countdownRef.current = null; }
  }, []);

  useEffect(() => () => stopPolling(), [stopPolling]);

  const startCountdown = () => {
    setCountdown(300);
    countdownRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) { clearInterval(countdownRef.current!); return 0; }
        return prev - 1;
      });
    }, 1000);
  };

  const startPolling = useCallback((pid: string) => {
    stopPolling();
    setStatus('polling');
    let count = 0;
    startCountdown();

    pollRef.current = setInterval(async () => {
      count++;
      setPollCount(count);
      try {
        const payment = await paymentService.checkStatus(pid);
        if (payment.status === 'SUCCESS') {
          stopPolling();
          setStatus('success');
          notify('success', 'Paiement confirmé ! Votre récépissé est en cours de génération.');
          onPaymentSuccess(pid);
        } else if (payment.status === 'FAILED' || payment.status === 'CANCELLED') {
          stopPolling();
          setStatus('failed');
          setErrorMsg('Le paiement a échoué ou a été annulé. Veuillez réessayer.');
        } else if (count >= MAX_POLLS) {
          stopPolling();
          setStatus('failed');
          setErrorMsg('Délai de paiement dépassé (5 minutes). Contactez le support si vous avez déjà validé.');
        }
      } catch {
        if (count >= MAX_POLLS) {
          stopPolling();
          setStatus('error');
          setErrorMsg('Erreur de vérification du paiement. Contactez le support.');
        }
      }
    }, 5000);
  }, [stopPolling, onPaymentSuccess]);

  const validatePhone = (phone: string): string | null => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length === 0) return 'Le numéro de téléphone est obligatoire.';
    if ((digits.startsWith('6') && digits.length === 9) ||
        (digits.startsWith('237') && digits.length === 12) ||
        (digits.startsWith('2376') && digits.length === 12)) {
      return null; // valide
    }
    return 'Format invalide. Entrez votre numéro camerounais (ex : 691234567).';
  };

  const handleSubmit = async () => {
    const err = validatePhone(phoneNumber);
    if (err) { setPhoneError(err); return; }
    setPhoneError(null);
    setErrorMsg(null);
    setStatus('submitting');

    try {
      const data = await paymentService.initDirectPayment(
        certificateRequestId,
        phoneNumber.replace(/\D/g, ''),
        selectedProvider,
        paymentType
      );
      setPaymentData(data);
      setStatus('pending_ussd');
      // Démarrer le polling après un délai court (laisser l'usager lire le message)
      setTimeout(() => startPolling(data.paymentId), 3000);
    } catch (err: any) {
      setStatus('error');
      const msg = err?.response?.data?.error
        || err?.response?.data?.message
        || 'Impossible d\'initier le paiement. Veuillez réessayer.';
      setErrorMsg(msg);
    }
  };

  const reset = () => {
    stopPolling();
    setStatus('idle');
    setPaymentData(null);
    setErrorMsg(null);
    setPollCount(0);
    setPhoneError(null);
    setCountdown(300);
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

  const providerInfo = PROVIDERS.find(p => p.code === selectedProvider)!;

  const amountFormatted = paymentData
    ? new Intl.NumberFormat('fr-CM', { style: 'currency', currency: 'XAF', minimumFractionDigits: 0 }).format(paymentData.amount)
    : '—';

  const countdownFormatted = `${Math.floor(countdown / 60).toString().padStart(2, '0')}:${(countdown % 60).toString().padStart(2, '0')}`;

  // ── Rendu principal ────────────────────────────────────────────────────────

  return (
    <div className="pki-card p-6 space-y-5">
      {/* Header */}
      <div className="section-title mb-2">
        <div className="flex items-center gap-2">
          <Wallet size={16} className="text-blue-500" />
          <span>Paiement Mobile Money</span>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
          status === 'success'
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
            : status === 'polling' || status === 'pending_ussd'
            ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
            : status === 'failed' || status === 'error'
            ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
            : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
        }`}>
          {status === 'success' ? '✓ Payé'
           : status === 'polling' ? 'Vérification…'
           : status === 'pending_ussd' ? '📱 Validation mobile'
           : status === 'submitting' ? 'Traitement…'
           : status === 'failed' || status === 'error' ? 'Échec'
           : 'En attente'}
        </span>
      </div>

      {/* ── Phase 1 : Formulaire de sélection ──────────────────────────────── */}
      {status === 'idle' && (
        <div className="space-y-5">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {paymentType === 'RENEWAL'
              ? 'Le renouvellement de votre certificat nécessite le paiement des frais ANTIC via Mobile Money.'
              : 'La soumission de votre dossier nécessite le paiement des frais de certificat via Mobile Money. Vous recevrez une demande de confirmation directement sur votre téléphone.'}
          </p>

          {/* Sélection de l'opérateur */}
          <div>
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Choisissez votre moyen de paiement
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {PROVIDERS.map(p => (
                <button
                  key={p.code}
                  type="button"
                  id={`provider-${p.code}`}
                  onClick={() => setSelectedProvider(p.code)}
                  className={`flex items-center gap-3 rounded-xl border-2 p-3 text-left transition-all duration-150 ${
                    selectedProvider === p.code
                      ? `${p.border} ${p.color}`
                      : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                  }`}
                >
                  <span className="text-2xl">{p.logo}</span>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{p.label}</span>
                  {selectedProvider === p.code && (
                    <CheckCircle size={16} className="ml-auto shrink-0 text-blue-500" />
                  )}
                </button>
              ))}
            </div>
          </div>

          {/* Saisie du numéro de téléphone */}
          <div>
            <label htmlFor="payment-phone" className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1">
              <Smartphone size={14} className="inline mr-1" />
              Numéro de téléphone {providerInfo.label}
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-3 flex items-center text-slate-400 dark:text-slate-500 text-sm font-mono select-none">
                +237
              </span>
              <input
                id="payment-phone"
                type="tel"
                value={phoneNumber}
                onChange={e => {
                  setPhoneNumber(e.target.value);
                  setPhoneError(null);
                }}
                placeholder="691 23 45 67"
                className={`pki-input pl-14 font-mono tracking-widest ${phoneError ? 'border-red-500 dark:border-red-500' : ''}`}
                maxLength={12}
                inputMode="numeric"
              />
            </div>
            {phoneError && (
              <p className="mt-1 text-xs text-red-600 dark:text-red-400">{phoneError}</p>
            )}
            <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
              Ex : 691 23 45 67 ou 237 691 23 45 67
            </p>
          </div>

          {/* Bouton payer */}
          <button
            id="btn-initiate-payment"
            className="btn btn-primary w-full justify-center py-3 text-base"
            onClick={handleSubmit}
          >
            <CreditCard size={16} />
            Payer et Générer le Récépissé
          </button>

          <p className="text-xs text-slate-400 dark:text-slate-500 text-center">
            <Clock size={11} className="inline mr-1" />
            Vous recevrez une demande de confirmation USSD directement sur votre mobile.
          </p>
        </div>
      )}

      {/* ── Soumission en cours ─────────────────────────────────────────────── */}
      {status === 'submitting' && (
        <div className="flex flex-col items-center gap-3 py-6 text-sm text-slate-500 dark:text-slate-400">
          <div className="h-8 w-8 animate-spin rounded-full border-[3px] border-blue-400 border-t-transparent" />
          <p>Envoi de la demande de paiement…</p>
          <p className="text-xs">Connexion à {providerInfo.label}</p>
        </div>
      )}

      {/* ── Phase 2 : USSD Push envoyé + polling ───────────────────────────── */}
      {(status === 'pending_ussd' || status === 'polling') && paymentData && (
        <div className="space-y-4">
          {/* Message principal */}
          <div className="rounded-xl border border-blue-200 bg-blue-50 dark:border-blue-800/40 dark:bg-blue-950/20 p-5">
            <div className="flex gap-3">
              <span className="text-3xl">📱</span>
              <div>
                <p className="font-semibold text-blue-800 dark:text-blue-200 text-base">
                  Demande envoyée sur votre mobile
                </p>
                <p className="text-sm text-blue-700 dark:text-blue-300 mt-1 leading-relaxed">
                  Une demande de confirmation a été envoyée au numéro{' '}
                  <span className="font-bold font-mono">
                    +237&nbsp;{paymentData.maskedPhone}
                  </span>
                  {' '}via <strong>{paymentData.providerLabel}</strong>.
                </p>
                <p className="mt-2 text-sm font-medium text-blue-800 dark:text-blue-200">
                  👉 Veuillez composer votre code secret Mobile Money sur votre téléphone pour valider la transaction.
                </p>
              </div>
            </div>
          </div>

          {/* Récapitulatif financier */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/30 p-4 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Référence transaction :</span>
              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{paymentData.campostReference}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Montant à débiter :</span>
              <span className="text-xl font-extrabold text-blue-700 dark:text-blue-300">{amountFormatted}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-500 dark:text-slate-400">Opérateur :</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">{paymentData.providerLabel}</span>
            </div>
          </div>

          {/* Indicateur de polling + compte à rebours */}
          {status === 'polling' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 dark:border-amber-800/40 dark:bg-amber-950/20 p-4">
              <div className="flex items-center gap-3">
                <div className="h-5 w-5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                    Vérification de la confirmation en cours…
                  </p>
                  <p className="text-xs text-amber-600 dark:text-amber-400 mt-0.5">
                    Cette page se met à jour automatiquement ({pollCount}/{MAX_POLLS}). Temps restant : {' '}
                    <span className="font-mono font-bold">{countdownFormatted}</span>
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs text-amber-700 dark:text-amber-400 border-t border-amber-200 dark:border-amber-800/40 pt-3">
                Vous avez déjà validé sur votre téléphone ? Attendez quelques secondes, la page se met à jour automatiquement.
                Si le problème persiste, notez la référence{' '}
                <strong className="font-mono">{paymentData.campostReference}</strong> et contactez le support ANTIC.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ── Succès ─────────────────────────────────────────────────────────── */}
      {status === 'success' && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-800/40 dark:bg-emerald-950/30 p-4">
            <CheckCircle size={22} className="shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-800 dark:text-emerald-300 text-base">Paiement confirmé !</p>
              <p className="text-sm text-emerald-700 dark:text-emerald-400 mt-0.5">
                Référence : <span className="font-mono font-bold">{paymentData?.campostReference}</span>
              </p>
              <p className="text-sm text-emerald-700 dark:text-emerald-400">
                Montant réglé : <span className="font-bold">{amountFormatted}</span> via {paymentData?.providerLabel}
              </p>
            </div>
          </div>
          <button
            id="btn-download-receipt"
            className="btn btn-primary"
            onClick={downloadReceipt}
            disabled={downloadingReceipt}
          >
            <Download size={14} />
            {downloadingReceipt ? 'Génération…' : 'Télécharger le reçu PDF'}
          </button>
          <p className="text-xs text-emerald-600 dark:text-emerald-400">
            Votre dossier est en cours de traitement par l'ANTIC. Vous serez notifié par email.
          </p>
        </div>
      )}

      {/* ── Échec / Erreur ─────────────────────────────────────────────────── */}
      {(status === 'failed' || status === 'error') && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 dark:border-red-800/40 dark:bg-red-950/30 p-4">
            <AlertTriangle size={20} className="shrink-0 text-red-600 dark:text-red-400 mt-0.5" />
            <div>
              <p className="font-semibold text-red-800 dark:text-red-300">Paiement non confirmé</p>
              <p className="text-sm text-red-700 dark:text-red-400 mt-0.5">{errorMsg}</p>
            </div>
          </div>
          <button id="btn-retry-payment" className="btn btn-primary" onClick={reset}>
            <RefreshCw size={14} /> Réessayer
          </button>
        </div>
      )}

      {/* Bouton annuler */}
      {onCancel && status !== 'success' && status !== 'polling' && status !== 'pending_ussd' && (
        <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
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
