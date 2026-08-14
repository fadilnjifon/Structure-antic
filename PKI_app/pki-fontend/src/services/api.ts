import axios from 'axios';
import { notify } from '../utils/notify';

/**
 * Configuration de l'API client pour communiquer avec le backend
 */

const API_BASE_URL = (import.meta as any).env.VITE_API_URL || 'http://localhost:8080/api';
const API_BASE_URL_CLEAN = API_BASE_URL.replace(/\/+$/, '');

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Requete invalide. Verifiez les informations saisies.',
  401: 'Authentification requise.',
  403: 'Acces refuse pour cette operation.',
  404: 'Ressource introuvable.',
  409: 'Conflit detecte. La ressource existe deja ou son etat ne permet pas cette action.',
  413: 'Fichier trop volumineux.',
  415: 'Format de donnees non supporte.',
  422: 'Certaines donnees ne sont pas valides.',
  429: 'Trop de requetes. Reessayez dans quelques instants.',
  500: 'Erreur serveur interne. Reessayez plus tard.',
  502: 'Service temporairement indisponible.',
  503: 'Service indisponible. Reessayez plus tard.',
  504: 'Le delai de reponse est depasse.',
};

export function readApiError(err: any, fallback = 'Une erreur est survenue.'): string {
  const status = err?.response?.status;
  const payload = err?.response?.data;
  const normalizeBackendMessage = (msg: string): string => {
    const lower = msg.toLowerCase();
    // ── Erreurs CSR / CA ───────────────────────────────────────────────────────
    if (lower.includes('echec signature csr') || lower.includes('ca-store') || lower.includes('.pem')) {
      return 'Impossible de signer la CSR : AC absente ou non configurée. Veuillez initialiser ou régénérer l\'AC.';
    }
    if (lower.includes('request must be in csr_submitted state')) {
      return 'Cette demande ne peut pas être signée maintenant. Le CSR utilisateur n\'est pas encore soumis.';
    }
    if (lower.includes('no csr provided')) {
      return 'Aucun CSR n\'a été fourni pour cette demande.';
    }
    // ── Erreurs Hibernate / JPA ────────────────────────────────────────────────
    if (lower.includes('lazyinitializationexception') || lower.includes('lazy initialization')) {
      return 'Erreur de chargement de données. Veuillez réessayer ou contacter le support.';
    }
    if (lower.includes('could not initialize proxy')) {
      return 'Erreur interne de chargement. Veuillez réessayer.';
    }
    if (lower.includes('detached entity passed to persist')) {
      return 'Conflit de données détecté. Veuillez rafraîchir la page et réessayer.';
    }
    if (lower.includes('object references an unsaved transient instance')) {
      return 'Erreur d\'association de données. Veuillez vérifier les informations et réessayer.';
    }
    // ── Erreurs de contrainte SQL ──────────────────────────────────────────────
    if (lower.includes('constraintviolationexception') || lower.includes('constraint violation') || lower.includes('violates check constraint')) {
      return 'Les données soumises ne respectent pas les règles de validation. Vérifiez vos informations.';
    }
    if (lower.includes('foreign key') || lower.includes('clé étrangère') || lower.includes('referential integrity')) {
      return 'Impossible de supprimer ou modifier cet élément : il est utilisé par d\'autres données.';
    }
    if (lower.includes('duplicate key') || lower.includes('unique constraint') || lower.includes('already exists')) {
      return 'Cette ressource existe déjà. Veuillez vérifier vos informations.';
    }
    // ── Erreurs Java génériques ────────────────────────────────────────────────
    if (lower.includes('nullpointerexception')) {
      return 'Erreur interne du serveur. Veuillez réessayer ou contacter le support.';
    }
    if (lower.includes('classcastexception')) {
      return 'Erreur de traitement des données. Veuillez réessayer.';
    }
    if (lower.includes('stackoverflowerror') || lower.includes('outofmemoryerror')) {
      return 'Le serveur a rencontré une surcharge. Veuillez réessayer dans quelques instants.';
    }
    if (lower.includes('method not allowed')) {
      return 'Cette opération n\'est pas autorisée sur cette ressource.';
    }
    // ── Taille des fichiers ────────────────────────────────────────────────────
    if (lower.includes('maximum upload size exceeded')) {
      return 'Fichier trop volumineux.';
    }
    return msg;
  };

  if (typeof payload === 'string' && payload.trim().length > 0) {
    return normalizeBackendMessage(payload.trim());
  }
  if (payload?.error) return normalizeBackendMessage(String(payload.error));
  if (payload?.message) return normalizeBackendMessage(String(payload.message));
  if (status && STATUS_MESSAGES[status]) return STATUS_MESSAGES[status];
  if (err?.code === 'ECONNABORTED' || String(err?.message || '').toLowerCase().includes('timeout')) {
    return 'Le serveur met trop de temps a repondre. Veuillez reessayer.';
  }
  if (err?.message === 'Network Error') {
    return 'Impossible de joindre le serveur. Verifiez votre connexion.';
  }
  return fallback;
}

