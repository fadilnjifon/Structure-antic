package cm.gov.pki.service;

import cm.gov.pki.util.JwtAuthenticationFilter;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private final AuthService authService;

    @Value("${pki.frontend.url:http://localhost:5173}")
    private String frontendUrl;

    public SecurityConfig(AuthService authService) {
        this.authService = authService;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable())
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        // Non authentifié → 401 (pas 403) pour que le frontend redirige vers /login
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType("application/json;charset=UTF-8");
                            response.getWriter().write("{\"error\":\"Non authentifié. Veuillez vous connecter.\"}");
                        })
                        // Authentifié mais rôle insuffisant → 403 explicite
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setContentType("application/json;charset=UTF-8");
                            response.getWriter().write("{\"error\":\"Accès refusé pour cette opération.\"}");
                        })
                )
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/auth/**",
                                "/public/**",
                                "/api/public/**",
                                "/actuator/health",
                                "/actuator/health/**",
                                "/actuator/info",
                                "/swagger-ui.html",
                                "/swagger-ui/**",
                                "/api-docs/**"
                        ).permitAll()
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        // Webhook / IPN CAMPOST — appelé par le serveur CAMPOST sans JWT
                        .requestMatchers(HttpMethod.POST, "/api/v1/payments/campost/callback", "/v1/payments/campost/callback").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/payments/webhook", "/v1/payments/webhook").permitAll()
                        // Compatibilité ancienne route
                        .requestMatchers(HttpMethod.POST, "/payment/webhook").permitAll()
                        // Catalogue produits — lecture authentifiée (utilisé dans le formulaire de demande)
                        .requestMatchers(HttpMethod.GET, "/api/v1/produits", "/v1/produits").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/v1/produits/**", "/v1/produits/**").authenticated()
                        // Mutations catalogue — réservées SUPER_ADMIN
                        .requestMatchers(HttpMethod.POST,   "/api/v1/produits", "/v1/produits").hasRole("SUPER_ADMIN")
                        .requestMatchers(HttpMethod.PUT,    "/api/v1/produits/**", "/v1/produits/**").hasRole("SUPER_ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/v1/produits/**", "/v1/produits/**").hasRole("SUPER_ADMIN")
                        .requestMatchers(HttpMethod.PATCH,  "/api/v1/produits/**", "/v1/produits/**").hasRole("SUPER_ADMIN")
                        .requestMatchers("/superadmin/**").hasRole("SUPER_ADMIN")
                        .requestMatchers("/admin/**").hasAnyRole("ADMIN","SUPER_ADMIN","FINANCIAL_OPERATOR","AE_CENTRALE","ADMIN_AEL","AEL")
                        .requestMatchers("/api/admin/**").hasAnyRole("ADMIN","SUPER_ADMIN","FINANCIAL_OPERATOR","AE_CENTRALE","ADMIN_AEL","AEL")
                        // /api/v1/payments/** : initiation et reçu réservés aux utilisateurs authentifiés (sauf callbacks ci-dessus)
                        .requestMatchers("/api/v1/payments/**", "/v1/payments/**").authenticated()
                        .requestMatchers("/payment/**").authenticated()
                        .anyRequest().authenticated()
                )
                .addFilterBefore(new JwtAuthenticationFilter(authService), UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        // allowedOriginPatterns supporte les wildcards et permet allowCredentials=true
        config.setAllowedOriginPatterns(List.of(
                frontendUrl,              // URL configurée (env var FRONTEND_URL)
                "http://localhost:*",     // développement local
                "https://*.onrender.com"  // tous les services Render
        ));
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization", "Content-Disposition"));
        config.setAllowCredentials(true);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
