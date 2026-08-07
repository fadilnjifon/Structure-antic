-- ============================================================================
-- FLYWAY MIGRATION V22
-- Ajout du type PRODUIT : CERTIFICAT_ADMINISTRATION
-- ============================================================================

-- 1. Mise à jour de la contrainte CHECK sur type_produit dans produits_services
ALTER TABLE produits_services
    DROP CONSTRAINT IF EXISTS produits_services_type_produit_check;

ALTER TABLE produits_services
    ADD CONSTRAINT produits_services_type_produit_check
    CHECK (type_produit IN (
        'CERTIFICAT_PERSONNE_PHYSIQUE',
        'CERTIFICAT_PERSONNE_MORALE',
        'CERTIFICAT_ADMINISTRATION',
        'CERTIFICAT_SERVEUR_TLS',
        'CERTIFICAT_CODE_SIGNING',
        'CERTIFICAT_EMAIL',
        'HORODATAGE',
        'SIGNATURE_ELECTRONIQUE',
        'AUTRE'
    ));

-- 2. Insertion du produit par défaut s'il n'existe pas encore
INSERT INTO produits_services (nom, description, type_produit, prix, duree_validite_mois, conditions)
VALUES
    ('Certificat Administration Publique',
     'Certificat électronique qualifié pour les ministères, organismes publics et administrations étatiques. Signature et horodatage réglementaires.',
     'CERTIFICAT_ADMINISTRATION', 100000, 12,
     'Code budgétaire et acte de nomination du responsable légal requis.')
ON CONFLICT DO NOTHING;
