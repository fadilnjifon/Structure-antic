import { useRef, useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Eye, EyeOff, Moon, Sun, ShieldCheck } from 'lucide-react';
import { authService, JwtResponse } from '../services/api';
import { useAuthStore } from '../stores/authStore';
import { useThemeStore } from '../stores/themeStore';

/* ── Décoration coins ── */
function GridDecor() {
  return (
    <svg viewBox="0 0 450 450" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full opacity-60">
      {Array.from({ length: 10 }, (_, row) =>
        Array.from({ length: 10 }, (_, col) => (
          <circle
            key={`${row}-${col}`}
            cx={col * 50 + 25}
            cy={row * 45 + 25}
            r="2"
            fill="currentColor"
            className="text-gray-300 dark:text-gray-700"
          />
        ))
      )}
    </svg>
  );
}

function SuccessIllustration() {
  return (
    <svg viewBox="0 0 160 160" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full">
      <circle cx="80" cy="80" r="70" fill="#D1FAE5" className="dark:fill-emerald-950/60" />
      <circle cx="80" cy="80" r="55" fill="#A7F3D0" className="dark:fill-emerald-900/60" />
      <circle cx="80" cy="80" r="38" fill="#10B981" />
      <path d="M58 80l14 14 30-30" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  );
}

function FullPageLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative z-1 flex min-h-screen flex-col items-center justify-center overflow-hidden bg-white p-6 dark:bg-gray-900">
      <div className="pointer-events-none absolute right-0 top-0 -z-10 w-full max-w-[250px] xl:max-w-[450px]">
        <GridDecor />
      </div>
      <div className="pointer-events-none absolute bottom-0 left-0 -z-10 w-full max-w-[250px] rotate-180 xl:max-w-[450px]">
        <GridDecor />
      </div>
      <div className="mx-auto w-full max-w-[274px] text-center sm:max-w-[555px]">
        {children}
      </div>
      <p className="absolute bottom-6 left-1/2 -translate-x-1/2 text-center text-sm text-gray-500 dark:text-gray-400">
        © 2026 - PKI Souverain
      </p>
    </div>
  );
}

