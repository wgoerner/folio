import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingPage } from './components/LandingPage';
import { JournalDashboard } from './components/JournalDashboard';

function AppShell() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="text-center">
          <p className="font-serif text-2xl font-semibold text-[#14171F] mb-2">Folio</p>
          <p className="text-xs text-[#5A6272]">Checking your session…</p>
        </div>
      </div>
    );
  }

  return user ? <JournalDashboard /> : <LandingPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
