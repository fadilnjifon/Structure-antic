import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Shield, ChevronRight, FileText, CreditCard, Download,
  CheckCircle2, AlertCircle, HelpCircle, Phone, Mail, MapPin,
  ExternalLink, Menu, X, Clock, UserCheck, Laptop, Smartphone,
  Building, Key, Globe2,
} from "lucide-react";
import ThemeToggle from "../components/ThemeToggle";

const NAV_ITEMS: [string, string][] = [
  ["Comment ça marche", "processus"],
  ["Types de certificats", "types"],
  ["Pièces requises", "pieces"],
  ["Paiement", "paiement"],
  ["FAQ", "faq"],
  ["Contact", "contact"],
];

function scrollTo(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}

const CERT_TYPES = [
  { icon: UserCheck, title: "Certificat Personne Physique", subtitle: "Pour les particuliers", desc: "Certificat nominatif permettant de signer électroniquement des documents officiels.", examples: ["Signature de contrats", "Authentification sur portails officiels", "Actes administratifs dématérialisés"] },
  { icon: Building, title: "Certificat Personne Morale", subtitle: "Pour les entreprises", desc: "Certificat délivré au nom de votre organisation pour signer les actes engageant votre entité légale.", examples: ["Marchés publics dématérialisés", "Déclarations fiscales en ligne", "Signature de contrats B2B"] },
  { icon: Globe2, title: "Certificat Serveur TLS/SSL", subtitle: "Pour les serveurs web", desc: "Certificat garantissant la sécurisation des échanges (HTTPS) entre votre serveur et les navigateurs.", examples: ["Sites web gouvernementaux", "Portails e-commerce", "Applications métier en ligne"] },
  { icon: Key, title: "Certificat Client (Authentification)", subtitle: "Pour les postes de travail", desc: "Certificat contrôlant l'accès à des systèmes d'information sensibles.", examples: ["Accès VPN d'entreprise", "Systèmes de contrôle accès", "Authentification forte SI"] },
];

const STEPS = [
  { num: "01", icon: Laptop, title: "Créez votre compte", desc: "Inscrivez-vous gratuitement sur la plateforme en renseignant votre adresse e-mail." },
  { num: "02", icon: FileText, title: "Remplissez le formulaire", desc: "Choisissez le type de certificat, renseignez vos informations (KYC) et téléversez vos pièces." },
  { num: "03", icon: CreditCard, title: "Payez les frais d'instruction", desc: "Réglez en ligne via CAMPOST Mobile Money. Un reçu numérique vous est délivré immédiatement." },
  { num: "04", icon: CheckCircle2, title: "Validation administrative", desc: "Votre dossier est examiné par un opérateur ANTIC. Vous êtes notifié en cas de correction." },
  { num: "05", icon: Download, title: "Téléchargez votre récépissé", desc: "Dès validation, téléchargez votre récépissé officiel depuis votre espace personnel." },
];