// Instance Axios configurée
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

// Intercepteur pour ajouter le token JWT à toutes les requêtes (y compris multipart/form-data)
apiClient.interceptors.request.use(
  (config: any) => {
    const token = localStorage.getItem('accessToken');
    if (token) {
      config.headers = config.headers || {};
      if (typeof config.headers.set === 'function') {
        config.headers.set('Authorization', `Bearer ${token}`);
      } else {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error: any) => Promise.reject(error)
);

// Auto-refresh : une seule tentative de refresh en cours à la fois
let isRefreshing = false;
let refreshQueue: Array<(token: string) => void> = [];

function drainRefreshQueue(newToken: string) {
  refreshQueue.forEach(cb => cb(newToken));
  refreshQueue = [];
}

function redirectToLogin() {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  if (!window.location.hash.includes('/login')) {
    window.location.href = '/#/login';
  }
}

// Intercepteur pour gérer les erreurs 401 (token expiré) avec auto-refresh sécurisé
apiClient.interceptors.response.use(
  (response: any) => response,
  async (error: any) => {
    const originalRequest = error?.config;

    // Si pas de réponse (erreur réseau, hors ligne, timeout) ou statut non-401, NE JAMAIS déconnecter
    if (!error?.response || error.response.status !== 401) {
      error.message = readApiError(error, 'Erreur de communication avec le serveur.');
      if (!originalRequest?._suppressToast) {
        notify('error', error.message);
      }
      return Promise.reject(error);
    }

    // Éviter les boucles si c'est déjà un retry ou un appel d'authentification direct
    if (originalRequest._retried || originalRequest.url?.includes('/auth/login') || originalRequest.url?.includes('/auth/register')) {
      error.message = readApiError(error, 'Accès non autorisé.');
      return Promise.reject(error);
    }

    const refreshToken = localStorage.getItem('refreshToken');

    // Sans token de rafraîchissement, redirection silencieuse vers login
    if (!refreshToken) {
      redirectToLogin();
      return Promise.reject(error);
    }

    // Si l'échec 401 survient sur l'endpoint de rafraîchissement lui-même
    if (originalRequest.url?.includes('/auth/refresh')) {
      redirectToLogin();
      return Promise.reject(error);
    }

    originalRequest._retried = true;

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        refreshQueue.push((newToken: string) => {
          if (!newToken) {
            reject(error);
            return;
          }
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
          resolve(apiClient(originalRequest));
        });
      });
    }

    isRefreshing = true;
    try {
      const resp = await axios.post<{ accessToken: string; refreshToken: string }>(
        `${API_BASE_URL_CLEAN}/auth/refresh`,
        { refreshToken }
      );
      const { accessToken, refreshToken: newRefresh } = resp.data;
      localStorage.setItem('accessToken', accessToken);
      if (newRefresh) {
        localStorage.setItem('refreshToken', newRefresh);
      }
      drainRefreshQueue(accessToken);
      originalRequest.headers = originalRequest.headers || {};
      originalRequest.headers.Authorization = `Bearer ${accessToken}`;
      return apiClient(originalRequest);
    } catch (refreshErr: any) {
      drainRefreshQueue('');
      // Redirection silencieuse uniquement si le backend réclame une réauthentification (statut 401 ou 403)
      const isAuthError = refreshErr?.response && (refreshErr.response.status === 401 || refreshErr.response.status === 403);
      if (isAuthError) {
        redirectToLogin();
      }
      return Promise.reject(refreshErr);
    } finally {
      isRefreshing = false;
    }
  }
);

