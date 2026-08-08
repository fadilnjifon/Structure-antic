import { useEffect, useState } from 'react';
import { produitServiceApi, ProduitServiceItem, readApiError } from '../services/api';
import { useToast } from '../components/Toast';
import {
  Package, Plus, Edit, Trash2, Power,
  Tag, AlertCircle, RefreshCw
} from 'lucide-react';

const TYPES_PRODUIT = [
  { value: 'CERTIFICAT_PERSONNE_PHYSIQUE', label: 'Certificat Personne Physique' },
  { value: 'CERTIFICAT_PERSONNE_MORALE',   label: 'Certificat Personne Morale / Entreprise' },
  { value: 'CERTIFICAT_ADMINISTRATION',    label: 'Certificat Administration Publique' },
  { value: 'CERTIFICAT_SERVEUR_TLS',         label: 'Certificat Serveur TLS/SSL' },
  { value: 'CERTIFICAT_CODE_SIGNING',       label: 'Certificat Code Signing' },
  { value: 'CERTIFICAT_EMAIL',              label: 'Certificat Email (S/MIME)' },
  { value: 'HORODATAGE',                     label: 'Service d\'Horodatage Qualifié' },
  { value: 'SIGNATURE_ELECTRONIQUE',        label: 'Service de Signature Électronique' },
  { value: 'AUTRE',                         label: 'Autre Produit / Service' },
];

