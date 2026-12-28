import { useEffect, useRef } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { AppState, useAdmin } from "./state";
import { trackEvent } from "./api";
import { Shell } from "./components/Shell";
import { LockDialog } from "./components/LockDialog";
import { HomePage } from "./components/Home";
import { Lineup2027Page } from "./components/Lineup2027Page";
import { StatsPage } from "./components/StatsPage";
import { AwardsPage } from "./components/AwardsPage";
import { SuggestPage } from "./components/SuggestPage";
import { AboutPage } from "./components/AboutPage";
import { TrafficPage } from "./components/TrafficPage";

function RouteTracker() {
  const location = useLocation();
  const admin = useAdmin();
  const lastTracked = useRef<string | null>(null);
  const sentInitialRef = useRef(false);

  useEffect(() => {
    if (!admin.ready) return;
    if (admin.authenticated) return;
    if (location.pathname === "/traffic") return;
    if (lastTracked.current === location.pathname) return;
    lastTracked.current = location.pathname;

    const referrer = !sentInitialRef.current && document.referrer ? document.referrer : undefined;
    sentInitialRef.current = true;
    trackEvent({
      eventType: "page_view",
      path: location.pathname || "/",
      referrer,
    });
  }, [admin.authenticated, admin.ready, location.pathname]);

  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <AppState>
        <RouteTracker />
        <Shell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/2027-vault" element={<Lineup2027Page />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/awards" element={<AwardsPage />} />
            <Route path="/suggest" element={<SuggestPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/traffic" element={<TrafficPage />} />
          </Routes>
        </Shell>
        <LockDialog />
      </AppState>
    </BrowserRouter>
  );
}
