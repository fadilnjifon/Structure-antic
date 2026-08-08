import { useEffect, useState } from 'react';
import {
  CreditCard, CheckCircle, Clock, XCircle,
  Download, RefreshCw, BarChart3, DollarSign,
} from 'lucide-react';
import { paymentService, adminService, PaymentRecord } from '../services/api';

type FilterStatus = 'ALL' | 'SUCCESS' | 'PENDING' | 'FAILED';
type FilterType   = 'ALL' | 'INITIAL' | 'RENEWAL';

function formatAmount(amount: number, currency: string) {
  return new Intl.NumberFormat('fr-CM', {
    style: 'currency',
    currency: currency || 'XAF',
    minimumFractionDigits: 0,
  }).format(amount);
}

function formatDate(dateStr?: string) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    SUCCESS: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
    PENDING: 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
    FAILED:  'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300',
  };
  const icons: Record<string, React.ReactNode> = {
    SUCCESS: <CheckCircle size={11} />,
    PENDING: <Clock size={11} />,
    FAILED:  <XCircle size={11} />,
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${map[status] || 'bg-slate-100 text-slate-600'}`}>
      {icons[status]} {status}
    </span>
  );
}

function TypeBadge({ type }: { type: string }) {
  const isRenewal = type === 'RENEWAL';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
      isRenewal
        ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300'
        : 'bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
    }`}>
      {isRenewal ? 'Renouvellement' : 'Première demande'}
    </span>
  );
}

