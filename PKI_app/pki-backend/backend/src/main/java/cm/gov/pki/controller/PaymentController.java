package cm.gov.pki.controller;

import cm.gov.pki.entity.Payment;
import cm.gov.pki.entity.User;
import cm.gov.pki.repository.UserRepository;
import cm.gov.pki.service.PaymentService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping({"/v1/payments", "/payment", "/api/v1/payments"})
public class PaymentController {

    private final PaymentService paymentService;
    private final UserRepository userRepository;

    public PaymentController(PaymentService paymentService, UserRepository userRepository) {
        this.paymentService = paymentService;
        this.userRepository = userRepository;
    }

    private User callerFrom(Authentication authentication) {
        if (authentication == null) {
            throw new RuntimeException("Non authentifié");
        }
        if (authentication.getPrincipal() instanceof User user) {
            return user;
        }
        String name = authentication.getName();
        if (name != null) {
            return userRepository.findByEmail(name)
                    .orElseThrow(() -> new RuntimeException("Utilisateur non trouvé: " + name));
        }
        throw new RuntimeException("Non authentifié");
    }

    @PostMapping("/init")
    public ResponseEntity<Map<String, Object>> initPayment(
            @RequestParam("certificateRequestId") UUID certificateRequestId,
            @RequestParam(value = "paymentType", defaultValue = "INITIAL") String paymentType,
            Authentication authentication) {
        User user = callerFrom(authentication);
        Payment payment = paymentService.initierPaiement(certificateRequestId, paymentType, user);
        
        Map<String, Object> response = new HashMap<>();
        response.put("paymentId", payment.getId());
        response.put("campostReference", payment.getCampostReference());
        response.put("amount", payment.getAmount());
        response.put("currency", payment.getCurrency());
        response.put("status", payment.getStatus());
        // Lien pour le frontend (retourné par CAMPOST, ou mocké si non disponible)
        String paymentUrl = payment.getPaymentUrl() != null ? payment.getPaymentUrl() : "https://campost.cm/pay?ref=" + payment.getCampostReference();
        response.put("paymentUrl", paymentUrl);

        return ResponseEntity.ok(response);
    }

    /**
     * Endpoint paiement direct Mobile Money (USSD Push) — In-App.
     * <p>
     * Reçoit les informations de l'usager (téléphone + opérateur), initie l'appel
     * S2S vers CAMPOST et retourne le paiement en statut PENDING_USSD_PROMPT.
     * Le frontend peut ensuite poller GET /{id} pour détecter la confirmation.
     *
     * @param body JSON : { certificateRequestId, phoneNumber, provider, paymentType }
     */
    @PostMapping("/initiate-direct")
    public ResponseEntity<Map<String, Object>> initiateDirectPayment(
            @RequestBody Map<String, Object> body,
            Authentication authentication) {
        User user = callerFrom(authentication);

        String certReqIdStr = (String) body.get("certificateRequestId");
        String phoneNumber   = (String) body.get("phoneNumber");
        String provider      = (String) body.get("provider");
        String paymentType   = body.containsKey("paymentType") ? (String) body.get("paymentType") : "INITIAL";

        if (certReqIdStr == null || phoneNumber == null || provider == null) {
            Map<String, Object> err = new HashMap<>();
            err.put("error", "Les champs certificateRequestId, phoneNumber et provider sont obligatoires.");
            return ResponseEntity.badRequest().body(err);
        }

        UUID certificateRequestId;
        try {
            certificateRequestId = UUID.fromString(certReqIdStr);
        } catch (IllegalArgumentException e) {
            Map<String, Object> err = new HashMap<>();
            err.put("error", "certificateRequestId invalide.");
            return ResponseEntity.badRequest().body(err);
        }

        Payment payment = paymentService.initierPaiementDirect(
                certificateRequestId, phoneNumber, provider, paymentType, user);

        // Masquer le numéro de téléphone pour la réponse (affichage UI)
        String maskedPhone = maskPhoneForResponse(payment.getPhoneNumber());

        // Label lisible de l'opérateur
        String providerLabel = resolveProviderLabel(provider);

        Map<String, Object> response = new HashMap<>();
        response.put("paymentId", payment.getId());
        response.put("campostReference", payment.getCampostReference());
        response.put("amount", payment.getAmount());
        response.put("currency", payment.getCurrency());
        response.put("status", payment.getStatus());
        response.put("provider", provider);
        response.put("providerLabel", providerLabel);
        response.put("maskedPhone", maskedPhone);
        response.put("phoneNumber", payment.getPhoneNumber());

        return ResponseEntity.ok(response);
    }

