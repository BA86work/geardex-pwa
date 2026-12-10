import { lazy, Suspense, useEffect, useState } from 'react';
import { AppProvider, useAppStore } from './store/useAppStore';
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
const EventDispatchPickerPage = lazy(() =>
  import('./pages/EventDispatchPickerPage').then((m) => ({
    default: m.EventDispatchPickerPage,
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

const NAV_STATE_KEY = 'geardex_nav_state_v1';

interface PersistedNavState {
  activeTab: TabId;
  homeMode: InspectionType;
  homeEventPhase: 'checkout' | 'checkin';
  inFocusMode: boolean;
  inDispatchPicker: boolean;
  focusCategory?: EquipmentCategory;
}

function loadNavState(): PersistedNavState {
  try {
    const raw = sessionStorage.getItem(NAV_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedNavState>;
      return {
        activeTab: parsed.activeTab === 'manage' ? 'manage' : 'home',
        homeMode: parsed.homeMode === 'annual' ? 'annual' : 'event',
        homeEventPhase:
          parsed.homeEventPhase === 'checkin' ? 'checkin' : 'checkout',
        inFocusMode: Boolean(parsed.inFocusMode),
        inDispatchPicker: Boolean(parsed.inDispatchPicker),
        focusCategory: parsed.focusCategory,
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    activeTab: 'home',
    homeMode: 'event',
    homeEventPhase: 'checkout',
    inFocusMode: false,
    inDispatchPicker: false,
  };
}

function AppContent() {
  const { startNewSession } = useAppStore();
  const [initialNav] = useState<PersistedNavState>(() => loadNavState());
  const [activeTab, setActiveTab] = useState<TabId>(initialNav.activeTab);
  const [homeMode, setHomeMode] = useState<InspectionType>(initialNav.homeMode);
  const [homeEventPhase, setHomeEventPhase] = useState<'checkout' | 'checkin'>(
    initialNav.homeEventPhase
  );
  const [inFocusMode, setInFocusMode] = useState(initialNav.inFocusMode);
  const [inDispatchPicker, setInDispatchPicker] = useState(
    initialNav.inDispatchPicker
  );
  const [focusCategory, setFocusCategory] = useState<
    EquipmentCategory | undefined
  >(initialNav.focusCategory);
  const [signLinkTarget, setSignLinkTarget] = useState<{
    sessionId: string;
    userId?: string;
  } | null>(() => readInitialSignLink());

  useEffect(() => {
    try {
      const payload: PersistedNavState = {
        activeTab,
        homeMode,
        homeEventPhase,
        inFocusMode,
        inDispatchPicker,
        focusCategory,
      };
      sessionStorage.setItem(NAV_STATE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [
    activeTab,
    homeMode,
    homeEventPhase,
    inFocusMode,
    inDispatchPicker,
    focusCategory,
  ]);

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
        setInDispatchPicker(false);
        exitSignLink();
        setActiveTab(tab);
      }}
      mood={activeTab === 'home' ? homeMood : 'neutral'}
      hideBottomNav={inFocusMode || inDispatchPicker || Boolean(signLinkTarget)}
    >
      {signLinkTarget ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <SignOffLinkPage
            sessionId={signLinkTarget.sessionId}
            targetUserId={signLinkTarget.userId}
            onExit={exitSignLink}
          />
        </Suspense>
      ) : inDispatchPicker ? (
        <Suspense fallback={<RouteLoadingFallback />}>
          <EventDispatchPickerPage
            onCancel={() => setInDispatchPicker(false)}
            onConfirmDispatch={(params) => {
              setHomeMode('event');
              setHomeEventPhase('checkout');
              startNewSession({
                title: params.title,
                shootDate: params.shootDate,
                inspectionType: 'event',
                phase: 'checkout',
                includedEquipmentIds: params.includedEquipmentIds,
                includedUnitIds: params.includedUnitIds,
              });
              setInDispatchPicker(false);
              setFocusCategory(undefined);
              setInFocusMode(true);
            }}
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
          onOpenDispatchPicker={() => setInDispatchPicker(true)}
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
