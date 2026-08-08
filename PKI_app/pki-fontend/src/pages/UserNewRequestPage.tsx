import { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  produitServiceApi,
  ProduitServiceItem,
  userService,
  paymentService,
  readApiError,
} from '../services/api';
import { useAuthStore } from '../stores/authStore';
import { useToast } from '../components/Toast';
import {
  User,
  Building2,
  Landmark,
  Server,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  CreditCard,
  Upload,
  Check,
  Camera,
  ExternalLink,
  Loader2,
  AlertTriangle,
  FileText,
  Trash2,
  Key,
  Copy,
  Download,
  Lock,
} from 'lucide-react';

// ─── Types ────────────────────────────────────────────────────────────────────
type ProductType =
  | 'CERTIFICAT_PERSONNE_PHYSIQUE'
  | 'CERTIFICAT_PERSONNE_MORALE'
  | 'CERTIFICAT_ADMINISTRATION'
  | 'CERTIFICAT_SERVEUR_TLS'
  | string;

type Step = 1 | 2 | 3 | 4;

// ─── Helper : label produit ───────────────────────────────────────────────────
function productTypeLabel(t: ProductType): string {
  switch (t) {
    case 'CERTIFICAT_PERSONNE_PHYSIQUE': return 'Personne Physique (Individuel)';
    case 'CERTIFICAT_PERSONNE_MORALE':  return 'Entreprise / Personne Morale';
    case 'CERTIFICAT_ADMINISTRATION':   return 'Administration Publique';
    case 'CERTIFICAT_SERVEUR_TLS':      return 'Serveur TLS/SSL';
    default: return t;
  }
}

// ─── Stepper ──────────────────────────────────────────────────────────────────
const STEPS = [
  { num: 1, label: 'Produit' },
  { num: 2, label: 'Informations' },
  { num: 3, label: 'KYC / Identité' },
  { num: 4, label: 'Paiement' },
];

// ─── Form State Initial ───────────────────────────────────────────────────────
const initialForm = {
  // Identité demandeur
  firstName: '',
  lastName: '',
  birthDate: '',
  identityDocType: 'CNI',
  identityDocNumber: '',
  identityDocIssueDate: '',
  identityDocExpiry: '',
  phoneMobile: '',
  email: '',
  adresse: '',

  // Organisation (Entreprise / Administration)
  orgName: '',
  codeBudgetaire: '',
  numRccm: '',
  niu: '',
  directeurGeneral: '',
  siegeSocial: '',
  adresseOrg: '',
  departementService: '',

  // TLS
  domainName: '',
  sanDomains: '',
  webServerName: '',
  osName: '',
  tlsType: 'STANDARD',
  validationMethod: 'EMAIL',
  validationEmailAlias: 'admin',

  // TLS — CSR
  csrContent: '',

  // Prod
  produitServiceId: '',
};

type FormState = typeof initialForm;

// ─── Produits par défaut ──────────────────────────────────────────────────────
const DEFAULT_PRODUITS: ProduitServiceItem[] = [
  {
    id: 'prod-physique-default',
    nom: 'Certificat Personne Physique',
    description: 'Certificat électronique qualifié pour les personnes physiques (Individus). Authentification et signature légale.',
    typeProduit: 'CERTIFICAT_PERSONNE_PHYSIQUE',
    prix: 50000,
    devise: 'XAF',
    dureeValiditeMois: 12,
    actif: true,
  },
  {
    id: 'prod-morale-default',
    nom: 'Certificat Personne Morale (Entreprise)',
    description: 'Certificat qualifié pour les entreprises et personnes morales. Inclut cachet et signature d’organisation.',
    typeProduit: 'CERTIFICAT_PERSONNE_MORALE',
    prix: 150000,
    devise: 'XAF',
    dureeValiditeMois: 12,
    actif: true,
  },
  {
    id: 'prod-admin-default',
    nom: 'Certificat Administration Publique',
    description: 'Certificat qualifié réservé aux ministères, organismes publics et administrations étatiques.',
    typeProduit: 'CERTIFICAT_ADMINISTRATION',
    prix: 100000,
    devise: 'XAF',
    dureeValiditeMois: 12,
    actif: true,
  },
  {
    id: 'prod-tls-default',
    nom: 'Certificat Serveur TLS/SSL',
    description: 'Sécurisation des serveurs et applications web (Standard, Multi-domaines et Wildcard).',
    typeProduit: 'CERTIFICAT_SERVEUR_TLS',
    prix: 100000,
    devise: 'XAF',
    dureeValiditeMois: 12,
    actif: true,
  },
];