const PIECES_PP = [
  "Carte Nationale d'Identité (CNI) ou Passeport en cours de validité",
  "Justificatif de domicile de moins de 3 mois",
  "Photo d'identité récente (format numérique : JPG / PNG)",
  "Formulaire de demande complété et signé (téléchargeable sur la plateforme)",
];
const PIECES_PM = [
  "Registre du Commerce et du Crédit Mobilier (RCCM) en cours de validité",
  "Numéro d'Identificateur Unique (NIU) de l'entreprise",
  "CNI ou Passeport du représentant légal / mandataire",
  "Procuration ou acte de délégation si le demandeur n'est pas le représentant légal",
  "Cachet et signature officielle de l'entreprise",
];
const TARIFS = [
  { label: "Certificat Personne Physique", prix: "Selon grille tarifaire ANTIC", duree: "1 an renouvelable" },
  { label: "Certificat Personne Morale", prix: "Selon grille tarifaire ANTIC", duree: "1 an renouvelable" },
  { label: "Certificat Serveur TLS/SSL Standard", prix: "Selon grille tarifaire ANTIC", duree: "1 an renouvelable" },
  { label: "Certificat Serveur TLS/SSL Multi-domaines", prix: "Selon grille tarifaire ANTIC", duree: "1 an renouvelable" },
  { label: "Certificat Serveur TLS/SSL Wildcard", prix: "Selon grille tarifaire ANTIC", duree: "1 an renouvelable" },
];
const FAQS = [
  { q: "Qu'est-ce qu'un récépissé de demande de certificat électronique qualifié ?", a: "Le récépissé est le document officiel délivré par l'ANTIC attestant qu'une demande a bien été reçue, instruite et validée. Il constitue la preuve administrative de la délivrance du certificat." },
  { q: "Combien de temps faut-il pour obtenir son récépissé ?", a: "Un dossier complet est généralement traité en 2 à 5 jours ouvrés. Vous pouvez suivre l'avancement en temps réel depuis votre espace personnel." },
  { q: "Puis-je soumettre plusieurs demandes simultanément ?", a: "Oui. Votre espace personnel vous permet de gérer plusieurs demandes en parallèle." },
  { q: "Que se passe-t-il si mon dossier est incomplet ou rejeté ?", a: "L'opérateur ANTIC laisse un motif explicite de correction. Vous êtes notifié par e-mail et pouvez resoumettre votre dossier." },
  { q: "Le paiement est-il sécurisé ?", a: "Oui. Le paiement s'effectue via CAMPOST Mobile Money. Aucune information bancaire n'est stockée sur la plateforme." },
  { q: "Mon récépissé est-il valide comme justificatif officiel ?", a: "Absolument. Le récépissé émis est un document officiel de l'ANTIC, reconnu pour toute démarche administrative." },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [piecesTab, setPiecesTab] = useState<"pp" | "pm">("pp");
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-emerald-100 dark:border-slate-800 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16 gap-4">
            <div className="flex items-center gap-3 flex-shrink-0">
              <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-700 to-emerald-900 shadow-md"><Shield className="h-5 w-5 text-white" /></div>
              <div className="hidden sm:block">
                <div className="text-xs font-bold text-emerald-800 dark:text-emerald-400 uppercase tracking-widest">ANTIC</div>
                <div className="text-xs text-slate-500">Certificats Électroniques Qualifiés</div>
              </div>
            </div>
            <nav className="hidden lg:flex items-center gap-0.5">
              {NAV_ITEMS.map(([label, id]) => (<button key={label} onClick={() => scrollTo(id)} className="px-3 py-1.5 text-sm text-slate-600 dark:text-slate-300 hover:text-emerald-700 font-medium rounded-lg hover:bg-emerald-50 dark:hover:bg-slate-800 transition-colors">{label}</button>))}
            </nav>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <button onClick={() => navigate("/login")} className="hidden sm:inline-flex px-3 py-1.5 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-emerald-700 rounded-lg">Connexion</button>
              <button onClick={() => navigate("/register")} className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-800 text-white font-semibold text-sm hover:bg-emerald-700">Faire ma demande <ChevronRight size={14} /></button>
              <button type="button" onClick={() => setMobileMenuOpen(p => !p)} className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700" aria-label="Menu">{mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}</button>
            </div>
          </div>
          {mobileMenuOpen && (
            <div className="lg:hidden border-t border-slate-100 dark:border-slate-800 py-3">
              <nav className="flex flex-col gap-1 mb-3">{NAV_ITEMS.map(([label, id]) => (<button key={label} onClick={() => { scrollTo(id); setMobileMenuOpen(false); }} className="px-3 py-2 text-left text-sm font-medium rounded-lg hover:bg-emerald-50 dark:hover:bg-slate-800">{label}</button>))}</nav>
              <div className="flex gap-2">
                <button onClick={() => { setMobileMenuOpen(false); navigate("/login"); }} className="flex-1 px-3 py-2 rounded-lg border border-emerald-200 text-emerald-800 font-semibold text-sm">Connexion</button>
                <button onClick={() => { setMobileMenuOpen(false); navigate("/register"); }} className="flex-1 px-3 py-2 rounded-lg bg-emerald-800 text-white font-semibold text-sm">Faire ma demande</button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 text-white py-24 md:py-32">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute -top-32 -right-32 w-96 h-96 bg-emerald-600/25 rounded-full blur-3xl" />
          <div className="absolute bottom-0 -left-32 w-80 h-80 bg-emerald-900/60 rounded-full blur-3xl" />
        </div>
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/20 text-sm font-semibold mb-8">
            <Shield className="h-4 w-4 text-emerald-300" /> Portail Officiel — Agence Nationale des TIC (ANTIC) — République du Cameroun
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-extrabold leading-tight mb-6 max-w-4xl mx-auto">
            PLATEFORME DE GÉNÉRATION DE RÉCÉPISSÉS<br className="hidden md:block" /> DE DEMANDE EN LIGNE<br className="hidden md:block" />
            <span className="text-emerald-300">DES CERTIFICATS ÉLECTRONIQUES QUALIFIÉS</span>
          </h1>
          <p className="text-lg md:text-xl text-emerald-100 mb-10 max-w-3xl mx-auto leading-relaxed">
            Effectuez en ligne votre demande auprès de l'ANTIC. Soumettez votre dossier, payez les frais réglementaires et obtenez votre <strong className="text-white">récépissé officiel</strong>.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center mb-16">
            <button onClick={() => navigate("/register")} className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-white text-emerald-800 font-bold text-base shadow-xl hover:bg-emerald-50 transition-all hover:-translate-y-0.5">Faire ma demande de récépissé <ChevronRight size={18} /></button>
            <button onClick={() => navigate("/login")} className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl border-2 border-white/40 text-white font-semibold hover:bg-white/10 transition-all">Suivre ma demande</button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 max-w-3xl mx-auto">
            {[{ icon: Clock, label: "2 à 5 jours", desc: "Délai de traitement" }, { icon: CheckCircle2, label: "100% en ligne", desc: "Sans déplacement" }, { icon: Smartphone, label: "Mobile Money", desc: "Via CAMPOST" }].map((s, i) => (
              <div key={i} className="flex flex-col items-center gap-2">
                <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center"><s.icon className="h-6 w-6 text-emerald-200" /></div>
                <div className="font-bold text-white">{s.label}</div><div className="text-sm text-emerald-200">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Processus */}
      <section id="processus" className="py-24 bg-white dark:bg-slate-900">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 text-sm font-semibold mb-4">Démarche simplifiée</div>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white mb-4">Comment faire ma demande ?</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">Un processus entièrement dématérialisé en 5 étapes, de l'inscription à la réception de votre récépissé.</p>
          </div>
          <div className="relative">
            <div className="hidden md:block absolute top-12 left-[10%] right-[10%] h-0.5 bg-emerald-100 dark:bg-emerald-900/50" />
            <div className="grid md:grid-cols-5 gap-6">
              {STEPS.map((step) => (
                <div key={step.num} className="flex flex-col items-center text-center group">
                  <div className="relative z-10 w-24 h-24 rounded-2xl bg-gradient-to-br from-emerald-700 to-emerald-900 flex flex-col items-center justify-center mb-5 shadow-lg group-hover:from-emerald-600 group-hover:to-emerald-800 transition-all group-hover:-translate-y-1">
                    <step.icon className="h-7 w-7 text-white mb-1" /><span className="text-xs font-bold text-emerald-200">{step.num}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-2">{step.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-14 text-center">
            <button onClick={() => navigate("/register")} className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-emerald-800 text-white font-bold shadow-lg hover:bg-emerald-700 hover:-translate-y-0.5 transition-all">Commencer maintenant <ChevronRight size={18} /></button>
          </div>
        </div>
      </section>

      {/* Types */}
      <section id="types" className="py-24 bg-emerald-50/70 dark:bg-slate-950">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-700 text-sm font-semibold mb-4">Catalogue officiel</div>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white mb-4">Types de certificats disponibles</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">L'ANTIC délivre plusieurs catégories de certificats électroniques qualifiés.</p>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            {CERT_TYPES.map((ct, i) => (
              <div key={i} className="group rounded-2xl border border-emerald-100 dark:border-slate-700 bg-white dark:bg-slate-900 p-7 hover:border-emerald-300 hover:shadow-xl transition-all hover:-translate-y-0.5">
                <div className="flex items-start gap-5">
                  <div className="flex-shrink-0 w-14 h-14 rounded-2xl bg-emerald-800 flex items-center justify-center shadow-md group-hover:bg-emerald-700 transition-colors"><ct.icon className="h-7 w-7 text-white" /></div>
                  <div className="flex-1">
                    <div className="text-xs font-semibold text-emerald-700 uppercase tracking-widest mb-1">{ct.subtitle}</div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{ct.title}</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">{ct.desc}</p>
                    <ul className="space-y-1.5">{ct.examples.map((ex, j) => (<li key={j} className="flex items-center gap-2 text-xs text-slate-500"><CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />{ex}</li>))}</ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pièces */}
      <section id="pieces" className="py-24 bg-white dark:bg-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-semibold mb-4">Dossier requis</div>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white mb-4">Pièces justificatives à fournir</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">Préparez les documents suivants avant de commencer votre demande.</p>
          </div>
          <div className="flex rounded-xl border border-emerald-200 dark:border-slate-700 p-1 mb-8 bg-emerald-50 dark:bg-slate-800/50 gap-1">
            {(["pp", "pm"] as const).map((tab) => (
              <button key={tab} onClick={() => setPiecesTab(tab)} className={"flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all " + (piecesTab === tab ? "bg-emerald-800 text-white shadow-md" : "text-slate-600 dark:text-slate-400")}>
                {tab === "pp" ? "Personne Physique (Particulier)" : "Personne Morale (Entreprise)"}
              </button>
            ))}
          </div>
          <div className="rounded-2xl border border-emerald-100 dark:border-slate-700 bg-emerald-50/50 dark:bg-slate-950 p-8">
            <ul className="space-y-4">
              {(piecesTab === "pp" ? PIECES_PP : PIECES_PM).map((p, i) => (
                <li key={i} className="flex items-start gap-4">
                  <div className="flex-shrink-0 w-7 h-7 rounded-full bg-emerald-800 flex items-center justify-center mt-0.5"><span className="text-xs font-bold text-white">{i + 1}</span></div>
                  <span className="text-slate-700 dark:text-slate-300 leading-relaxed">{p}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8 flex items-start gap-3 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
              <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-amber-800 dark:text-amber-300"><strong>Important :</strong> Documents lisibles en cours de validité. Formats : JPG, PNG, PDF (max 5 Mo). Tout dossier incomplet sera retourné pour correction.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Paiement */}
      <section id="paiement" className="py-24 bg-emerald-50/70 dark:bg-slate-950">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-100 border border-emerald-200 text-emerald-700 text-sm font-semibold mb-4">Tarification officielle</div>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white mb-4">Frais d'instruction et modalités de paiement</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400 max-w-2xl mx-auto">Réglez en ligne via CAMPOST Mobile Money. Un reçu officiel vous est délivré instantanément.</p>
          </div>
          <div className="rounded-2xl border border-emerald-100 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden shadow-sm mb-8">
            <table className="w-full text-sm">
              <thead><tr className="bg-emerald-800 text-white"><th className="py-3 px-6 text-left">Type de certificat</th><th className="py-3 px-6 text-left">Frais d'instruction</th><th className="py-3 px-6 text-left hidden sm:table-cell">Durée</th></tr></thead>
              <tbody>{TARIFS.map((t, i) => (<tr key={i} className={"border-t border-emerald-50 dark:border-slate-800 " + (i % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-emerald-50/50 dark:bg-slate-950/50")}><td className="py-3.5 px-6 font-medium text-slate-800 dark:text-slate-200">{t.label}</td><td className="py-3.5 px-6 font-semibold text-emerald-700">{t.prix}</td><td className="py-3.5 px-6 text-slate-500 hidden sm:table-cell">{t.duree}</td></tr>))}</tbody>
            </table>
          </div>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-emerald-100 dark:border-slate-700 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center gap-3 mb-4"><div className="w-10 h-10 rounded-xl bg-emerald-800 flex items-center justify-center"><Smartphone className="h-5 w-5 text-white" /></div><h3 className="font-bold text-slate-900 dark:text-white">Paiement Mobile Money</h3></div>
              <p className="text-sm text-slate-600 dark:text-slate-400">Réglez depuis votre téléphone via <strong>CAMPOST Mobile Money</strong>. Transaction sécurisée avec référence unique pour le suivi.</p>
            </div>
            <div className="rounded-2xl border border-emerald-100 dark:border-slate-700 bg-white dark:bg-slate-900 p-6">
              <div className="flex items-center gap-3 mb-4"><div className="w-10 h-10 rounded-xl bg-emerald-800 flex items-center justify-center"><FileText className="h-5 w-5 text-white" /></div><h3 className="font-bold text-slate-900 dark:text-white">Reçu immédiat</h3></div>
              <p className="text-sm text-slate-600 dark:text-slate-400">Dès confirmation, un <strong>reçu numérique officiel</strong> est disponible en téléchargement dans votre espace personnel.</p>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="py-24 bg-white dark:bg-slate-900">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm font-semibold mb-4">Questions fréquentes</div>
            <h2 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-white mb-4">FAQ</h2>
            <p className="text-lg text-slate-500 dark:text-slate-400">Tout ce que vous devez savoir avant de commencer votre demande.</p>
          </div>
          <div className="space-y-3">
            {FAQS.map((item, idx) => (
              <div key={idx} className="rounded-2xl border border-emerald-100 dark:border-slate-700 bg-emerald-50/40 dark:bg-slate-950 overflow-hidden hover:border-emerald-200 transition-colors">
                <button onClick={() => setOpenFaq(openFaq === idx ? null : idx)} className="w-full flex items-center justify-between gap-4 px-6 py-4 text-left">
                  <div className="flex items-center gap-3"><HelpCircle className="h-5 w-5 text-emerald-700 flex-shrink-0" /><span className="font-semibold text-slate-900 dark:text-white text-sm sm:text-base">{item.q}</span></div>
                  <ChevronRight className={"h-5 w-5 text-slate-400 flex-shrink-0 transition-transform " + (openFaq === idx ? "rotate-90" : "")} />
                </button>
                {openFaq === idx && (<div className="px-6 pb-5"><div className="pl-8 border-l-2 border-emerald-200 dark:border-emerald-800"><p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{item.a}</p></div></div>)}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 bg-gradient-to-r from-emerald-900 via-emerald-800 to-emerald-700 text-white relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none"><div className="absolute -top-20 -right-20 w-80 h-80 bg-emerald-600/30 rounded-full blur-3xl" /><div className="absolute -bottom-20 -left-20 w-80 h-80 bg-emerald-900/50 rounded-full blur-3xl" /></div>
        <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl sm:text-4xl font-extrabold mb-4">Prêt à faire votre demande ?</h2>
          <p className="text-lg text-emerald-100 mb-10 max-w-2xl mx-auto">Créez votre espace et obtenez votre récépissé officiel de certificat électronique qualifié en quelques étapes simples.</p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button onClick={() => navigate("/register")} className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl bg-white text-emerald-800 font-bold hover:bg-emerald-50 shadow-xl hover:-translate-y-0.5 transition-all">Créer mon espace <ChevronRight size={18} /></button>
            <button onClick={() => navigate("/login")} className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-xl border-2 border-white/40 text-white font-semibold hover:bg-white/10 transition-all">Se connecter</button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <section id="contact" className="py-16 bg-slate-950 text-slate-400">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8 mb-10">
            <div>
              <div className="flex items-center gap-3 mb-4"><div className="w-10 h-10 rounded-xl bg-emerald-700/20 border border-emerald-600/30 flex items-center justify-center"><Shield className="h-5 w-5 text-emerald-400" /></div><div><div className="text-xs font-bold text-emerald-400 uppercase tracking-widest">ANTIC</div><div className="text-xs text-slate-500">Agence Nationale des TIC</div></div></div>
              <p className="text-sm text-slate-500">Organisme national de régulation des TIC — République du Cameroun.</p>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4 text-sm uppercase tracking-widest">Assistance</h4>
              <ul className="space-y-3 text-sm">
                <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-emerald-400" /><a href="mailto:support@antic.cm" className="hover:text-white">support@antic.cm</a></li>
                <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-emerald-400" /><span>+237 222 23 79 53</span></li>
                <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-emerald-400" /><span>Yaoundé, Cameroun</span></li>
              </ul>
            </div>
            <div>
              <h4 className="font-semibold text-white mb-4 text-sm uppercase tracking-widest">Accès rapide</h4>
              <ul className="space-y-2 text-sm">
                <li><button onClick={() => navigate("/register")} className="hover:text-white inline-flex items-center gap-1">Faire ma demande <ExternalLink className="h-3 w-3" /></button></li>
                <li><button onClick={() => navigate("/login")} className="hover:text-white inline-flex items-center gap-1">Suivre mon dossier <ExternalLink className="h-3 w-3" /></button></li>
                <li><button onClick={() => scrollTo("faq")} className="hover:text-white">Questions fréquentes</button></li>
                <li><button onClick={() => scrollTo("pieces")} className="hover:text-white">Pièces requises</button></li>
              </ul>
            </div>
          </div>
          <div className="border-t border-slate-800 pt-6 flex flex-col md:flex-row gap-3 justify-between items-center text-xs">
            <div>&copy; {new Date().getFullYear()} ANTIC — Agence Nationale des TIC. Tous droits réservés.</div>
            <div className="flex gap-6 text-slate-500"><span>Plateforme CEQ v2.0</span><span>Service : Opérationnel</span></div>
          </div>
        </div>
      </section>
    </div>
  );
}