/**
 * Types de données
 */
export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'ADMIN' | 'USER' | 'SUPER_ADMIN' | 'AE_CENTRALE' | 'ADMIN_AEL' | 'AEL' | 'FINANCIAL_OPERATOR';
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string;
  lastLogin?: string;
  avatarUrl?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  telephone?: string;
}

export interface JwtResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  user: User;
}

export interface OtpRequiredResponse {
  status: 'OTP_REQUIRED';
  email: string;
}

export interface TwoFaRequiredResponse {
  status: '2FA_REQUIRED';
  pendingToken: string;
}

export interface ProduitServiceItem {
  id: string;
  nom: string;
  description?: string;
  typeProduit: string;
  prix: number;
  prixTlsMultiDomaines?: number;
  prixTlsWildcard?: number;
  devise: string;
  dureeValiditeMois: number;
  actif: boolean;
  conditions?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DashboardData {
  totalUsers: number;
  pendingRequests: number;
  activeCertificates: number;
  revokedCertificates: number;
  caStatus: CAStatus;
}

export interface CAStatus {
  isActive: boolean;
  isInitialized: boolean;
  caName?: string;
  validFrom?: string;
  validUntil?: string;
  daysUntilExpiration?: number;
  subjectDN?: string;
}

/**
 * API Service
 */
export const authService = {
  /**
   * Inscription
   */
  register: async (data: RegisterRequest): Promise<OtpRequiredResponse> => {
    const payload = { ...data, email: data.email.trim().toLowerCase() };
    const response = await apiClient.post<OtpRequiredResponse>('/auth/register', payload);
    return response.data;
  },

  verifyOtp: async (email: string, code: string): Promise<User> => {
    const response = await apiClient.post<User>('/auth/verify-otp', { email, code });
    return response.data;
  },

  resendOtp: async (email: string): Promise<void> => {
    await apiClient.post('/auth/resend-otp', { email });
  },

  /**
   * Connexion — retourne JwtResponse ou TwoFaRequiredResponse
   */
  login: async (data: LoginRequest): Promise<JwtResponse | TwoFaRequiredResponse> => {
    const payload = { ...data, email: data.email.trim().toLowerCase() };
    const response = await apiClient.post<JwtResponse | TwoFaRequiredResponse>('/auth/login', payload);
    if ((response.data as any).status === '2FA_REQUIRED') return response.data;
    const jwt = response.data as JwtResponse;
    localStorage.setItem('accessToken', jwt.accessToken);
    localStorage.setItem('refreshToken', jwt.refreshToken);
    return jwt;
  },

  verify2Fa: async (pendingToken: string, code: string): Promise<JwtResponse> => {
    const response = await apiClient.post<JwtResponse>('/auth/verify-2fa', { pendingToken, code });
    localStorage.setItem('accessToken', response.data.accessToken);
    localStorage.setItem('refreshToken', response.data.refreshToken);
    return response.data;
  },

  /**
   * Déconnexion
   */
  logout: () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('refreshToken');
    window.location.href = '/#/login';
  },

