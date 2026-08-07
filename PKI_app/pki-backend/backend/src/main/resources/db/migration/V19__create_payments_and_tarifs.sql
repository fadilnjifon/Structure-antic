-- ============================================================================
-- FLYWAY MIGRATION V19
-- Création de la table payments + grille tarifaire dynamique (parametres)
-- ============================================================================

-- ── Table payments ───────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS payments (
    id                      UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    certificate_request_id  UUID NOT NULL REFERENCES certificate_requests(id) ON DELETE CASCADE,
    amount                  NUMERIC(12, 2) NOT NULL DEFAULT 0,
    currency                VARCHAR(3) NOT NULL DEFAULT 'XAF',
    status                  VARCHAR(20) NOT NULL DEFAULT 'PENDING'
                            CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED')),
    payment_type            VARCHAR(20) NOT NULL DEFAULT 'INITIAL'
                            CHECK (payment_type IN ('INITIAL', 'RENEWAL')),
    campost_reference       VARCHAR(100) UNIQUE,
    payment_url             VARCHAR(1000),
    created_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_payments_request_id   ON payments(certificate_request_id);
CREATE INDEX IF NOT EXISTS idx_payments_status        ON payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_reference     ON payments(campost_reference);

-- Trigger updated_at
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'update_payments_updated_at') THEN
        CREATE TRIGGER update_payments_updated_at
        BEFORE UPDATE ON payments
        FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
END$$;

-- ── Grille tarifaire dynamique (dans la table parametres) ────────────────────
-- Le SuperAdmin peut modifier ces valeurs depuis l'interface d'administration.
-- Clé : tarif_cert_<type>, Valeur : montant en XAF

INSERT INTO parametres (cle, valeur, description)
VALUES ('tarif_cert_PERSONNE_PHYSIQUE', '50000', 'Frais de certificat électronique – Personne Physique (en XAF)')
ON CONFLICT (cle) DO NOTHING;

INSERT INTO parametres (cle, valeur, description)
VALUES ('tarif_cert_PERSONNE_MORALE', '150000', 'Frais de certificat électronique – Personne Morale / Entreprise (en XAF)')
ON CONFLICT (cle) DO NOTHING;

INSERT INTO parametres (cle, valeur, description)
VALUES ('tarif_cert_SERVEUR', '100000', 'Frais de certificat électronique – Serveur / SSL (en XAF)')
ON CONFLICT (cle) DO NOTHING;

INSERT INTO parametres (cle, valeur, description)
VALUES ('tarif_cert_CODE_SIGNING', '120000', 'Frais de certificat électronique – Signature de Code (en XAF)')
ON CONFLICT (cle) DO NOTHING;

INSERT INTO parametres (cle, valeur, description)
VALUES ('tarif_cert_DEFAULT', '50000', 'Frais par défaut si le type de certificat n''est pas reconnu (en XAF)')
ON CONFLICT (cle) DO NOTHING;