// ─── Regex patterns pour validation ──────────────────────────────────────────
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(?:\+?237)?\s?[623]\d{8}$/;
const FQDN_REGEX = /^(?:\*\.)?(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

// ─── Component Main ───────────────────────────────────────────────────────────
export default function UserNewRequestPage() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { addToast } = useToast();

  const [step, setStep] = useState<Step>(1);
  const [produits, setProduits] = useState<ProduitServiceItem[]>([]);
  const [loadingProduits, setLoadingProduits] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Form data & validation errors
  const [form, setForm] = useState<FormState>({ ...initialForm, email: user?.email || '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (k: keyof FormState, v: string) => {
    setForm(prev => ({ ...prev, [k]: v }));
    if (errors[k]) {
      setErrors(prev => {
        const copy = { ...prev };
        delete copy[k];
        return copy;
      });
    }
  };

  // KYC files
  const [cniRecto, setCniRecto]     = useState<File | null>(null);
  const [cniVerso, setCniVerso]     = useState<File | null>(null);
  const [docRccm, setDocRccm]       = useState<File | null>(null);
  const [selfieBlob, setSelfieBlob] = useState<Blob | File | null>(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState<string | null>(null);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [countdown, setCountdown]       = useState<number | null>(null);
  const videoRef    = useRef<HTMLVideoElement>(null);
  const streamRef   = useRef<MediaStream | null>(null);
  const countdownId = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Payment state (step 4)
  const [createdRequestId, setCreatedRequestId] = useState<string | null>(null);
  const [paymentUrl,       setPaymentUrl]       = useState<string | null>(null);
  const [paymentRef,       setPaymentRef]       = useState<string | null>(null);
  const [paymentInitiated, setPaymentInitiated] = useState(false);
  const [paymentLoading,   setPaymentLoading]   = useState(false);

  // ── TLS CSR intermediate step state ────────────────────────────────────────
  const [showCsrStep,       setShowCsrStep]       = useState(false);
  const [csrGenLoading,     setCsrGenLoading]     = useState(false);
  const [privateKeyPem,     setPrivateKeyPem]     = useState<string | null>(null);
  const [showPrivKeyModal,  setShowPrivKeyModal]  = useState(false);
  const [privKeyCopied,     setPrivKeyCopied]     = useState(false);
  const [csrError,          setCsrError]          = useState<string | null>(null);

  // Derived product state
  const selectedProduit = produits.find(p => p.id === form.produitServiceId);
  const prodType: ProductType = selectedProduit?.typeProduit ?? '';
  const isPhysique = prodType === 'CERTIFICAT_PERSONNE_PHYSIQUE';
  const isMorale   = prodType === 'CERTIFICAT_PERSONNE_MORALE';
  const isAdmin    = prodType === 'CERTIFICAT_ADMINISTRATION';
  const isTLS      = prodType === 'CERTIFICAT_SERVEUR_TLS';

  const effectivePrice = (() => {
    if (!selectedProduit) return 0;
    if (isTLS) {
      if (form.tlsType === 'MULTI_DOMAINES') {
        return selectedProduit.prixTlsMultiDomaines ?? selectedProduit.prix * 2;
      }
      if (form.tlsType === 'WILDCARD') {
        return selectedProduit.prixTlsWildcard ?? selectedProduit.prix * 3.5;
      }
    }
    return selectedProduit.prix;
  })();

  // ── Load produits ──────────────────────────────────────────────────────────
  useEffect(() => {
    setLoadingProduits(true);
    produitServiceApi
      .getActifs()
      .then(data => {
        const merged = [...data];
        DEFAULT_PRODUITS.forEach(def => {
          if (!merged.some(p => p.typeProduit === def.typeProduit)) {
            merged.push(def);
          }
        });
        setProduits(merged);
        if (merged.length > 0) setForm(prev => ({ ...prev, produitServiceId: merged[0].id }));
      })
      .catch(e => {
        addToast({ message: readApiError(e, 'Utilisation du catalogue par défaut'), type: 'info' });
        setProduits(DEFAULT_PRODUITS);
        setForm(prev => ({ ...prev, produitServiceId: DEFAULT_PRODUITS[0].id }));
      })
      .finally(() => setLoadingProduits(false));
  }, []);

  // ── Camera helpers ─────────────────────────────────────────────────────────

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (countdownId.current) {
      clearTimeout(countdownId.current);
      countdownId.current = null;
    }
    setCameraActive(false);
    setCountdown(null);
  }, []);

  // Stable ref so the countdown closure always calls the latest captureSelfie
  const captureSelfieRef = useRef<() => void>(() => {});

  const captureSelfie = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    const doCapture = (retried = false) => {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) {
        if (!retried) {
          // One single 500 ms retry — avoids an infinite loop
          setTimeout(() => doCapture(true), 500);
        }
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width  = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, w, h);
        canvas.toBlob(blob => {
          if (blob) {
            setSelfieBlob(blob);
            setSelfiePreviewUrl(prev => {
              if (prev) URL.revokeObjectURL(prev);
              return URL.createObjectURL(blob);
            });
          }
        }, 'image/jpeg', 0.9);
      }
      stopCamera();
    };

    if (video.videoWidth > 0) {
      doCapture();
    } else {
      doCapture(false); // will retry once in 500ms if still not ready
    }
  }, [stopCamera]);

  // Keep the ref current so countdown closures always use the latest version
  useEffect(() => {
    captureSelfieRef.current = captureSelfie;
  }, [captureSelfie]);

  // ── startCamera : only fetches the stream, does NOT touch the DOM ──────────
  // Attaching srcObject to the <video> element is done in the useEffect below,
  // which runs AFTER React has rendered the <video> into the DOM.
  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      setCameraActive(true); // triggers the useEffect that attaches stream to <video>
    } catch {
      addToast({ message: 'Impossible d\'accéder à la caméra. Utilisez l\'option d\'importation ci-dessous.', type: 'error' });
    }
  }, []);

  // ── Attach stream to <video> AFTER the element is in the DOM ──────────────
  useEffect(() => {
    if (!cameraActive || !streamRef.current) return;

    const video = videoRef.current;
    if (!video) return;

    video.srcObject = streamRef.current;
    video.play().catch(err => console.warn('video.play() error:', err));

    // Launch the 5 s countdown immediately — no canplay listener needed
    // because autoPlay + play() handle it and we have the retry fallback
    setCountdown(5);
    let c = 5;
    const tick = () => {
      c -= 1;
      setCountdown(c);
      if (c > 0) {
        countdownId.current = setTimeout(tick, 1000);
      } else {
        captureSelfieRef.current();
      }
    };
    countdownId.current = setTimeout(tick, 1000);

    return () => {
      if (countdownId.current) {
        clearTimeout(countdownId.current);
        countdownId.current = null;
      }
    };
  }, [cameraActive]);

  // ── Cleanup on unmount / step change ─────────────────────────────────────
  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (step !== 3) {
      stopCamera();
    }
  }, [step, stopCamera]);

  // Handle manual selfie file upload (fallback option)
  const handleSelfieFileUpload = (file: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      addToast({ message: 'Le fichier photo dépasse la limite de 5 Mo.', type: 'error' });
      return;
    }
    setSelfieBlob(file);
    if (selfiePreviewUrl) URL.revokeObjectURL(selfiePreviewUrl);
    setSelfiePreviewUrl(URL.createObjectURL(file));
  };

  // ── Strict Validation Functions ────────────────────────────────────────────

  const validateStep1 = (): boolean => {
    if (!form.produitServiceId) {
      addToast({ message: 'Veuillez sélectionner un produit ou service.', type: 'error' });
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    const newErr: Record<string, string> = {};

    // Nom & Prénom
    if (!form.firstName.trim()) newErr.firstName = 'Le prénom est obligatoire.';
    if (!form.lastName.trim())  newErr.lastName  = 'Le nom est obligatoire.';

    // Email format RFC
    if (!form.email.trim()) {
      newErr.email = 'L\'adresse email est obligatoire.';
    } else if (!EMAIL_REGEX.test(form.email.trim())) {
      newErr.email = 'Format d\'adresse email invalide (ex: nom@domaine.cm).';
    }

    // Téléphone format (si renseigné)
    if (form.phoneMobile.trim() && !PHONE_REGEX.test(form.phoneMobile.trim().replace(/\s/g, ''))) {
      newErr.phoneMobile = 'Numéro de téléphone invalide (ex: 699001122 ou +237699001122).';
    }

    // Date de naissance
    if (form.birthDate) {
      const birth = new Date(form.birthDate);
      const now = new Date();
      if (birth > now) {
        newErr.birthDate = 'La date de naissance ne peut pas être dans le futur.';
      } else {
        const age = now.getFullYear() - birth.getFullYear();
        if (age < 18) {
          newErr.birthDate = 'L\'âge minimum requis est de 18 ans.';
        }
      }
    }

    // Dates de pièce d'identité
    if (form.identityDocIssueDate && form.identityDocExpiry) {
      const issue = new Date(form.identityDocIssueDate);
      const expiry = new Date(form.identityDocExpiry);
      if (expiry <= issue) {
        newErr.identityDocExpiry = 'La date d\'expiration doit être strictement postérieure à la date de délivrance.';
      }
    }

    // Specifique Entreprise / Administration
    if ((isMorale || isAdmin) && !form.orgName.trim()) {
      newErr.orgName = 'Le nom de l\'organisation est obligatoire.';
    }
    if (isAdmin && !form.codeBudgetaire.trim()) {
      newErr.codeBudgetaire = 'Le code budgétaire est obligatoire pour une administration.';
    }

    // Specifique TLS
    if (isTLS) {
      if (!form.domainName.trim()) {
        newErr.domainName = 'Le nom de domaine (FQDN) est obligatoire.';
      } else if (!FQDN_REGEX.test(form.domainName.trim())) {
        newErr.domainName = 'Nom de domaine invalide (ex: www.entreprise.cm ou api.gouv.cm).';
      }
    }

    setErrors(newErr);

    if (Object.keys(newErr).length > 0) {
      addToast({ message: 'Veuillez corriger les erreurs affichées avant de continuer.', type: 'error' });
      return false;
    }
    return true;
  };

  const validateStep3 = (): boolean => {
    if (!cniRecto) {
      addToast({ message: 'La pièce d\'identité (Recto) est obligatoire.', type: 'error' });
      return false;
    }
    if (isMorale && !docRccm) {
      addToast({ message: 'Le Registre de Commerce (RCCM) est obligatoire pour une entreprise.', type: 'error' });
      return false;
    }
    if (!selfieBlob) {
      addToast({ message: 'Le selfie en ligne ou la photo d\'identité est obligatoire.', type: 'error' });
      return false;
    }
    return true;
  };

  // ── TLS: validate CSR step ────────────────────────────────────────────────
  const validateCsrStep = (): boolean => {
    const pem = form.csrContent.trim();
    if (!pem) {
      setCsrError('Veuillez coller votre CSR ou en générer un via la plateforme.');
      return false;
    }
    if (!pem.includes('-----BEGIN CERTIFICATE REQUEST-----') &&
        !pem.includes('-----BEGIN NEW CERTIFICATE REQUEST-----')) {
      setCsrError('Le contenu collé ne ressemble pas à un CSR PEM valide. Il doit commencer par -----BEGIN CERTIFICATE REQUEST-----');
      return false;
    }
    setCsrError(null);
    return true;
  };

  // ── TLS: generate RSA-2048 CSR in browser via WebCrypto ──────────────────
  const generateCsrInBrowser = async () => {
    setCsrGenLoading(true);
    setCsrError(null);
    try {
      // Generate RSA-2048 keypair
      const keyPair = await window.crypto.subtle.generateKey(
        {
          name: 'RSASSA-PKCS1-v1_5',
          modulusLength: 2048,
          publicExponent: new Uint8Array([0x01, 0x00, 0x01]),
          hash: 'SHA-256',
        },
        true,
        ['sign', 'verify']
      );

      // Export private key as PKCS#8 → PEM
      const privKeyDer = await window.crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
      const privB64 = btoa(String.fromCharCode(...new Uint8Array(privKeyDer)));
      const privPem = `-----BEGIN PRIVATE KEY-----\n${privB64.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----`;
      setPrivateKeyPem(privPem);

      // Export public key as SPKI → DER bytes for CSR
      const pubKeyDer = await window.crypto.subtle.exportKey('spki', keyPair.publicKey);

      // Build a minimal PKCS#10 CSR (DER encoding)
      // CN = domain name provided in form
      const cn = form.domainName.trim() || 'unknown.cm';
      const cnBytes = new TextEncoder().encode(cn);

      // Helper: DER TLV builder
      const derLen = (len: number): Uint8Array => {
        if (len < 128) return new Uint8Array([len]);
        if (len < 256) return new Uint8Array([0x81, len]);
        return new Uint8Array([0x82, (len >> 8) & 0xff, len & 0xff]);
      };
      const tlv = (tag: number, ...contents: Uint8Array[]): Uint8Array => {
        const body = new Uint8Array(contents.reduce((sum, c) => sum + c.length, 0));
        let offset = 0;
        for (const c of contents) { body.set(c, offset); offset += c.length; }
        const lenBytes = derLen(body.length);
        const result = new Uint8Array(1 + lenBytes.length + body.length);
        result[0] = tag;
        result.set(lenBytes, 1);
        result.set(body, 1 + lenBytes.length);
        return result;
      };

      // UTF8String for CN value
      const cnUtf8 = tlv(0x0C, cnBytes);
      // OID for commonName = 2.5.4.3
      const oidCN = new Uint8Array([0x06, 0x03, 0x55, 0x04, 0x03]);
      // AttributeTypeAndValue: SEQUENCE { oid, value }
      const atv = tlv(0x30, oidCN, cnUtf8);
      // RelativeDistinguishedName: SET { atv }
      const rdn = tlv(0x31, atv);
      // Subject: SEQUENCE { rdn }
      const subject = tlv(0x30, rdn);

      // subjectPublicKeyInfo (raw DER from export)
      const spki = new Uint8Array(pubKeyDer);

      // extensions placeholder: no extensions (empty context [0])
      const attributes = new Uint8Array([0xa0, 0x00]);

      // Version INTEGER 0
      const version = new Uint8Array([0x02, 0x01, 0x00]);

      // CertificationRequestInfo: SEQUENCE { version, subject, spki, attributes }
      const cri = tlv(0x30, version, subject, spki, attributes);

      // Sign CertificationRequestInfo
      const signature = await window.crypto.subtle.sign(
        { name: 'RSASSA-PKCS1-v1_5' },
        keyPair.privateKey,
        cri.buffer as ArrayBuffer
      );

      // AlgorithmIdentifier for sha256WithRSAEncryption OID 1.2.840.113549.1.1.11
      const algId = new Uint8Array([
        0x30, 0x0d,
        0x06, 0x09,
        0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b,
        0x05, 0x00,
      ]);

      // BIT STRING wrapping signature (prepend 0x00 unused bits byte)
      const sigBytes = new Uint8Array(signature);
      const sigWithUnused = new Uint8Array(sigBytes.length + 1);
      sigWithUnused[0] = 0x00;
      sigWithUnused.set(sigBytes, 1);
      const sigBitString = tlv(0x03, sigWithUnused);

      // CertificationRequest: SEQUENCE { cri, algId, signature }
      const csr = tlv(0x30, cri, algId, sigBitString);

      // PEM encode
      const csrB64 = btoa(String.fromCharCode(...csr));
      const csrPem = `-----BEGIN CERTIFICATE REQUEST-----\n${csrB64.match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE REQUEST-----`;

      set('csrContent', csrPem);
      setCsrError(null);
      setShowPrivKeyModal(true);
      addToast({ message: 'CSR généré avec succès ! Téléchargez ou copiez votre clé privée maintenant.', type: 'success' });
    } catch (err) {
      console.error('CSR generation error:', err);
      setCsrError('Erreur lors de la génération du CSR. Votre navigateur supporte-t-il WebCrypto ? Essayez de coller votre propre CSR.');
      addToast({ message: 'Erreur de génération du CSR.', type: 'error' });
    } finally {
      setCsrGenLoading(false);
    }
  };

  // ── Step 4: submit request then initiate payment ───────────────────────────
  const handleSubmitAndPay = async () => {
    if (!selectedProduit) return;
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('produitServiceId', form.produitServiceId);
      fd.append('email', form.email.trim());
      fd.append('firstName', form.firstName.trim());
      fd.append('lastName', form.lastName.trim());
      if (form.birthDate) fd.append('birthDate', form.birthDate);
      fd.append('identityDocumentType', form.identityDocType);
      if (form.identityDocNumber) fd.append('identityDocumentNumber', form.identityDocNumber.trim());
      if (form.identityDocIssueDate) fd.append('identityDocumentIssueDate', form.identityDocIssueDate);
      if (form.identityDocExpiry) fd.append('identityDocumentExpiry', form.identityDocExpiry);
      if (form.phoneMobile) fd.append('phoneMobile', form.phoneMobile.trim());
      if (form.adresse) fd.append('adresse', form.adresse.trim());

      // Org fields
      if (form.orgName) fd.append('organization', form.orgName.trim());
      if (form.codeBudgetaire) fd.append('codeBudgetaire', form.codeBudgetaire.trim());
      if (form.numRccm) fd.append('numRccm', form.numRccm.trim());
      if (form.niu) fd.append('niu', form.niu.trim());
      if (form.directeurGeneral) fd.append('representantLegal', form.directeurGeneral.trim());
      if (form.siegeSocial) fd.append('locality', form.siegeSocial.trim());
      if (form.departementService) fd.append('departementService', form.departementService.trim());

      // TLS fields
      if (isTLS) {
        fd.append('fqdn', form.domainName.trim());
        fd.append('tlsType', form.tlsType);
        fd.append('validationMethod', form.validationMethod);
        if (form.webServerName) fd.append('contactWebmasterNom', form.webServerName.trim());
        // CSR content (mandatory for TLS)
        if (form.csrContent.trim()) fd.append('csrContent', form.csrContent.trim());
      }

      // commonName
      const cn = isTLS ? form.domainName.trim() : `${form.firstName} ${form.lastName}`.trim();
      fd.append('commonName', cn);
      fd.append('usagerStatut', isMorale ? 'ENTREPRISE' : isAdmin ? 'ADMINISTRATION' : 'INDIVIDU');
      fd.append('country', 'CM');

      // Documents
      if (cniRecto) fd.append('documents', cniRecto, cniRecto.name || 'cni_recto.jpg');
      if (cniVerso) fd.append('documents', cniVerso, cniVerso.name || 'cni_verso.jpg');
      if (docRccm)  fd.append('documents', docRccm,  docRccm.name  || 'rccm.pdf');

      if (selfieBlob) {
        const file = selfieBlob instanceof File
          ? selfieBlob
          : new File([selfieBlob], 'selfie.jpg', { type: 'image/jpeg' });
        fd.append('documents', file);
      }

      // Submit
      const created = await userService.submitCertificateRequest(fd);
      const requestId: string = created?.id ?? created?.requestId;
      if (!requestId) throw new Error('ID de demande non retourné par le serveur.');
      setCreatedRequestId(requestId);

      addToast({ message: 'Demande enregistrée. Génération du lien de paiement…', type: 'info' });

      // Payment
      setPaymentLoading(true);
      const payInit = await paymentService.initPayment(requestId, 'INITIAL');
      setPaymentUrl(payInit.paymentUrl ?? null);
      setPaymentRef(payInit.campostReference ?? null);
      setPaymentInitiated(true);
      addToast({ message: 'Lien de paiement CAMPOST prêt ! Vous pouvez payer en toute sécurité.', type: 'success' });
    } catch (err: any) {
      addToast({ message: readApiError(err, 'Erreur lors de la soumission ou du paiement.'), type: 'error' });
    } finally {
      setSubmitting(false);
      setPaymentLoading(false);
    }
  };

  // ─── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-4xl space-y-8 py-6">

      {/* Banner */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-800 via-teal-900 to-emerald-950 p-8 text-white shadow-2xl">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-700/50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-200">
              <ShieldCheck size={14} /> PKI Souverain ANTIC
            </div>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Nouvelle Demande de Certificat
            </h1>
            <p className="mt-1 text-sm text-emerald-100/80">
              Formulaire officiel — 4 étapes sécurisées
            </p>
          </div>

          {/* Stepper */}
          <div className="flex items-center gap-2 rounded-2xl bg-white/10 p-3 backdrop-blur">
            {STEPS.map((s, idx) => {
              const done = step > s.num;
              const active = step === s.num;
              return (
                <div key={s.num} className="flex items-center gap-1.5">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl font-extrabold text-sm transition ${
                    active ? 'bg-emerald-400 text-neutral-950 shadow-md'
                    : done  ? 'bg-emerald-600 text-white'
                    : 'bg-white/10 text-white/50'
                  }`}>
                    {done ? <Check size={16} /> : s.num}
                  </div>
                  <span className={`hidden text-[10px] font-semibold sm:block ${active ? 'text-emerald-200' : done ? 'text-emerald-400' : 'text-white/40'}`}>
                    {s.label}
                  </span>
                  {idx < STEPS.length - 1 && (
                    <div className={`mx-1 h-px w-5 ${step > s.num ? 'bg-emerald-500' : 'bg-white/20'}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Card Principal */}
      <div className="rounded-3xl border border-gray-200 bg-white p-6 shadow-xl dark:border-neutral-800 dark:bg-neutral-900 sm:p-10">

        {/* ── ÉTAPE 1 : CHOIX DU PRODUIT ───────────────────────────────────── */}
        {step === 1 && (
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Étape 1 — Choisissez votre service</h2>
              <p className="mt-1 text-xs text-gray-500">Sélectionnez le certificat ou service PKI adapté à votre besoin.</p>
            </div>

            {loadingProduits ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={32} className="animate-spin text-emerald-600" />
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {produits.map(p => {
                  const sel = form.produitServiceId === p.id;
                  const IconMap: Record<string, typeof User> = {
                    CERTIFICAT_PERSONNE_PHYSIQUE: User,
                    CERTIFICAT_PERSONNE_MORALE:   Building2,
                    CERTIFICAT_ADMINISTRATION:    Landmark,
                    CERTIFICAT_SERVEUR_TLS:       Server,
                  };
                  const Icon = IconMap[p.typeProduit] ?? ShieldCheck;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => set('produitServiceId', p.id)}
                      className={`flex items-start gap-4 rounded-2xl border p-5 text-left transition ${
                        sel
                          ? 'border-emerald-500 bg-emerald-50/60 ring-2 ring-emerald-500/20 dark:bg-emerald-950/30'
                          : 'border-gray-200 hover:border-gray-300 dark:border-neutral-700 dark:hover:border-neutral-600'
                      }`}
                    >
                      <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${sel ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-gray-400'}`}>
                        <Icon size={22} />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-bold text-gray-900 dark:text-white">{p.nom}</h3>
                        <p className="mt-0.5 text-xs text-gray-500">{productTypeLabel(p.typeProduit)}</p>
                        {p.description && (
                          <p className="mt-1.5 text-xs text-gray-400 line-clamp-2">{p.description}</p>
                        )}
                        <div className="mt-2 flex items-baseline gap-1">
                          <span className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                            {Number(p.prix).toLocaleString('fr-FR')}
                          </span>
                          <span className="text-xs font-semibold text-gray-400">{p.devise || 'XAF'} / {p.dureeValiditeMois} mois</span>
                        </div>
                      </div>
                      {sel && <Check size={18} className="mt-1 shrink-0 text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => {
                  if (validateStep1()) setStep(2);
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-7 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-700"
              >
                Suivant : Informations <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}

        {/* ── ÉTAPE 2 : INFORMATIONS (DYNAMIQUE) ───────────────────────────── */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                Étape 2 — Informations — {selectedProduit?.nom}
              </h2>
              <p className="mt-1 text-xs text-gray-500">Renseignez scrupuleusement les champs obligatoires (*).</p>
            </div>

            {/* ── Cas : INDIVIDU ──────────────────────────────────────────── */}
            {isPhysique && (
              <Section title="Informations Personnelles">
                <Row2>
                  <Field label="Prénom *" id="firstName" value={form.firstName} onChange={v => set('firstName', v)} error={errors.firstName} />
                  <Field label="Nom *" id="lastName" value={form.lastName} onChange={v => set('lastName', v)} error={errors.lastName} />
                </Row2>
                <Row2>
                  <Field label="Date de naissance" id="birthDate" type="date" value={form.birthDate} onChange={v => set('birthDate', v)} error={errors.birthDate} />
                  <Select label="Type de pièce d'identité *" id="identityDocType" value={form.identityDocType} onChange={v => set('identityDocType', v)}
                    options={[{ value: 'CNI', label: 'CNI' }, { value: 'PASSEPORT', label: 'Passeport' }]} />
                </Row2>
                <Row2>
                  <Field label="Numéro de pièce" id="identityDocNumber" value={form.identityDocNumber} onChange={v => set('identityDocNumber', v)} placeholder="Ex: 123456789" />
                  <Field label="Date de délivrance" id="identityDocIssueDate" type="date" value={form.identityDocIssueDate} onChange={v => set('identityDocIssueDate', v)} />
                </Row2>
                <Row2>
                  <Field label="Date d'expiration" id="identityDocExpiry" type="date" value={form.identityDocExpiry} onChange={v => set('identityDocExpiry', v)} error={errors.identityDocExpiry} />
                  <Field label="Téléphone" id="phoneMobile" type="tel" value={form.phoneMobile} onChange={v => set('phoneMobile', v)} placeholder="699001122 ou +237699001122" error={errors.phoneMobile} />
                </Row2>
                <Field label="Adresse mail *" id="email" type="email" value={form.email} onChange={v => set('email', v)} error={errors.email} placeholder="nom@domaine.cm" />
                <Field label="Lieu de résidence" id="adresse" value={form.adresse} onChange={v => set('adresse', v)} placeholder="Ville, quartier…" />
              </Section>
            )}

            {/* ── Cas : ENTREPRISE ────────────────────────────────────────── */}
            {isMorale && (
              <>
                <Section title="A. Informations de l'Entreprise">
                  <Field label="Nom de l'entreprise *" id="orgName" value={form.orgName} onChange={v => set('orgName', v)} error={errors.orgName} />
                  <Row2>
                    <Field label="Code budgétaire" id="codeBudgetaire" value={form.codeBudgetaire} onChange={v => set('codeBudgetaire', v)} />
                    <Field label="Registre de commerce (RCCM)" id="numRccm" value={form.numRccm} onChange={v => set('numRccm', v)} />
                  </Row2>
                  <Row2>
                    <Field label="Numéro de contribution (NIU)" id="niu" value={form.niu} onChange={v => set('niu', v)} />
                    <Field label="Nom du Directeur Général" id="directeurGeneral" value={form.directeurGeneral} onChange={v => set('directeurGeneral', v)} />
                  </Row2>
                  <Row2>
                    <Field label="Siège social" id="siegeSocial" value={form.siegeSocial} onChange={v => set('siegeSocial', v)} />
                    <Field label="Adresse complète" id="adresseOrg" value={form.adresseOrg} onChange={v => set('adresseOrg', v)} />
                  </Row2>
                </Section>
                <Section title="B. Utilisateur du Certificat">
                  <Row2>
                    <Field label="Prénom *" id="firstName" value={form.firstName} onChange={v => set('firstName', v)} error={errors.firstName} />
                    <Field label="Nom *" id="lastName" value={form.lastName} onChange={v => set('lastName', v)} error={errors.lastName} />
                  </Row2>
                  <Row2>
                    <Field label="Date de naissance" id="birthDate" type="date" value={form.birthDate} onChange={v => set('birthDate', v)} error={errors.birthDate} />
                    <Field label="Numéro CNI/Passeport" id="identityDocNumber" value={form.identityDocNumber} onChange={v => set('identityDocNumber', v)} />
                  </Row2>
                  <Row2>
                    <Field label="Téléphone" id="phoneMobile" type="tel" value={form.phoneMobile} onChange={v => set('phoneMobile', v)} error={errors.phoneMobile} />
                    <Field label="Direction / Service" id="departementService" value={form.departementService} onChange={v => set('departementService', v)} />
                  </Row2>
                  <Field label="Adresse mail *" id="email" type="email" value={form.email} onChange={v => set('email', v)} error={errors.email} />
                </Section>
              </>
            )}

            {/* ── Cas : ADMINISTRATION ────────────────────────────────────── */}
            {isAdmin && (
              <>
                <Section title="A. Informations de l'Administration">
                  <Field label="Nom de l'administration *" id="orgName" value={form.orgName} onChange={v => set('orgName', v)} error={errors.orgName} />
                  <Row2>
                    <Field label="Code budgétaire *" id="codeBudgetaire" value={form.codeBudgetaire} onChange={v => set('codeBudgetaire', v)} error={errors.codeBudgetaire} />
                    <Field label="Numéro de contribution (optionnel)" id="niu" value={form.niu} onChange={v => set('niu', v)} />
                  </Row2>
                  <Row2>
                    <Field label="Nom du Ministre / Directeur" id="directeurGeneral" value={form.directeurGeneral} onChange={v => set('directeurGeneral', v)} />
                    <Field label="Siège social" id="siegeSocial" value={form.siegeSocial} onChange={v => set('siegeSocial', v)} />
                  </Row2>
                  <Field label="Adresse complète" id="adresseOrg" value={form.adresseOrg} onChange={v => set('adresseOrg', v)} />
                </Section>
                <Section title="B. Utilisateur du Certificat">
                  <Row2>
                    <Field label="Prénom *" id="firstName" value={form.firstName} onChange={v => set('firstName', v)} error={errors.firstName} />
                    <Field label="Nom *" id="lastName" value={form.lastName} onChange={v => set('lastName', v)} error={errors.lastName} />
                  </Row2>
                  <Row2>
                    <Field label="Date de naissance" id="birthDate" type="date" value={form.birthDate} onChange={v => set('birthDate', v)} error={errors.birthDate} />
                    <Field label="Numéro CNI/Passeport" id="identityDocNumber" value={form.identityDocNumber} onChange={v => set('identityDocNumber', v)} />
                  </Row2>
                  <Row2>
                    <Field label="Téléphone" id="phoneMobile" type="tel" value={form.phoneMobile} onChange={v => set('phoneMobile', v)} error={errors.phoneMobile} />
                    <Field label="Direction / Service" id="departementService" value={form.departementService} onChange={v => set('departementService', v)} />
                  </Row2>
                  <Field label="Adresse mail *" id="email" type="email" value={form.email} onChange={v => set('email', v)} error={errors.email} />
                </Section>
              </>
            )}
            {isTLS && (
              <>
                <Section title="A. Formule & Couverture TLS / SSL">
                  <p className="text-xs text-gray-500 mb-3">
                    Choisissez le niveau de couverture souhaité. Le montant total de votre commande s'ajustera immédiatement.
                  </p>

                  {/* 3 Pricing Cards Côte à Côte */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    {[
                      {
                        type: 'STANDARD',
                        title: 'STANDARD',
                        badge: null,
                        price: selectedProduit?.prix ?? 100000,
                        subtitle: '1 seul Nom de Domaine (FQDN)',
                        desc: 'Idéal pour sécuriser 1 site web principal ou une seule application.',
                      },
                      {
                        type: 'MULTI_DOMAINES',
                        title: 'MULTI-DOMAINES',
                        badge: 'Recommandé',
                        price: selectedProduit?.prixTlsMultiDomaines ?? (selectedProduit ? selectedProduit.prix * 2 : 200000),
                        subtitle: 'Plusieurs SAN (Noms de Domaine)',
                        desc: 'Sécurise plusieurs domaines ou sous-domaines distincts sur le même certificat.',
                      },
                      {
                        type: 'WILDCARD',
                        title: 'WILDCARD',
                        badge: 'Illimité',
                        price: selectedProduit?.prixTlsWildcard ?? (selectedProduit ? selectedProduit.prix * 3.5 : 350000),
                        subtitle: 'Tous sous-domaines (*.domaine.cm)',
                        desc: 'Couvre votre domaine principal et TOUS ses sous-domaines actuels et futurs.',
                      },
                    ].map((opt) => {
                      const isSelected = form.tlsType === opt.type;
                      return (
                        <div
                          key={opt.type}
                          onClick={() => set('tlsType', opt.type)}
                          className={`relative flex flex-col justify-between rounded-2xl border p-5 cursor-pointer transition-all ${
                            isSelected
                              ? 'border-2 border-emerald-600 bg-emerald-50/70 shadow-md ring-2 ring-emerald-500/20 dark:border-emerald-500 dark:bg-emerald-950/40'
                              : 'border-gray-200 bg-white hover:border-emerald-300 dark:border-neutral-700 dark:bg-neutral-800 hover:shadow-sm'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <span className="text-xs font-extrabold uppercase tracking-wider text-gray-900 dark:text-white">
                                {opt.title}
                              </span>
                              {opt.badge && (
                                <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                                  opt.badge === 'Recommandé'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-emerald-700 text-white'
                                }`}>
                                  {opt.badge}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex items-baseline gap-1">
                              <span className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">
                                {Number(opt.price).toLocaleString('fr-FR')}
                              </span>
                              <span className="text-xs font-semibold text-gray-500">XAF</span>
                            </div>
                            <p className="mt-2 text-xs font-bold text-gray-800 dark:text-gray-200">
                              {opt.subtitle}
                            </p>
                            <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                              {opt.desc}
                            </p>
                          </div>

                          <div className="mt-4 flex items-center justify-between pt-3 border-t border-gray-100 dark:border-neutral-700">
                            <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                              {isSelected ? 'Offre sélectionnée' : 'Cliquer pour choisir'}
                            </span>
                            <div className={`flex h-5 w-5 items-center justify-center rounded-full ${
                              isSelected ? 'bg-emerald-600 text-white' : 'border border-gray-300 dark:border-neutral-600'
                            }`}>
                              {isSelected && <Check size={12} />}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </Section>

                <Section title="B. Informations du Serveur / Site Web">
                  <Field
                    label={
                      form.tlsType === 'WILDCARD'
                        ? 'Domaine Wildcard à sécuriser (*.domaine.cm) *'
                        : 'Nom de domaine principal (FQDN) *'
                    }
                    id="domainName"
                    value={form.domainName}
                    onChange={v => set('domainName', v)}
                    placeholder={
                      form.tlsType === 'WILDCARD'
                        ? 'ex: *.entreprise.cm'
                        : 'ex: www.entreprise.cm'
                    }
                    error={errors.domainName}
                  />

                  {form.tlsType === 'MULTI_DOMAINES' && (
                    <Field
                      label="Noms de domaine supplémentaires / SAN (séparés par des virgules)"
                      id="sanDomains"
                      value={form.sanDomains}
                      onChange={v => set('sanDomains', v)}
                      placeholder="ex: api.entreprise.cm, portal.entreprise.cm, mail.entreprise.cm"
                    />
                  )}

                  {form.tlsType === 'WILDCARD' && (
                    <div className="rounded-xl bg-emerald-50/70 p-3 border border-emerald-100 dark:bg-emerald-950/30 dark:border-emerald-900/40 text-xs text-emerald-800 dark:text-emerald-300">
                      💡 <strong>Format Wildcard :</strong> Saisissez le domaine précédé de <code>*.</code> (ex: <code>*.entreprise.cm</code>). Tous les sous-domaines directs seront automatiquement sécurisés.
                    </div>
                  )}

                  <Row2>
                    <Field label="Nom du serveur Web" id="webServerName" value={form.webServerName} onChange={v => set('webServerName', v)} placeholder="Apache, Nginx, IIS…" />
                    <Field label="Système d'exploitation" id="osName" value={form.osName} onChange={v => set('osName', v)} placeholder="Ubuntu 22.04, Windows Server 2022…" />
                  </Row2>
                </Section>

                <Section title="C. Validation du Domaine">
                  <Select
                    label="Méthode de validation du domaine"
                    id="validationMethod"
                    value={form.validationMethod}
                    onChange={v => set('validationMethod', v)}
                    options={[
                      { value: 'FILE',  label: 'Fichier — Publier un fichier sur le site web (.well-known)' },
                      { value: 'EMAIL', label: 'Email — Recevoir sur une adresse admin' },
                      { value: 'DNS',   label: 'DNS — Enregistrement TXT (admin DNS requis)' },
                    ]}
                  />
                  {form.validationMethod === 'EMAIL' && (
                    <Select
                      label="Adresse email de validation"
                      id="validationEmailAlias"
                      value={form.validationEmailAlias}
                      onChange={v => set('validationEmailAlias', v)}
                      options={[
                        { value: 'admin',         label: `admin@${form.domainName || 'domaine.cm'}` },
                        { value: 'administrator', label: `administrator@${form.domainName || 'domaine.cm'}` },
                        { value: 'webmaster',     label: `webmaster@${form.domainName || 'domaine.cm'}` },
                        { value: 'postmaster',    label: `postmaster@${form.domainName || 'domaine.cm'}` },
                        { value: 'hostmaster',    label: `hostmaster@${form.domainName || 'domaine.cm'}` },
                      ]}
                    />
                  )}
                </Section>

                <Section title="D. Responsable Technique">
                  <Row2>
                    <Field label="Prénom *" id="firstName" value={form.firstName} onChange={v => set('firstName', v)} error={errors.firstName} />
                    <Field label="Nom *" id="lastName" value={form.lastName} onChange={v => set('lastName', v)} error={errors.lastName} />
                  </Row2>
                  <Row2>
                    <Field label="Date de naissance" id="birthDate" type="date" value={form.birthDate} onChange={v => set('birthDate', v)} error={errors.birthDate} />
                    <Field label="Numéro CNI/Passeport" id="identityDocNumber" value={form.identityDocNumber} onChange={v => set('identityDocNumber', v)} />
                  </Row2>
                  <Row2>
                    <Field label="Téléphone" id="phoneMobile" type="tel" value={form.phoneMobile} onChange={v => set('phoneMobile', v)} error={errors.phoneMobile} />
                    <Field label="Direction / Service" id="departementService" value={form.departementService} onChange={v => set('departementService', v)} />
                  </Row2>
                  <Field label="Adresse mail *" id="email" type="email" value={form.email} onChange={v => set('email', v)} error={errors.email} />
                </Section>
              </>
            )}

            {/* Fallback : produit inconnu */}
            {!isPhysique && !isMorale && !isAdmin && !isTLS && (
              <Section title="Informations Générales">
                <Row2>
                  <Field label="Prénom *" id="firstName" value={form.firstName} onChange={v => set('firstName', v)} error={errors.firstName} />
                  <Field label="Nom *" id="lastName" value={form.lastName} onChange={v => set('lastName', v)} error={errors.lastName} />
                </Row2>
                <Field label="Adresse mail *" id="email" type="email" value={form.email} onChange={v => set('email', v)} error={errors.email} />
              </Section>
            )}

            <div className="flex justify-between pt-4">
              <NavBtn dir="back" onClick={() => setStep(1)} />
              <NavBtn
                dir="next"
                onClick={() => {
                  if (validateStep2()) setStep(3);
                }}
                label="Étape 3 : Identité (KYC)"
              />
            </div>
          </div>
        )}

        {/* ── ÉTAPE 3 : KYC ────────────────────────────────────────────────── */}
        {step === 3 && (
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Étape 3 — Vérification d'identité (KYC)</h2>
              <p className="mt-1 text-xs text-gray-500">
                Formats acceptés : PDF, PNG, JPG, WEBP. Taille maximale : <strong className="text-gray-700 dark:text-gray-300">5 Mo par fichier</strong>.
              </p>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              {/* CNI Recto */}
              <FileUpload
                label="CNI / Passeport — Recto *"
                sublabel="Pièce d'identité valide (PDF ou Image max 5 Mo)"
                id="cniRecto"
                color="emerald"
                file={cniRecto}
                onFile={setCniRecto}
                addToast={addToast}
              />
              {/* CNI Verso */}
              <FileUpload
                label="CNI / Passeport — Verso"
                sublabel="Verso (si applicable, max 5 Mo)"
                id="cniVerso"
                color="teal"
                file={cniVerso}
                onFile={setCniVerso}
                addToast={addToast}
              />
              {/* RCCM (entreprise uniquement) */}
              {isMorale && (
                <FileUpload
                  label="Copie du Registre de Commerce (RCCM) *"
                  sublabel="Document officiel (PDF ou Image max 5 Mo)"
                  id="docRccm"
                  color="blue"
                  file={docRccm}
                  onFile={setDocRccm}
                  addToast={addToast}
                />
              )}

              {/* Selfie capture ou upload alternative */}
              <div className="rounded-2xl border-2 border-dashed border-gray-300 p-5 text-center dark:border-neutral-700">
                <Camera size={32} className="mx-auto text-purple-600" />
                <h4 className="mt-2 text-sm font-bold text-gray-900 dark:text-white">Selfie / Photo d'Identité *</h4>
                <p className="text-xs text-gray-500">Prenez une photo en direct ou importez une photo récente (max 5 Mo)</p>

                {selfiePreviewUrl ? (
                  <div className="mt-4 flex flex-col items-center gap-2">
                    <img
                      src={selfiePreviewUrl}
                      alt="Selfie capturé"
                      className="h-32 w-32 rounded-full object-cover ring-4 ring-emerald-500/40 shadow-lg border-2 border-white dark:border-neutral-800"
                    />
                    <p className="text-xs font-bold text-emerald-600 flex items-center gap-1">
                      <CheckCircle size={14} /> Photo enregistrée avec succès
                    </p>
                    <div className="flex items-center gap-3 mt-1">
                      <button
                        type="button"
                        onClick={() => {
                          stopCamera();
                          setSelfiePreviewUrl(prev => { if (prev) URL.revokeObjectURL(prev); return null; });
                          setSelfieBlob(null);
                          startCamera();
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-purple-700 shadow"
                      >
                        <Camera size={12} /> Reprendre la photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelfiePreviewUrl(prev => { if (prev) URL.revokeObjectURL(prev); return null; });
                          setSelfieBlob(null);
                        }}
                        className="inline-flex items-center gap-1 text-xs text-rose-500 hover:text-rose-700 font-semibold"
                      >
                        <Trash2 size={12} /> Supprimer
                      </button>
                    </div>
                  </div>
                ) : cameraActive ? (
                  <div className="mt-4 space-y-3">
                    <div className="relative mx-auto overflow-hidden rounded-2xl bg-black max-w-xs ring-2 ring-purple-500 shadow-inner">
                      <video
                        ref={videoRef}
                        autoPlay
                        playsInline
                        muted
                        className="w-full h-auto rounded-2xl bg-black"
                      />
                      {countdown !== null && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
                          <span className="text-4xl font-black text-white animate-pulse">{countdown}s</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={captureSelfie}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 px-4 py-2 text-xs font-bold text-white shadow hover:bg-purple-700"
                      >
                        <Camera size={14} /> Prendre maintenant
                      </button>
                      <button
                        type="button"
                        onClick={stopCamera}
                        className="rounded-xl border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 dark:border-neutral-700 dark:text-gray-300"
                      >
                        Annuler
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-col items-center gap-3">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="inline-flex items-center gap-2 rounded-xl bg-purple-600 px-5 py-2.5 text-xs font-bold text-white shadow-lg transition hover:bg-purple-700"
                    >
                      <Camera size={15} /> Activer la caméra (5s)
                    </button>
                    <span className="text-[11px] text-gray-400 font-medium">— OU —</span>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50 dark:border-neutral-700 dark:bg-neutral-800 dark:text-gray-200">
                      <Upload size={14} className="text-purple-600" /> Importer une photo (JPG, PNG)
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={e => handleSelfieFileUpload(e.target.files?.[0] ?? null)}
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <NavBtn dir="back" onClick={() => setStep(2)} />
              <NavBtn
                dir="next"
                onClick={() => {
                  if (validateStep3()) {
                    if (isTLS) {
                      // TLS: go through intermediate CSR step first
                      setShowCsrStep(true);
                    } else {
                      setStep(4);
                    }
                  }
                }}
                label={isTLS ? 'Étape CSR : Clé publique' : 'Étape 4 : Paiement'}
              />
            </div>
          </div>
        )}

        {/* ── ÉTAPE INTERMÉDIAIRE : CSR (TLS uniquement) ──────────────────── */}
        {step === 3 && showCsrStep && isTLS && (
          <div className="space-y-6">
            {/* Private key modal */}
            {showPrivKeyModal && privateKeyPem && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                <div className="w-full max-w-xl rounded-3xl bg-white dark:bg-neutral-900 shadow-2xl p-6 border border-amber-200 dark:border-amber-700">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 dark:bg-amber-900/40">
                      <Lock size={20} className="text-amber-600 dark:text-amber-400" />
                    </div>
                    <div>
                      <h3 className="font-extrabold text-gray-900 dark:text-white">⚠️ Clé Privée — À Sauvegarder Impérativement</h3>
                      <p className="text-xs text-gray-500">Cette clé ne sera plus affichée après fermeture de cette fenêtre.</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-gray-900 dark:bg-black p-3 overflow-auto max-h-52 border border-gray-700">
                    <pre className="text-[10px] text-green-400 font-mono whitespace-pre-wrap break-all">{privateKeyPem}</pre>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(privateKeyPem!);
                        setPrivKeyCopied(true);
                        setTimeout(() => setPrivKeyCopied(false), 2500);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      {privKeyCopied ? <><Check size={14} /> Copié !</> : <><Copy size={14} /> Copier la clé</>}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob([privateKeyPem!], { type: 'text/plain' });
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `private_key_${form.domainName.replace(/[^a-zA-Z0-9]/g, '_')}.pem`;
                        a.click();
                        URL.revokeObjectURL(url);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-bold text-white hover:bg-blue-700"
                    >
                      <Download size={14} /> Télécharger (.pem)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPrivKeyModal(false);
                        setPrivateKeyPem(null);
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 dark:border-neutral-700 dark:text-gray-300"
                    >
                      J'ai sauvegardé ma clé — Continuer
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-blue-100 dark:bg-blue-900/30 px-3 py-1 text-xs font-bold text-blue-700 dark:text-blue-300 mb-3">
                <Key size={13} /> Étape TLS : Clé Publique (CSR)
              </div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">CSR — Certificate Signing Request</h2>
              <p className="mt-1 text-xs text-gray-500">
                Un CSR (Certificate Signing Request) est votre clé publique sous forme de fichier PEM.
                L'ANTIC l'utilisera pour émettre votre certificat TLS/SSL.
              </p>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/50 dark:border-blue-900/40 dark:bg-blue-950/20 p-5 space-y-5">
              {/* Option A: Generate in platform */}
              <div className="rounded-xl border border-emerald-200 bg-white dark:bg-neutral-900 dark:border-emerald-800/50 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-900/40">
                    <Key size={18} className="text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-bold text-gray-900 dark:text-white text-sm">Option A — Générer un CSR dans la plateforme</h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Génération automatique d'une paire de clés RSA 2048 bits dans votre navigateur (WebCrypto).
                      La clé privée ne quitte jamais votre appareil.
                    </p>
                    <button
                      type="button"
                      onClick={generateCsrInBrowser}
                      disabled={csrGenLoading}
                      className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {csrGenLoading
                        ? <><Loader2 size={14} className="animate-spin" /> Génération en cours…</>
                        : <><Key size={14} /> Générer un CSR automatiquement</>
                      }
                    </button>
                    {form.csrContent && form.csrContent.startsWith('-----BEGIN CERTIFICATE REQUEST-----') && (
                      <p className="mt-2 text-xs font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle size={13} /> CSR généré avec succès
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Separator */}
              <div className="flex items-center gap-3 text-xs text-gray-400 font-semibold">
                <div className="flex-1 border-t border-gray-200 dark:border-neutral-700" />
                — OU —
                <div className="flex-1 border-t border-gray-200 dark:border-neutral-700" />
              </div>

              {/* Option B: Paste CSR */}
              <div className="rounded-xl border border-gray-200 bg-white dark:bg-neutral-900 dark:border-neutral-700 p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 dark:bg-neutral-800">
                    <FileText size={18} className="text-gray-600 dark:text-gray-400" />
                  </div>
                  <div className="flex-1">
                    <h4 className="font-bold text-gray-900 dark:text-white text-sm">Option B — Coller votre propre CSR (PEM)</h4>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Collez ici le contenu de votre fichier CSR (commençant par <code className="font-mono bg-gray-100 dark:bg-neutral-800 px-1 rounded">-----BEGIN CERTIFICATE REQUEST-----</code>).
                    </p>
                    <textarea
                      id="csrContent"
                      value={form.csrContent}
                      onChange={e => { set('csrContent', e.target.value); setCsrError(null); }}
                      rows={8}
                      placeholder="-----BEGIN CERTIFICATE REQUEST-----&#10;MIICXzCCAUcCA...&#10;-----END CERTIFICATE REQUEST-----"
                      className={`mt-3 w-full rounded-xl border px-3 py-2.5 text-[11px] font-mono resize-y focus:outline-none focus:ring-2 dark:bg-neutral-900 dark:text-white transition ${
                        csrError
                          ? 'border-rose-500 bg-rose-50/30 focus:ring-rose-500/20'
                          : 'border-gray-300 focus:border-emerald-500 focus:ring-emerald-500/20 dark:border-neutral-700'
                      }`}
                    />
                  </div>
                </div>
              </div>

              {csrError && (
                <p className="text-xs font-semibold text-rose-500 flex items-center gap-1">
                  <AlertTriangle size={13} /> {csrError}
                </p>
              )}
            </div>

            <div className="flex justify-between pt-4">
              <NavBtn dir="back" onClick={() => { setShowCsrStep(false); }} />
              <NavBtn
                dir="next"
                onClick={() => {
                  if (validateCsrStep()) {
                    setShowCsrStep(false);
                    setStep(4);
                  }
                }}
                label="Étape 4 : Paiement"
              />
            </div>
          </div>
        )}

        {/* ── ÉTAPE 4 : PAIEMENT ───────────────────────────────────────────── */}
        {step === 4 && (
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">Étape 4 — Paiement Direct CAMPOST</h2>
              <p className="mt-1 text-xs text-gray-500">Récapitulatif de votre demande et paiement sécurisé.</p>
            </div>

            {/* Récapitulatif */}
            <div className="rounded-2xl border border-gray-200 bg-gray-50 p-5 dark:border-neutral-800 dark:bg-neutral-800/50">
              <h3 className="mb-4 text-sm font-bold text-gray-800 dark:text-gray-200">📋 Récapitulatif de la demande</h3>
              <dl className="grid gap-2 sm:grid-cols-2">
                <RecapRow label="Produit" value={selectedProduit?.nom ?? '—'} />
                <RecapRow label="Type" value={productTypeLabel(prodType)} />
                <RecapRow label="Demandeur" value={`${form.firstName} ${form.lastName}`.trim() || '—'} />
                <RecapRow label="Email" value={form.email || '—'} />
                {(isMorale || isAdmin) && <RecapRow label="Organisation" value={form.orgName || '—'} />}
                {isTLS && <RecapRow label="Domaine" value={form.domainName || '—'} />}
                <RecapRow
                  label="Montant à payer"
                  value={selectedProduit ? `${Number(effectivePrice).toLocaleString('fr-FR')} ${selectedProduit.devise || 'XAF'}` : '—'}
                  highlight
                />
              </dl>
            </div>

            {/* Payment UI */}
            {!paymentInitiated ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center dark:border-emerald-900/40 dark:bg-emerald-950/20">
                <CreditCard size={40} className="mx-auto text-emerald-600" />
                <h3 className="mt-3 text-lg font-bold text-gray-900 dark:text-white">
                  {selectedProduit ? `${Number(effectivePrice).toLocaleString('fr-FR')} ${selectedProduit.devise || 'XAF'}` : '—'}
                </h3>
                <p className="mt-1 text-sm text-gray-500">à régler via la plateforme CAMPOST sécurisée</p>

                <button
                  type="button"
                  disabled={submitting || paymentLoading}
                  onClick={handleSubmitAndPay}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-8 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {(submitting || paymentLoading)
                    ? <><Loader2 size={18} className="animate-spin" /> Traitement en cours…</>
                    : <><CreditCard size={18} /> Payer {selectedProduit ? `${Number(effectivePrice).toLocaleString('fr-FR')} XAF` : ''} via CAMPOST</>
                  }
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-6 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <div className="flex items-center gap-3">
                    <CheckCircle size={28} className="shrink-0 text-emerald-600" />
                    <div>
                      <h3 className="font-bold text-gray-900 dark:text-white">Demande enregistrée avec succès !</h3>
                      <p className="text-xs text-gray-500">
                        N° Demande : <span className="font-mono font-bold text-gray-700 dark:text-gray-300">{createdRequestId}</span> | Référence CAMPOST : <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{paymentRef}</span>
                      </p>
                    </div>
                  </div>
                </div>

                {paymentUrl && (
                  <a
                    href={paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-4 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-700"
                  >
                    <ExternalLink size={18} /> Accéder à la page de paiement CAMPOST
                  </a>
                )}

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-300">
                  <strong>Important :</strong> Complétez le paiement sur la page CAMPOST. Votre demande sera automatiquement activée après confirmation du règlement.
                </div>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/dashboard')}
                    className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 dark:border-neutral-700 dark:text-gray-300 dark:hover:bg-neutral-800"
                  >
                    Retour au tableau de bord
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/requests')}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
                  >
                    Voir mes demandes
                  </button>
                </div>
              </div>
            )}

            {!paymentInitiated && (
              <div className="flex justify-start">
                <NavBtn dir="back" onClick={() => setStep(3)} />
              </div>
            )}
          </div>
        )}

      </div>
    </div>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-gray-50/50 p-5 dark:border-neutral-800 dark:bg-neutral-800/30">
      <h3 className="mb-4 text-sm font-bold text-gray-800 dark:text-gray-200">{title}</h3>
      <div className="space-y-4">{children}</div>
    </div>
  );
}

function Row2({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 sm:grid-cols-2">{children}</div>;
}

interface FieldProps {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
  placeholder?: string;
  error?: string;
}
function Field({ label, id, value, onChange, type = 'text', placeholder, error }: FieldProps) {
  const hasError = !!error;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-gray-700 dark:text-gray-300">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        className={`mt-1 w-full rounded-xl border px-3 py-2.5 text-sm transition focus:outline-none focus:ring-2 dark:bg-neutral-900 dark:text-white ${
          hasError
            ? 'border-rose-500 bg-rose-50/30 focus:border-rose-500 focus:ring-rose-500/20 text-rose-900 dark:text-rose-100'
            : 'border-gray-300 focus:border-emerald-500 focus:ring-emerald-500/20 dark:border-neutral-700'
        }`}
      />
      {hasError && (
        <p className="mt-1 text-xs font-semibold text-rose-500 flex items-center gap-1 animate-fadeIn">
          <AlertTriangle size={12} className="shrink-0" /> {error}
        </p>
      )}
    </div>
  );
}

interface SelectProps {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}
function Select({ label, id, value, onChange, options }: SelectProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-gray-700 dark:text-gray-300">{label}</label>
      <select
        id={id}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

interface FileUploadProps {
  label: string;
  sublabel: string;
  id: string;
  color: 'emerald' | 'teal' | 'blue' | 'purple' | 'amber';
  file: File | null;
  onFile: (f: File | null) => void;
  addToast: (t: { message: string; type: 'success' | 'error' | 'info' }) => void;
  maxSizeMb?: number;
}
const COLOR_MAP = {
  emerald: { icon: 'text-emerald-600', btn: 'file:bg-emerald-100 file:text-emerald-700', name: 'text-emerald-600', border: 'border-emerald-200 bg-emerald-50/40' },
  teal:    { icon: 'text-teal-600',    btn: 'file:bg-teal-100 file:text-teal-700',       name: 'text-teal-600',    border: 'border-teal-200 bg-teal-50/40' },
  blue:    { icon: 'text-blue-600',    btn: 'file:bg-blue-100 file:text-blue-700',        name: 'text-blue-600',    border: 'border-blue-200 bg-blue-50/40' },
  purple:  { icon: 'text-purple-600',  btn: 'file:bg-purple-100 file:text-purple-700',    name: 'text-purple-600',  border: 'border-purple-200 bg-purple-50/40' },
  amber:   { icon: 'text-amber-600',   btn: 'file:bg-amber-100 file:text-amber-700',      name: 'text-amber-600',   border: 'border-amber-200 bg-amber-50/40' },
};

function FileUpload({ label, sublabel, id, color, file, onFile, addToast, maxSizeMb = 5 }: FileUploadProps) {
  const c = COLOR_MAP[color];
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      return;
    }

    if (file.type.startsWith('image/')) {
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setPreviewUrl(null);
    }
  }, [file]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    if (!selected) return;

    // Check size <= 5MB
    if (selected.size > maxSizeMb * 1024 * 1024) {
      addToast({
        message: `Fichier trop volumineux (${(selected.size / (1024 * 1024)).toFixed(1)} Mo). La taille maximale autorisée est de ${maxSizeMb} Mo.`,
        type: 'error'
      });
      e.target.value = '';
      return;
    }

    // Check allowed format (PDF or Image)
    const isPdf = selected.type === 'application/pdf' || selected.name.toLowerCase().endsWith('.pdf');
    const isImg = selected.type.startsWith('image/') || /\.(png|jpg|jpeg|webp)$/i.test(selected.name);

    if (!isPdf && !isImg) {
      addToast({
        message: 'Format de fichier non pris en charge. Formats acceptés : PDF, PNG, JPG, WEBP.',
        type: 'error'
      });
      e.target.value = '';
      return;
    }

    onFile(selected);
  };

  const handleRemove = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    onFile(null);
  };

  const isPdf = file ? (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) : false;

  return (
    <div className={`rounded-2xl border-2 border-dashed p-5 text-center transition ${file ? c.border : 'border-gray-300 dark:border-neutral-700'}`}>
      <Upload size={32} className={`mx-auto ${c.icon}`} />
      <h4 className="mt-2 text-sm font-bold text-gray-900 dark:text-white">{label}</h4>
      <p className="text-xs text-gray-500">{sublabel}</p>

      {file ? (
        <div className="mt-4 flex flex-col items-center gap-2">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Aperçu document"
              className="h-24 w-auto max-w-full rounded-lg object-contain shadow border border-gray-200 dark:border-neutral-700"
            />
          )}
          {isPdf && (
            <div className="flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
              <FileText size={24} />
              <div className="text-left text-xs font-semibold">
                <p className="truncate max-w-[180px]">{file.name}</p>
                <p className="text-[10px] opacity-75">{(file.size / 1024).toFixed(0)} KB • Document PDF</p>
              </div>
            </div>
          )}
          {!previewUrl && !isPdf && (
            <p className={`text-xs font-semibold ${c.name}`}>✓ {file.name}</p>
          )}

          <button
            type="button"
            onClick={handleRemove}
            className="mt-1 inline-flex items-center gap-1 text-xs text-rose-500 hover:text-rose-700 font-semibold"
          >
            <Trash2 size={12} /> Supprimer le fichier
          </button>
        </div>
      ) : (
        <input
          id={id}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp"
          onChange={handleChange}
          className={`mt-3 block w-full text-xs text-gray-500 file:mr-3 file:rounded-xl file:border-0 file:px-4 file:py-2 file:text-xs file:font-semibold ${c.btn}`}
        />
      )}
    </div>
  );
}

function RecapRow({ label, value, highlight = false }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs font-semibold uppercase tracking-wider text-gray-400">{label}</dt>
      <dd className={`mt-0.5 text-sm font-semibold ${highlight ? 'text-emerald-700 dark:text-emerald-400 text-lg' : 'text-gray-800 dark:text-gray-200'}`}>{value}</dd>
    </div>
  );
}

function NavBtn({
  dir,
  onClick,
  disabled = false,
  label,
}: {
  dir: 'back' | 'next';
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  if (dir === 'back') {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-2 rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 dark:border-neutral-700 dark:text-gray-200 dark:hover:bg-neutral-800"
      >
        <ArrowLeft size={16} /> Précédent
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-700 disabled:opacity-40"
    >
      {label ?? 'Suivant'} <ArrowRight size={16} />
    </button>
  );
}
