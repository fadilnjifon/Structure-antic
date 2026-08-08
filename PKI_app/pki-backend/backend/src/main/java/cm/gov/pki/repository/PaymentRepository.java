package cm.gov.pki.repository;

import cm.gov.pki.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, UUID> {

    Optional<Payment> findByCampostReference(String campostReference);

    List<Payment> findByCertificateRequestId(UUID certificateRequestId);

    List<Payment> findByCertificateRequestIdAndStatus(UUID certificateRequestId, String status);

    List<Payment> findByCertificateRequestIdAndPaymentType(UUID certificateRequestId, String paymentType);

    List<Payment> findByStatusOrderByCreatedAtDesc(String status);

    /**
     * Récupère tous les paiements avec JOIN FETCH pour éviter LazyInitializationException
     * lors de la sérialisation JSON dans les endpoints finance.
     */
    @Query("SELECT p FROM Payment p " +
           "LEFT JOIN FETCH p.certificateRequest cr " +
           "LEFT JOIN FETCH cr.user " +
           "LEFT JOIN FETCH cr.produitService " +
           "ORDER BY p.createdAt DESC")
    List<Payment> findAllWithDetailsOrderByCreatedAtDesc();
}
