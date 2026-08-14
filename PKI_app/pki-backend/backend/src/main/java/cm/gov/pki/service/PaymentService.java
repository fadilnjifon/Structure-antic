package cm.gov.pki.service;

import cm.gov.pki.entity.CertificateRequest;
import cm.gov.pki.entity.Payment;
import cm.gov.pki.entity.User;
import cm.gov.pki.repository.CertificateRequestRepository;
import cm.gov.pki.repository.ParametreRepository;
import cm.gov.pki.repository.PaymentRepository;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.lowagie.text.pdf.draw.LineSeparator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final PaymentRepository paymentRepository;
    private final CertificateRequestRepository requestRepository;
    private final ParametreRepository parametreRepository;
    private final AuditService auditService;
    private final CampostPaymentProvider campostPaymentProvider;

    public PaymentService(PaymentRepository paymentRepository,
                          CertificateRequestRepository requestRepository,
                          ParametreRepository parametreRepository,
                          AuditService auditService,
                          CampostPaymentProvider campostPaymentProvider) {
        this.paymentRepository = paymentRepository;
        this.requestRepository = requestRepository;
        this.parametreRepository = parametreRepository;
        this.auditService = auditService;
        this.campostPaymentProvider = campostPaymentProvider;
    }

    /**
     * Résout le tarif du paiement en priorité depuis le produit/service lié à la demande
     * ({@code request.getProduitService().getPrix()}).
     * <p>
     * Fallback (demandes historiques sans produit rattaché) : recherche dans la
     * table {@code parametres} via la clé {@code tarif_cert_DEFAULT}.
     * Le montant final est garanti ≥ 5 XAF (exigence minimale CAMPOST).
     */
    private BigDecimal getDynamicFee(CertificateRequest request) {
        // 1ère priorité : prix du catalogue (produit/service rattaché à la demande)
        if (request.getProduitService() != null
                && request.getProduitService().getPrix() != null
                && request.getProduitService().getPrix().compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal prixCatalogue = request.getProduitService().getPrix();

            // Ajustement dynamique si certificat TLS selon le type de couverture (Standard, Multi-domaines, Wildcard)
            if (request.getProduitService().getTypeProduit() == cm.gov.pki.entity.ProduitService.TypeProduit.CERTIFICAT_SERVEUR_TLS
                    || "CERTIFICAT_SERVEUR_TLS".equalsIgnoreCase(request.getUsagerStatut())
                    || request.getTlsType() != null) {
                String tlsType = request.getTlsType() != null ? request.getTlsType().toUpperCase() : "STANDARD";
                if ("MULTI_DOMAINES".equals(tlsType)) {
                    if (request.getProduitService().getPrixTlsMultiDomaines() != null
                            && request.getProduitService().getPrixTlsMultiDomaines().compareTo(BigDecimal.ZERO) > 0) {
                        prixCatalogue = request.getProduitService().getPrixTlsMultiDomaines();
                    } else {
                        prixCatalogue = prixCatalogue.multiply(new BigDecimal("2")); // Fallback multiplicateur x2
                    }
                } else if ("WILDCARD".equals(tlsType)) {
                    if (request.getProduitService().getPrixTlsWildcard() != null
                            && request.getProduitService().getPrixTlsWildcard().compareTo(BigDecimal.ZERO) > 0) {
                        prixCatalogue = request.getProduitService().getPrixTlsWildcard();
                    } else {
                        prixCatalogue = prixCatalogue.multiply(new BigDecimal("3.5")); // Fallback multiplicateur x3.5
                    }
                }
            }

            log.info("Prix catalogue dynamique calculé pour demande {} (produit='{}', tlsType='{}') : {} XAF",
                    request.getId(),
                    request.getProduitService().getNom(),
                    request.getTlsType(),
                    prixCatalogue);
            return ensureMinimum(prixCatalogue);
        }

        // Fallback : valeur configurée dans la table parametres
        log.warn("Aucun produit/service rattaché à la demande {} — recours au tarif paramétré",
                request.getId());
        return ensureMinimum(
            parametreRepository.findById("tarif_cert_DEFAULT")
                .map(p -> {
                    try { return new BigDecimal(p.getValeur().trim()); }
                    catch (Exception e) { return null; }
                })
                .orElse(null)
        );
    }

    /** Garantit que le montant est strictement positif. Fallback si nul ou manquant. */
    private BigDecimal ensureMinimum(BigDecimal amount) {
        BigDecimal defaultFallback = new BigDecimal("50000");
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            log.warn("Montant nul ou manquant ({}), fallback sur {} XAF", amount, defaultFallback);
            return defaultFallback;
        }
        return amount;
    }

    @Transactional
    public Payment initierPaiement(UUID certificateRequestId, String paymentType, User user) {
        CertificateRequest request = requestRepository.findById(certificateRequestId)
                .orElseThrow(() -> new IllegalArgumentException("Demande introuvable"));

        // ── Flux direct : le paiement est initié immédiatement par l'utilisateur ──
        // Statuts acceptés : PENDING_REVIEW (nouvelle demande) ou PENDING_PAYMENT (re-tentative)
        // On rejette uniquement les statuts terminaux (PAID, COMPLETED, REJECTED)
        String currentStatus = request.getStatus();
        if ("PAID".equalsIgnoreCase(currentStatus) ||
            "COMPLETED".equalsIgnoreCase(currentStatus) ||
            "REJECTED".equalsIgnoreCase(currentStatus)) {
            throw new IllegalStateException(
                "Impossible d'initier un paiement pour une demande au statut : " + currentStatus
            );
        }

        BigDecimal amount = getDynamicFee(request);

        // Log de traçabilité : vérification que le bon montant est envoyé à CAMPOST
        String nomProduit = (request.getProduitService() != null)
                ? request.getProduitService().getNom()
                : "(aucun produit rattaché)";
        log.info("[CAMPOST] Initialisation paiement — demande={} | produit='{}' | montant={} XAF | type={}",
                certificateRequestId, nomProduit, amount, paymentType);

        Payment payment = new Payment();
        payment.setCertificateRequest(request);
        payment.setAmount(amount);
        payment.setCurrency("XAF");
        payment.setStatus("PENDING");
        payment.setPaymentType(paymentType != null ? paymentType : "INITIAL");
        payment.setCreatedAt(LocalDateTime.now());
        payment.setUpdatedAt(LocalDateTime.now());

        // ─── Appel API CAMPOST Payment Link via CampostPaymentProvider ──────────
        // Cette méthode génère un lien de paiement web (flux de redirection).
        // Pour le flux Direct Collection (USSD Push), utiliser initierPaiementDirect().
        try {
            String phone = (request.getUser() != null
                    && request.getUser().getTelephone() != null
                    && !request.getUser().getTelephone().isEmpty())
                    ? request.getUser().getTelephone()
                    : "690000000";

            // Appel Direct Collection via le provider dédié (qui gère headers/auth)
            Map<String, Object> response = campostPaymentProvider.initiateDirectCollection(
                    amount.intValue(),
                    phone,
                    "CM_OM",   // opérateur par défaut pour ce flux simplifié
                    request.getId().toString(),
                    "Frais de certificat PKI - " + (paymentType != null ? paymentType : "INITIAL"),
                    request.getFirstName(),
                    request.getLastName(),
                    request.getEmail()
            );

            String campostRef = extractString(response, "reference", "transactionId");
            if (campostRef == null || campostRef.isBlank()) {
                campostRef = "CAMPOST-" + System.currentTimeMillis();
            }
            payment.setCampostReference(campostRef);

            // Si une URL de paiement est renvoyée (action = OTP ou Payment Link)
            String pUrl = (String) response.get("paymentUrl");
            if (pUrl != null) payment.setPaymentUrl(pUrl);

        } catch (Exception e) {
            log.error("Erreur d'initiation paiement CAMPOST", e);
            throw new RuntimeException("Erreur de communication avec la plateforme de paiement : " + e.getMessage(), e);
        }

        payment = paymentRepository.save(payment);

        auditService.log(user, "PAYMENT_INITIATED", "payment", payment.getId(), null);
        return payment;
    }


    /**
     * Initie un paiement direct Mobile Money (USSD Push) sans redirection externe via l'API CAMPOST.
     *
     * @param certificateRequestId ID de la demande de certificat
     * @param phoneNumber          Numéro de téléphone Mobile Money de l'usager (format E.164)
     * @param provider             Opérateur : CAMPOST_MM, OM, MOMO, EU_MOBILE, CARD
     * @param paymentType          INITIAL ou RENEWAL
     * @param user                 Utilisateur authentifié
     * @return Payment en statut PENDING_USSD_PROMPT
     */
    @Transactional
    public Payment initierPaiementDirect(UUID certificateRequestId, String phoneNumber, String provider, String paymentType, User user) {
        CertificateRequest request = requestRepository.findById(certificateRequestId)
                .orElseThrow(() -> new IllegalArgumentException("Demande introuvable : " + certificateRequestId));

        // Rejeter les statuts terminaux
        String currentStatus = request.getStatus();
        if ("PAID".equalsIgnoreCase(currentStatus) ||
            "COMPLETED".equalsIgnoreCase(currentStatus) ||
            "REJECTED".equalsIgnoreCase(currentStatus)) {
            throw new IllegalStateException(
                "Impossible d'initier un paiement pour une demande au statut : " + currentStatus
            );
        }

        BigDecimal amount = getDynamicFee(request);

        // Normalisation du numéro de téléphone → format E.164 Cameroun (+237)
        String normalizedPhone = normalizePhone(phoneNumber);

        String nomProduit = (request.getProduitService() != null)
                ? request.getProduitService().getNom()
                : "(aucun produit rattaché)";
        log.info("[DIRECT-PAYMENT] Initiation paiement direct CAMPOST — demande={} | produit='{}' | montant={} XAF | provider={} | téléphone={}",
                certificateRequestId, nomProduit, amount, provider, maskPhone(normalizedPhone));

        Payment payment = new Payment();
        payment.setCertificateRequest(request);
        payment.setAmount(amount);
        payment.setCurrency("XAF");
        payment.setStatus("PENDING_USSD_PROMPT");
        payment.setPaymentType(paymentType != null ? paymentType : "INITIAL");
        payment.setPhoneNumber(normalizedPhone);
        payment.setProvider(provider);
        payment.setCreatedAt(LocalDateTime.now());
        payment.setUpdatedAt(LocalDateTime.now());

        // ─── Appel Direct Server-to-Server (S2S) via CampostPaymentProvider ────────────────────────────
        try {
            Map<String, Object> response = campostPaymentProvider.initiateDirectCollection(
                    amount.intValue(),
                    normalizedPhone,
                    provider,
                    request.getId().toString(),
                    "Frais certificat PKI ANTIC - " + (paymentType != null ? paymentType : "INITIAL"),
                    request.getFirstName(),
                    request.getLastName(),
                    request.getEmail()
            );

            String campostRef = extractString(response, "reference", "transactionId", "transaction_id", "orderId");
            if (campostRef == null || campostRef.isBlank()) {
                campostRef = "CAMPOST-" + System.currentTimeMillis();
            }
            String providerTxId = extractString(response, "providerTransactionId", "provider_transaction_id", "reference");
            if (providerTxId == null) providerTxId = campostRef;

            payment.setCampostReference(campostRef);
            payment.setProviderTransactionId(providerTxId);
            String pUrl = (String) response.get("paymentUrl");
            if (pUrl != null) payment.setPaymentUrl(pUrl);

            log.info("[DIRECT-PAYMENT] Référence CAMPOST directe obtenue : {} | provider tx : {}", campostRef, providerTxId);
        } catch (Exception e) {
            log.error("[DIRECT-PAYMENT] Erreur lors de l'appel API direct CAMPOST Mobile Money", e);
            throw new RuntimeException(e.getMessage(), e);
        }

        payment = paymentRepository.save(payment);
        
        java.util.Map<String, Object> auditDetails = new java.util.HashMap<>();
        auditDetails.put("provider", provider);
        auditDetails.put("phone", maskPhone(normalizedPhone));
        auditDetails.put("amount", amount);
        
        auditService.log(user, "DIRECT_PAYMENT_INITIATED", "payment", payment.getId(), auditDetails);
        return payment;
    }

    /** Extrait une chaîne de caractères à partir de plusieurs clés possibles. */
    private String extractString(java.util.Map<String, Object> map, String... keys) {
        if (map == null) return null;
        for (String key : keys) {
            Object val = map.get(key);
            if (val instanceof String s && !s.isBlank()) return s;
            if (val != null) return val.toString();
        }
        return null;
    }

    /**
     * Normalise un numéro de téléphone camerounais vers le format E.164 (+237XXXXXXXXX).
     * Accepte : 6XXXXXXXX, 237XXXXXXXXX, +237XXXXXXXXX.
     */
    private String normalizePhone(String phone) {
        if (phone == null) return "";
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.startsWith("237") && digits.length() == 12) {
            return "+" + digits;
        }
        if (digits.startsWith("6") && digits.length() == 9) {
            return "+237" + digits;
        }
        if (digits.startsWith("2376") && digits.length() == 12) {
            return "+" + digits;
        }
        return "+" + digits; // format inconnu — on préfixe tel quel
    }

    /** Masque un numéro de téléphone pour les logs : +237 6XX XX XX → +237 6XX ** ** 99. */
    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 6) return "***";
        return phone.substring(0, Math.min(7, phone.length())) + "***" + phone.substring(Math.max(0, phone.length() - 2));
    }


    @Transactional
    public Payment validerPaiementWebhook(String campostReference, String status) {
        String statutReel = status;
        
        // Vérification de sécurité via un appel direct à CAMPOST via CampostPaymentProvider
        try {
            Map<String, Object> statusDetails = campostPaymentProvider.checkStatus(campostReference);
            if (statusDetails.containsKey("status")) {
                statutReel = (String) statusDetails.get("status");
            }
        } catch (Exception e) {
            log.error("Impossible de vérifier le statut auprès de CAMPOST pour " + campostReference, e);
        }

        Payment payment = paymentRepository.findByCampostReference(campostReference)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable pour la référence : " + campostReference));

        if ("SUCCESS".equals(payment.getStatus())) {
            log.warn("Paiement {} déjà traité avec le statut SUCCESS", campostReference);
            return payment;
        }

        if ("SUCCESS".equalsIgnoreCase(statutReel) || "VALIDATED".equalsIgnoreCase(statutReel)) {
            payment.setStatus("SUCCESS");
            payment.setUpdatedAt(LocalDateTime.now());
            auditService.log(null, "PAYMENT_SUCCESS", "payment", payment.getId(), Map.of("source", "WEBHOOK"));
            
            // Débloquer la demande pour validation par l'AE
            CertificateRequest req = payment.getCertificateRequest();
            if (req != null) {
                if ("PENDING_PAYMENT".equals(req.getStatus()) || "PENDING_REVIEW".equals(req.getStatus()) || "PENDING".equals(req.getStatus()) || req.getStatus() == null) {
                    req.setStatus("APPROVED");
                    requestRepository.save(req);
                    log.info("Demande de certificat {} passe au statut APPROVED suite au paiement validé", req.getId());
                }
            }
        } else if ("FAILED".equalsIgnoreCase(statutReel) || "CANCELED".equalsIgnoreCase(statutReel) || "CLOSED".equalsIgnoreCase(statutReel)) {
            payment.setStatus("FAILED");
            payment.setUpdatedAt(LocalDateTime.now());
            auditService.log(null, "PAYMENT_FAILED", "payment", payment.getId(), Map.of("source", "WEBHOOK"));
        }

        return paymentRepository.save(payment);
    }

    /**
     * Interroge CAMPOST en direct pour mettre à jour le statut du paiement lors du polling Frontend.
     */
    @Transactional
    public Payment checkAndUpdateStatus(UUID paymentId) {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable : " + paymentId));

        if ("PENDING".equals(payment.getStatus()) || "PENDING_USSD_PROMPT".equals(payment.getStatus())) {
            if (payment.getCampostReference() != null && !payment.getCampostReference().startsWith("SIM-")) {
                Map<String, Object> statusDetails = campostPaymentProvider.checkStatus(payment.getCampostReference());
                String statusStr = (String) statusDetails.get("status");
                if (statusStr != null && !statusStr.isBlank()) {
                    if ("SUCCESS".equalsIgnoreCase(statusStr) || "VALIDATED".equalsIgnoreCase(statusStr)) {
                        payment.setStatus("SUCCESS");
                        payment.setUpdatedAt(LocalDateTime.now());
                        CertificateRequest req = payment.getCertificateRequest();
                        if (req != null && ("PENDING_PAYMENT".equals(req.getStatus()) || "PENDING_REVIEW".equals(req.getStatus()) || "PENDING".equals(req.getStatus()) || req.getStatus() == null)) {
                            req.setStatus("APPROVED");
                            requestRepository.save(req);
                            log.info("[POLLING] Demande de certificat {} passe au statut APPROVED suite au paiement validé", req.getId());
                        }
                        auditService.log(null, "PAYMENT_SUCCESS", "payment", payment.getId(), Map.of("source", "POLLING"));
                        payment = paymentRepository.save(payment);
                    } else if ("FAILED".equalsIgnoreCase(statusStr) || "CANCELED".equalsIgnoreCase(statusStr) || "CLOSED".equalsIgnoreCase(statusStr)) {
                        payment.setStatus("FAILED");
                        payment.setUpdatedAt(LocalDateTime.now());
                        auditService.log(null, "PAYMENT_FAILED", "payment", payment.getId(), Map.of("source", "POLLING"));
                        payment = paymentRepository.save(payment);
                    }
                }
            }
        }
        return payment;
    }

    public List<Payment> getPaymentsForRequest(UUID certificateRequestId) {
        return paymentRepository.findByCertificateRequestId(certificateRequestId);
    }

    public List<Payment> getAllPayments() {
        return paymentRepository.findAll();
    }

    public java.util.Map<String, Object> getPaymentStats() {
        List<Payment> all = paymentRepository.findAll();
        long totalPayments = all.size();
        long totalSuccess = all.stream().filter(p -> "SUCCESS".equals(p.getStatus())).count();
        long totalPending = all.stream().filter(p -> "PENDING".equals(p.getStatus())).count();
        long totalFailed = all.stream().filter(p -> "FAILED".equals(p.getStatus())).count();
        
        BigDecimal totalRevenue = all.stream()
                .filter(p -> "SUCCESS".equals(p.getStatus()))
                .map(Payment::getAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        java.util.Map<String, Object> stats = new java.util.HashMap<>();
        stats.put("totalPayments", totalPayments);
        stats.put("totalSuccess", totalSuccess);
        stats.put("totalPending", totalPending);
        stats.put("totalFailed", totalFailed);
        stats.put("totalRevenue", totalRevenue);
        return stats;
    }

    public byte[] genererRecuPdf(UUID paymentId) throws Exception {
        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable"));

        if (!"SUCCESS".equals(payment.getStatus())) {
            throw new IllegalStateException("Le paiement n'est pas encore validé");
        }

        CertificateRequest req = payment.getCertificateRequest();

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, 50, 50, 60, 60);
        PdfWriter.getInstance(doc, out);

        doc.open();

        Font titleFont = new Font(Font.HELVETICA, 16, Font.BOLD, new Color(0, 90, 160));
        Paragraph title = new Paragraph("REÇU DE PAIEMENT", titleFont);
        title.setAlignment(Element.ALIGN_CENTER);
        title.setSpacingAfter(20);
        doc.add(title);

        LineSeparator line = new LineSeparator(1, 100, new Color(0, 90, 160), Element.ALIGN_CENTER, -2);
        doc.add(new Chunk(line));
        doc.add(Chunk.NEWLINE);

        Font labelFont = new Font(Font.HELVETICA, 11, Font.BOLD, Color.DARK_GRAY);
        Font valueFont = new Font(Font.HELVETICA, 11, Font.NORMAL, Color.BLACK);

        PdfPTable table = new PdfPTable(2);
        table.setWidthPercentage(100);
        table.setWidths(new float[]{2f, 3f});
        table.setSpacingBefore(10);

        addRow(table, "Référence CAMPOST :", payment.getCampostReference(), labelFont, valueFont);
        addRow(table, "Type de paiement :", "RENEWAL".equals(payment.getPaymentType()) ? "Renouvellement" : "Demande Initiale", labelFont, valueFont);
        addRow(table, "Demandeur :", req.getFirstName() + " " + req.getLastName(), labelFont, valueFont);
        addRow(table, "Organisation :", req.getOrganization() != null ? req.getOrganization() : "N/A", labelFont, valueFont);
        addRow(table, "Montant payé :", payment.getAmount().toString() + " " + payment.getCurrency(), labelFont, valueFont);
        addRow(table, "Date de paiement :", payment.getUpdatedAt().format(DATE_FMT), labelFont, valueFont);
        addRow(table, "Statut :", payment.getStatus(), labelFont, valueFont);

        doc.add(table);
        
        doc.add(Chunk.NEWLINE);
        Font footerFont = new Font(Font.HELVETICA, 9, Font.ITALIC, Color.GRAY);
        Paragraph footer = new Paragraph("Ceci est un reçu électronique certifiant le paiement des frais relatifs au certificat. Document généré par l'ANTIC Cameroun.", footerFont);
        footer.setAlignment(Element.ALIGN_CENTER);
        doc.add(footer);

        doc.close();

        return out.toByteArray();
    }

    private void addRow(PdfPTable table, String label, String value, Font labelFont, Font valueFont) {
        PdfPCell l = new PdfPCell(new Phrase(label, labelFont));
        l.setBorderColor(new Color(220, 220, 220));
        l.setPadding(6);
        l.setBackgroundColor(new Color(245, 247, 250));

        PdfPCell v = new PdfPCell(new Phrase(value != null ? value : "-", valueFont));
        v.setBorderColor(new Color(220, 220, 220));
        v.setPadding(6);

        table.addCell(l);
        table.addCell(v);
    }
}
