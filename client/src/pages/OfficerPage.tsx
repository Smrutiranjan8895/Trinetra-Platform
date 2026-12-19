import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, RefreshCw } from 'lucide-react';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { LoginCard } from '../components/LoginCard';
import { VerificationConsole } from '../components/VerificationConsole';
import { StateBoard } from '../components/StateBoard';
import { AlertFeed } from '../components/AlertFeed';
import { CameraGrid } from '../components/CameraGrid';

export function OfficerPage() {
  const token = useTrinetraStore((s) => s.token);
  const userId = useTrinetraStore((s) => s.userId);
  const role = useTrinetraStore((s) => s.role);
  const wsConnected = useTrinetraStore((s) => s.wsConnected);
  const logout = useTrinetraStore((s) => s.logout);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);
  const connectAdminWs = useTrinetraStore((s) => s.connectAdminWs);

  useEffect(() => {
    if (!token) return;
    void refreshAll();
    return connectAdminWs();
  }, [token, refreshAll, connectAdminWs]);

  if (!token) {
    return <LoginCard title="Polling Officer Login" />;
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-lg font-bold text-cyan-400">
            TRINETRA
          </Link>
          <span className="text-slate-600">/</span>
          <span className="text-sm font-semibold text-white">Polling Officer Dashboard</span>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
              wsConnected ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {wsConnected ? 'Realtime Sync' : 'Connecting...'}
          </span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-400">
            Signed in as <strong className="text-white">{userId}</strong> ({role})
          </span>
          {role === 'presiding_officer' && (
            <Link
              to="/presiding"
              className="rounded-lg bg-cyan-500/15 px-3 py-1.5 font-medium text-cyan-300 hover:bg-cyan-500/25"
            >
              Presiding View
            </Link>
          )}
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-slate-200 hover:bg-slate-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1.5 text-slate-300 hover:bg-red-500/20 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <VerificationConsole />
          <StateBoard />
        </div>
        <div className="space-y-6 lg:col-span-5">
          <AlertFeed allowResolve={role === 'presiding_officer'} />
          <CameraGrid />
        </div>
      </div>
    </div>
  );
}
