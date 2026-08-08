package cm.gov.pki.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Entité représentant un Produit ou Service du catalogue PKI (ANTIC).
 * Géré exclusivement par le SuperAdmin via CRUD /api/v1/produits.
 */
@Entity
@Table(name = "produits_services", indexes = {
    @Index(name = "idx_produits_services_actif", columnList = "actif"),
    @Index(name = "idx_produits_services_type",  columnList = "type_produit")
})
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class ProduitService {

    public enum TypeProduit {
        CERTIFICAT_PERSONNE_PHYSIQUE,
        CERTIFICAT_PERSONNE_MORALE,
        CERTIFICAT_ADMINISTRATION,
        CERTIFICAT_SERVEUR_TLS,
        CERTIFICAT_CODE_SIGNING,
        CERTIFICAT_EMAIL,
        HORODATAGE,
        SIGNATURE_ELECTRONIQUE,
        AUTRE
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 200)
    private String nom;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "type_produit", nullable = false, length = 50)
    private TypeProduit typeProduit;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal prix;

    @Column(name = "prix_tls_multi_domaines", precision = 12, scale = 2)
    private BigDecimal prixTlsMultiDomaines;

    @Column(name = "prix_tls_wildcard", precision = 12, scale = 2)
    private BigDecimal prixTlsWildcard;

    @Column(nullable = false, length = 3)
    private String devise = "XAF";

    @Column(name = "duree_validite_mois", nullable = false)
    private int dureeValiditeMois = 12;

    @Column(nullable = false)
    private boolean actif = true;

    @Column(columnDefinition = "TEXT")
    private String conditions;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    // --- Constructeurs ---
    public ProduitService() {}

    // --- Getters & Setters ---
    public UUID getId() { return id; }
    public void setId(UUID id) { this.id = id; }

    public String getNom() { return nom; }
    public void setNom(String nom) { this.nom = nom; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public TypeProduit getTypeProduit() { return typeProduit; }
    public void setTypeProduit(TypeProduit typeProduit) { this.typeProduit = typeProduit; }

    public BigDecimal getPrix() { return prix; }
    public void setPrix(BigDecimal prix) { this.prix = prix; }

    public BigDecimal getPrixTlsMultiDomaines() { return prixTlsMultiDomaines; }
    public void setPrixTlsMultiDomaines(BigDecimal prixTlsMultiDomaines) { this.prixTlsMultiDomaines = prixTlsMultiDomaines; }

    public BigDecimal getPrixTlsWildcard() { return prixTlsWildcard; }
    public void setPrixTlsWildcard(BigDecimal prixTlsWildcard) { this.prixTlsWildcard = prixTlsWildcard; }

    public String getDevise() { return devise; }
    public void setDevise(String devise) { this.devise = devise; }

    public int getDureeValiditeMois() { return dureeValiditeMois; }
    public void setDureeValiditeMois(int dureeValiditeMois) { this.dureeValiditeMois = dureeValiditeMois; }

    public boolean isActif() { return actif; }
    public void setActif(boolean actif) { this.actif = actif; }

    public String getConditions() { return conditions; }
    public void setConditions(String conditions) { this.conditions = conditions; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
