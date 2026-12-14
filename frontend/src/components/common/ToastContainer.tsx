import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from "lucide-react";
import { useApp } from "../../context/AppContext";

export function ToastContainer() {
  const { toasts, dismissToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-2rem)]"
    >
      {toasts.map((t) => {
        const Icon =
          t.type === "success"
            ? CheckCircle2
            : t.type === "error"
            ? AlertCircle
            : t.type === "warning"
            ? AlertTriangle
            : Info;
        const iconColor =
          t.type === "success"
            ? "text-emerald-600 dark:text-emerald-400"
            : t.type === "error"
            ? "text-red-600 dark:text-red-400"
            : t.type === "warning"
            ? "text-amber-600 dark:text-amber-400"
            : "text-blue-600 dark:text-blue-400";

        return (
          <div
            key={t.id}
            className="cs-panel p-3.5 shadow-lg flex items-start gap-2.5 text-sm"
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
            <div className="flex-1 min-w-0">
              <div className="font-medium text-slate-900 dark:text-slate-100">
                {t.title}
              </div>
              {t.description && (
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.description}
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label="Dismiss notification"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
