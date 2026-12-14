import { NavLink } from "react-router-dom";
import {
  Activity,
  Code2,
  FileText,
  History,
  LayoutDashboard,
  Settings,
  ShieldAlert,
  X,
} from "lucide-react";
import { CodeSentryLogo } from "../common/Logo";
import { useApp } from "../../context/AppContext";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/analyze", label: "New Analysis", icon: Code2 },
  { to: "/history", label: "Analysis History", icon: History },
  { to: "/security", label: "Security Findings", icon: ShieldAlert },
  { to: "/quality", label: "Code Quality", icon: Activity },
  { to: "/reports", label: "Reports", icon: FileText },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const { backendOnline, health } = useApp();

  const content = (
    <div className="flex flex-col h-full bg-white dark:bg-navy-950 border-r border-slate-200 dark:border-slate-800">
      <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
        <CodeSentryLogo size={28} subtitle="Write Better. Build Safer." />
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === "/"}
            onClick={onCloseMobile}
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors ${
                isActive
                  ? "bg-navy-900 text-white dark:bg-blue-600/20 dark:text-blue-300 dark:border dark:border-blue-500/30"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-xs">
        <div className="rounded-md bg-slate-50 dark:bg-navy-900/60 border border-slate-200 dark:border-slate-800 p-2.5 space-y-1">
          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Analysis Engine
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  backendOnline === true
                    ? "bg-emerald-500"
                    : backendOnline === false
                    ? "bg-red-500"
                    : "bg-slate-400"
                }`}
              />
              <span className="text-[11px] text-slate-600 dark:text-slate-400">
                {backendOnline === true
                  ? "Online"
                  : backendOnline === false
                  ? "Offline"
                  : "Checking"}
              </span>
            </span>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {health
              ? `API v${health.version} · Stateless`
              : "Local browser history active"}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-60 shrink-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