export default function AdminFinancePage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [stats, setStats] = useState<{
    totalPayments: number; totalSuccess: number;
    totalPending: number; totalFailed: number; totalRevenue: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<FilterStatus>('ALL');
  const [filterType, setFilterType] = useState<FilterType>('ALL');
  const [search, setSearch] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const [p, s] = await Promise.all([
        paymentService.getAllPayments(),
        paymentService.getStats(),
      ]);
      setPayments(p);
      setStats(s);
    } catch {
      // handled by interceptor
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const filtered = payments.filter((p) => {
    if (filterStatus !== 'ALL' && p.status !== filterStatus) return false;
    if (filterType   !== 'ALL' && p.paymentType !== filterType) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const name = `${p.certificateRequest?.firstName || ''} ${p.certificateRequest?.lastName || ''}`.toLowerCase();
      return (
        p.campostReference.toLowerCase().includes(q) ||
        name.includes(q) ||
        (p.certificateRequest?.organization || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const downloadReceipt = async (id: string) => {
    setDownloadingId(id);
    try {
      await paymentService.downloadReceipt(id);
    } finally {
      setDownloadingId(null);
    }
  };

  const downloadGlobalReport = async () => {
    try {
      await adminService.downloadGlobalFinancialReport();
    } catch {
      exportCsv();
    }
  };

  const downloadSingleReport = async (p: PaymentRecord) => {
    if (!p.certificateRequest?.id) {
      downloadReceipt(p.id);
      return;
    }
    try {
      await adminService.downloadSingleFinancialReport(p.certificateRequest.id);
    } catch {
      downloadReceipt(p.id);
    }
  };

  const exportCsv = () => {
    const headers = ['Référence CAMPOST', 'Demandeur', 'Organisation', 'Montant', 'Devise', 'Type', 'Statut', 'Date'];
    const rows = filtered.map((p) => [
      p.campostReference,
      `${p.certificateRequest?.firstName || ''} ${p.certificateRequest?.lastName || ''}`.trim(),
      p.certificateRequest?.organization || '',
      String(p.amount),
      p.currency,
      p.paymentType,
      p.status,
      formatDate(p.createdAt),
    ]);
    const csv = [headers, ...rows].map((r) => r.map((v) => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'transactions_pki.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 py-6">
      {/* Header */}
      <div className="page-header-bar">
        <div className="flex items-center justify-between">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-white/50">PKI ANTIC</p>
            <h1 className="text-2xl font-bold text-white">Finances & Transactions</h1>
            <p className="mt-0.5 text-sm text-white/60">Récapitulatif des paiements CAMPOST</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={fetchData}
              className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/20 transition"
            >
              <RefreshCw size={14} /> Actualiser
            </button>
            <button
              onClick={downloadGlobalReport}
              className="flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/20 transition"
            >
              <Download size={14} /> Rapport Global (CSV)
            </button>
          </div>
        </div>
      </div>

      {/* KPI cards */}
      {stats && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <KpiCard
            icon={<DollarSign size={20} className="text-emerald-500" />}
            label="Recettes totales"
            value={formatAmount(stats.totalRevenue, 'XAF')}
            sub="paiements validés"
            accent="emerald"
          />
          <KpiCard
            icon={<BarChart3 size={20} className="text-blue-500" />}
            label="Total transactions"
            value={String(stats.totalPayments)}
            sub={`${stats.totalSuccess} validées`}
            accent="blue"
          />
          <KpiCard
            icon={<Clock size={20} className="text-amber-500" />}
            label="En attente"
            value={String(stats.totalPending)}
            sub="à confirmer"
            accent="amber"
          />
          <KpiCard
            icon={<XCircle size={20} className="text-red-400" />}
            label="Échouées"
            value={String(stats.totalFailed)}
            sub="transactions"
            accent="red"
          />
        </div>
      )}

      {/* Filters */}
      <div className="pki-card p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            {(['ALL', 'SUCCESS', 'PENDING', 'FAILED'] as FilterStatus[]).map((s) => (
              <button
                key={s}
                onClick={() => setFilterStatus(s)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  filterStatus === s
                    ? 'border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-700 dark:bg-blue-950/30 dark:text-blue-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                {s === 'ALL' ? 'Tous les statuts' : s}
              </button>
            ))}
            <span className="mx-1 text-slate-300 dark:text-slate-600 self-center">|</span>
            {(['ALL', 'INITIAL', 'RENEWAL'] as FilterType[]).map((t) => (
              <button
                key={t}
                onClick={() => setFilterType(t)}
                className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                  filterType === t
                    ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-700 dark:bg-violet-950/30 dark:text-violet-300'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                }`}
              >
                {t === 'ALL' ? 'Tous les types' : t === 'INITIAL' ? 'Première demande' : 'Renouvellement'}
              </button>
            ))}
          </div>
          <input
            type="text"
            className="pki-input w-full sm:w-64"
            placeholder="Rechercher par nom, référence…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {/* Table */}
      <div className="pki-card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-blue-500" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center">
            <CreditCard size={32} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
            <p className="text-sm text-slate-500">Aucune transaction trouvée.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-slate-400">Référence CAMPOST</th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-slate-400">Utilisateur</th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-slate-400">Type</th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-slate-400">Montant</th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-slate-400">Statut</th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-slate-400">Date</th>
                  <th className="px-4 py-3 text-center text-xs font-bold uppercase tracking-widest text-slate-400">Reçu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30 transition">
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {p.campostReference}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-800 dark:text-slate-200">
                        {`${p.certificateRequest?.firstName || ''} ${p.certificateRequest?.lastName || ''}`.trim() || '—'}
                      </div>
                      {p.certificateRequest?.organization && (
                        <div className="text-xs text-slate-400">{p.certificateRequest.organization}</div>
                      )}
                    </td>
                    <td className="px-4 py-3"><TypeBadge type={p.paymentType} /></td>
                    <td className="px-4 py-3 text-right font-bold text-slate-800 dark:text-slate-200">
                      {formatAmount(p.amount, p.currency)}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(p.createdAt)}</td>
                    <td className="px-4 py-3 text-center">
                      {p.status === 'SUCCESS' ? (
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => downloadReceipt(p.id)}
                            disabled={downloadingId === p.id}
                            title="Télécharger le reçu PDF"
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 dark:border-blue-800/40 dark:bg-blue-950/30 dark:text-blue-300 disabled:opacity-50 transition"
                          >
                            <Download size={11} /> Reçu PDF
                          </button>
                          <button
                            onClick={() => downloadSingleReport(p)}
                            title="Télécharger le rapport financier (CSV)"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/40 dark:bg-emerald-950/30 dark:text-emerald-300 transition"
                          >
                            <Download size={11} /> Rapport CSV
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-300 dark:text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-2.5 text-xs text-slate-400">
              {filtered.length} transaction(s) • Recettes affichées :{' '}
              <strong className="text-slate-700 dark:text-slate-200">
                {formatAmount(
                  filtered.filter((p) => p.status === 'SUCCESS').reduce((sum, p) => sum + p.amount, 0),
                  'XAF'
                )}
              </strong>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KpiCard({
  icon, label, value, sub, accent,
}: {
  icon: React.ReactNode; label: string; value: string; sub: string;
  accent: 'emerald' | 'blue' | 'amber' | 'red';
}) {
  const bg = {
    emerald: 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40',
    blue:    'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800/40',
    amber:   'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/40',
    red:     'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800/40',
  }[accent];

  return (
    <div className={`rounded-2xl border p-4 ${bg}`}>
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">{label}</p>
          <p className="text-2xl font-extrabold text-slate-800 dark:text-slate-100">{value}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{sub}</p>
        </div>
        <div className="rounded-xl bg-white/60 dark:bg-white/5 p-2">{icon}</div>
      </div>
    </div>
  );
}
