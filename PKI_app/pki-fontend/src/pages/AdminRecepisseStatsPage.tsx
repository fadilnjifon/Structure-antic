import { useEffect, useRef, useState } from 'react';
import {
  ClipboardList, TrendingUp, CheckCircle, Clock,
  XCircle, RefreshCw, BarChart2, Download, AlertCircle,
  Filter, Building2, Medal, Ban, RotateCcw, FileSpreadsheet,
  PieChart as PieChartIcon, FileText, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import Modal from '../components/Modal';

const API_BASE = (import.meta as any).env.VITE_API_URL || 'http://localhost:8080/api';

interface Stats {
  total: number;
  parStatut: Record<string, number>;
  tauxRegen: number;
  totalCeMois: number;
  totalAujourdhui: number;
  volumesMois: { mois: string; count: number }[];
  top5Entites: { entiteId: string; nom: string; count: number }[];
}

interface Recepisse {
  id: string;
  numero: string;
  nomComplet: string;
  typeCertificat: string;
  dateGeneration: string;
  dateExpiration: string;
  statut: string;
  hashSha256: string;
  requestId: string;
  motifAnnulation: string;
}

interface Entite { id: string; nom: string; code: string; type: string; }

function authHeader() {
  const token = localStorage.getItem('accessToken');
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

const STATUT_CFG: Record<string, { label: string; iconClass: string; kpiColor: string; icon: React.ReactNode; pieColor: string }> = {
  VALIDE:   { label: 'Valides',   iconClass: 'kpi-icon green',  kpiColor: 'green',  icon: <CheckCircle size={22} />,  pieColor: '#22c55e' },
  EXPIRE:   { label: 'Expirés',   iconClass: 'kpi-icon amber',  kpiColor: 'amber',  icon: <Clock size={22} />,        pieColor: '#f59e0b' },
  ANNULE:   { label: 'Annulés',   iconClass: 'kpi-icon red',    kpiColor: 'red',    icon: <XCircle size={22} />,      pieColor: '#ef4444' },
  REMPLACE: { label: 'Remplacés', iconClass: 'kpi-icon purple', kpiColor: 'purple', icon: <AlertCircle size={22} />, pieColor: '#a855f7' },
};

const STATUT_BADGE: Record<string, string> = {
  VALIDE:   'inline-flex items-center gap-1 rounded-full bg-green-100  text-green-700  dark:bg-green-900/40  dark:text-green-300  px-2.5 py-0.5 text-xs font-semibold',
  EXPIRE:   'inline-flex items-center gap-1 rounded-full bg-amber-100  text-amber-700  dark:bg-amber-900/40  dark:text-amber-300  px-2.5 py-0.5 text-xs font-semibold',
  ANNULE:   'inline-flex items-center gap-1 rounded-full bg-red-100    text-red-700    dark:bg-red-900/40    dark:text-red-300    px-2.5 py-0.5 text-xs font-semibold',
  REMPLACE: 'inline-flex items-center gap-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300 px-2.5 py-0.5 text-xs font-semibold',
};

const STATUTS = ['ALL', 'VALIDE', 'EXPIRE', 'ANNULE', 'REMPLACE'];
const STATUT_LABELS: Record<string, string> = {
  ALL: 'Tous les statuts', VALIDE: 'Valide', EXPIRE: 'Expiré', ANNULE: 'Annulé', REMPLACE: 'Remplacé',
};

function fmt(iso: string) {
  const [y, m] = iso.split('-');
  const d = new Date(parseInt(y), parseInt(m) - 1);
  return d.toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
}

function fmtDate(iso: string) {
  try { return new Date(iso).toLocaleDateString('fr-FR'); } catch { return iso; }
}

const RANK_COLORS = ['#F59E0B', '#94A3B8', '#92400E', '#3B82F6', '#6366F1'];

// ─── SVG Pie Chart ────────────────────────────────────────────────────────────
function PieChart({ data }: { data: { label: string; value: number; color: string }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-slate-400">
        <PieChartIcon size={40} className="mb-2 opacity-30" />
        <p className="text-sm">Aucune donnée à afficher</p>
      </div>
    );
  }

  let cumulative = 0;
  const slices = data.map(d => {
    const pct = d.value / total;
    const start = cumulative;
    cumulative += pct;
    return { ...d, start, pct };
  });

  const [hovered, setHovered] = useState<number | null>(null);
  const cx = 110, cy = 110, r = 80, ri = 45;

  function polarToXY(angle: number, radius: number) {
    const rad = (angle - 0.25) * 2 * Math.PI;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  }

  function describeSlice(start: number, pct: number, radius: number, innerR: number, expand = 0) {
    if (pct >= 1) pct = 0.9999;
    const startXY  = polarToXY(start, radius + expand);
    const endXY    = polarToXY(start + pct, radius + expand);
    const startIn  = polarToXY(start, innerR);
    const endIn    = polarToXY(start + pct, innerR);
    const large    = pct > 0.5 ? 1 : 0;
    return [
      `M ${startIn.x} ${startIn.y}`,
      `L ${startXY.x} ${startXY.y}`,
      `A ${radius + expand} ${radius + expand} 0 ${large} 1 ${endXY.x} ${endXY.y}`,
      `L ${endIn.x} ${endIn.y}`,
      `A ${innerR} ${innerR} 0 ${large} 0 ${startIn.x} ${startIn.y}`,
      'Z',
    ].join(' ');
  }

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-center">
      <svg width={220} height={220} viewBox="0 0 220 220" style={{ overflow: 'visible' }}>
        <defs>
          <filter id="pie-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodColor="#0004" />
          </filter>
        </defs>
        {slices.map((s, i) => {
          const isHovered = hovered === i;
          return (
            <path
              key={s.label}
              d={describeSlice(s.start, s.pct, r, ri, isHovered ? 6 : 0)}
              fill={s.color}
              opacity={hovered !== null && !isHovered ? 0.65 : 1}
              style={{ transition: 'all 0.2s ease', cursor: 'pointer', filter: isHovered ? 'url(#pie-shadow)' : undefined }}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered(null)}
            />
          );
        })}
        {/* Centre label */}
        <text x={cx} y={cy - 6} textAnchor="middle" fontSize="22" fontWeight="700" fill="currentColor" className="text-slate-800 dark:text-white">
          {total}
        </text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill="#94a3b8">total</text>
        {/* Hovered label */}
        {hovered !== null && (
          <>
            <text x={cx} y={cy - 6} textAnchor="middle" fontSize="22" fontWeight="700" fill={slices[hovered].color}>
              {slices[hovered].value}
            </text>
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill="#94a3b8">
              {Math.round(slices[hovered].pct * 100)}%
            </text>
          </>
        )}
      </svg>

      {/* Legend */}
      <div className="flex flex-col gap-2">
        {slices.map((s, i) => (
          <div
            key={s.label}
            className="flex items-center gap-2 cursor-pointer select-none"
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
            <span className={`text-sm ${hovered === i ? 'font-bold' : 'font-medium'} text-slate-700 dark:text-slate-200`}>
              {s.label}
            </span>
            <span className="ml-auto pl-4 tabular-nums text-xs font-bold text-slate-500 dark:text-slate-400">
              {s.value} ({Math.round(s.pct * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────
export default function AdminRecepisseStatsPage() {
  const user = useAuthStore((s) => s.user);
  const isScoped = user?.role === 'AEL' || user?.role === 'ADMIN_AEL';
  const canFilterEntite = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  const [stats, setStats]         = useState<Stats | null>(null);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [entites, setEntites]     = useState<Entite[]>([]);

  // Filtres
  const [dateDebut, setDateDebut]   = useState('');
  const [dateFin, setDateFin]       = useState('');
  const [statut, setStatut]         = useState('ALL');
  const [typeCertif, setTypeCertif] = useState('');
  const [entiteId, setEntiteId]     = useState('');

  // Tableau récépissés
  const [recepisses, setRecepisses]       = useState<Recepisse[]>([]);
  const [loadingList, setLoadingList]     = useState(false);
  const [tableSearch, setTableSearch]     = useState('');
  const [tableStatut, setTableStatut]     = useState('ALL');
  const [tablePage, setTablePage]         = useState(0);
  const PAGE_SIZE = 10;

  // Modal annulation
  const [cancelModal, setCancelModal]   = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Recepisse | null>(null);
  const [cancelMotif, setCancelMotif]   = useState('');
  const [cancelLoading, setCancelLoading] = useState(false);
  const [cancelError, setCancelError]   = useState<string | null>(null);

  // Modal régénération confirm
  const [regenModal, setRegenModal]     = useState(false);
  const [regenTarget, setRegenTarget]   = useState<Recepisse | null>(null);
  const [regenLoading, setRegenLoading] = useState(false);
  const [regenError, setRegenError]     = useState<string | null>(null);

  // Active tab
  const [activeTab, setActiveTab] = useState<'stats' | 'list'>('stats');

  useEffect(() => {
    if (!canFilterEntite) return;
    fetch(`${API_BASE}/admin/entites`, { headers: authHeader() })
      .then((r) => (r.ok ? r.json() : []))
      .then(setEntites)
      .catch(() => {});
  }, [canFilterEntite]);

  const buildQuery = () => {
    const p = new URLSearchParams();
    if (dateDebut) p.set('dateDebut', dateDebut);
    if (dateFin)   p.set('dateFin',   dateFin);
    if (statut && statut !== 'ALL') p.set('statut', statut);
    if (typeCertif.trim()) p.set('typeCertif', typeCertif.trim());
    if (entiteId && canFilterEntite) p.set('entiteId', entiteId);
    return p.toString();
  };

  const load = () => {
    setLoading(true);
    setError(null);
    const qs = buildQuery();
    fetch(`${API_BASE}/admin/recepisses/stats${qs ? '?' + qs : ''}`, { headers: authHeader() })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then(setStats)
      .catch(() => setError('Impossible de charger les statistiques.'))
      .finally(() => setLoading(false));
  };

  const loadList = () => {
    setLoadingList(true);
    fetch(`${API_BASE}/admin/recepisses`, { headers: authHeader() })
      .then((r) => { if (!r.ok) throw new Error(); return r.json(); })
      .then((data: Recepisse[]) => setRecepisses(data))
      .catch(() => setRecepisses([]))
      .finally(() => setLoadingList(false));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(load, []);
  useEffect(() => { if (activeTab === 'list') loadList(); }, [activeTab]);

  const resetFilters = () => {
    setDateDebut(''); setDateFin(''); setStatut('ALL'); setTypeCertif(''); setEntiteId('');
  };

  // CSV export
  const exportCsv = async () => {
    setExporting(true);
    try {
      const r = await fetch(`${API_BASE}/admin/recepisses/export`, { headers: authHeader() });
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = 'recepisses.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Échec de l'export CSV.");
    } finally {
      setExporting(false);
    }
  };

  // Excel export
  const exportExcel = async () => {
    setExportingXlsx(true);
    try {
      const r = await fetch(`${API_BASE}/admin/recepisses/export/excel`, { headers: authHeader() });
      if (!r.ok) throw new Error();
      const blob = await r.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
      a.download = 'recepisses.xlsx';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("Échec de l'export Excel.");
    } finally {
      setExportingXlsx(false);
    }
  };

  // Annulation
  const openCancel = (rec: Recepisse) => {
    setCancelTarget(rec);
    setCancelMotif('');
    setCancelError(null);
    setCancelModal(true);
  };
  const submitCancel = async () => {
    if (!cancelMotif.trim()) { setCancelError('Le motif d\'annulation est obligatoire.'); return; }
    if (!cancelTarget) return;
    setCancelLoading(true);
    setCancelError(null);
    try {
      const r = await fetch(`${API_BASE}/admin/recepisses/${cancelTarget.id}/annuler`, {
        method: 'PUT',
        headers: authHeader(),
        body: JSON.stringify({ motif: cancelMotif.trim() }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Erreur annulation');
      // Mettre à jour localement
      setRecepisses(prev => prev.map(rec => rec.id === cancelTarget.id ? { ...rec, statut: 'ANNULE', motifAnnulation: cancelMotif.trim() } : rec));
      setCancelModal(false);
      load(); // Rafraîchir les stats
    } catch (e: any) {
      setCancelError(e.message || 'Erreur lors de l\'annulation.');
    } finally {
      setCancelLoading(false);
    }
  };

  // Régénération
  const openRegen = (rec: Recepisse) => {
    setRegenTarget(rec);
    setRegenError(null);
    setRegenModal(true);
  };
  const submitRegen = async () => {
    if (!regenTarget) return;
    setRegenLoading(true);
    setRegenError(null);
    try {
      const r = await fetch(`${API_BASE}/admin/recepisses/${regenTarget.id}/regenerer`, {
        method: 'POST',
        headers: authHeader(),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Erreur régénération');
      setRegenModal(false);
      loadList(); // Recharger la liste avec le nouveau récépissé
      load();     // Rafraîchir les stats
    } catch (e: any) {
      setRegenError(e.message || 'Erreur lors de la régénération.');
    } finally {
      setRegenLoading(false);
    }
  };

  const hasFilters = dateDebut || dateFin || statut !== 'ALL' || typeCertif || entiteId;

  // Filtered & paginated list
  const filteredRecepisses = recepisses.filter(r => {
    const matchSearch = !tableSearch || r.numero.toLowerCase().includes(tableSearch.toLowerCase()) || r.nomComplet.toLowerCase().includes(tableSearch.toLowerCase());
    const matchStatut = tableStatut === 'ALL' || r.statut === tableStatut;
    return matchSearch && matchStatut;
  });
  const totalPages = Math.ceil(filteredRecepisses.length / PAGE_SIZE);
  const pageRecepisses = filteredRecepisses.slice(tablePage * PAGE_SIZE, (tablePage + 1) * PAGE_SIZE);

  // Pie chart data
  const pieData = stats
    ? Object.entries(STATUT_CFG).map(([key, cfg]) => ({
        label: cfg.label,
        value: stats.parStatut[key] ?? 0,
        color: cfg.pieColor,
      })).filter(d => d.value > 0)
    : [];

  if (loading && !stats) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-200 border-t-blue-500" />
      </div>
    );
  }
  if (error || !stats) {
    return <div className="py-16 text-center text-rose-500">{error}</div>;
  }

  const maxVol = Math.max(...stats.volumesMois.map((v) => v.count), 1);
  const maxTop = stats.top5Entites.length > 0
    ? Math.max(...stats.top5Entites.map((e) => Number(e.count)), 1) : 1;

  return (
    <div className="mx-auto max-w-6xl space-y-6 py-6">
      {/* Header */}
      <div className="page-header-bar">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-widest text-white/50">Administration PKI</p>
            <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
              <ClipboardList size={22} /> Récépissés — Statistiques & Gestion
            </h1>
            <p className="mt-0.5 text-sm text-white/60">
              {isScoped
                ? 'Vue des statistiques de votre entité'
                : "Vue d'ensemble des récépissés de la plateforme"}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <button
              onClick={exportCsv}
              disabled={exporting}
              className="btn btn-green"
              style={{ padding: '7px 14px', fontSize: '13px' }}
              title="Exporter en CSV"
            >
              <Download size={14} /> {exporting ? 'Export...' : 'CSV'}
            </button>
            <button
              onClick={exportExcel}
              disabled={exportingXlsx}
              className="btn"
              style={{ padding: '7px 14px', fontSize: '13px', background: '#166534', color: '#fff' }}
              title="Exporter en Excel (.xlsx)"
            >
              <FileSpreadsheet size={14} /> {exportingXlsx ? 'Export...' : 'Excel (.xlsx)'}
            </button>
            <button
              onClick={() => { load(); if (activeTab === 'list') loadList(); }}
              disabled={loading}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-sm font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/20 disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Actualiser
            </button>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 w-fit">
        <button
          onClick={() => setActiveTab('stats')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${activeTab === 'stats' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
        >
          <BarChart2 size={15} /> Statistiques
        </button>
        <button
          onClick={() => setActiveTab('list')}
          className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all ${activeTab === 'list' ? 'bg-white dark:bg-slate-700 shadow text-blue-600 dark:text-blue-400' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}
        >
          <FileText size={15} /> Tableau des récépissés
        </button>
      </div>

      {/* ────── TAB STATISTIQUES ────── */}
      {activeTab === 'stats' && (
        <div className="space-y-6">
          {/* Filter bar */}
          <div className="pki-card p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
              <Filter size={14} className="text-blue-500" />
              <span>Filtres</span>
              {hasFilters && (
                <button onClick={resetFilters} className="ml-auto text-xs text-blue-500 hover:underline">
                  Réinitialiser
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Date début</label>
                <input
                  type="date"
                  value={dateDebut}
                  onChange={(e) => setDateDebut(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Date fin</label>
                <input
                  type="date"
                  value={dateFin}
                  onChange={(e) => setDateFin(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Statut</label>
                <select
                  value={statut}
                  onChange={(e) => setStatut(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {STATUTS.map((s) => (
                    <option key={s} value={s}>{STATUT_LABELS[s]}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Type certif.</label>
                <input
                  type="text"
                  value={typeCertif}
                  onChange={(e) => setTypeCertif(e.target.value)}
                  placeholder="ex: Qualifié"
                  className="w-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-300 dark:placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              {canFilterEntite && (
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Entité</label>
                  <select
                    value={entiteId}
                    onChange={(e) => setEntiteId(e.target.value)}
                    className="max-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Toutes les entités</option>
                    {entites.map((e) => (
                      <option key={e.id} value={e.id}>{e.nom}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="flex flex-col justify-end gap-1">
                <span className="invisible text-[11px]">x</span>
                <button
                  onClick={load}
                  disabled={loading}
                  className="btn btn-primary disabled:opacity-60"
                  style={{ padding: '7px 18px', fontSize: '13px' }}
                >
                  {loading ? 'Chargement…' : 'Filtrer'}
                </button>
              </div>
            </div>
          </div>

          {/* KPI par statut */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {Object.entries(STATUT_CFG).map(([key, cfg]) => (
              <div key={key} className={`kpi-card ${cfg.kpiColor}`}>
                <div className={cfg.iconClass}>{cfg.icon}</div>
                <div className="kpi-body">
                  <div className="kpi-value">{stats.parStatut[key] ?? 0}</div>
                  <div className="kpi-label">{cfg.label}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Métriques globales */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="kpi-card blue">
              <div className="kpi-icon blue"><BarChart2 size={22} /></div>
              <div className="kpi-body">
                <div className="kpi-value">{stats.total}</div>
                <div className="kpi-label">Total tous statuts</div>
              </div>
            </div>
            <div className="kpi-card green">
              <div className="kpi-icon green"><ClipboardList size={22} /></div>
              <div className="kpi-body">
                <div className="kpi-value">{stats.totalCeMois}</div>
                <div className="kpi-label">Ce mois-ci</div>
              </div>
            </div>
            <div className="kpi-card purple">
              <div className="kpi-icon purple"><TrendingUp size={22} /></div>
              <div className="kpi-body">
                <div className="kpi-value">{stats.tauxRegen}%</div>
                <div className="kpi-label">Taux régénération</div>
              </div>
            </div>
          </div>

          {/* Pie chart + Volume mensuel */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* Pie chart par statut */}
            <div className="pki-card p-6">
              <div className="section-title mb-4">
                <div className="flex items-center gap-2">
                  <PieChartIcon size={15} className="text-purple-500" />
                  <span>Répartition par statut</span>
                </div>
              </div>
              <PieChart data={pieData} />
            </div>

            {/* Volume mensuel */}
            <div className="pki-card p-6">
              <div className="section-title">
                <div className="flex items-center gap-2">
                  <BarChart2 size={15} className="text-blue-500" />
                  <span>Volume mensuel (6 derniers mois)</span>
                </div>
              </div>
              <div className="flex items-end gap-3 pt-2">
                {stats.volumesMois.map((v) => {
                  const h = Math.max(8, Math.round((v.count / maxVol) * 120));
                  return (
                    <div key={v.mois} className="flex flex-1 flex-col items-center gap-2">
                      <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{v.count}</span>
                      <div
                        className="w-full rounded-lg bg-blue-500/80 dark:bg-blue-600/80 transition-all"
                        style={{ height: `${h}px` }}
                      />
                      <span className="text-[10px] text-slate-400">{fmt(v.mois)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Top 5 entités */}
          <div className="pki-card p-6">
            <div className="section-title">
              <div className="flex items-center gap-2">
                <Medal size={15} className="text-amber-500" />
                <span>Top entités par volume</span>
              </div>
            </div>
            {stats.top5Entites.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <Building2 size={28} className="mb-2 text-slate-300 dark:text-slate-600" />
                <p className="text-sm text-slate-400">Aucune donnée d'entité disponible.</p>
              </div>
            ) : (
              <div className="space-y-3 pt-1">
                {stats.top5Entites.map((ent, i) => {
                  const barW = Math.max(4, Math.round((Number(ent.count) / maxTop) * 100));
                  return (
                    <div key={ent.entiteId} className="flex items-center gap-3">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: RANK_COLORS[i] ?? '#6B7280' }}
                      >
                        {i + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                            {ent.nom}
                          </span>
                          <span className="shrink-0 tabular-nums text-xs font-bold text-slate-500 dark:text-slate-400">
                            {ent.count}
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-700">
                          <div
                            className="h-1.5 rounded-full transition-all"
                            style={{ width: `${barW}%`, backgroundColor: RANK_COLORS[i] ?? '#6B7280' }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ────── TAB TABLEAU DES RÉCÉPISSÉS ────── */}
      {activeTab === 'list' && (
        <div className="pki-card overflow-hidden">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 dark:border-slate-700 p-4">
            <div className="relative flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder="Rechercher par numéro ou nom…"
                value={tableSearch}
                onChange={e => { setTableSearch(e.target.value); setTablePage(0); }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            </div>
            <select
              value={tableStatut}
              onChange={e => { setTableStatut(e.target.value); setTablePage(0); }}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {STATUTS.map(s => <option key={s} value={s}>{STATUT_LABELS[s]}</option>)}
            </select>
            <button
              onClick={loadList}
              disabled={loadingList}
              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
            >
              <RefreshCw size={13} className={loadingList ? 'animate-spin' : ''} />
              Actualiser
            </button>
            <span className="ml-auto text-xs text-slate-400">
              {filteredRecepisses.length} récépissé{filteredRecepisses.length !== 1 ? 's' : ''}
            </span>
          </div>

          {/* Table */}
          {loadingList ? (
            <div className="flex justify-center py-12">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-slate-200 border-t-blue-500" />
            </div>
          ) : filteredRecepisses.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <ClipboardList size={36} className="mb-3 opacity-30" />
              <p className="text-sm">Aucun récépissé trouvé</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Numéro</th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Demandeur</th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Type</th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Émission</th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Expiration</th>
                      <th className="whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Statut</th>
                      <th className="whitespace-nowrap px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50">
                    {pageRecepisses.map((rec) => (
                      <tr key={rec.id} className="group transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">{rec.numero}</span>
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-200">{rec.nomComplet || '—'}</td>
                        <td className="px-4 py-3 text-slate-500 dark:text-slate-400">{rec.typeCertificat || '—'}</td>
                        <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-slate-400">{fmtDate(rec.dateGeneration)}</td>
                        <td className="px-4 py-3 tabular-nums text-slate-500 dark:text-slate-400">{fmtDate(rec.dateExpiration)}</td>
                        <td className="px-4 py-3">
                          <span className={STATUT_BADGE[rec.statut] ?? 'inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs font-semibold'}>
                            {STATUT_LABELS[rec.statut] ?? rec.statut}
                          </span>
                          {rec.statut === 'ANNULE' && rec.motifAnnulation && (
                            <p className="mt-0.5 text-[11px] text-slate-400 italic max-w-[180px] truncate" title={rec.motifAnnulation}>
                              {rec.motifAnnulation}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            {/* Annuler — disponible si VALIDE ou EXPIRE */}
                            {(rec.statut === 'VALIDE' || rec.statut === 'EXPIRE') && (
                              <button
                                onClick={() => openCancel(rec)}
                                className="flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 transition hover:bg-red-100 dark:hover:bg-red-900/40"
                                title="Annuler ce récépissé"
                              >
                                <Ban size={12} /> Annuler
                              </button>
                            )}
                            {/* Régénérer — disponible si EXPIRE ou ANNULE */}
                            {(rec.statut === 'EXPIRE' || rec.statut === 'ANNULE') && (
                              <button
                                onClick={() => openRegen(rec)}
                                className="flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 px-2.5 py-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 transition hover:bg-blue-100 dark:hover:bg-blue-900/40"
                                title="Régénérer ce récépissé"
                              >
                                <RotateCcw size={12} /> Régénérer
                              </button>
                            )}
                            {/* Télécharger PDF */}
                            <a
                              href={`${API_BASE}/admin/recepisses/${rec.id}/download`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 transition hover:bg-slate-50 dark:hover:bg-slate-700"
                              title="Télécharger le PDF"
                            >
                              <Download size={12} /> PDF
                            </a>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-200 dark:border-slate-700 px-4 py-3">
                  <span className="text-xs text-slate-400">
                    Page {tablePage + 1} sur {totalPages} ({filteredRecepisses.length} résultats)
                  </span>
                  <div className="flex gap-1">
                    <button
                      onClick={() => setTablePage(p => Math.max(0, p - 1))}
                      disabled={tablePage === 0}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      <ChevronLeft size={14} />
                    </button>
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      const pg = Math.max(0, Math.min(totalPages - 5, tablePage - 2)) + i;
                      return (
                        <button
                          key={pg}
                          onClick={() => setTablePage(pg)}
                          className={`flex h-8 w-8 items-center justify-center rounded-lg text-xs font-semibold transition ${pg === tablePage ? 'bg-blue-500 text-white' : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}
                        >
                          {pg + 1}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => setTablePage(p => Math.min(totalPages - 1, p + 1))}
                      disabled={tablePage >= totalPages - 1}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-700"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ────── MODAL ANNULATION ────── */}
      <Modal
        open={cancelModal}
        title="Annuler le récépissé"
        onClose={() => !cancelLoading && setCancelModal(false)}
        size="md"
        closeOnBackdrop={!cancelLoading}
        footer={
          <>
            <button
              onClick={() => setCancelModal(false)}
              disabled={cancelLoading}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
            >
              Annuler
            </button>
            <button
              onClick={submitCancel}
              disabled={cancelLoading || !cancelMotif.trim()}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 flex items-center gap-2"
            >
              {cancelLoading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              <Ban size={14} /> Confirmer l'annulation
            </button>
          </>
        }
      >
        {cancelTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wider">Récépissé concerné</p>
              <p className="font-mono font-bold text-slate-800 dark:text-slate-100">{cancelTarget.numero}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">{cancelTarget.nomComplet}</p>
              <p className="text-xs text-slate-400">{cancelTarget.typeCertificat}</p>
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700 dark:text-slate-200">
                Motif d'annulation <span className="text-red-500">*</span>
              </label>
              <textarea
                rows={4}
                value={cancelMotif}
                onChange={e => { setCancelMotif(e.target.value); setCancelError(null); }}
                placeholder="Saisissez le motif d'annulation…"
                className="w-full resize-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500"
              />
              {cancelError && (
                <p className="mt-1.5 text-xs text-red-500 flex items-center gap-1">
                  <XCircle size={12} /> {cancelError}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3 text-xs text-amber-700 dark:text-amber-300 flex gap-2">
              <AlertCircle size={14} className="mt-0.5 shrink-0" />
              <span>Cette action est irréversible. Le récépissé sera marqué comme <strong>ANNULÉ</strong> et ne pourra plus être utilisé.</span>
            </div>
          </div>
        )}
      </Modal>

      {/* ────── MODAL RÉGÉNÉRATION ────── */}
      <Modal
        open={regenModal}
        title="Régénérer le récépissé"
        onClose={() => !regenLoading && setRegenModal(false)}
        size="md"
        closeOnBackdrop={!regenLoading}
        footer={
          <>
            <button
              onClick={() => setRegenModal(false)}
              disabled={regenLoading}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
            >
              Annuler
            </button>
            <button
              onClick={submitRegen}
              disabled={regenLoading}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 flex items-center gap-2"
            >
              {regenLoading && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              <RotateCcw size={14} /> Confirmer la régénération
            </button>
          </>
        }
      >
        {regenTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-4 space-y-1">
              <p className="text-xs text-slate-400 uppercase tracking-wider">Récépissé à régénérer</p>
              <p className="font-mono font-bold text-slate-800 dark:text-slate-100">{regenTarget.numero}</p>
              <p className="text-sm text-slate-600 dark:text-slate-300">{regenTarget.nomComplet}</p>
              <p className="text-xs text-slate-400">{regenTarget.typeCertificat} — Statut : {STATUT_LABELS[regenTarget.statut]}</p>
            </div>

            <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-900/20 p-3 text-xs text-blue-700 dark:text-blue-300 flex gap-2">
              <RotateCcw size={14} className="mt-0.5 shrink-0" />
              <span>
                Un nouveau récépissé sera généré avec la mention <strong>"Remplace {regenTarget.numero}"</strong>.
                L'ancien récépissé sera marqué comme <strong>REMPLACÉ</strong>.
              </span>
            </div>

            {regenError && (
              <p className="text-xs text-red-500 flex items-center gap-1">
                <XCircle size={12} /> {regenError}
              </p>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
