# 📘 Guide Officiel de Déploiement en Production — PKI Souverain (ANTIC)

**Document à l'attention de la Direction & des Administrateurs Système**  
**Plateforme** : Génération, Gestion et Vérification des Récépissés de Certificats Électroniques Qualifiés  
**Organisme** : ANTIC (Agence Nationale des Technologies de l'Information et de la Communication — Cameroun)  
**Date de publication** : 1er Août 2026  

---

## 🛠️ 1. Prérequis Système & Réseau

### Spécifications Matérielles Recommandées
* **CPU** : 4 Cœurs virtuels (vCPU) minimum (8 cœurs recommandés en charge élevée).
* **RAM** : 8 Go minimum (16 Go recommandés pour PostgreSQL + JVM Spring Boot + Nginx).
* **Disque** : 100 Go SSD (Stockage des clés CA, certificats et pièces d'identité).
* **Système d'Exploitation** : Ubuntu Server 22.04 LTS ou Debian 12 / RHEL 9.

### Prérequis Logiciels
* **Docker Engine** : `v24.0+`
* **Docker Compose** : `v2.20+` (intégré avec `docker compose`)
* **Git** : `v2.34+`

### Matrice des Ports Réseau à Ouvrir (Firewall / Security Group)
| Port | Protocole | Usage | Accès Requis |
| :--- | :--- | :--- | :--- |
| **80** | TCP | HTTP Frontend Nginx | Public |
| **443** | TCP | HTTPS Frontend (SSL/TLS) | Public |
| **8080** | TCP | API Spring Boot Backend | Interne / Reverse Proxy |
| **5432** | TCP | Base de données PostgreSQL | Strictement Interne Conteneurs |

---

## ⚙️ 2. Procédure d'Installation Étape par Étape

### Étape 1 : Clonage et Accès au Projet
Connectez-vous au serveur de production via SSH et clonez le dépôt officiel :
```bash
git clone https://github.com/votre-org/pki-souverain.git /opt/pki-app
cd /opt/pki-app
```

### Étape 2 : Configuration du Fichier d'Environnement (`.env`)
Copiez le fichier exemple `.env.production` pour créer votre fichier d'environnement réel `.env` :
```bash
cp .env.production .env
```

Éditez le fichier `.env` pour vérifier les valeurs réelles :
```bash
nano .env
```

**Extrait du fichier `.env` configuré avec les clés CAMPOST réelles :**
```env
# ── Base de Données PostgreSQL ─────────────────────────────────────────────
POSTGRES_DB=pki_souverain
POSTGRES_USER=pki_user
POSTGRES_PASSWORD=ChangeMe_ProdPassword2026!

# ── Sécurité JWT ───────────────────────────────────────────────────────────
JWT_SECRET=404E635266556A586E3272357538782F413F4428472B4B6250645367566B5970

# ── URL Publique de Production ─────────────────────────────────────────────
FRONTEND_URL=https://pki.antic.cm

# ── Clés d'Intégration Officielles API CAMPOST ──────────────────────────────
PKI_CAMPOST_API_URL=https://api.campostpayment.com
PKI_CAMPOST_APP_ID=c70a6e5f-4f0a-4772-8853-c5d4cb1abc78
PKI_CAMPOST_PUBLIC_KEY=04a0fbc2-b742-45d3-a6e4-27d1a5328f56
PKI_CAMPOST_PRIVATE_KEY=9ZtY5Y1uKVzItViKwYkHa8evlDSsKmpYhMLE1BZMIFAv2SzaSva1nAmcbQoy7ugL
PKI_CAMPOST_WEBHOOK_URL=https://pki.antic.cm/api/payment/webhook
```

### Étape 3 : Attribution des Droits d'Exécution
Assurez-vous que le script automatisé `deploy.sh` dispose des droits d'exécution :
```bash
chmod +x deploy.sh
```

---

## 🚀 3. Commandes de Démarrage en Production

### Option A : Déploiement Automatisé (Recommandé)
Lancez le script de déploiement sécurisé :
```bash
./deploy.sh
```

### Option B : Déploiement Manuel via Docker Compose
Si vous préférez exécuter la commande standard :
```bash
docker compose up -d --build
```
*(Ou `docker-compose up -d --build` sur les anciennes installations)*

---

## 🔍 4. Vérification Post-Déploiement

### 1. Statut des Conteneurs
Vérifiez que tous les services sont `Up (healthy)` :
```bash
docker compose ps
```

### 2. Consultation des Logs en Temps Réel
```bash
# Logs globaux
docker compose logs -f

# Logs spécifiques du Backend Spring Boot
docker compose logs -f backend

# Logs du Frontend Nginx
docker compose logs -f frontend
```

### 3. Test du Healthcheck Spring Boot Actuator
Exécutez cette commande pour valider la santé globale de l'API et de la BDD :
```bash
curl -f http://localhost:8080/api/actuator/health
```
**Résultat attendu :** `{"status":"UP"}`

---

## 🌐 5. URLs d'Accès de l'Application

* 🖥️ **Portail Web d'Administration & Usager** : `https://pki.antic.cm`
* 🔍 **Page Publique de Vérification des Récépissés (QR Code)** : `https://pki.antic.cm/#/verify`
* 📑 **Documentation API Swagger UI** : `https://pki.antic.cm/api/swagger-ui.html`
* 📡 **Endpoint Webhook CAMPOST** : `https://pki.antic.cm/api/payment/webhook`

---

## 💾 6. Procédure de Sauvegarde de la Base de Données (PostgreSQL)

### Sauvegarde Manuelle Déclenchée
Pour effectuer une sauvegarde instantanée de la BDD sans interrompre le service :
```bash
docker exec -t pki_postgres pg_dump -U pki_user -d pki_souverain | gzip > /opt/pki-backups/pki_backup_$(date +%Y%m%d_%H%M%S).sql.gz
```

### Restauration d'une Sauvegarde
```bash
gunzip -c /opt/pki-backups/pki_backup_20260801_120000.sql.gz | docker exec -i pki_postgres psql -U pki_user -d pki_souverain
```

### Tache Planifiée Automatique (Cron Job Quotidien à Minuit)
Ajoutez cette ligne dans la table `crontab -e` du serveur :
```cron
0 0 * * * docker exec -t pki_postgres pg_dump -U pki_user -d pki_souverain | gzip > /opt/pki-backups/pki_backup_$(date +\%Y\%m\%d).sql.gz
```

---

*Document préparé et certifié conforme par l'Équipe Ingénierie PKI.*

---

## 🔔 Annexe A — Intégration CAMPOST : URLs à Fournir aux Équipes Techniques

> [!IMPORTANT]
> Ces URLs **doivent être transmises aux équipes techniques de CAMPOST** avant la mise en production. Elles permettent à l'opérateur de paiement de notifier la plateforme PKI et de rediriger les usagers après paiement.

Remplacez `<DOMAIN_BACKEND>` par le nom de domaine/IP du serveur backend et `<DOMAIN_FRONTEND>` par le domaine du portail usager.

### A.1 — URL de Notification Webhook IPN (Backend — Serveur à Serveur)

```
POST  https://<DOMAIN_BACKEND>/api/v1/payments/campost/callback
```

- **Type** : Notification IPN *(Instant Payment Notification)* — appel serveur-à-serveur.
- **Méthode HTTP** : `POST`
- **Auth requise** : ❌ Aucune (endpoint public, pas de JWT).
- **Corps attendu (JSON)** : `{ "reference": "...", "status": "SUCCESS|FAILED", ... }`
- **Réponse attendue** : `HTTP 200 OK` — `{ "status": "SUCCESS" }`
- **Note** : Si CAMPOST effectue des re-tentatives, la plateforme acquitte toujours HTTP 200 pour éviter les boucles.

### A.2 — URL de Redirection Succès (Frontend — Usager)

```
GET   https://<DOMAIN_FRONTEND>/#/payment/success?reference=<REF>&amount=<MONTANT>&currency=XAF
```

- **Type** : Redirection navigateur post-paiement réussi.
- **Paramètres QueryString conseillés** : `reference`, `paymentId`, `amount`, `currency`
- **Comportement** : Affiche une page de confirmation avec bouton de téléchargement du reçu PDF.

### A.3 — URL de Redirection Annulation (Frontend — Usager)

```
GET   https://<DOMAIN_FRONTEND>/#/payment/cancel?reference=<REF>
```

- **Type** : Redirection navigateur si l'usager abandonne le paiement.
- **Comportement** : Informe l'usager qu'aucun montant n'a été débité et propose de relancer le paiement.

### A.4 — URL de Redirection Erreur (Frontend — Usager)

```
GET   https://<DOMAIN_FRONTEND>/#/payment/error?reference=<REF>&code=<CODE_ERREUR>
```

- **Type** : Redirection navigateur en cas d'échec technique du paiement.
- **Codes d'erreur supportés** : `insufficient_funds`, `timeout`, `declined`, `cancelled`
- **Comportement** : Affiche la raison de l'échec et des instructions de résolution.

### A.5 — Récapitulatif Tableau

| Usage | Méthode | URL Complète |
| :--- | :---: | :--- |
| **Webhook IPN** (serveur → serveur) | `POST` | `https://<DOMAIN_BACKEND>/api/v1/payments/campost/callback` |
| **Redirection Succès** | `GET` | `https://<DOMAIN_FRONTEND>/#/payment/success` |
| **Redirection Annulation** | `GET` | `https://<DOMAIN_FRONTEND>/#/payment/cancel` |
| **Redirection Erreur** | `GET` | `https://<DOMAIN_FRONTEND>/#/payment/error` |

### A.6 — Variables d'Environnement CAMPOST (`.env.production`)

```env
CAMPOST_APP_ID=c70a6e5f-4f0a-4772-8853-c5d4cb1abc78
CAMPOST_PUBLIC_KEY=04a0fbc2-b742-45d3-a6e4-27d1a5328f56
CAMPOST_PRIVATE_KEY=9ZtY5Y1uKVzItViKwYkHa8evlDSsKmpYhMLE1BZMIFAv2SzaSva1nAmcbQoy7ugL
CAMPOST_API_URL=https://api.campost.cm/payment
CAMPOST_WEBHOOK_URL=https://<DOMAIN_BACKEND>/api/v1/payments/campost/callback
```

> [!CAUTION]
> Ne jamais committer les clés CAMPOST dans le dépôt Git. Utiliser exclusivement les variables d'environnement ou un gestionnaire de secrets (Vault, Docker Secrets).

---

*Mis à jour le 2 Août 2026 — Équipe Ingénierie PKI Souverain / ANTIC Cameroun.*
