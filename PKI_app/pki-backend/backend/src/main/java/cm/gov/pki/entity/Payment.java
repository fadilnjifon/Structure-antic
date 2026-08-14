package cm.gov.pki.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@Entity
@Table(name = "payments", indexes = {
    @Index(name = "idx_payments_request_id", columnList = "certificate_request_id"),
    @Index(name = "idx_payments_status", columnList = "status"),
    @Index(name = "idx_payments_reference", columnList = "campost_reference")
})
@EntityListeners(AuditingEntityListener.class)
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class Payment {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "certificate_request_id", nullable = false)
    private CertificateRequest certificateRequest;

    @Column(nullable = false)
    private BigDecimal amount;

    @Column(nullable = false, length = 3)
    private String currency = "XAF";
    @Column(name = "payment_url", length = 1000)
    private String paymentUrl;

    @Column(nullable = false, length = 30)
    private String status = "PENDING"; // PENDING, PENDING_USSD_PROMPT, SUCCESS, FAILED, CANCELLED

    /** Numéro de téléphone Mobile Money utilisé pour le paiement direct (format E.164 +237...) */
    @Column(name = "phone_number", length = 25)
    private String phoneNumber;

    /** Opérateur Mobile Money : CAMPOST_MM, OM, MOMO, EU_MOBILE, CARD */
    @Column(name = "provider", length = 30)
    private String provider;

    /** Référence de transaction retournée par l'opérateur (transactionId USSD) */
    @Column(name = "provider_transaction_id", length = 150)
    private String providerTransactionId;

    @Column(name = "campost_reference", unique = true, length = 100)
    private String campostReference;

    @Column(name = "payment_type", length = 20)
    private String paymentType = "INITIAL"; // INITIAL, RENEWAL

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    @CreatedDate
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    @LastModifiedDate
    private LocalDateTime updatedAt;

    @PrePersist
    protected void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
        this.updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    public Payment() {}

    public String getPaymentUrl() {
        return paymentUrl;
    }

    public void setPaymentUrl(String paymentUrl) {
        this.paymentUrl = paymentUrl;
    }

    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public CertificateRequest getCertificateRequest() { return certificateRequest; }
    public void setCertificateRequest(CertificateRequest certificateRequest) { this.certificateRequest = certificateRequest; }

    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCampostReference() { return campostReference; }
    public void setCampostReference(String campostReference) { this.campostReference = campostReference; }

    public String getPaymentType() { return paymentType; }
    public void setPaymentType(String paymentType) { this.paymentType = paymentType; }

    public String getPhoneNumber() { return phoneNumber; }
    public void setPhoneNumber(String phoneNumber) { this.phoneNumber = phoneNumber; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public String getProviderTransactionId() { return providerTransactionId; }
    public void setProviderTransactionId(String providerTransactionId) { this.providerTransactionId = providerTransactionId; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