export function getRoleHome(role?: string): string {
  switch (role) {
    case 'SUPER_ADMIN':
      return '/admin/dashboard';
    case 'ADMIN':
      return '/admin/requests';
    case 'FINANCIAL_OPERATOR':
      return '/admin/finance';
    case 'USER':
    default:
      return '/requests';
  }
}

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setUser = useAuthStore((s) => s.setUser);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const user = useAuthStore((s) => s.user);
  const { theme, toggleTheme } = useThemeStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [pendingAuth, setPendingAuth] = useState<JwtResponse | null>(null);

  // État 2FA
  const [twoFaPending, setTwoFaPending] = useState<string | null>(null);
  const [twoFaDigits, setTwoFaDigits] = useState(['', '', '', '', '', '']);
  const [twoFaLoading, setTwoFaLoading] = useState(false);
  const r0 = useRef<HTMLInputElement>(null);
  const r1 = useRef<HTMLInputElement>(null);
  const r2 = useRef<HTMLInputElement>(null);
  const r3 = useRef<HTMLInputElement>(null);
  const r4 = useRef<HTMLInputElement>(null);
  const r5 = useRef<HTMLInputElement>(null);
  const twoFaRefs = [r0, r1, r2, r3, r4, r5];

  const verifiedMsg = searchParams.get('verified') === '1';

  useEffect(() => {
    if (isAuthenticated && user && !success) {
      navigate(getRoleHome(user.role), { replace: true });
    }
  }, [isAuthenticated, user]);

  const goToDashboard = (auth: JwtResponse) => {
    setUser(auth.user);
    navigate(getRoleHome(auth.user.role), { replace: true });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await authService.login({ email, password });
      if ((response as any).status === '2FA_REQUIRED') {
        setTwoFaPending((response as any).pendingToken);
        return;
      }
      const jwt = response as JwtResponse;
      setPendingAuth(jwt);
      setSuccess(true);
      setTimeout(() => goToDashboard(jwt), 2000);
    } catch (err: any) {
      setError(err.message || 'Email ou mot de passe invalide.');
    } finally {
      setLoading(false);
    }
  };

  const handleTwoFaDigit = (i: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const next = [...twoFaDigits];
    next[i] = val.slice(-1);
    setTwoFaDigits(next);
    if (val && i < 5) twoFaRefs[i + 1].current?.focus();
  };

  const handleTwoFaKey = (i: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !twoFaDigits[i] && i > 0) twoFaRefs[i - 1].current?.focus();
  };

  const submitTwoFa = async () => {
    const code = twoFaDigits.join('');
    if (code.length < 6) return;
    setTwoFaLoading(true);
    setError('');
    try {
      const jwt = await authService.verify2Fa(twoFaPending!, code);
      setPendingAuth(jwt);
      setSuccess(true);
      setTimeout(() => goToDashboard(jwt), 2000);
    } catch (err: any) {
      setError(err.message || 'Code 2FA invalide.');
      setTwoFaDigits(['', '', '', '', '', '']);
      twoFaRefs[0].current?.focus();
    } finally {
      setTwoFaLoading(false);
    }
  };

  const inputClass =
    'h-11 w-full appearance-none rounded-lg border border-gray-300 bg-transparent px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 shadow-sm transition focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90 dark:placeholder-white/30 dark:focus:border-primary-700';

  /* ── Écran 2FA ── */
  if (twoFaPending) {
    const digitClass = 'h-14 w-12 rounded-xl border border-gray-300 bg-transparent text-center text-xl font-bold text-gray-800 shadow-sm transition focus:border-primary-500 focus:outline-none focus:ring-2 focus:ring-primary-500/20 dark:border-gray-700 dark:bg-gray-900 dark:text-white/90';
    return (
      <FullPageLayout>
        <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 dark:bg-primary-950/40">
          <ShieldCheck size={32} className="text-primary-600 dark:text-primary-400" />
        </div>
        <h1 className="mb-2 text-2xl font-bold text-gray-800 dark:text-white/90">Vérification en 2 étapes</h1>
        <p className="mb-6 text-sm text-gray-500 dark:text-gray-400">
          Un code à 6 chiffres a été envoyé à votre adresse email.
        </p>
        <div className="flex justify-center gap-2 mb-4">
          {twoFaDigits.map((d, i) => (
            <input
              key={i}
              ref={twoFaRefs[i]}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={d}
              onChange={(e) => handleTwoFaDigit(i, e.target.value)}
              onKeyDown={(e) => handleTwoFaKey(i, e)}
              className={digitClass}
              autoFocus={i === 0}
            />
          ))}
        </div>
        {error && (
          <p className="mb-3 text-sm text-red-600 dark:text-red-400">{error}</p>
        )}
        {verifiedMsg && (
          <p className="mb-3 text-sm text-emerald-600 dark:text-emerald-400">Email vérifié. Connectez-vous maintenant.</p>
        )}
        <button
          onClick={submitTwoFa}
          disabled={twoFaLoading || twoFaDigits.join('').length < 6}
          className="w-full rounded-lg bg-primary-600 px-4 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:opacity-60"
        >
          {twoFaLoading ? 'Vérification...' : 'Confirmer'}
        </button>
        <button onClick={() => setTwoFaPending(null)} className="mt-4 text-sm text-gray-400 hover:text-gray-600">
          ← Retour
        </button>
      </FullPageLayout>
    );
  }

  /* ── Écran de succès ── */
  if (success && pendingAuth) {
    return (
      <FullPageLayout>
        <div className="mx-auto mb-10 w-full max-w-[100px] sm:max-w-[160px]">
          <SuccessIllustration />
        </div>
        <h1 className="mb-2 text-2xl font-bold text-gray-800 dark:text-white/90 xl:text-4xl">
          SUCCÈS !
        </h1>
        <p className="mb-6 mt-6 text-base text-gray-700 dark:text-gray-400 sm:text-lg">
          Connexion réussie. Vous allez être redirigé vers votre espace.
        </p>
        <button
          onClick={() => goToDashboard(pendingAuth)}
          className="inline-flex items-center justify-center rounded-lg border border-gray-300 bg-white px-5 py-3.5 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 hover:text-gray-800 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-white/[0.03] dark:hover:text-gray-200"
        >
          Accéder à mon espace
        </button>
      </FullPageLayout>
    );
  }

  /* ── Formulaire de connexion ── */
  return (
    <div className="relative flex h-screen w-full flex-col overflow-hidden bg-white dark:bg-gray-900 lg:flex-row">

      {/* LEFT PANEL */}
      <div className="flex flex-1 flex-col overflow-y-auto lg:w-1/2">
        <div className="w-full max-w-md mx-auto px-6 pt-6 sm:pt-10">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-gray-500 transition-colors hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300"
          >
            <ChevronLeft size={18} />
            Retour à l'accueil
          </Link>
        </div>

        <div className="flex flex-1 flex-col justify-center w-full max-w-md mx-auto px-6 py-8">
          <div className="mb-6 sm:mb-8">
            <h1 className="mb-2 text-2xl font-semibold text-gray-800 dark:text-white/90 sm:text-3xl">
              Se connecter
            </h1>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Saisissez votre adresse e-mail et votre mot de passe pour vous connecter !
            </p>
          </div>

          {/* Social buttons */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-5">
            <button
              type="button"
              className="inline-flex items-center justify-center gap-3 rounded-lg bg-gray-100 px-7 py-3 text-sm font-normal text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-800 dark:bg-white/5 dark:text-white/90 dark:hover:bg-white/10"
            >
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M18.75 10.19c0-.72-.06-1.25-.19-1.79H10.18v3.25h4.92c-.1.81-.63 2.02-1.82 2.84l-.02.11 2.65 2.01.18.02C17.78 15.1 18.75 12.86 18.75 10.19Z" fill="#4285F4"/>
                <path d="M10.18 18.75c2.41 0 4.43-.78 5.91-2.12l-2.82-2.14c-.75.51-1.76.87-3.09.87-2.36 0-4.37-1.53-5.08-3.63l-.1.01-2.76 2.09-.04.1C3.67 16.79 6.69 18.75 10.18 18.75Z" fill="#34A853"/>
                <path d="M5.1 11.73c-.19-.55-.3-1.13-.3-1.73s.11-.58.29-1.13L2.29 6.93l-.08.04A8.75 8.75 0 0 0 1.25 10c0 1.41.34 2.74.96 3.93L5.1 11.73Z" fill="#FBBC05"/>
                <path d="M10.18 4.63c1.68 0 2.81.71 3.45 1.3l2.52-2.41C14.6 2.12 12.59 1.25 10.18 1.25 6.69 1.25 3.67 3.21 2.2 6.07l2.89 2.2c.72-2.11 2.73-3.64 5.09-3.64Z" fill="#EB4335"/>
              </svg>
              Se connecter avec Google
            </button>
            <button
              type="button"
              className="inline-flex items-center justify-center gap-3 rounded-lg bg-gray-100 px-7 py-3 text-sm font-normal text-gray-700 transition-colors hover:bg-gray-200 hover:text-gray-800 dark:bg-white/5 dark:text-white/90 dark:hover:bg-white/10"
            >
              <svg width="20" height="20" viewBox="0 0 21 20" fill="currentColor">
                <path d="M15.67 1.875H18.43L12.4 8.758l7.08 9.367h-5.55L7.6 12.444l-4.97 5.681H.86l6.44-7.362L1.51 1.875h5.69l3.93 5.192 4.54-5.192Zm-1.02 15.6H16.23L6.37 3.438H4.73L14.65 17.475Z"/>
              </svg>
              Se connecter avec X
            </button>
          </div>

          {/* Divider */}
          <div className="relative py-4 sm:py-5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200 dark:border-gray-800" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="bg-white px-4 py-1 text-gray-400 dark:bg-gray-900 dark:text-gray-500 sm:px-5 sm:py-2">
                Ou
              </span>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
                E-mail <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                placeholder="info@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className={inputClass}
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-400">
                Mot de passe <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Saisissez votre mot de passe"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className={`${inputClass} pr-11`}
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:text-gray-500 dark:hover:text-gray-300"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <input
                  id="remember"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-primary-600 dark:border-gray-700"
                />
                <label htmlFor="remember" className="cursor-pointer text-sm text-gray-700 dark:text-gray-400">
                  Rester connecté
                </label>
              </div>
              <Link to="/forgot-password" className="text-sm text-primary-500 hover:text-primary-600 dark:text-primary-400">
                Mot de passe oublié ?
              </Link>
            </div>

            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/40 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center rounded-lg bg-primary-600 px-4 py-3 text-sm font-medium text-white shadow-sm transition hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? 'Connexion en cours...' : 'Se connecter'}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-gray-700 dark:text-gray-400 sm:text-start">
            Vous n'avez pas de compte ?{' '}
            <Link to="/register" className="text-primary-500 hover:text-primary-600 dark:text-primary-400">
              Inscrivez-vous
            </Link>
          </p>
        </div>
      </div>

      {/* RIGHT PANEL */}
      <div className="hidden items-center justify-center bg-primary-900 dark:bg-white/5 lg:flex lg:w-1/2">
        <div className="relative flex flex-col items-center max-w-xs px-8 text-center">
          <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary-700/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-16 -left-16 h-48 w-48 rounded-full bg-primary-800/30 blur-3xl" />
          <div className="relative mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/20">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </div>
          <h2 className="mb-3 text-xl font-bold text-white">PKI Souverain</h2>
          <p className="text-sm leading-relaxed text-gray-400 dark:text-white/60">
            Infrastructure à clé publique souveraine du Cameroun. Émettez, gérez et révoquez vos certificats numériques X.509 en toute sécurité.
          </p>
        </div>
      </div>

      {/* Dark mode toggle */}
      <button
        onClick={toggleTheme}
        aria-label="Basculer le thème"
        className="fixed bottom-6 right-6 z-50 hidden h-14 w-14 items-center justify-center rounded-full bg-primary-600 text-white shadow-lg transition hover:bg-primary-700 sm:inline-flex"
      >
        {theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
      </button>
    </div>
  );
}
