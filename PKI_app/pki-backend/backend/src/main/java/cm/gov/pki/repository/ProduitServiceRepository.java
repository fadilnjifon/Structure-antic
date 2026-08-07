package cm.gov.pki.repository;

import cm.gov.pki.entity.ProduitService;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface ProduitServiceRepository extends JpaRepository<ProduitService, UUID> {

    /** Tous les produits actifs (pour le formulaire de demande usager). */
    List<ProduitService> findByActifTrueOrderByNomAsc();

    /** Tous les produits, actifs et inactifs (admin). */
    List<ProduitService> findAllByOrderByActifDescNomAsc();
}
