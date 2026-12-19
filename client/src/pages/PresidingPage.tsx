import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { LogOut, RefreshCw } from 'lucide-react';
import { useTrinetraStore } from '../store/useTrinetraStore';
import { LoginCard } from '../components/LoginCard';
import { VerificationConsole } from '../components/VerificationConsole';
import { StateBoard } from '../components/StateBoard';
import { AlertFeed } from '../components/AlertFeed';
import { CameraGrid } from '../components/CameraGrid';
import { CameraManager } from '../components/CameraManager';
import { PresidingControls } from '../components/PresidingControls';

export function PresidingPage() {
  const token = useTrinetraStore((s) => s.token);
  const userId = useTrinetraStore((s) => s.userId);
  const role = useTrinetraStore((s) => s.role);
  const logout = useTrinetraStore((s) => s.logout);
  const refreshAll = useTrinetraStore((s) => s.refreshAll);
  const connectAdminWs = useTrinetraStore((s) => s.connectAdminWs);

  useEffect(() => {
    if (!token) return;
    void refreshAll();
    return connectAdminWs();
  }, [token, refreshAll, connectAdminWs]);

  if (!token) {
    return <LoginCard title="Presiding Officer Login" />;
  }

  if (role !== 'presiding_officer') {
    return (
      <div className="mx-auto mt-16 max-w-md rounded-2xl border border-red-500/40 bg-slate-900 p-8 text-center">
        <h1 className="text-lg font-semibold text-red-300">Presiding Officer Role Required</h1>
        <p className="mt-2 text-sm text-slate-400">
          You are signed in as <code>{userId}</code> ({role}). Sign out and log in as a Presiding
          Officer to access co-approval, Camera Manager, and end-of-day controls.
        </p>
        <div className="mt-5 flex justify-center gap-3">
          <Link
            to="/officer"
            className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white"
          >
            Go to Officer View
          </Link>
          <button
            type="button"
            onClick={logout}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <Link to="/" className="text-lg font-bold text-cyan-400">
            TRINETRA
          </Link>
          <span className="text-slate-600">/</span>
          <span className="text-sm font-semibold text-white">Presiding Officer Console</span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-400">
            Presiding Officer: <strong className="text-white">{userId}</strong>
          </span>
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

      <PresidingControls />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <VerificationConsole />
          <StateBoard />
        </div>
        <div className="space-y-6 lg:col-span-5">
          <CameraManager />
          <AlertFeed allowResolve={true} />
          <CameraGrid />
        </div>
      </div>
    </div>
  );
}
