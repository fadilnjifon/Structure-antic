-- ============================================================================
-- FLYWAY MIGRATION V21
-- Module Catalogue Produits/Services PKI + extension certificate_requests
-- ============================================================================

-- ── Extension uuid-ossp si absent ────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- TABLE : produits_services
-- Catalogue des produits et services PKI géré par le SuperAdmin
-- ============================================================================
CREATE TABLE IF NOT EXISTS produits_services (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    nom                 VARCHAR(200) NOT NULL,
    description         TEXT,
    type_produit        VARCHAR(50) NOT NULL
                        CHECK (type_produit IN (
                            'CERTIFICAT_PERSONNE_PHYSIQUE',
                            'CERTIFICAT_PERSONNE_MORALE',
                            'CERTIFICAT_SERVEUR_TLS',
                            'CERTIFICAT_CODE_SIGNING',
                            'CERTIFICAT_EMAIL',
                            'HORODATAGE',
                            'SIGNATURE_ELECTRONIQUE',
                            'AUTRE'
                        )),
    prix                NUMERIC(12, 2) NOT NULL DEFAULT 0
                        CHECK (prix >= 5),
    devise              VARCHAR(3) NOT NULL DEFAULT 'XAF',
    duree_validite_mois INTEGER NOT NULL DEFAULT 12
                        CHECK (duree_validite_mois > 0),
    actif               BOOLEAN NOT NULL DEFAULT TRUE,
    conditions          TEXT,
    created_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_produits_services_actif ON produits_services(actif);
CREATE INDEX IF NOT EXISTS idx_produits_services_type  ON produits_services(type_produit);

-- Trigger updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_produits_services_updated_at') THEN
        CREATE TRIGGER update_produits_services_updated_at
        BEFORE UPDATE ON produits_services
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

-- Données initiales du catalogue
INSERT INTO produits_services (nom, description, type_produit, prix, duree_validite_mois, conditions)
VALUES
    ('Certificat Personne Physique',
     'Certificat électronique qualifié pour les personnes physiques. Authentification et signature électronique légale.',
     'CERTIFICAT_PERSONNE_PHYSIQUE', 50000, 12,
     'CNI ou Passeport valide requis. Présence physique obligatoire pour retrait.')
ON CONFLICT DO NOTHING;

INSERT INTO produits_services (nom, description, type_produit, prix, duree_validite_mois, conditions)
VALUES
    ('Certificat Personne Morale',
     'Certificat électronique qualifié pour les entreprises et personnes morales. Inclut signature et authentification organisationnelle.',
     'CERTIFICAT_PERSONNE_MORALE', 150000, 12,
     'RCCM, NIU, et pièce du représentant légal requis.')
ON CONFLICT DO NOTHING;

INSERT INTO produits_services (nom, description, type_produit, prix, duree_validite_mois, conditions)
VALUES
    ('Certificat Serveur TLS/SSL',
     'Sécurisation des serveurs web et applications. Disponible en Standard, Multi-domaines et Wildcard.',
     'CERTIFICAT_SERVEUR_TLS', 100000, 12,
     'Nom de domaine enregistré requis. Validation DNS, Email ou fichier.')
ON CONFLICT DO NOTHING;

INSERT INTO produits_services (nom, description, type_produit, prix, duree_validite_mois, conditions)
VALUES
    ('Certificat de Signature de Code',
     'Signature numérique de logiciels et exécutables. Garantit l''authenticité et l''intégrité du code.',
     'CERTIFICAT_CODE_SIGNING', 120000, 12,
     'Justificatif d''activité de développement logiciel requis.')
ON CONFLICT DO NOTHING;

INSERT INTO produits_services (nom, description, type_produit, prix, duree_validite_mois, conditions)
VALUES
    ('Service d''Horodatage Qualifié',
     'Tampon horodateur qualifié pour prouver l''existence et l''antériorité de documents électroniques.',
     'HORODATAGE', 25000, 12,
     'Souscription annuelle. Volume de tampons selon forfait choisi.')
ON CONFLICT DO NOTHING;

-- ============================================================================
-- EXTENSION TABLE : certificate_requests
-- Ajout des champs manquants pour le formulaire universel
-- ============================================================================

-- A. Statut de l'usager (INDIVIDU / ENTREPRISE / ADMINISTRATION)
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS usager_statut VARCHAR(30)
        CHECK (usager_statut IN ('INDIVIDU', 'ENTREPRISE', 'ADMINISTRATION'));

-- B. Lien vers le produit/service commandé
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS produit_service_id UUID REFERENCES produits_services(id) ON DELETE SET NULL;

-- C. Coordonnées complètes
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS phone_mobile VARCHAR(30),
    ADD COLUMN IF NOT EXISTS phone_fixe   VARCHAR(30),
    ADD COLUMN IF NOT EXISTS fax          VARCHAR(30),
    ADD COLUMN IF NOT EXISTS adresse      TEXT;

-- D. Pièce d'identité — date de délivrance
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS identity_document_issue_date DATE;

-- E. Identifiants légaux organisation
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS code_budgetaire   VARCHAR(100),
    ADD COLUMN IF NOT EXISTS niu               VARCHAR(100),
    ADD COLUMN IF NOT EXISTS num_rccm          VARCHAR(100),
    ADD COLUMN IF NOT EXISTS representant_legal VARCHAR(200),
    ADD COLUMN IF NOT EXISTS departement_service VARCHAR(200);

-- F. Informations SSL/TLS Serveur
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS fqdn                VARCHAR(500),
    ADD COLUMN IF NOT EXISTS tls_type            VARCHAR(30)
        CHECK (tls_type IS NULL OR tls_type IN ('STANDARD', 'MULTI_DOMAINES', 'WILDCARD')),
    ADD COLUMN IF NOT EXISTS validation_method   VARCHAR(20)
        CHECK (validation_method IS NULL OR validation_method IN ('EMAIL', 'DNS', 'FILE')),
    ADD COLUMN IF NOT EXISTS contact_webmaster_nom   VARCHAR(200),
    ADD COLUMN IF NOT EXISTS contact_webmaster_email VARCHAR(200);

-- G. Mandataire (représentant du demandeur)
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS mandataire_nom          VARCHAR(200),
    ADD COLUMN IF NOT EXISTS mandataire_prenom       VARCHAR(200),
    ADD COLUMN IF NOT EXISTS mandataire_piece_type   VARCHAR(50),
    ADD COLUMN IF NOT EXISTS mandataire_piece_numero VARCHAR(100),
    ADD COLUMN IF NOT EXISTS mandataire_telephone    VARCHAR(30),
    ADD COLUMN IF NOT EXISTS mandataire_lien         VARCHAR(100);

-- H. Paiement avant soumission
ALTER TABLE certificate_requests
    ADD COLUMN IF NOT EXISTS payment_reference_pre   VARCHAR(200),
    ADD COLUMN IF NOT EXISTS pre_payment_amount      NUMERIC(12,2);

-- I. Indexes utiles
CREATE INDEX IF NOT EXISTS idx_certificate_requests_produit ON certificate_requests(produit_service_id);
CREATE INDEX IF NOT EXISTS idx_certificate_requests_usager  ON certificate_requests(usager_statut);

-- Mise à jour contrainte de statut pour inclure PAID
ALTER TABLE certificate_requests
    DROP CONSTRAINT IF EXISTS certificate_requests_status_check;

ALTER TABLE certificate_requests
    ADD CONSTRAINT certificate_requests_status_check
    CHECK (status IN (
        'PENDING',
        'PENDING_REVIEW',
        'NEEDS_CORRECTION',
        'REVIEW_APPROVED',
        'CSR_SUBMITTED',
        'APPROVED',
        'PENDING_PAYMENT',
        'PAID',
        'ISSUED',
        'REJECTED',
        'REVOKED'
    ));
