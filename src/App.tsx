import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AppState } from "./state";
import { Shell } from "./components/Shell";
import { LockDialog } from "./components/LockDialog";
import { HomePage } from "./components/Home";
import { StatsPage } from "./components/StatsPage";
import { AwardsPage } from "./components/AwardsPage";
import { SuggestPage } from "./components/SuggestPage";
import { AboutPage } from "./components/AboutPage";

export function App() {
  return (
    <BrowserRouter>
      <AppState>
        <Shell>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/stats" element={<StatsPage />} />
            <Route path="/awards" element={<AwardsPage />} />
            <Route path="/suggest" element={<SuggestPage />} />
            <Route path="/about" element={<AboutPage />} />
          </Routes>
        </Shell>
        <LockDialog />
      </AppState>
    </BrowserRouter>
  );
}
