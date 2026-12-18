import { useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import { toast } from 'sonner';
import logoImg from '@/assets/logo.png';
import loginBgImg from '@/assets/login-bg.webp';

type LocationState = { from?: { pathname: string } } | null;

export default function LoginPage() {
  const { user, loading, signInWithPassword } = useAuth();
  const location = useLocation();

  const fromPathname = useMemo(() => {
    const state = location.state as LocationState;
    return state?.from?.pathname ?? '/';
  }, [location.state]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (!loading && user) {
    return <Navigate to={fromPathname} replace />;
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await signInWithPassword(email.trim(), password);
      toast.success('Login berhasil');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal login';
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex items-center justify-center p-4 sm:p-6 bg-slate-950 bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: `url(${loginBgImg})` }}
    >
      {/* Subtle dark overlay for contrast */}
      <div className="absolute inset-0 bg-slate-950/45" />

      <div className="relative z-10 w-full max-w-[420px]">
        <div className="rounded-2xl border border-cyan-300/25 bg-slate-950/45 backdrop-blur-md shadow-[0_12px_48px_rgba(0,0,0,0.55)] p-6 sm:p-8 text-white">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="h-14 w-14 rounded-2xl bg-sky-500/90 border border-white/25 shadow-lg flex items-center justify-center overflow-hidden mb-3">
              <img src={logoImg} alt="Mobeng Logo" className="h-10 w-10 object-contain" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-wide text-white uppercase">
              Mobeng Inventory
            </h1>
            <p className="text-[11px] font-semibold tracking-[0.16em] text-cyan-300 uppercase mt-1">
              Inventory Planner &amp; Analytics System
            </p>
          </div>

          <div className="mb-5">
            <h2 className="text-base font-bold text-white">Masuk ke Akun</h2>
            <p className="text-xs text-slate-300/85 mt-0.5">
              Masukkan email dan password Anda untuk melanjutkan
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-[11px] font-semibold uppercase tracking-wider text-slate-200/90">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="nama@perusahaan.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting || loading}
                required
                className="h-10 bg-slate-950/65 border-slate-300/25 text-white placeholder:text-slate-400 focus-visible:ring-cyan-400/60 focus-visible:border-cyan-400/60"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-[11px] font-semibold uppercase tracking-wider text-slate-200/90">
                Password
              </Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={submitting || loading}
                  required
                  className="h-10 pr-10 bg-slate-950/65 border-slate-300/25 text-white placeholder:text-slate-400 focus-visible:ring-cyan-400/60 focus-visible:border-cyan-400/60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-300/70 hover:text-white transition-colors"
                  tabIndex={-1}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className={cn(
                'w-full h-10 mt-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold tracking-wider uppercase shadow-lg shadow-emerald-500/20',
                submitting && 'opacity-90'
              )}
              disabled={submitting || loading}
            >
              {submitting ? 'Memproses...' : 'Masuk'}
            </Button>
          </form>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-[10px] tracking-[0.18em] text-slate-300/70 uppercase">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-300/80" />
            <span>Encrypted Session Protocol</span>
          </div>
        </div>
      </div>
    </div>
  );
}
