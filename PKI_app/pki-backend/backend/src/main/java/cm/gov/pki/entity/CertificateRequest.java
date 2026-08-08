package cm.gov.pki.entity;

import jakarta.persistence.*;
import cm.gov.pki.entity.ProduitService;
// Lombok supprimé : constructeurs, getters, setters générés manuellement
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.LocalDateTime;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@Entity
@Table(name = "certificate_requests", indexes = {
    @Index(name = "idx_certificate_requests_user_id", columnList = "user_id"),
    @Index(name = "idx_certificate_requests_status", columnList = "status"),
    @Index(name = "idx_certificate_requests_submitted_at", columnList = "submitted_at")
})
@EntityListeners(AuditingEntityListener.class)
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class CertificateRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @Column(name = "common_name", nullable = false)
    private String commonName;

    @Column(name = "organization")
    private String organization;

    @Column(name = "organizational_unit")
    private String organizationalUnit;

    @Column(name = "locality")
    private String locality;

    @Column(name = "state")
    private String state;

    @Column(name = "country", length = 2)
    private String country;

    @Column(name = "email", nullable = false)
    private String email;

    @Column(name = "first_name")
    private String firstName;

    @Column(name = "last_name")
    private String lastName;

    @Column(name = "birth_date")
    private java.time.LocalDate birthDate;

    @Column(name = "birth_place")
    private String birthPlace;

    @Column(name = "nationality", length = 2)
    private String nationality;

    @Column(name = "identity_document_type", length = 50)
    private String identityDocumentType;

    @Column(name = "identity_document_number")
    private String identityDocumentNumber;

    @Column(name = "identity_document_expiry")
    private java.time.LocalDate identityDocumentExpiry;

    @Column(name = "status", length = 50)
    private String status = "PENDING";

    // ── Statut de l'usager ───────────────────────────────────────────────────
    @Column(name = "usager_statut", length = 30)
    private String usagerStatut; // INDIVIDU | ENTREPRISE | ADMINISTRATION

    // ── Produit/Service commandé ─────────────────────────────────────────────
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "produit_service_id")
    private ProduitService produitService;

    // ── Coordonnées complètes ────────────────────────────────────────────────
    @Column(name = "phone_mobile", length = 30)
    private String phoneMobile;

    @Column(name = "phone_fixe", length = 30)
    private String phoneFixe;

    @Column(name = "fax", length = 30)
    private String fax;

    @Column(name = "adresse", columnDefinition = "TEXT")
    private String adresse;

    // ── Pièce d'identité — date de délivrance ──────────────────────────────
    @Column(name = "identity_document_issue_date")
    private java.time.LocalDate identityDocumentIssueDate;

    // ── Identifiants légaux organisation ────────────────────────────────────
    @Column(name = "code_budgetaire", length = 100)
    private String codeBudgetaire;

    @Column(name = "niu", length = 100)
    private String niu;

    @Column(name = "num_rccm", length = 100)
    private String numRccm;

    @Column(name = "representant_legal", length = 200)
    private String representantLegal;

    @Column(name = "departement_service", length = 200)
    private String departementService;

    // ── SSL/TLS Serveur ───────────────────────────────────────────────────────
    @Column(name = "fqdn", length = 500)
    private String fqdn;

    @Column(name = "tls_type", length = 30)
    private String tlsType; // STANDARD | MULTI_DOMAINES | WILDCARD

    @Column(name = "validation_method", length = 20)
    private String validationMethod; // EMAIL | DNS | FILE

    @Column(name = "contact_webmaster_nom", length = 200)
    private String contactWebmasterNom;

    @Column(name = "contact_webmaster_email", length = 200)
    private String contactWebmasterEmail;

    // ── Mandataire (optionnel) ────────────────────────────────────────────────
    @Column(name = "mandataire_nom", length = 200)
    private String mandataireNom;

    @Column(name = "mandataire_prenom", length = 200)
    private String mandatairePrenom;

    @Column(name = "mandataire_piece_type", length = 50)
    private String mandatairePieceType;

    @Column(name = "mandataire_piece_numero", length = 100)
    private String mandatairePieceNumero;

    @Column(name = "mandataire_telephone", length = 30)
    private String mandataireTelephone;

    @Column(name = "mandataire_lien", length = 100)
    private String mandataireLien;

    // ── Paiement avant soumission (PRE_PAYMENT) ──────────────────────────────
    @Column(name = "payment_reference_pre", length = 200)
    private String paymentReferencePre;

    @Column(name = "pre_payment_amount", precision = 12, scale = 2)
    private java.math.BigDecimal prePaymentAmount;

    @Column(name = "csr_content", columnDefinition = "TEXT")
    private String csrContent;

    @Column(name = "server_private_key_pem", columnDefinition = "TEXT")
    private String serverPrivateKeyPem;

    @Column(name = "submitted_at")
    private LocalDateTime submittedAt;

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by")
    private User reviewedBy;

    @Column(name = "validation_token")
    private String validationToken;

    @Column(name = "token_expires_at")
    private LocalDateTime tokenExpiresAt;

    @Column(name = "token_used_at")
    private LocalDateTime tokenUsedAt;

    @Column(name = "rejection_reason", columnDefinition = "TEXT")
    private String rejectionReason;

    @Column(name = "notes", columnDefinition = "TEXT")
    private String notes;

    // Liste des fichiers joints (JSON ou CSV) enregistrés côté serveur
    @Column(name = "documents", columnDefinition = "TEXT")
    private String documents;
    @Column(name = "created_at", updatable = false)
    @CreatedDate
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;
    // --- Constructeurs ---
    public CertificateRequest() {
        // Constructeur sans argument
    }

    public CertificateRequest(UUID id, User user, String commonName, String organization, String organizationalUnit,
                              String locality, String state, String country, String email, String status, String csrContent,
                              LocalDateTime submittedAt, LocalDateTime reviewedAt, User reviewedBy, String validationToken,
                              LocalDateTime tokenExpiresAt, LocalDateTime tokenUsedAt, String rejectionReason, String notes,
                              LocalDateTime createdAt, LocalDateTime updatedAt) {
        this.id = id;
        this.user = user;
        this.commonName = commonName;
        this.organization = organization;
        this.organizationalUnit = organizationalUnit;
        this.locality = locality;
        this.state = state;
        this.country = country;
        this.email = email;
        this.status = status;
        this.csrContent = csrContent;
        this.submittedAt = submittedAt;
        this.reviewedAt = reviewedAt;
        this.reviewedBy = reviewedBy;
        this.validationToken = validationToken;
        this.tokenExpiresAt = tokenExpiresAt;
        this.tokenUsedAt = tokenUsedAt;
        this.rejectionReason = rejectionReason;
        this.notes = notes;
        this.createdAt = createdAt;
        this.updatedAt = updatedAt;
    }

    // --- Getters et Setters ---
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public User getUser() { return user; }
    public void setUser(User user) { this.user = user; }

    public String getCommonName() { return commonName; }
    public void setCommonName(String commonName) { this.commonName = commonName; }

    public String getOrganization() { return organization; }
    public void setOrganization(String organization) { this.organization = organization; }

    public String getOrganizationalUnit() { return organizationalUnit; }
    public void setOrganizationalUnit(String organizationalUnit) { this.organizationalUnit = organizationalUnit; }

    public String getLocality() { return locality; }
    public void setLocality(String locality) { this.locality = locality; }

    public String getState() { return state; }
    public void setState(String state) { this.state = state; }

    public String getCountry() { return country; }
    public void setCountry(String country) { this.country = country; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }

    public String getLastName() { return lastName; }
    public void setLastName(String lastName) { this.lastName = lastName; }

    public java.time.LocalDate getBirthDate() { return birthDate; }
    public void setBirthDate(java.time.LocalDate birthDate) { this.birthDate = birthDate; }

    public String getBirthPlace() { return birthPlace; }
    public void setBirthPlace(String birthPlace) { this.birthPlace = birthPlace; }

    public String getNationality() { return nationality; }
    public void setNationality(String nationality) { this.nationality = nationality; }

    public String getIdentityDocumentType() { return identityDocumentType; }
    public void setIdentityDocumentType(String identityDocumentType) { this.identityDocumentType = identityDocumentType; }

    public String getIdentityDocumentNumber() { return identityDocumentNumber; }
    public void setIdentityDocumentNumber(String identityDocumentNumber) { this.identityDocumentNumber = identityDocumentNumber; }

    public java.time.LocalDate getIdentityDocumentExpiry() { return identityDocumentExpiry; }
    public void setIdentityDocumentExpiry(java.time.LocalDate identityDocumentExpiry) { this.identityDocumentExpiry = identityDocumentExpiry; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCsrContent() { return csrContent; }
    public void setCsrContent(String csrContent) { this.csrContent = csrContent; }

    public String getServerPrivateKeyPem() { return serverPrivateKeyPem; }
    public void setServerPrivateKeyPem(String serverPrivateKeyPem) { this.serverPrivateKeyPem = serverPrivateKeyPem; }

    public LocalDateTime getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(LocalDateTime submittedAt) { this.submittedAt = submittedAt; }

    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime reviewedAt) { this.reviewedAt = reviewedAt; }

    public User getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(User reviewedBy) { this.reviewedBy = reviewedBy; }

    public String getValidationToken() { return validationToken; }
    public void setValidationToken(String validationToken) { this.validationToken = validationToken; }

    public LocalDateTime getTokenExpiresAt() { return tokenExpiresAt; }
    public void setTokenExpiresAt(LocalDateTime tokenExpiresAt) { this.tokenExpiresAt = tokenExpiresAt; }

    public LocalDateTime getTokenUsedAt() { return tokenUsedAt; }
    public void setTokenUsedAt(LocalDateTime tokenUsedAt) { this.tokenUsedAt = tokenUsedAt; }

    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getDocuments() { return documents; }
    public void setDocuments(String documents) { this.documents = documents; }

    public String getUsagerStatut() { return usagerStatut; }
    public void setUsagerStatut(String usagerStatut) { this.usagerStatut = usagerStatut; }

    public ProduitService getProduitService() { return produitService; }
    public void setProduitService(ProduitService produitService) { this.produitService = produitService; }

    public String getPhoneMobile() { return phoneMobile; }
    public void setPhoneMobile(String phoneMobile) { this.phoneMobile = phoneMobile; }

    public String getPhoneFixe() { return phoneFixe; }
    public void setPhoneFixe(String phoneFixe) { this.phoneFixe = phoneFixe; }

    public String getFax() { return fax; }
    public void setFax(String fax) { this.fax = fax; }

    public String getAdresse() { return adresse; }
    public void setAdresse(String adresse) { this.adresse = adresse; }

    public java.time.LocalDate getIdentityDocumentIssueDate() { return identityDocumentIssueDate; }
    public void setIdentityDocumentIssueDate(java.time.LocalDate identityDocumentIssueDate) { this.identityDocumentIssueDate = identityDocumentIssueDate; }

    public String getCodeBudgetaire() { return codeBudgetaire; }
    public void setCodeBudgetaire(String codeBudgetaire) { this.codeBudgetaire = codeBudgetaire; }

    public String getNiu() { return niu; }
    public void setNiu(String niu) { this.niu = niu; }

    public String getNumRccm() { return numRccm; }
    public void setNumRccm(String numRccm) { this.numRccm = numRccm; }

    public String getRepresentantLegal() { return representantLegal; }
    public void setRepresentantLegal(String representantLegal) { this.representantLegal = representantLegal; }

    public String getDepartementService() { return departementService; }
    public void setDepartementService(String departementService) { this.departementService = departementService; }

    public String getFqdn() { return fqdn; }
    public void setFqdn(String fqdn) { this.fqdn = fqdn; }

    public String getTlsType() { return tlsType; }
    public void setTlsType(String tlsType) { this.tlsType = tlsType; }

    public String getValidationMethod() { return validationMethod; }
    public void setValidationMethod(String validationMethod) { this.validationMethod = validationMethod; }

    public String getContactWebmasterNom() { return contactWebmasterNom; }
    public void setContactWebmasterNom(String contactWebmasterNom) { this.contactWebmasterNom = contactWebmasterNom; }

    public String getContactWebmasterEmail() { return contactWebmasterEmail; }
    public void setContactWebmasterEmail(String contactWebmasterEmail) { this.contactWebmasterEmail = contactWebmasterEmail; }

    public String getMandataireNom() { return mandataireNom; }
    public void setMandataireNom(String mandataireNom) { this.mandataireNom = mandataireNom; }

    public String getMandatairePrenom() { return mandatairePrenom; }
    public void setMandatairePrenom(String mandatairePrenom) { this.mandatairePrenom = mandatairePrenom; }

    public String getMandatairePieceType() { return mandatairePieceType; }
    public void setMandatairePieceType(String mandatairePieceType) { this.mandatairePieceType = mandatairePieceType; }

    public String getMandatairePieceNumero() { return mandatairePieceNumero; }
    public void setMandatairePieceNumero(String mandatairePieceNumero) { this.mandatairePieceNumero = mandatairePieceNumero; }

    public String getMandataireTelephone() { return mandataireTelephone; }
    public void setMandataireTelephone(String mandataireTelephone) { this.mandataireTelephone = mandataireTelephone; }

    public String getMandataireLien() { return mandataireLien; }
    public void setMandataireLien(String mandataireLien) { this.mandataireLien = mandataireLien; }

    public String getPaymentReferencePre() { return paymentReferencePre; }
    public void setPaymentReferencePre(String paymentReferencePre) { this.paymentReferencePre = paymentReferencePre; }

    public java.math.BigDecimal getPrePaymentAmount() { return prePaymentAmount; }
    public void setPrePaymentAmount(java.math.BigDecimal prePaymentAmount) { this.prePaymentAmount = prePaymentAmount; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
