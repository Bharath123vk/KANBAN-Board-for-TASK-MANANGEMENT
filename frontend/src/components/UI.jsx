import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Layers3, X, CheckCircle2, CircleAlert } from "lucide-react";

export function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Layers3 size={22} />
      </span>
      TaskFlow
    </div>
  );
}
import { Toasts } from "./toast";
export function ToastProvider({ children }) {
  const [notice, set] = useState(null);
  const notify = useCallback((text, error = false) => set({ text, error }), []);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => set(null), 4500);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  return (
    <Toasts.Provider value={notify}>
      {children}
      <div aria-live="polite" className="toast-area">
        {notice && (
          <div className="toast">
            {notice.error ? <CircleAlert /> : <CheckCircle2 />}
            {notice.text}
            <button aria-label="Dismiss notification" onClick={() => set(null)}>
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </Toasts.Provider>
  );
}
export function Modal({ title, children, onClose, wide = false }) {
  const ref = useRef(null),
    heading = useId();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={"modal " + (wide ? "wide" : "")}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          const r = e.currentTarget.getBoundingClientRect();
          if (
            e.clientX < r.left ||
            e.clientX > r.right ||
            e.clientY < r.top ||
            e.clientY > r.bottom
          )
            onClose();
        }
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <button
          className="icon"
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function Feedback({ results }) {
  const failure = results.find((r) => r.error)?.error;
  return failure ? (
    <p role="alert" className="error">
      {failure.data?.error?.message || "Could not connect. Please try again."}
    </p>
  ) : null;
}
