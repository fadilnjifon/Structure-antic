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
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.client.RestTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.HttpEntity;
import org.springframework.http.ResponseEntity;

@Service
public class PaymentService {

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final PaymentRepository paymentRepository;
    private final CertificateRequestRepository requestRepository;
    private final ParametreRepository parametreRepository;
    private final AuditService auditService;
    private final RestTemplate restTemplate = new RestTemplate();

    @Value("${pki.campost.api-url}")
    private String apiUrl;

    @Value("${pki.campost.app-id:}")
    private String appId;

    @Value("${pki.campost.public-key}")
    private String publicKey;

    @Value("${pki.campost.private-key}")
    private String privateKey;

    @Value("${pki.campost.webhook-url}")
    private String webhookUrl;

    public PaymentService(PaymentRepository paymentRepository,
                          CertificateRequestRepository requestRepository,
                          ParametreRepository parametreRepository,
                          AuditService auditService) {
        this.paymentRepository = paymentRepository;
        this.requestRepository = requestRepository;
        this.parametreRepository = parametreRepository;
        this.auditService = auditService;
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

    /** Garantit que le montant est ≥ 5 XAF (exigence minimale de l'API CAMPOST). */
    private BigDecimal ensureMinimum(BigDecimal amount) {
        BigDecimal defaultFallback = new BigDecimal("50000");
        if (amount == null || amount.compareTo(new BigDecimal("5")) < 0) {
            log.warn("Montant insuffisant ou nul ({}), fallback sur {} XAF", amount, defaultFallback);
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
        
        // Appel API CAMPOST
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.set("Accept", "application/json");
            if (appId != null && !appId.isBlank()) {
                headers.set("X-APP-ID", appId);
                headers.set("X-App-Id", appId);
            }
            headers.set("X-PUBLIC-KEY", publicKey);
            headers.set("X-PRIVATE-KEY", privateKey);

            java.util.Map<String, Object> payload = new java.util.HashMap<>();
            payload.put("amount", amount.intValue());
            payload.put("currency", "XAF");
            payload.put("reason", "Frais de certificat PKI - " + payment.getPaymentType());
            payload.put("orderId", request.getId().toString());

            java.util.Map<String, Object> customer = new java.util.HashMap<>();
            customer.put("firstName", request.getFirstName() != null ? request.getFirstName() : "Client");
            customer.put("lastName", request.getLastName() != null ? request.getLastName() : "ANTIC");
            String phone = (request.getUser() != null && request.getUser().getTelephone() != null && !request.getUser().getTelephone().isEmpty()) ? request.getUser().getTelephone() : "237000000000";
            customer.put("phoneNumber", phone);
            customer.put("email", request.getEmail() != null && !request.getEmail().isEmpty() ? request.getEmail() : "client@antic.cm");
            customer.put("language", "fr");
            payload.put("customer", customer);

            HttpEntity<java.util.Map<String, Object>> httpEntity = new HttpEntity<>(payload, headers);
            ResponseEntity<java.util.Map> response = restTemplate.postForEntity(apiUrl + "/paymentLink", httpEntity, java.util.Map.class);

            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                java.util.Map<String, Object> body = response.getBody();
                String campostRef = (String) body.get("reference");
                String paymentLink = (String) body.get("paymentLink");
                
                payment.setCampostReference(campostRef);
                payment.setPaymentUrl(paymentLink);
            } else {
                throw new RuntimeException("Erreur API CAMPOST: " + response.getStatusCode());
            }
        } catch (Exception e) {
            log.error("Erreur d'initiation paiement CAMPOST", e);
            throw new RuntimeException("Erreur de communication avec la plateforme de paiement", e);
        }

        payment = paymentRepository.save(payment);
        
        auditService.log(user, "PAYMENT_INITIATED", "payment", payment.getId(), null);
        return payment;
    }

    @Transactional
    public Payment validerPaiementWebhook(String campostReference, String status) {
        String statutReel = status;
        
        // Vérification de sécurité via un appel HTTP direct à CAMPOST
        try {
            HttpHeaders headers = new HttpHeaders();
            headers.set("Accept", "application/json");
            headers.set("X-PUBLIC-KEY", publicKey);
            headers.set("X-PRIVATE-KEY", privateKey);

            HttpEntity<String> httpEntity = new HttpEntity<>(headers);
            ResponseEntity<java.util.Map> response = restTemplate.exchange(
                    apiUrl + "/status/" + campostReference,
                    org.springframework.http.HttpMethod.GET,
                    httpEntity,
                    java.util.Map.class
            );

            if (response.getStatusCode().is2xxSuccessful() && response.getBody() != null) {
                statutReel = (String) response.getBody().get("status");
            }
        } catch (Exception e) {
            log.error("Impossible de vérifier le statut auprès de CAMPOST pour " + campostReference, e);
        }

        Payment payment = paymentRepository.findByCampostReference(campostReference)
                .orElseThrow(() -> new IllegalArgumentException("Paiement introuvable pour la référence : " + campostReference));

        if (!"PENDING".equals(payment.getStatus())) {
            log.warn("Paiement {} déjà traité avec le statut : {}", campostReference, payment.getStatus());
            return payment;
        }

        if ("SUCCESS".equalsIgnoreCase(statutReel) || "VALIDATED".equalsIgnoreCase(statutReel)) {
            payment.setStatus("SUCCESS");
            auditService.log(null, "PAYMENT_SUCCESS", "payment", payment.getId(), null);
            
            // Débloquer la demande pour validation par l'AE
            CertificateRequest req = payment.getCertificateRequest();
            if (req != null) {
                if ("PENDING_PAYMENT".equals(req.getStatus()) || "PENDING_REVIEW".equals(req.getStatus()) || "PENDING".equals(req.getStatus()) || req.getStatus() == null) {
                    req.setStatus("APPROVED");
                    requestRepository.save(req);
                    log.info("Demande de certificat {} passe au statut APPROVED suite au paiement validé", req.getId());
                }
            }
        } else {
            payment.setStatus("FAILED");
            auditService.log(null, "PAYMENT_FAILED", "payment", payment.getId(), null);
        }

        return paymentRepository.save(payment);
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
