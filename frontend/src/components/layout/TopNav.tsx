import { Link, useLocation } from "react-router-dom";
import { ChevronRight, Menu, Moon, RefreshCw, Sun } from "lucide-react";
import { useApp } from "../../context/AppContext";

const ROUTE_TITLES: Record<string, string> = {
  "/": "Overview",
  "/analyze": "New Analysis",
  "/history": "Analysis History",
  "/security": "Security Findings",
  "/quality": "Code Quality",
  "/reports": "Reports",
  "/settings": "Settings",
};

export function TopNav({ onOpenMobile }: { onOpenMobile: () => void }) {
  const { pathname } = useLocation();
  const { settings, toggleTheme, backendOnline, refreshHealth } = useApp();
  const currentTitle = ROUTE_TITLES[pathname] ?? "Workspace";

  return (
    <header className="h-14 shrink-0 bg-white dark:bg-navy-950 border-b border-slate-200 dark:border-slate-800 px-4 lg:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobile}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
        >
          <Menu className="w-4 h-4" />
        </button>

        <nav className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400" aria-label="Breadcrumb">
          <Link to="/" className="hover:text-slate-800 dark:hover:text-slate-200 font-medium">
            CodeSentry
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-slate-900 dark:text-slate-100 font-medium truncate">
            {currentTitle}
          </span>
        </nav>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void refreshHealth()}
          title="Refresh backend API connection status"
          className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs border transition-colors ${
            backendOnline
              ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
          }`}
        >
          <RefreshCw className="w-3 h-3" />
          <span>{backendOnline ? "API Connected" : "API Offline"}</span>
        </button>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={settings.theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="p-2 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          {settings.theme === "dark" ? (
            <Sun className="w-4 h-4" />
          ) : (
            <Moon className="w-4 h-4" />
          )}
        </button>
      </div>
    </header>
  );
}
