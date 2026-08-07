package cm.gov.pki.service;

import cm.gov.pki.entity.AuditLog;
import cm.gov.pki.entity.User;
import cm.gov.pki.repository.AuditLogRepository;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.Map;
import java.util.UUID;

/**
 * Service de journal d'audit
 * Traçabilité de toutes les actions sensibles
 */
@Service
public class AuditService {
    private final AuditLogRepository auditLogRepository;

    private static final Logger log = LoggerFactory.getLogger(AuditService.class);

    /**
     * En-têtes proxy à inspecter en priorité pour obtenir l'IP réelle du client.
     * L'ordre importe : X-Forwarded-For est le plus répandu, les suivants sont
     * des alternatives courantes derrière certains reverse-proxies / CDN.
     */
    private static final String[] IP_HEADERS = {
        "X-Forwarded-For",
        "X-Real-IP",
        "Proxy-Client-IP",
        "WL-Proxy-Client-IP",
        "HTTP_X_FORWARDED_FOR",
        "HTTP_X_FORWARDED",
        "HTTP_X_CLUSTER_CLIENT_IP",
        "HTTP_CLIENT_IP",
        "HTTP_FORWARDED_FOR",
        "HTTP_FORWARDED",
        "REMOTE_ADDR"
    };

    @Autowired
    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // IP extraction
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Extrait l'adresse IP réelle du client depuis la requête HTTP courante.
     * Inspecte en priorité les en-têtes de proxy (X-Forwarded-For, etc.) puis
     * se replie sur {@code request.getRemoteAddr()}.
     *
     * @return l'adresse IP sous forme de String, ou {@code null} si aucune
     *         requête HTTP n'est disponible dans le contexte courant.
     */
    public static String extractClientIp(HttpServletRequest request) {
        if (request == null) return null;

        for (String header : IP_HEADERS) {
            String value = request.getHeader(header);
            if (value != null && !value.isBlank() && !"unknown".equalsIgnoreCase(value)) {
                // X-Forwarded-For peut contenir plusieurs IPs séparées par des virgules ;
                // la première est l'IP d'origine du client.
                String ip = value.split(",")[0].trim();
                if (!ip.isEmpty()) {
                    return ip;
                }
            }
        }
        return request.getRemoteAddr();
    }

    /**
     * Tente de récupérer la requête HTTP courante depuis le contexte Spring MVC.
     * Retourne {@code null} hors contexte web (ex : scheduler).
     */
    private static HttpServletRequest currentRequest() {
        try {
            var attrs = RequestContextHolder.getRequestAttributes();
            if (attrs instanceof ServletRequestAttributes sra) {
                return sra.getRequest();
            }
        } catch (Exception ignored) {
            // Hors contexte web (scheduler, test…)
        }
        return null;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Core logging API
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Enregistre une action dans le journal d'audit.
     * L'adresse IP et le User-Agent sont automatiquement extraits de la requête
     * HTTP courante si celle-ci est disponible.
     */
    @Transactional
    public void log(User user, String action, String entityType, UUID entityId, Map<String, Object> details) {
        HttpServletRequest request = currentRequest();
        String ipAddress = extractClientIp(request);
        String userAgent = request != null ? request.getHeader("User-Agent") : null;

        AuditLog auditLog = AuditLog.builder()
                .user(user)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .details(details)
                .ipAddress(ipAddress)
                .userAgent(userAgent)
                .build();

        auditLogRepository.save(auditLog);

        log.info("📋 AUDIT | User: {} | IP: {} | Action: {} | Entity: {} ({})",
                user != null ? user.getEmail() : "SYSTEM",
                ipAddress != null ? ipAddress : "N/A",
                action,
                entityType,
                entityId);
    }

    /**
     * Enregistre une action dans le journal d'audit en fournissant explicitement
     * l'adresse IP (utile quand le service est appelé hors contexte HTTP).
     */
    @Transactional
    public void log(User user, String action, String entityType, UUID entityId,
                    Map<String, Object> details, String ipAddress) {
        HttpServletRequest request = currentRequest();
        String ua = request != null ? request.getHeader("User-Agent") : null;

        AuditLog auditLog = AuditLog.builder()
                .user(user)
                .action(action)
                .entityType(entityType)
                .entityId(entityId)
                .details(details)
                .ipAddress(ipAddress)
                .userAgent(ua)
                .build();

        auditLogRepository.save(auditLog);

        log.info("📋 AUDIT | User: {} | IP: {} | Action: {} | Entity: {} ({})",
                user != null ? user.getEmail() : "SYSTEM",
                ipAddress != null ? ipAddress : "N/A",
                action,
                entityType,
                entityId);
    }

    /**
     * Enregistre une action système (sans utilisateur).
     */
    @Transactional
    public void logSystem(String action, String entityType, UUID entityId, Map<String, Object> details) {
        log(null, action, entityType, entityId, details);
    }
}