    /** Masque le numéro pour affichage UI : +237 691 23 45 67 → 6XX XX XX 67 */
    private String maskPhoneForResponse(String phone) {
        if (phone == null || phone.length() < 4) return "***";
        String digits = phone.replaceAll("[^0-9]", "");
        if (digits.length() >= 9) {
            String local = digits.substring(digits.length() - 9);
            return local.charAt(0) + "XX XX XX " + local.substring(7);
        }
        return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 2);
    }

    /** Retourne le libellé lisible de l'opérateur Mobile Money. */
    private String resolveProviderLabel(String provider) {
        return switch (provider != null ? provider.toUpperCase() : "") {
            case "CAMPOST_MM"  -> "CAMPOST Mobile Money";
            case "OM"          -> "Orange Money";
            case "MOMO"        -> "MTN Mobile Money";
            case "EU_MOBILE"   -> "Express Union Mobile";
            case "CARD"        -> "Carte bancaire (via CAMPOST)";
            default            -> provider;
        };
    }


    /**
     * Endpoint IPN (Instant Payment Notification) — appelé serveur-à-serveur par CAMPOST.
     * Accessible sans authentification JWT (configuré en permitAll dans SecurityConfig).
     * Retourne impérativement HTTP 200 + {"status":"SUCCESS"} pour acquitter la notification.
     */
    @PostMapping("/campost/callback")
    public ResponseEntity<Map<String, String>> campostCallback(
            @RequestBody(required = false) Map<String, Object> payload,
            jakarta.servlet.http.HttpServletRequest request) {
        return handleWebhookPayload(payload);
    }

    /** Alias de rétrocompatibilité — redirige vers la même logique. */
    @PostMapping("/webhook")
    public ResponseEntity<Map<String, String>> paymentWebhook(@RequestBody Map<String, Object> payload) {
        return handleWebhookPayload(payload);
    }

    private ResponseEntity<Map<String, String>> handleWebhookPayload(Map<String, Object> payload) {
        Map<String, String> response = new HashMap<>();
        try {
            if (payload == null) {
                response.put("status", "SUCCESS"); // acquitter même si payload vide
                return ResponseEntity.ok(response);
            }
            String reference = extractString(payload, "reference", "transactionId", "transaction_id", "orderId");
            String status    = extractString(payload, "status", "transactionStatus", "transaction_status", "paymentStatus");

            if (reference == null || reference.isBlank()) {
                // CAMPOST peut envoyer des pings sans référence — acquitter tout de même
                response.put("status", "SUCCESS");
                response.put("message", "Ping acquitté");
                return ResponseEntity.ok(response);
            }

            Payment payment = paymentService.validerPaiementWebhook(reference, status);
            response.put("status", "SUCCESS");
            response.put("paymentStatus", payment.getStatus());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            // Retourner 200 pour éviter les re-tentatives CAMPOST ; loguer l'erreur côté serveur
            response.put("status", "SUCCESS");
            response.put("error", e.getMessage());
            return ResponseEntity.ok(response);
        }
    }

    /** Tente de lire une valeur String à partir de plusieurs clés candidates. */
    private String extractString(Map<String, Object> map, String... keys) {
        for (String key : keys) {
            Object val = map.get(key);
            if (val instanceof String s && !s.isBlank()) return s;
            if (val != null) return val.toString();
        }
        return null;
    }

    @GetMapping("/{id}/receipt")
    public ResponseEntity<byte[]> downloadReceipt(@PathVariable("id") UUID paymentId, Authentication authentication) {
        try {
            // Verify authentication
            callerFrom(authentication);
            
            byte[] pdf = paymentService.genererRecuPdf(paymentId);
            
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_PDF);
            headers.setContentDispositionFormData("attachment", "receipt_" + paymentId + ".pdf");
            
            return ResponseEntity.ok()
                    .headers(headers)
                    .body(pdf);
        } catch (Exception e) {
            return ResponseEntity.badRequest().build();
        }
    }

    @GetMapping("/all")
    public ResponseEntity<java.util.List<Payment>> getAllPayments(Authentication authentication) {
        callerFrom(authentication);
        return ResponseEntity.ok(paymentService.getAllPayments());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Payment> getPaymentById(@PathVariable("id") UUID paymentId, Authentication authentication) {
        callerFrom(authentication);
        try {
            Payment payment = paymentService.checkAndUpdateStatus(paymentId);
            return ResponseEntity.ok(payment);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats(Authentication authentication) {
        // Only SUPERADMIN or ADMIN should access this in a real scenario, but we just verify they're authenticated
        callerFrom(authentication);
        return ResponseEntity.ok(paymentService.getPaymentStats());
    }
}
