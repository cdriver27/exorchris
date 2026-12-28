import { NavLink } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { useAdmin } from "../state";
import { spring } from "../motion";
import { AdminTodoBell } from "./AdminTodoBell";

const baseLinks = [
  { to: "/", label: "Home", end: true },
  { to: "/2027-vault", label: "2027 Vault", end: false },
  { to: "/stats", label: "Stats", end: false },
  { to: "/awards", label: "Awards", end: false },
  { to: "/suggest", label: "Suggest", end: false },
  { to: "/about", label: "About", end: false },
];

function Nav({ layoutId, className }: { layoutId: string; className: string }) {
  const reduce = useReducedMotion();
  const admin = useAdmin();
  const links = admin.unlocked
    ? [...baseLinks, { to: "/traffic", label: "Traffic", end: false }]
    : baseLinks;

  return (
    <nav className={className} aria-label="Sections">
      {links.map((link) => (
        <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? "nav-link on" : "nav-link")}>
          {({ isActive }) => (
            <span className="nav-label">
              {link.label}
              {isActive ? (
                <motion.span layoutId={layoutId} className="nav-underline" transition={reduce ? { duration: 0.01 } : spring} />
              ) : null}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const admin = useAdmin();
  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand" aria-label="Exorchris" end>
          <span className="wordmark">Exorchris</span>
        </NavLink>
        <div className="top-actions">
          <Nav layoutId="desk-line" className="desk-nav" />
          <AdminTodoBell />
          <button
            type="button"
            className={admin.unlocked ? "lock on" : "lock"}
            aria-label={admin.unlocked ? "Switch to visitor view" : "Unlock editing"}
            title={admin.unlocked ? "Switch to visitor view" : "Unlock editing"}
            onClick={() => admin.toggleLock()}
          >
            <LockIcon open={admin.unlocked} />
          </button>
        </div>
      </header>
      <main>{children}</main>
      <footer className="footer footer-merged">
        <p className="footer-signoff">See you next October.</p>
        <div className="footer-meta">
          <span>© {new Date().getFullYear()} Chris Driver</span>
          <nav className="footer-links" aria-label="Footer navigation">
            <NavLink to="/" end>Home</NavLink>
            <span className="footer-sep" aria-hidden="true">·</span>
            <NavLink to="/2027-vault">2027 Vault</NavLink>
            <span className="footer-sep" aria-hidden="true">·</span>
            <NavLink to="/stats">Stats</NavLink>
            <span className="footer-sep" aria-hidden="true">·</span>
            <NavLink to="/awards">Awards</NavLink>
            <span className="footer-sep" aria-hidden="true">·</span>
            <NavLink to="/suggest">Suggest</NavLink>
            <span className="footer-sep" aria-hidden="true">·</span>
            <NavLink to="/about">About</NavLink>
          </nav>
        </div>
      </footer>
      <Nav layoutId="tab-line" className="tabbar" />
    </div>
  );
}

function LockIcon({ open }: { open: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="10" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.6" />
      {open ? (
        <path d="M8 10V7a4 4 0 0 1 7.5-2" stroke="currentColor" strokeWidth="1.6" />
      ) : (
        <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.6" />
      )}
    </svg>
  );
}