export default function SuperAdminCataloguePage() {
  const { addToast } = useToast();
  const [produits, setProduits] = useState<ProduitServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ProduitServiceItem | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [form, setForm] = useState({
    nom: '',
    description: '',
    typeProduit: 'CERTIFICAT_PERSONNE_PHYSIQUE',
    prix: 50000,
    prixTlsMultiDomaines: 100000,
    prixTlsWildcard: 200000,
    devise: 'XAF',
    dureeValiditeMois: 12,
    actif: true,
    conditions: '',
  });

  const loadProduits = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await produitServiceApi.getAll();
      setProduits(data);
    } catch (e: any) {
      setError(readApiError(e, 'Impossible de charger le catalogue.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProduits();
  }, []);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm({
      nom: '',
      description: '',
      typeProduit: 'CERTIFICAT_PERSONNE_PHYSIQUE',
      prix: 50000,
      prixTlsMultiDomaines: 100000,
      prixTlsWildcard: 200000,
      devise: 'XAF',
      dureeValiditeMois: 12,
      actif: true,
      conditions: '',
    });
    setIsModalOpen(true);
  };

  const openEditModal = (item: ProduitServiceItem) => {
    setEditingItem(item);
    setForm({
      nom: item.nom,
      description: item.description || '',
      typeProduit: item.typeProduit,
      prix: item.prix,
      prixTlsMultiDomaines: item.prixTlsMultiDomaines ?? item.prix * 2,
      prixTlsWildcard: item.prixTlsWildcard ?? item.prix * 3.5,
      devise: item.devise || 'XAF',
      dureeValiditeMois: item.dureeValiditeMois || 12,
      actif: item.actif,
      conditions: item.conditions || '',
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editingItem) {
        await produitServiceApi.update(editingItem.id, form);
        addToast({ message: 'Produit mis à jour avec succès.', type: 'success' });
      } else {
        await produitServiceApi.create(form);
        addToast({ message: 'Produit créé avec succès.', type: 'success' });
      }
      setIsModalOpen(false);
      loadProduits();
    } catch (err: any) {
      addToast({ message: readApiError(err, 'Erreur lors de l\'enregistrement.'), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActif = async (item: ProduitServiceItem) => {
    try {
      const updated = await produitServiceApi.toggleActif(item.id);
      addToast({ message: `Produit "${updated.nom}" ${updated.actif ? 'activé' : 'désactivé'}.`, type: 'info' });
      setProduits(prev => prev.map(p => p.id === item.id ? { ...p, actif: updated.actif } : p));
    } catch (err: any) {
      addToast({ message: readApiError(err, 'Erreur lors de la modification.'), type: 'error' });
    }
  };

  const handleDelete = async (item: ProduitServiceItem) => {
    if (!window.confirm(`Êtes-vous sûr de vouloir supprimer définitivement "${item.nom}" ?`)) return;
    try {
      await produitServiceApi.delete(item.id);
      addToast({ message: `Produit "${item.nom}" supprimé.`, type: 'success' });
      setProduits(prev => prev.filter(p => p.id !== item.id));
    } catch (err: any) {
      addToast({ message: readApiError(err, 'Erreur lors de la suppression.'), type: 'error' });
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 py-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-gradient-to-r from-emerald-800 to-teal-900 p-6 text-white shadow-xl dark:from-neutral-900 dark:to-emerald-950">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
            <Package size={16} /> Administration SuperAdmin
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Catalogue Produits & Services PKI
          </h1>
          <p className="mt-1 text-sm text-emerald-100/80">
            Gérez la grille tarifaire, la durée de validité et les conditions des certificats et services qualifiés.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-300"
        >
          <Plus size={18} /> Nouveau Produit / Service
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          <AlertCircle size={18} className="flex-shrink-0 text-rose-600" />
          <span>{error}</span>
          <button onClick={loadProduits} className="ml-auto flex items-center gap-1 text-xs font-semibold underline">
            <RefreshCw size={12} /> Réessayer
          </button>
        </div>
      )}

      {/* Grid of products */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-emerald-500 border-t-transparent" />
        </div>
      ) : produits.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-gray-300 p-12 text-center dark:border-neutral-700">
          <Package size={48} className="mx-auto text-gray-400 dark:text-gray-600" />
          <h3 className="mt-4 text-lg font-semibold text-gray-800 dark:text-gray-200">Aucun produit dans le catalogue</h3>
          <p className="mt-1 text-sm text-gray-500">Cliquez sur le bouton ci-dessus pour ajouter le premier produit.</p>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {produits.map((item) => (
            <div
              key={item.id}
              className={`relative flex flex-col justify-between rounded-2xl border bg-white p-6 shadow-sm transition hover:shadow-md dark:bg-neutral-800 ${
                item.actif
                  ? 'border-gray-200 dark:border-neutral-700'
                  : 'border-amber-200 bg-amber-50/20 dark:border-amber-900/40 dark:bg-neutral-900/40 opacity-75'
              }`}
            >
              <div>
                {/* Header status badge */}
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Tag size={12} />
                    {TYPES_PRODUIT.find(t => t.value === item.typeProduit)?.label || item.typeProduit}
                  </span>
                  <button
                    onClick={() => handleToggleActif(item)}
                    title={item.actif ? 'Désactiver' : 'Activer'}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold transition ${
                      item.actif
                        ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-900/50 dark:text-emerald-200'
                        : 'bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200'
                    }`}
                  >
                    <Power size={11} />
                    {item.actif ? 'Actif' : 'Inactif'}
                  </button>
                </div>

                {/* Nom & Prix */}
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                  {item.nom}
                </h3>
                <div className="mt-2 flex items-baseline gap-1">
                  <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {Number(item.prix).toLocaleString('fr-FR')}
                  </span>
                  <span className="text-sm font-semibold text-gray-500">{item.devise || 'XAF'}</span>
                  <span className="ml-2 text-xs text-gray-400">/ {item.dureeValiditeMois} mois</span>
                </div>

                {/* Description */}
                {item.description && (
                  <p className="mt-3 text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                    {item.description}
                  </p>
                )}

                {/* Conditions */}
                {item.conditions && (
                  <div className="mt-4 rounded-xl bg-gray-50 p-3 dark:bg-neutral-900/60">
                    <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Conditions & Pièces :</p>
                    <p className="mt-0.5 text-xs text-gray-700 dark:text-gray-300">{item.conditions}</p>
                  </div>
                )}
              </div>

              {/* Card Footer Actions */}
              <div className="mt-6 flex items-center justify-end gap-2 border-t border-gray-100 pt-4 dark:border-neutral-700/60">
                <button
                  onClick={() => openEditModal(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 transition hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-700 dark:text-gray-200 dark:hover:bg-neutral-600"
                >
                  <Edit size={13} /> Modifier
                </button>
                <button
                  onClick={() => handleDelete(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/40 dark:bg-rose-950/30 dark:text-rose-300"
                >
                  <Trash2 size={13} /> Supprimer
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Form Create / Edit */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-neutral-800 flex flex-col max-h-[90vh]">
            <div className="flex-shrink-0 mb-4">
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                {editingItem ? 'Modifier le produit' : 'Créer un produit / service'}
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Remplissez la fiche du catalogue accessible aux utilisateurs lors des commandes.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
              <div className="max-h-[65vh] overflow-y-auto pr-2 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Nom du produit / service <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.nom}
                    onChange={(e) => setForm({ ...form, nom: e.target.value })}
                    placeholder="Ex: Certificat Personne Physique Qualifié"
                    className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Type de produit <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={form.typeProduit}
                      onChange={(e) => setForm({ ...form, typeProduit: e.target.value })}
                      className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    >
                      {TYPES_PRODUIT.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Prix Standard (XAF) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      min="5"
                      required
                      value={form.prix}
                      onChange={(e) => setForm({ ...form, prix: Number(e.target.value) })}
                      className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>
                </div>

                {form.typeProduit === 'CERTIFICAT_SERVEUR_TLS' && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 dark:border-emerald-900/40 dark:bg-emerald-950/20 space-y-3">
                    <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Tarification Déclinée TLS / SSL</p>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300">Prix Multi-domaines (XAF)</label>
                        <input
                          type="number"
                          min="5"
                          value={form.prixTlsMultiDomaines}
                          onChange={(e) => setForm({ ...form, prixTlsMultiDomaines: Number(e.target.value) })}
                          placeholder="Ex: 200000"
                          className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300">Prix Wildcard (XAF)</label>
                        <input
                          type="number"
                          min="5"
                          value={form.prixTlsWildcard}
                          onChange={(e) => setForm({ ...form, prixTlsWildcard: Number(e.target.value) })}
                          placeholder="Ex: 350000"
                          className="mt-1 w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Durée de validité (Mois)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={form.dureeValiditeMois}
                      onChange={(e) => setForm({ ...form, dureeValiditeMois: Number(e.target.value) })}
                      className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Statut du produit
                    </label>
                    <select
                      value={form.actif ? 'true' : 'false'}
                      onChange={(e) => setForm({ ...form, actif: e.target.value === 'true' })}
                      className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                    >
                      <option value="true">Actif (disponible à la commande)</option>
                      <option value="false">Inactif (masqué)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Description courte
                  </label>
                  <textarea
                    rows={2}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Expliquez à quoi sert ce certificat..."
                    className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
                    Conditions & Pièces exigées
                  </label>
                  <textarea
                    rows={2}
                    value={form.conditions}
                    onChange={(e) => setForm({ ...form, conditions: e.target.value })}
                    placeholder="Ex: CNI obligatoire, présence au guichet AEL pour délivrance..."
                    className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Actions Modal - Fixed at bottom */}
              <div className="sticky bottom-0 bg-white dark:bg-neutral-800 pt-4 border-t border-gray-100 dark:border-neutral-700 z-10 mt-4 flex items-center justify-end gap-3 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-700 dark:text-gray-200"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-md hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? 'Enregistrement...' : editingItem ? 'Mettre à jour' : 'Créer le produit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
