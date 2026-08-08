package cm.gov.pki.controller;

import cm.gov.pki.entity.ProduitService;
import cm.gov.pki.repository.ProduitServiceRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * CRUD Catalogue Produits/Services PKI.
 *
 * Routes publiques (GET) :
 *   GET  /api/v1/produits          — liste les produits actifs (usager)
 *   GET  /api/v1/produits/all      — liste tous les produits (admin)
 *   GET  /api/v1/produits/{id}     — détail d'un produit
 *
 * Routes protégées (SUPER_ADMIN) :
 *   POST   /api/v1/produits
 *   PUT    /api/v1/produits/{id}
 *   DELETE /api/v1/produits/{id}
 *   PATCH  /api/v1/produits/{id}/toggle  — active/désactive
 */
@RestController
@RequestMapping({"/v1/produits", "/api/v1/produits"})
public class ProduitServiceController {

    private static final Logger log = LoggerFactory.getLogger(ProduitServiceController.class);
    private final ProduitServiceRepository repo;

    public ProduitServiceController(ProduitServiceRepository repo) {
        this.repo = repo;
    }

    // ── READ ────────────────────────────────────────────────────────────────

    /** Liste les produits actifs — accessible à tous les utilisateurs connectés. */
    @GetMapping
    public ResponseEntity<List<ProduitService>> listerActifs() {
        return ResponseEntity.ok(repo.findByActifTrueOrderByNomAsc());
    }

    /** Liste tous les produits (actifs + inactifs) — admin uniquement. */
    @GetMapping("/all")
    public ResponseEntity<List<ProduitService>> listerTous() {
        return ResponseEntity.ok(repo.findAllByOrderByActifDescNomAsc());
    }

    /** Détail d'un produit. */
    @GetMapping("/{id}")
    public ResponseEntity<ProduitService> detail(@PathVariable UUID id) {
        return repo.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // ── CREATE ──────────────────────────────────────────────────────────────

    @PostMapping
    public ResponseEntity<?> creer(@RequestBody Map<String, Object> body) {
        try {
            ProduitService p = fromBody(new ProduitService(), body);
            p.setCreatedAt(LocalDateTime.now());
            p.setUpdatedAt(LocalDateTime.now());
            ProduitService saved = repo.save(p);
            log.info("Produit créé : {} ({})", saved.getNom(), saved.getId());
            return ResponseEntity.ok(saved);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    // ── UPDATE ──────────────────────────────────────────────────────────────

    @PutMapping("/{id}")
    public ResponseEntity<?> modifier(@PathVariable UUID id,
                                      @RequestBody Map<String, Object> body) {
        return repo.findById(id)
                .map(p -> {
                    try {
                        fromBody(p, body);
                        p.setUpdatedAt(LocalDateTime.now());
                        ProduitService saved = repo.save(p);
                        log.info("Produit mis à jour : {} ({})", saved.getNom(), saved.getId());
                        return ResponseEntity.ok(saved);
                    } catch (IllegalArgumentException e) {
                        return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
                    }
                })
                .orElse(ResponseEntity.notFound().build());
    }

    /** Toggle activation/désactivation sans supprimer. */
    @PatchMapping("/{id}/toggle")
    public ResponseEntity<?> toggleActif(@PathVariable UUID id) {
        return repo.findById(id)
                .map(p -> {
                    p.setActif(!p.isActif());
                    p.setUpdatedAt(LocalDateTime.now());
                    ProduitService saved = repo.save(p);
                    String etat = saved.isActif() ? "activé" : "désactivé";
                    log.info("Produit {} : {}", etat, saved.getNom());
                    return ResponseEntity.ok(Map.of(
                            "id",    saved.getId(),
                            "actif", saved.isActif(),
                            "nom",   saved.getNom()
                    ));
                })
                .orElse(ResponseEntity.notFound().build());
    }

    // ── DELETE ──────────────────────────────────────────────────────────────

    @DeleteMapping("/{id}")
    public ResponseEntity<?> supprimer(@PathVariable UUID id) {
        if (!repo.existsById(id)) return ResponseEntity.notFound().build();
        repo.deleteById(id);
        log.info("Produit supprimé : {}", id);
        return ResponseEntity.ok(Map.of("message", "Produit supprimé avec succès."));
    }

    // ── Helper ──────────────────────────────────────────────────────────────

    private ProduitService fromBody(ProduitService p, Map<String, Object> body) {
        String nom = getString(body, "nom");
        if (nom == null || nom.isBlank())
            throw new IllegalArgumentException("Le nom du produit est obligatoire.");

        String typeProduitStr = getString(body, "typeProduit");
        if (typeProduitStr == null || typeProduitStr.isBlank())
            throw new IllegalArgumentException("Le type de produit est obligatoire.");

        ProduitService.TypeProduit type;
        try {
            type = ProduitService.TypeProduit.valueOf(typeProduitStr.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Type de produit invalide : " + typeProduitStr);
        }

        Object prixRaw = body.get("prix");
        if (prixRaw == null)
            throw new IllegalArgumentException("Le prix est obligatoire.");
        BigDecimal prix;
        try {
            prix = new BigDecimal(prixRaw.toString());
            if (prix.compareTo(BigDecimal.valueOf(5)) < 0)
                throw new IllegalArgumentException("Le prix minimum est 5 XAF (exigence CAMPOST).");
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Le prix doit être un montant numérique valide.");
        }

        int duree = 12;
        if (body.containsKey("dureeValiditeMois")) {
            try { duree = Integer.parseInt(body.get("dureeValiditeMois").toString()); }
            catch (Exception ignored) {}
        }

        p.setNom(nom);
        p.setDescription(getString(body, "description"));
        p.setTypeProduit(type);
        p.setPrix(prix);
        p.setDevise(body.getOrDefault("devise", "XAF").toString());
        p.setDureeValiditeMois(duree);
        p.setConditions(getString(body, "conditions"));

        if (body.get("prixTlsMultiDomaines") != null && !body.get("prixTlsMultiDomaines").toString().isBlank()) {
            try { p.setPrixTlsMultiDomaines(new BigDecimal(body.get("prixTlsMultiDomaines").toString())); }
            catch (Exception ignored) {}
        } else { p.setPrixTlsMultiDomaines(null); }

        if (body.get("prixTlsWildcard") != null && !body.get("prixTlsWildcard").toString().isBlank()) {
            try { p.setPrixTlsWildcard(new BigDecimal(body.get("prixTlsWildcard").toString())); }
            catch (Exception ignored) {}
        } else { p.setPrixTlsWildcard(null); }

        Object actifRaw = body.get("actif");
        if (actifRaw != null) {
            p.setActif(Boolean.parseBoolean(actifRaw.toString()));
        }
        return p;
    }

    private String getString(Map<String, Object> body, String key) {
        Object v = body.get(key);
        return v != null ? v.toString().trim() : null;
    }
}