  /**
   * Demande de réinitialisation de mot de passe
   */
  forgotPassword: async (email: string): Promise<any> => {
    const response = await apiClient.post<any>('/auth/forgot-password', { email: email.trim().toLowerCase() });
    return response.data;
  },

  /**
   * Réinitialise le mot de passe
   */
  resetPassword: async (token: string, password: string): Promise<any> => {
    const response = await apiClient.post<any>('/auth/reset-password', { token, password });
    return response.data;
  },
};

export interface Certificate {
  id: string;
  serialNumber: string;
  subjectDN: string;
  issuerDN: string;
  status: string;
  notBefore: string;
  notAfter: string;
  certificatePem: string;
  hasPrivateKey: boolean;
}

export interface AdminCertificate {
  id: string;
  userId?: string;
  userEmail?: string;
  serialNumber: string;
  subjectDN: string;
  issuerDN: string;
  status: string;
  issuedAt?: string;
  notAfter?: string;
  revokedAt?: string;
  revocationReason?: string;
}

export interface UserCertificateRequest {
  id: string;
  commonName: string;
  organization: string;
  organizationalUnit?: string;
  locality?: string;
  state?: string;
  country?: string;
  email: string;
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  birthPlace?: string;
  nationality?: string;
  identityDocumentType?: string;
  identityDocumentNumber?: string;
  identityDocumentExpiry?: string;
  status: string;
  submittedAt?: string;
  rejectionReason?: string;
  documents: string[];
  notes?: string;
}

export const userService = {
  /**
   * Récupérer le profil de l'utilisateur connecté
   */
  getMe: async (): Promise<User> => {
    const response = await apiClient.get<User>('/user/me');
    return response.data;
  },

  updateProfile: async (data: { firstName: string; lastName: string }): Promise<User> => {
    const response = await apiClient.put<User>('/user/profile', data);
    return response.data;
  },

  changePassword: async (data: { currentPassword: string; newPassword: string; confirmPassword: string }): Promise<void> => {
    await apiClient.post('/user/change-password', data);
  },

  updateAvatar: async (avatarUrl: string | null): Promise<User> => {
    const response = await apiClient.put<User>('/user/avatar', { avatarUrl });
    return response.data;
  },
  /**
   * Récupérer les certificats de l'utilisateur connecté
   */
  getMyCertificates: async (): Promise<Certificate[]> => {
    const response = await apiClient.get<Certificate[]>('/user/certificates');
    return response.data;
  },

  /**
   * Etapes 1-2: soumettre pour verification admin
   */
  submitCertificateRequest: async (form: FormData): Promise<any> => {
    const token = localStorage.getItem('accessToken');
    const response = await apiClient.post('/user/certificate-requests', form, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
      timeout: 120000,
    });
    return response.data;
  },

  /**
   * Correction et resoumission apres rejet admin
   */
  updateCertificateRequest: async (requestId: string, form: FormData): Promise<any> => {
    const response = await apiClient.put(`/user/certificate-requests/${requestId}`, form);
    return response.data;
  },

  /**
   * Etape 3: soumission CSR apres validation admin
   */
  submitRequestCsr: async (requestId: string, form: FormData): Promise<any> => {
    const response = await apiClient.post(`/user/certificate-requests/${requestId}/submit-csr`, form);
    return response.data;
  },

  generateAndSubmitRequestCsr: async (
    requestId: string,
    payload: { cn: string; o: string; ou?: string; l?: string; st?: string; c: string; email?: string }
  ): Promise<any> => {
    const response = await apiClient.post(`/user/certificate-requests/${requestId}/generate-csr`, null, {
      params: payload,
    });
    return response.data;
  },

  /**
   * Récupérer les demandes de certificats de l'utilisateur
   */
  getMyRequests: async (): Promise<UserCertificateRequest[]> => {
    const response = await apiClient.get<UserCertificateRequest[]>('/user/certificate-requests');
    return response.data;
  },

  getRequestDocumentBlob: async (requestId: string, filename: string, preview = false): Promise<Blob> => {
    const response = await apiClient.get(
      `/user/certificate-requests/${requestId}/documents/${encodeURIComponent(filename)}`,
      {
        params: { preview },
        responseType: 'blob',
      }
    );
    return response.data as Blob;
  },

  validateToken: async (
    requestId: string,
    token: string
  ): Promise<{ certificateId: string; certificate: string; fingerprint: string; issuedAt: string; expiresAt: string }> => {
    const response = await apiClient.post(
      `/user/certificate-requests/${requestId}/validate-token`,
      null,
      { params: { token } }
    );
    return response.data as { certificateId: string; certificate: string; fingerprint: string; issuedAt: string; expiresAt: string };
  },

  /**
   * Télécharger un certificat par ID
   */
  downloadCertificate: async (certificateId: string, format: 'pem' | 'crt' = 'pem'): Promise<Blob> => {
    const response = await apiClient.get(`/user/certificates/${certificateId}/download`, {
      params: { format },
      responseType: 'blob'
    });
    return response.data as Blob;
  },

  downloadCertificateP12: async (certificateId: string): Promise<{ p12Base64: string; password: string; emailSent: boolean; filename: string }> => {
    const response = await apiClient.post<{ p12Base64: string; password: string; emailSent: boolean; filename: string }>(`/user/certificates/${certificateId}/download-p12`, {});
    return response.data;
  },

  revokeCertificate: async (certificateId: string, reason?: string): Promise<any> => {
    const response = await apiClient.post(`/user/certificates/${certificateId}/revoke`, null, {
      params: { reason },
    });
    return response.data;
  },

  renewCertificate: async (certificateId: string): Promise<any> => {
    const response = await apiClient.post(`/user/certificates/${certificateId}/renew`);
    return response.data;
  },

  getCrl: async (): Promise<string> => {
    const response = await apiClient.get<string>('/user/crl', { _suppressToast: true } as any);
    return response.data;
  },
};

