import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { verificationApi } from '../lib/verificationApi';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { CivicFooter, ThemeToggle, TrinetraEmblem } from './CivicChrome';

export function LoginCard({ title }: { title: string }) {
  const setAuth = useTrinetraStore((s) => s.setAuth);
  const [userId, setUserId] = useState('officer-1');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await verificationApi.login(userId.trim(), password);
      setAuth(res.token, res.user_id, res.role);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="bg-[var(--bg-surface)] border-b border-[var(--border-hairline)] px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3">
          <TrinetraEmblem size={36} />
          <div>
            <div className="text-[15px] font-bold tracking-[0.08em] uppercase">
              TRINETRA · MULTI-BIOMETRIC VOTING SYSTEM
            </div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Electoral Verification Zone · Credential Gate
            </div>
          </div>
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-[8px] shadow-[0_1px_2px_rgba(15,23,42,0.04)] overflow-hidden">
          <div className="px-6 py-4 bg-[var(--bg-recessed)] border-b border-[var(--border-hairline)] flex items-center justify-between">
            <div>
              <div className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--accent-brass)]">
                Verification Zone Access
              </div>
              <h1 className="font-serif-editorial text-xl font-semibold text-[var(--text-primary)] mt-0.5">
                {title}
              </h1>
            </div>
            <Lock className="w-5 h-5 text-[var(--text-muted)]" />
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            <div className="space-y-1">
              <label className="block font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Officer ID
              </label>
              <input
                type="text"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                placeholder="officer-1 or presiding-1"
                className="w-full h-10 px-3 text-[13px] font-mono-tech bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                required
              />
            </div>

            <div className="space-y-1">
              <label className="block font-mono-tech text-[10px] font-semibold uppercase tracking-[0.06em] text-[var(--text-muted)]">
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter official credential"
                className="w-full h-10 px-3 text-[13px] bg-[var(--bg-canvas)] border border-[var(--border-hairline)] rounded-[5px] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent-primary)]"
                required
              />
            </div>

            {error && (
              <div className="px-3 py-2 rounded-[5px] bg-[#FEF2F2] border border-[#FECACA] text-[12px] text-[#B91C1C] dark:bg-red-950/40 dark:border-red-800 dark:text-red-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-primary-fg)] text-[12px] font-semibold uppercase tracking-[0.08em] rounded-[5px] transition-colors disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : 'Authenticate & Enter Console'}
            </button>

            <div className="pt-3 border-t border-[var(--border-hairline)] text-[11px] font-mono-tech text-[var(--text-muted)] space-y-1">
              <div>Seeded prototype accounts:</div>
              <div>
                Polling: <strong className="text-[var(--text-primary)]">officer-1</strong> /{' '}
                <code>ChangeMeOfficer1!</code>
              </div>
              <div>
                Presiding: <strong className="text-[var(--text-primary)]">presiding-1</strong> /{' '}
                <code>ChangeMePresiding1!</code>
              </div>
            </div>
          </form>
        </div>
      </main>

      <CivicFooter />
    </div>
  );
}
