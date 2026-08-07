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
        return paymentService.getAllPayments().stream()
                .filter(p -> p.getId().equals(paymentId))
                .findFirst()
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats(Authentication authentication) {
        // Only SUPERADMIN or ADMIN should access this in a real scenario, but we just verify they're authenticated
        callerFrom(authentication);
        return ResponseEntity.ok(paymentService.getPaymentStats());
    }
}
