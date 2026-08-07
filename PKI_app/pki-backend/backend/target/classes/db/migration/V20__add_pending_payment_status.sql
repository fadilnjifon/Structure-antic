-- ============================================================================
-- FLYWAY MIGRATION V20
-- Ajout du statut PENDING_PAYMENT à la contrainte certificate_requests
-- Ce statut est positionné par l'admin après approbation du dossier KYC,
-- pour signaler à l'usager qu'il doit procéder au paiement des frais.
-- ============================================================================

ALTER TABLE public.certificate_requests
DROP CONSTRAINT IF EXISTS certificate_requests_status_check;

ALTER TABLE public.certificate_requests
ADD CONSTRAINT certificate_requests_status_check
CHECK (
  status IN (
    'PENDING',
    'PENDING_REVIEW',
    'NEEDS_CORRECTION',
    'REVIEW_APPROVED',
    'CSR_SUBMITTED',
    'APPROVED',
    'PENDING_PAYMENT',
    'ISSUED',
    'REJECTED',
    'REVOKED'
  )
);
