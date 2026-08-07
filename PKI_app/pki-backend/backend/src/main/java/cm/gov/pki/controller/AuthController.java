package cm.gov.pki.controller;

import cm.gov.pki.dto.AuthDTO;
import cm.gov.pki.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@RestController
@RequestMapping("/auth")
public class AuthController {

	private final AuthService authService;

	public AuthController(AuthService authService) {
		this.authService = authService;
	}

	@PostMapping("/register")
	public ResponseEntity<?> register(@Valid @RequestBody AuthDTO.RegisterRequest request) {
		try {
			return ResponseEntity.ok(authService.register(request));
		} catch (RuntimeException e) {
			return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
		}
	}

	@PostMapping({"/verify-otp", "/verify-registration", "/confirm-otp"})
	public ResponseEntity<?> verifyOtp(@RequestBody AuthDTO.OtpVerifyRequest request) {
		try {
			AuthDTO.JwtResponse jwt = authService.verifyOtp(request.getEmail(), request.getCode());
			return ResponseEntity.ok(Map.of(
					"message", "Inscription réussie",
					"token", jwt.getAccessToken(),
					"user", jwt.getUser()
			));
		} catch (Exception e) {
			log.error("❌ ERREUR VERIFICATION OTP INSCRIPTION : ", e);
			return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
		}
	}

	@PostMapping({"/resend-otp", "/resend-registration-otp"})
	public ResponseEntity<?> resendOtp(
			@RequestParam(required = false) String email, 
			@RequestBody(required = false) Map<String, String> body) {
		try {
			String targetEmail = (email != null && !email.isBlank()) ? email : (body != null ? body.getOrDefault("email", "") : "");
			if (targetEmail.isBlank()) {
				throw new RuntimeException("Email requis");
			}
			log.info("📧 Renvoi du code OTP demandé pour : {}", targetEmail);
			authService.resendOtp(targetEmail);
			return ResponseEntity.ok(Map.of("message", "Code renvoyé"));
		} catch (Exception e) {
			log.error("❌ ERREUR RENVOI OTP : ", e);
			return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
		}
	}

	@PostMapping("/login")
	public ResponseEntity<?> login(@Valid @RequestBody AuthDTO.LoginRequest request) {
		try {
			return ResponseEntity.ok(authService.login(request));
		} catch (RuntimeException e) {
			return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
		}
	}

	@PostMapping("/verify-2fa")
	public ResponseEntity<?> verify2Fa(@RequestBody AuthDTO.TwoFaVerifyRequest request) {
		try {
			return ResponseEntity.ok(authService.verify2Fa(request.getPendingToken(), request.getCode()));
		} catch (RuntimeException e) {
			return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
		}
	}

	@PostMapping("/refresh")
	public ResponseEntity<?> refresh(@RequestBody Map<String, String> body) {
		String refreshToken = body.get("refreshToken");
		if (refreshToken == null || refreshToken.isBlank()) {
			return ResponseEntity.badRequest().body(Map.of("error", "refreshToken requis"));
		}
		try {
			return ResponseEntity.ok(authService.refreshAccessToken(refreshToken));
		} catch (RuntimeException e) {
			return ResponseEntity.status(401).body(Map.of("error", e.getMessage()));
		}
	}

	@PostMapping("/forgot-password")
	public ResponseEntity<?> forgotPassword(@RequestBody Map<String, String> request) {
		String email = request.get("email");
		if (email == null || email.isBlank()) {
			return ResponseEntity.status(400).body(Map.of("error", "Email requis"));
		}
		try {
			authService.requestPasswordReset(email);
		} catch (RuntimeException ignored) {}
		return ResponseEntity.ok(Map.of("message", "Email de réinitialisation envoyé"));
	}

	@PostMapping("/reset-password")
	public ResponseEntity<?> resetPassword(@RequestBody Map<String, String> request) {
		String token = request.get("token");
		String newPassword = request.get("password");
		if (token == null || token.isBlank())       return ResponseEntity.badRequest().body(Map.of("error", "Token requis"));
		if (newPassword == null || newPassword.length() < 8)
			return ResponseEntity.badRequest().body(Map.of("error", "Mot de passe trop court (8 car. min)"));
		try {
			authService.resetPassword(token, newPassword);
			return ResponseEntity.ok(Map.of("message", "Mot de passe réinitialisé avec succès"));
		} catch (RuntimeException e) {
			return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
		}
	}
}
