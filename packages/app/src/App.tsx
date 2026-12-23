import { lazy, Suspense, useEffect } from "react";
import { AssetInspector } from "./components/AssetInspector";
import { ControlRail } from "./components/ControlRail";
import { KpiStrip } from "./components/KpiStrip";
import { KpiInspector } from "./components/KpiInspector";
import { LearningToolbar } from "./components/LearningToolbar";
import { PhotoModeExit } from "./components/PhotoModeExit";
import { SlideOver, ViewTabs } from "./components/SlideOver";
import { TimelineStrip } from "./components/TimelineStrip";
import { TopBar } from "./components/TopBar";
import { TourOverlay } from "./components/TourOverlay";
import { IntroCard } from "./components/IntroCard";
import { WarningsDock } from "./components/WarningsDock";
import { MobileOverlay } from "./components/mobile/MobileShell";
import { useIsMobile } from "./lib/hooks";
import { preloadPanels } from "./components/panels/lazyPanels";
import { measuredRidge } from "./lib/ridgeSites";
import { useStore } from "./state/store";
import { prefetchSiteModels } from "./viewer/assets/modelFiles";

// The 3D engine is half the code. Loaded beside the shell rather than before it,
// the controls and results are up while it arrives (index.html preloads it).
const Scene = lazy(async () => {
  const { Scene } = await import("./components/Scene");
  // Ahead of the scene, which keeps the page busy before it asks for them, but
  // behind the engine, whose download they would otherwise slow.
  const { params } = useStore.getState();
  prefetchSiteModels(params.site, measuredRidge(params), params.equatorialProcess === "ilmenite");
  return { default: Scene };
});
const loadCustomSite = () => import("./components/site-design/CustomSiteWorkspace");
const CustomSiteWorkspace = lazy(async () => ({ default: (await loadCustomSite()).CustomSiteWorkspace }));
const AboutModal = lazy(async () => ({ default: (await import("./components/AboutModal")).AboutModal }));
const MissionBrief = lazy(async () => ({ default: (await import("./components/MissionBrief")).MissionBrief }));
const CausalGraph = lazy(async () => ({ default: (await import("./components/CausalGraph")).CausalGraph }));
const ConservationInspector = lazy(async () => ({ default: (await import("./components/ConservationInspector")).ConservationInspector }));

export default function App(): React.JSX.Element {
  const isMobile = useIsMobile();
  const workspaceMode = useStore((state) => state.workspaceMode);
  const custom = workspaceMode === "custom";

  // Fetch what a click would need once the page is idle, so no panel waits and
  // a tab left open across a deploy already holds this build's files.
  useEffect(() => {
    const load = () => {
      preloadPanels();
      void loadCustomSite().catch(() => undefined);
    };
    if (typeof window.requestIdleCallback !== "function") {
      const timer = window.setTimeout(load, 4_000);
      return () => window.clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(load, { timeout: 10_000 });
    return () => window.cancelIdleCallback(handle);
  }, []);

  return (
    <>
      <div className={`app ${custom ? "custom-site-app" : ""}`}>
        <div className="app-topbar">
          <TopBar />
        </div>

        {!custom && !isMobile && <ControlRail />}

        <main className="app-stage">
          <Suspense fallback={null}><Scene /></Suspense>
          {custom ? (
            <Suspense fallback={null}><CustomSiteWorkspace /></Suspense>
          ) : (
            <>
              <AssetInspector />
              <TimelineStrip />
              <LearningToolbar />
              <TourOverlay />
              <IntroCard />
              {!isMobile && (
                <>
                  <ViewTabs />
                  <SlideOver />
                  <WarningsDock />
                </>
              )}
              {isMobile && <MobileOverlay />}
            </>
          )}
        </main>

        {!custom && !isMobile && (
          <div className="app-kpi">
            <KpiStrip />
          </div>
        )}

        <Suspense fallback={null}><AboutModal /></Suspense>
        {!custom && (
          <>
            <Suspense fallback={null}><MissionBrief /></Suspense>
            <KpiInspector />
            <Suspense fallback={null}><CausalGraph /></Suspense>
            <Suspense fallback={null}><ConservationInspector /></Suspense>
          </>
        )}
      </div>
      <PhotoModeExit />
    </>
  );
}