export const adminService = {
  /**
   * Récupérer le dashboard admin
   */
  getDashboard: async (): Promise<DashboardData> => {
    const response = await apiClient.get<DashboardData>('/admin/dashboard');
    return response.data;
  },

  getSystemStats: async (): Promise<{ users: number; certificates: number; certificateRequests: number; activeCA: boolean }> => {
    const response = await apiClient.get<{ users: number; certificates: number; certificateRequests: number; activeCA: boolean }>('/admin/stats');
    return response.data;
  },

  /**
   * Initialiser l'AC Racine
   */
  initializeCA: async (): Promise<CAStatus> => {
    const response = await apiClient.post<CAStatus>('/admin/ca/initialize');
    return response.data;
  },

  generateRootCA: async (name: string): Promise<any> => {
    const response = await apiClient.post('/admin/generate-ca', null, {
      params: { name },
    });
    return response.data;
  },

  generateIntermediateCA: async (payload: { name: string; keySize: number; validityDays: number }): Promise<any> => {
    const response = await apiClient.post('/admin/generate-intermediate-ca', null, {
      params: payload,
    });
    return response.data;
  },

  /**
   * Récupérer le statut de l'AC
   */
  getCAStatus: async (): Promise<CAStatus> => {
    const response = await apiClient.get<CAStatus>('/admin/ca/status');
    return response.data;
  },

  /**
   * Certificate request management (admin)
   */
  getCertificateRequests: async (status?: string, page = 0, size = 20): Promise<{ items: any[]; total: number; page: number; size: number; totalPages: number }> => {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    params.set('page', String(page));
    params.set('size', String(size));
    const url = `/admin/certificate-requests?${params.toString()}`;
    const response = await apiClient.get<any>(url);
    return response.data;
  },

  getCertificateRequest: async (id: string): Promise<any> => {
    const response = await apiClient.get<any>(`/admin/certificate-requests/${id}`);
    return response.data;
  },

  downloadRequestDocument: (requestId: string, filename: string): string => {
    // URL backend absolue pour fonctionner en production
    return `${API_BASE_URL_CLEAN}/admin/certificate-requests/${requestId}/documents/${encodeURIComponent(filename)}`;
  },

  getRequestDocumentBlob: async (requestId: string, filename: string): Promise<Blob> => {
    const response = await apiClient.get(
      `/admin/certificate-requests/${requestId}/documents/${encodeURIComponent(filename)}`,
      { responseType: 'blob' }
    );
    return response.data as Blob;
  },

  approveRequest: async (id: string, validityDays = 365): Promise<any> => {
    const response = await apiClient.post(`/admin/certificate-requests/${id}/approve`, null, { params: { validityDays } });
    return response.data;
  },

  rejectRequest: async (id: string, reason?: string): Promise<any> => {
    const response = await apiClient.post(`/admin/certificate-requests/${id}/reject`, null, { params: { reason } });
    return response.data;
  },

  reviewApprove: async (id: string): Promise<any> => {
    const response = await apiClient.post(`/admin/certificate-requests/${id}/review-approve`);
    return response.data;
  },

  reviewReject: async (id: string, reason?: string): Promise<any> => {
    const response = await apiClient.post(`/admin/certificate-requests/${id}/review-reject`, null, { params: { reason } });
    return response.data;
  },

  signCsr: async (csrPem: string, validityDays = 365, userId?: string): Promise<any> => {
    const response = await apiClient.post(`/admin/sign-csr`, csrPem, {
      params: { validityDays, userId },
      headers: { 'Content-Type': 'text/plain' },
    });
    return response.data;
  },

  generateCrl: async (): Promise<any> => {
    const response = await apiClient.post('/admin/generate-crl');
    return response.data;
  },

  rotateCrl: async (): Promise<any> => {
    const response = await apiClient.post('/admin/rotate-crl');
    return response.data;
  },

  getCrl: async (): Promise<string> => {
    // La page gère son propre affichage d'erreur — pas de toast global
    const response = await apiClient.get<string>('/admin/crl', { _suppressToast: true } as any);
    return response.data;
  },

  getCertificates: async (
    status?: string,
    page = 0,
    size = 20
  ): Promise<{ items: AdminCertificate[]; total: number; page: number; size: number; totalPages: number }> => {
    const params = new URLSearchParams();
    if (status && status !== 'ALL') params.set('status', status);
    params.set('page', String(page));
    params.set('size', String(size));
    const response = await apiClient.get<{ items: AdminCertificate[]; total: number; page: number; size: number; totalPages: number }>(
      `/admin/certificates?${params.toString()}`
    );
    return response.data;
  },

  getAuditLogs: async (
    action?: string,
    page = 0,
    size = 20
  ): Promise<{ items: any[]; total: number; page: number; size: number; totalPages: number }> => {
    const params = new URLSearchParams();
    if (action && action !== 'ALL') params.set('action', action);
    params.set('page', String(page));
    params.set('size', String(size));
    const response = await apiClient.get<{ items: any[]; total: number; page: number; size: number; totalPages: number }>(
      `/admin/audit-logs?${params.toString()}`
    );
    return response.data;
  },

  downloadGlobalFinancialReport: async (): Promise<void> => {
    const response = await apiClient.get('/admin/finance/export/global', {
      responseType: 'blob',
    });
    const blob = new Blob([response.data as BlobPart], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'rapport_financier_global_antic.csv';
    a.click();
    URL.revokeObjectURL(url);
  },

  downloadSingleFinancialReport: async (requestId: string): Promise<void> => {
    const response = await apiClient.get(`/admin/finance/export/request/${requestId}`, {
      responseType: 'blob',
    });
    const blob = new Blob([response.data as BlobPart], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rapport_financier_demande_${requestId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  deleteAuditLog: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/audit-logs/${id}`);
  },

  revokeCertificate: async (certificateId: string, reason?: string): Promise<any> => {
    const response = await apiClient.post(`/admin/revoke/${certificateId}`, null, { params: { reason } });
    return response.data;
  },

  /**
   * User management (admin)
   */
  getUsers: async (page = 0, size = 20): Promise<{ items: any[]; total: number; page: number; size: number; totalPages: number }> => {
    const params = { page: String(page), size: String(size) };
    const response = await apiClient.get<any>(`/admin/users`, { params });
    return response.data;
  },

  deactivateUser: async (userId: string): Promise<any> => {
    const response = await apiClient.put<any>(`/admin/users/${userId}/deactivate`);
    return response.data;
  },

  // URLs de téléchargement directs (avec token dans header via intercepteur)
  exportRequestsExcelUrl: (): string =>
    `${API_BASE_URL_CLEAN}/admin/certificate-requests/export/excel`,

  exportRecepissesCsvUrl: (): string =>
    `${API_BASE_URL_CLEAN}/admin/recepisses/export`,

  exportRecepissesExcelUrl: (): string =>
    `${API_BASE_URL_CLEAN}/admin/recepisses/export/excel`,

  exportStatsPdfUrl: (): string =>
    `${API_BASE_URL_CLEAN}/admin/stats/export/pdf`,

  downloadExport: async (url: string, filename: string): Promise<void> => {
    const response = await apiClient.get(url, { responseType: 'blob' });
    const href = window.URL.createObjectURL(response.data as Blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(href);
  },

  getAdvancedStats: async (params?: { from?: string; to?: string; entiteId?: string }): Promise<any> => {
    const response = await apiClient.get('/admin/stats/advanced', { params });
    return response.data;
  },

  // Entités
  listEntites: async (): Promise<any[]> => {
    const r = await apiClient.get<any[]>('/admin/entites');
    return r.data;
  },
  createEntite: async (body: { code: string; nom: string; type: string; parentId?: string }): Promise<any> => {
    const r = await apiClient.post('/admin/entites', body);
    return r.data;
  },
  updateEntite: async (id: string, body: Partial<{ nom: string; type: string; isActive: string }>): Promise<any> => {
    const r = await apiClient.put(`/admin/entites/${id}`, body);
    return r.data;
  },
  deactivateEntite: async (id: string): Promise<void> => {
    await apiClient.delete(`/admin/entites/${id}`);
  },
  createAdminUser: async (body: {
    email: string; firstName: string; lastName: string;
    role: string; entiteId?: string; telephone?: string;
  }): Promise<any> => {
    const r = await apiClient.post('/admin/users/create-admin', body);
    return r.data;
  },

  // Paramètres superadmin
  getParametres: async (): Promise<any[]> => {
    const r = await apiClient.get<any[]>('/superadmin/parametres');
    return Array.isArray(r.data) ? r.data : [];
  },
  updateParametre: async (cle: string, valeur: string): Promise<any> => {
    const r = await apiClient.put(`/superadmin/parametres/${cle}`, { valeur });
    return r.data;
  },
};

export interface PaymentInit {
  paymentId: string;
  campostReference: string;
  amount: number;
  currency: string;
  status: string;
  paymentUrl: string;
}

export interface DirectPaymentInit {
  paymentId: string;
  campostReference: string;
  amount: number;
  currency: string;
  status: string;
  provider: string;
  providerLabel: string;
  maskedPhone: string;
  phoneNumber: string;
}

export interface PaymentRecord {
  id: string;
  campostReference: string;
  amount: number;
  currency: string;
  status: string;
  paymentType: string;
  createdAt: string;
  updatedAt: string;
  certificateRequest?: {
    id: string;
    firstName?: string;
    lastName?: string;
    organization?: string;
  };
}

export const paymentService = {
  /** Initie un paiement pour une demande de certificat (première demande ou renouvellement) */
  initPayment: async (certificateRequestId: string, paymentType: 'INITIAL' | 'RENEWAL' = 'INITIAL'): Promise<PaymentInit> => {
    const response = await apiClient.post<PaymentInit>('/payment/init', null, {
      params: { certificateRequestId, paymentType },
    });
    return response.data;
  },

  /**
   * Initie un paiement Mobile Money In-App (USSD Push) — sans redirection externe.
   * Le backend appelle CAMPOST S2S et retourne un statut PENDING_USSD_PROMPT.
   * L'usager reçoit une notification USSD sur son téléphone pour valider.
   */
  initDirectPayment: async (
    certificateRequestId: string,
    phoneNumber: string,
    provider: 'CAMPOST_MM' | 'OM' | 'MOMO' | 'EU_MOBILE' | 'CARD',
    paymentType: 'INITIAL' | 'RENEWAL' = 'INITIAL'
  ): Promise<DirectPaymentInit> => {
    const response = await apiClient.post<DirectPaymentInit>('/payment/initiate-direct', {
      certificateRequestId,
      phoneNumber,
      provider,
      paymentType,
    });
    return response.data;
  },

  /** Vérifie le statut d'un paiement (polling) */
  checkStatus: async (paymentId: string): Promise<PaymentRecord> => {
    const response = await apiClient.get<PaymentRecord>(`/payment/${paymentId}`);
    return response.data;
  },

  /** Télécharge le reçu PDF d'un paiement validé */
  downloadReceipt: async (paymentId: string): Promise<void> => {
    const response = await apiClient.get(`/payment/${paymentId}/receipt`, { responseType: 'blob' });
    const url = window.URL.createObjectURL(response.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `recu_paiement_${paymentId}.pdf`;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  },

  /** Stats financières (admin) */
  getStats: async (): Promise<{
    totalPayments: number;
    totalSuccess: number;
    totalPending: number;
    totalFailed: number;
    totalRevenue: number;
  }> => {
    const response = await apiClient.get<{
      totalPayments: number;
      totalSuccess: number;
      totalPending: number;
      totalFailed: number;
      totalRevenue: number;
    }>('/payment/stats');
    return response.data;
  },

  /** Liste tous les paiements (admin) */
  getAllPayments: async (): Promise<PaymentRecord[]> => {
    const response = await apiClient.get<PaymentRecord[]>('/payment/all');
    return response.data;
  },
};

/**
 * Service API Catalogue Produits/Services PKI
 */
export const produitServiceApi = {
  getActifs: async (): Promise<ProduitServiceItem[]> => {
    const response = await apiClient.get<ProduitServiceItem[]>('/v1/produits');
    return response.data;
  },
  getAll: async (): Promise<ProduitServiceItem[]> => {
    const response = await apiClient.get<ProduitServiceItem[]>('/v1/produits/all');
    return response.data;
  },
  getById: async (id: string): Promise<ProduitServiceItem> => {
    const response = await apiClient.get<ProduitServiceItem>(`/v1/produits/${id}`);
    return response.data;
  },
  create: async (data: Partial<ProduitServiceItem>): Promise<ProduitServiceItem> => {
    const response = await apiClient.post<ProduitServiceItem>('/v1/produits', data);
    return response.data;
  },
  update: async (id: string, data: Partial<ProduitServiceItem>): Promise<ProduitServiceItem> => {
    const response = await apiClient.put<ProduitServiceItem>(`/v1/produits/${id}`, data);
    return response.data;
  },
  toggleActif: async (id: string): Promise<{ id: string; actif: boolean; nom: string }> => {
    const response = await apiClient.patch<{ id: string; actif: boolean; nom: string }>(`/v1/produits/${id}/toggle`);
    return response.data;
  },
  delete: async (id: string): Promise<void> => {
    await apiClient.delete(`/v1/produits/${id}`);
  },
};
