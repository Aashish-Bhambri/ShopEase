import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

const ToastContext = createContext(null);

export const ToastProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);

    const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

    const push = useCallback(
        (message, type = 'success') => {
            const id = Math.random().toString(36).slice(2);
            setToasts((list) => [...list.slice(-3), { id, message, type }]);
            setTimeout(() => dismiss(id), type === 'error' ? 6000 : 3500);
        },
        [dismiss],
    );

    const api = useMemo(
        () => ({ success: (m) => push(m, 'success'), error: (m) => push(m, 'error') }),
        [push],
    );

    return (
        <ToastContext.Provider value={api}>
            {children}
            <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(92vw,380px)] flex-col gap-2" aria-live="polite">
                {toasts.map((t) => (
                    <div
                        key={t.id}
                        role={t.type === 'error' ? 'alert' : 'status'}
                        className="pointer-events-auto flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-3.5 text-sm shadow-lg"
                    >
                        {t.type === 'error' ? (
                            <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
                        ) : (
                            <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" />
                        )}
                        <p className="flex-1 text-gray-800">{t.message}</p>
                        <button type="button" onClick={() => dismiss(t.id)} className="text-gray-400 hover:text-gray-700" aria-label="Dismiss">
                            <X size={16} />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
};

export const useToast = () => {
    const ctx = useContext(ToastContext);
    if (!ctx) throw new Error('useToast must be used inside ToastProvider');
    return ctx;
};
