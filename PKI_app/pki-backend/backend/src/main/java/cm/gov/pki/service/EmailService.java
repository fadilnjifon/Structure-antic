package cm.gov.pki.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;

import jakarta.mail.internet.MimeMessage;
import java.util.UUID;

/**
 * Service pour l'envoi d'emails de validation de tokens
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;

    @Value("${spring.mail.username:fadilnjif@gmail.com}")
    private String fromEmail;

    @Value("${pki.frontend.url:http://localhost:5173}")
    private String frontendUrl;

    @Value("${pki.email.debug-mode:false}")
    private boolean debugMode;


    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    private String buildFrontendHashLink(String routeWithQuery) {
        String base = frontendUrl == null ? "" : frontendUrl.trim();
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        String route = routeWithQuery.startsWith("/") ? routeWithQuery : "/" + routeWithQuery;
        return base + "/#" + route;
    }

    /**
     * Envoie ou affiche un email en mode debug
     */
    private boolean sendOrLog(SimpleMailMessage message) {
        if (debugMode) {
            log.info("\n=== MODE DEBUG - EMAIL ===\nDe: {}\nA: {}\nSujet: {}\n---\n{}\n=========================",
                message.getFrom(),
                message.getTo() != null ? String.join(", ", message.getTo()) : "",
                message.getSubject(),
                message.getText());
            return true;
        }

        try {
            mailSender.send(message);
            return true;
        } catch (Exception e) {
            log.error("Erreur SMTP : {}", e.getMessage());
            return false;
        }
    }

    /**
     * Envoie un email avec le token de validation Ã  un utilisateur
     *
     * @param toEmail        Email du destinataire
     * @param userName       Nom de l'utilisateur
     * @param requestId      ID de la demande
     * @param validationToken Token de validation
     */
    public void sendValidationTokenEmail(String toEmail, String userName, UUID requestId, String validationToken) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("Votre certificat numérique - Jeton de validation");
            
            String validationLink = buildFrontendHashLink(
                String.format("/validate-token?requestId=%s&token=%s", requestId, validationToken)
            );
            
            String messageBody = String.format(
                "Bonjour %s,\n\n" +
                "Votre demande de certificat numérique a été approuvée.\n\n" +
                "Pour finaliser et télécharger votre certificat, veuillez utiliser le lien ci-dessous :\n\n" +
                "%s\n\n" +
                "Ce lien expire dans 24 heures.\n\n" +
                "Si vous n'avez pas demandé de certificat, merci de contacter notre support.\n\n" +
                "Cordialement,\n" +
                "Autorité de Certification Souveraine",
                userName,
                validationLink
            );
            
            message.setText(messageBody);
            
            boolean sent = sendOrLog(message);
            if (!debugMode && sent) {
                log.info("Email de validation envoyé avec succès Ã : {}", toEmail);
            }
            
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email de validation Ã  {}: {}", toEmail, e.getMessage(), e);
            // Ne pas lever l'exception pour ne pas bloquer le workflow
            // L'admin peut renvoyer l'email manuellement si besoin
        }
    }

    /**
     * Envoie un email de rejet de demande
     *
     * @param toEmail       Email du destinataire
     * @param userName      Nom de l'utilisateur
     * @param rejectionReason Raison du rejet
     */
    public void sendRejectionEmail(String toEmail, String userName, String rejectionReason) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("Demande de certificat numérique - Rejet");
            
            String messageBody = String.format(
                "Bonjour %s,\n\n" +
                "Malheureusement, votre demande de certificat numérique a été rejetée.\n\n" +
                "Raison : %s\n\n" +
                "Vous pouvez soumettre une nouvelle demande après avoir résolu les problèmes identifiés.\n\n" +
                "Pour toute question, veuillez contacter notre support.\n\n" +
                "Cordialement,\n" +
                "Autorité de Certification Souveraine",
                userName,
                rejectionReason != null && !rejectionReason.isBlank() ? rejectionReason : "Non spécifiée"
            );
            
            message.setText(messageBody);
            
            boolean sent = sendOrLog(message);
            if (!debugMode && sent) {
                log.info("Email de rejet envoyé avec succès Ã : {}", toEmail);
            }
            
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email de rejet Ã  {}: {}", toEmail, e.getMessage(), e);
        }
    }

    /**
     * Envoie un email avec un lien de réinitialisation de mot de passe
     *
     * @param toEmail         Email du destinataire
     * @param userName        Nom de l'utilisateur
     * @param resetToken      Token de réinitialisation
     */
    public void sendPasswordResetEmail(String toEmail, String userName, String resetToken) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("Réinitialisation de votre mot de passe");
            
            String resetLink = buildFrontendHashLink(
                String.format("/reset-password?token=%s", resetToken)
            );
            
            String messageBody = String.format(
                "Bonjour %s,\n\n" +
                "Vous avez demandé la réinitialisation de votre mot de passe.\n\n" +
                "Veuillez cliquer sur le lien ci-dessous pour créer un nouveau mot de passe :\n\n" +
                "%s\n\n" +
                "Ce lien expire dans 24 heures.\n\n" +
                "Si vous n'avez pas demandé cette réinitialisation, vous pouvez ignorer cet email.\n\n" +
                "Cordialement,\n" +
                "Autorité de Certification Souveraine",
                userName,
                resetLink
            );
            
            message.setText(messageBody);
            
            boolean sent = sendOrLog(message);
            if (!debugMode && sent) {
                log.info("Email de réinitialisation du mot de passe envoyé Ã : {}", toEmail);
            }
            
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email de réinitialisation Ã  {}: {}", toEmail, e.getMessage(), e);
        }
    }

    /**
     * Envoie un email de confirmation de réinitialisation de mot de passe réussie
     *
     * @param toEmail   Email du destinataire
     * @param userName  Nom de l'utilisateur
     */
    public void sendPasswordResetConfirmationEmail(String toEmail, String userName) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("Votre mot de passe a été réinitialisé");
            
            String messageBody = String.format(
                "Bonjour %s,\n\n" +
                "Votre mot de passe a été réinitialisé avec succès.\n\n" +
                "Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.\n\n" +
                "Si vous n'avez pas effectué cette modification, veuillez contacter notre support immédiatement.\n\n" +
                "Cordialement,\n" +
                "Autorité de Certification Souveraine",
                userName
            );
            
            message.setText(messageBody);
            
            boolean sent = sendOrLog(message);
            if (!debugMode && sent) {
                log.info("Email de confirmation de réinitialisation envoyé Ã : {}", toEmail);
            }
            
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'email de confirmation Ã  {}: {}", toEmail, e.getMessage(), e);
        }
    }

    /**
     * Envoie un email d'alerte avant expiration de certificat
     */
    public void sendCertificateExpiryEmail(String toEmail, String userName, String certificateId, String expiresAt) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject("Alerte expiration certificat");

            String messageBody = String.format(
                "Bonjour %s,\n\n" +
                "Votre certificat numerique (%s) arrive bientot a expiration.\n\n" +
                "Date d'expiration : %s\n\n" +
                "Nous vous recommandons de lancer un renouvellement des que possible.\n\n" +
                "Cordialement,\n" +
                "Autorite de Certification Souveraine",
                userName,
                certificateId,
                expiresAt
            );

            message.setText(messageBody);
            boolean sent = sendOrLog(message);
            if (!debugMode && sent) {
                log.info("Email d'expiration envoye a: {}", toEmail);
            }
        } catch (Exception e) {
            log.error("Erreur lors de l'envoi de l'alerte expiration a {}: {}", toEmail, e.getMessage(), e);
        }
    }

    public boolean sendSimpleEmail(String toEmail, String subject, String body) {
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(toEmail);
            message.setSubject(subject);
            message.setText(body);
            return sendOrLog(message);
        } catch (Exception e) {
            log.error("Erreur envoi email simple a {}: {}", toEmail, e.getMessage());
            return false;
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    public void testEmailOnStartup() {
        log.info("📧 Lancement du test SMTP au démarrage de l'application vers {}", fromEmail);
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromEmail);
            message.setTo(fromEmail); // test to itself
            message.setSubject("Test SMTP - PKI Souverain");
            message.setText("Si vous recevez ce message, la configuration SMTP est fonctionnelle !");
            mailSender.send(message);
            log.info("✅ Test SMTP réussi : e-mail de test envoyé à {}", fromEmail);
        } catch (Exception e) {
            log.error("❌ Échec du test SMTP au démarrage :");
            e.printStackTrace();
        }
    }

    /**
     * Envoie l'e-mail d'approbation ANTIC avec le récépissé PDF en pièce jointe.
     *
     * @param toEmail          Adresse e-mail de l'usager
     * @param userName         Nom complet de l'usager
     * @param numeroRecepisse  Numéro du récépissé (format ANTIC-REC-YYYY-XXXXX)
     * @param pdfBytes         Contenu binaire du PDF récépissé
     */
    @Async
    public void sendApprovalWithRecepisseEmail(String toEmail, String userName,
                                               String numeroRecepisse, byte[] pdfBytes) {
        try {
            if (debugMode) {
                log.info("\n=== MODE DEBUG - EMAIL APPROBATION AVEC RECEPISSE ===\n" +
                         "A: {}\nSujet: ANTIC PKI - Récépissé d'approbation n° {}\n" +
                         "Pièce jointe: {} octets PDF\n" +
                         "=====================================================",
                         toEmail, numeroRecepisse, pdfBytes != null ? pdfBytes.length : 0);
                return;
            }

            MimeMessage mime = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
            helper.setFrom(fromEmail);
            helper.setTo(toEmail);
            helper.setSubject("ANTIC PKI - Récépissé d'approbation de votre demande de certificat n° " + numeroRecepisse);

            String corps = String.format(
                "Bonjour %s,\n\n" +
                "Nous avons le plaisir de vous informer que votre demande de certificat numérique\n" +
                "a été approuvée par l'Agence Nationale des Technologies de l'Information et de\n" +
                "la Communication (ANTIC).\n\n" +
                "──────────────────────────────────────────\n" +
                "RÉCÉPISSÉ N° : %s\n" +
                "──────────────────────────────────────────\n\n" +
                "Le récépissé officiel (REQUEST RECEIPT FOR ISSUING A CERTIFICATE) est joint\n" +
                "à cet e-mail en pièce jointe PDF.\n\n" +
                "PROCHAINES ÉTAPES :\n" +
                "1. Téléchargez et conservez votre récépissé PDF.\n" +
                "2. Connectez-vous à votre espace client PKI pour suivre l'avancement.\n" +
                "3. Votre certificat numérique sera émis et disponible au téléchargement\n" +
                "   dans les prochains jours ouvrables.\n\n" +
                "Pour toute question, contactez notre support : support@antic.cm\n\n" +
                "Cordialement,\n" +
                "L'Autorité de Certification — ANTIC Cameroun",
                userName, numeroRecepisse
            );

            helper.setText(corps, false);

            if (pdfBytes != null && pdfBytes.length > 0) {
                helper.addAttachment(
                    "Recepisse-" + numeroRecepisse + ".pdf",
                    new org.springframework.core.io.ByteArrayResource(pdfBytes),
                    "application/pdf"
                );
            }

            mailSender.send(mime);
            log.info("[RECEPISSE] E-mail d'approbation envoyé à {} (récépissé n° {})", toEmail, numeroRecepisse);

        } catch (Exception e) {
            log.error("[RECEPISSE] Erreur envoi e-mail approbation à {}: {}", toEmail, e.getMessage(), e);
            // Ne pas propager l'exception : l'approbation admin ne doit pas échouer à cause du mail
        }
    }

}
