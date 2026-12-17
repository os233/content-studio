"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast 必须在 ToastProvider 内使用");
  }
  return context;
}

const KIND_STYLES: Record<ToastKind, { icon: ReactNode; accent: string }> = {
  success: {
    icon: <CheckCircle2 size={17} className="text-[#2F9E6E]" />,
    accent: "#2F9E6E",
  },
  error: {
    icon: <AlertCircle size={17} className="text-[#C74B3A]" />,
    accent: "#C74B3A",
  },
  info: {
    icon: <Info size={17} className="text-[#2F5B4F]" />,
    accent: "#2F5B4F",
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (message: string, kind: ToastKind) => {
      counter.current += 1;
      const id = counter.current;
      setToasts((prev) => [...prev.slice(-2), { id, kind, message }]);
      window.setTimeout(() => dismiss(id), 3200);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push(message, "success"),
      error: (message) => push(message, "error"),
      info: (message) => push(message, "info"),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-5 right-4 z-[90] flex w-[calc(100%-2rem)] max-w-[360px] flex-col gap-2 sm:right-6 lg:bottom-6"
      >
        {toasts.map((toast) => {
          const style = KIND_STYLES[toast.kind];
          return (
            <div
              key={toast.id}
              role="status"
              className="animate-toast-in pointer-events-auto flex items-start gap-2.5 rounded-2xl border border-[#E5E0D6] bg-[#FFFEFB] px-3.5 py-3 text-[13px] font-medium leading-snug text-ink shadow-float"
            >
              <span className="mt-px shrink-0">{style.icon}</span>
              <span className="min-w-0 flex-1 break-words">{toast.message}</span>
              <button
                type="button"
                aria-label="关闭提示"
                onClick={() => dismiss(toast.id)}
                className="-mr-1 mt-px grid h-5 w-5 shrink-0 place-items-center rounded-md text-[#A39D92] transition hover:bg-[#F3F0EA] hover:text-ink"
              >
                <X size={13} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}
