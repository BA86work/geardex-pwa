import { lazy, Suspense, useState } from 'react';
import { AppProvider } from './store/useAppStore';
import { AppShell, CanvasMood, TabId } from './components/layout/AppShell';
import { HomeDashboardPage } from './pages/HomeDashboardPage';
import { EquipmentCategory, InspectionType } from './types/inventory';

const FocusChallengeView = lazy(() =>
  import('./components/inspection/FocusChallengeView').then((m) => ({
    default: m.FocusChallengeView,
  }))
);
const ManagePage = lazy(() =>
  import('./pages/ManagePage').then((m) => ({ default: m.ManagePage }))
);
const SignOffLinkPage = lazy(() =>
  import('./pages/SignOffLinkPage').then((m) => ({
    default: m.SignOffLinkPage,
  }))
);

function RouteLoadingFallback() {
  return (
    <div className="pogo-card flex min-h-[220px] items-center justify-center p-6 text-xs font-bold text-[#187A82]">
      กำลังโหลดหน้า...
    </div>
  );
}

function readInitialSignLink(): { sessionId: string; userId?: string } | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const signId = params.get('sign');
  if (!signId) return null;
  return {
    sessionId: signId,
    userId: params.get('u') || undefined,
  };
}

function AppContent() {
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [homeMode, setHomeMode] = useState<InspectionType>('event');
  const [homeEventPhase, setHomeEventPhase] = useState<'checkout' | 'checkin'>(
    'checkout'
  );
  const [inFocusMode, setInFocusMode] = useState(false);
  const [focusCategory, setFocusCategory] = useState<
    EquipmentCategory | undefined
  >(undefined);
  const [signLinkTarget, setSignLinkTarget] = useState<{
    sessionId: string;
    userId?: string;
  } | null>(() => readInitialSignLink());

  const homeMood: CanvasMood =
    homeMode === 'annual' ? 'annual' : homeEventPhase;

  const exitSignLink = () => {
    setSignLinkTarget(null);
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  };

  return (
    <AppShell
      activeTab={activeTab}
      onTabChange={(tab) => {
        setInFocusMode(false);
        exitSignLink();
        setActiveTab(tab);
      }}
      mood={activeTab === 'home' ? homeMood : 'neutral'}
      hideBottomNav={inFocusMode || Boolean(signLinkTarget)}
    >
      {signLinkTarget ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <SignOffLinkPage
            sessionId={signLinkTarget.sessionId}
            targetUserId={signLinkTarget.userId}
            onExit={exitSignLink}
          />
        </Suspense>
      ) : inFocusMode ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <FocusChallengeView
            initialCategory={focusCategory}
            onOpenSignPreview={(sessionId, userId) =>
              setSignLinkTarget({ sessionId, userId })
            }
            onBack={() => {
              setInFocusMode(false);
              setFocusCategory(undefined);
            }}
          />
        </Suspense>
      ) : activeTab === 'home' ? (
        <HomeDashboardPage
          mode={homeMode}
          onModeChange={setHomeMode}
          eventPhase={homeEventPhase}
          onEventPhaseChange={setHomeEventPhase}
          onStartFocus={(cat) => {
            setFocusCategory(cat);
            setInFocusMode(true);
          }}
        />
      ) : (
        <Suspense fallback={<RouteLoadingFallback />}>
          <ManagePage />
        </Suspense>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}
