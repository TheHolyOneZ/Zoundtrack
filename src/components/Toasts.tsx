import { useUi } from "@/lib/ui";

export function Toasts() {
  const toasts = useUi((s) => s.toasts);
  return (
    <div className="toasts" role="status">
      {toasts.map((t) => (
        <div key={t.id} className="toast glass-live">
          {t.text}
          {t.action && (
            <button type="button" onClick={t.action.run}>
              {t.action.text}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
