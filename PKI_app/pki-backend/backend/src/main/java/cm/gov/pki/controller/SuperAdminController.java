package cm.gov.pki.controller;

import cm.gov.pki.entity.Parametre;
import cm.gov.pki.repository.ParametreRepository;
import cm.gov.pki.service.RecepissService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/superadmin")
public class SuperAdminController {

    private final ParametreRepository parametreRepository;
    private final RecepissService recepissService;

    public SuperAdminController(ParametreRepository parametreRepository,
                                RecepissService recepissService) {
        this.parametreRepository = parametreRepository;
        this.recepissService     = recepissService;
    }

    @GetMapping("/parametres")
    public ResponseEntity<List<Map<String, String>>> listerParametres() {
        List<Map<String, String>> result = parametreRepository.findAll().stream()
                .map(p -> Map.of(
                        "cle",         p.getCle(),
                        "valeur",      p.getValeur(),
                        "description", p.getDescription() != null ? p.getDescription() : ""
                ))
                .toList();
        return ResponseEntity.ok(result);
    }

    @PutMapping("/parametres/{cle}")
    public ResponseEntity<?> updateParametre(@PathVariable String cle,
                                             @RequestBody Map<String, String> body) {
        String valeur = body.getOrDefault("valeur", "").trim();
        if (valeur.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "La valeur ne peut pas être vide."));
        }
        if ("delai_expiration_defaut".equals(cle)) {
            try {
                int v = Integer.parseInt(valeur);
                if (v < 1 || v > 365) throw new NumberFormatException();
            } catch (NumberFormatException e) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le délai doit être un entier entre 1 et 365 jours."));
            }
        }
        if ("system_settings.certificate_fee".equals(cle)) {
            try {
                int v = Integer.parseInt(valeur);
                if (v < 0) throw new NumberFormatException();
            } catch (NumberFormatException e) {
                return ResponseEntity.badRequest().body(Map.of("error", "Le tarif doit être un montant valide supérieur ou égal à 0."));
            }
        }
        Parametre p = parametreRepository.findById(cle)
                .orElse(new Parametre(cle, valeur, null));
        p.setValeur(valeur);
        parametreRepository.save(p);
        return ResponseEntity.ok(Map.of("cle", cle, "valeur", valeur));
    }

    /** PUT /superadmin/parametres/tarifs/{type} — Modifie le tarif d'un type de certificat. */
    @PutMapping("/parametres/tarifs/{typeCertif}")
    public ResponseEntity<?> updateTarif(@PathVariable String typeCertif,
                                         @RequestBody Map<String, String> body) {
        String valeur = body.getOrDefault("valeur", "").trim();
        try {
            java.math.BigDecimal bd = new java.math.BigDecimal(valeur);
            if (bd.compareTo(new java.math.BigDecimal("5")) < 0) {
                return ResponseEntity.badRequest().body(
                    Map.of("error", "Le tarif doit être au minimum 5 XAF (exigence CAMPOST)."));
            }
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Le tarif doit être un montant numérique valide (en XAF)."));
        }
        String cle = "tarif_cert_" + typeCertif.toUpperCase().trim().replace(" ", "_").replace("-", "_");
        Parametre p = parametreRepository.findById(cle)
                .orElse(new Parametre(cle, valeur,
                        "Frais de certificat électronique – " + typeCertif + " (en XAF)"));
        p.setValeur(valeur);
        parametreRepository.save(p);
        return ResponseEntity.ok(Map.of("cle", cle, "valeur", valeur, "typeCertif", typeCertif));
    }

    /** GET /superadmin/parametres/tarifs — Liste la grille tarifaire des certificats. */
    @GetMapping("/parametres/tarifs")
    public ResponseEntity<List<Map<String, String>>> listerTarifs() {
        List<Map<String, String>> tarifs = parametreRepository.findAll().stream()
                .filter(p -> p.getCle().startsWith("tarif_cert_"))
                .map(p -> Map.of(
                        "cle",         p.getCle(),
                        "typeCertif",  p.getCle().replace("tarif_cert_", ""),
                        "valeur",      p.getValeur(),
                        "description", p.getDescription() != null ? p.getDescription() : ""
                ))
                .toList();
        return ResponseEntity.ok(tarifs);
    }

    @GetMapping("/recepisses/stats")
    public ResponseEntity<Map<String, Object>> stats() {
        return ResponseEntity.ok(recepissService.getStats());
    }
}
