package cm.gov.pki.service;

import cm.gov.pki.entity.CAConfiguration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class EnvironmentKeystorePasswordService implements KeystorePasswordService {

    private static final Logger log = LoggerFactory.getLogger(EnvironmentKeystorePasswordService.class);

    @Value("${pki.ca.keystore.password:${PKI_CA_KEYSTORE_PASSWORD:ChangeItInProduction2026!}}")
    private String keystorePassword;

    @Value("${pki.ca.default-keystore-password:ChangeItInProduction2026!}")
    private String defaultPassword;

    @Value("${pki.ca.keystore-password-env:PKI_CA_KEYSTORE_PASSWORD}")
    private String keystorePasswordEnvVar;

    @Override
    public char[] getPassword(CAConfiguration ca) {
        // 1. Essayer la propriété Spring configurée via @Value (qui contient le fallback d'environnement)
        if (keystorePassword != null && !keystorePassword.isBlank()) {
            return keystorePassword.toCharArray();
        }

        // 2. Tenter de lire directement la variable d'environnement si spécifiée
        try {
            if (keystorePasswordEnvVar != null && !keystorePasswordEnvVar.isBlank()) {
                String env = System.getenv(keystorePasswordEnvVar);
                if (env != null && !env.isBlank()) return env.toCharArray();
            }
        } catch (Exception ignored) {}

        // 3. Fallback sur le mot de passe par défaut
        if (defaultPassword != null && !defaultPassword.isBlank()) {
            return defaultPassword.toCharArray();
        }

        // 4. Mot de passe de secours ultime
        log.warn("Aucun mot de passe de keystore configuré, utilisation du mot de passe de secours par défaut.");
        return "ChangeItInProduction2026!".toCharArray();
    }
}
