import { useCallback, useEffect, useRef, useState } from 'react';
import { errorMessage } from './adminApi';

/**
 * Runs `fetcher` on mount and whenever `deps` change. Stale responses (from an older
 * request that finished late) are ignored. Returns { data, loading, error, reload, setData }.
 */
export const useApi = (fetcher, deps = []) => {
    const [state, setState] = useState({ data: null, loading: true, error: null });
    const requestId = useRef(0);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    const run = useCallback(fetcher, deps);

    const reload = useCallback(
        async ({ silent = false } = {}) => {
            const id = ++requestId.current;
            if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
            try {
                const data = await run();
                if (id === requestId.current) setState({ data, loading: false, error: null });
            } catch (error) {
                if (id === requestId.current) setState((s) => ({ ...s, loading: false, error: errorMessage(error) }));
            }
        },
        [run],
    );

    useEffect(() => {
        reload();
    }, [reload]);

    const setData = useCallback((updater) => {
        setState((s) => ({ ...s, data: typeof updater === 'function' ? updater(s.data) : updater }));
    }, []);

    return { ...state, reload, setData };
};

/** Debounces a fast-changing value (e.g. a search box). */
export const useDebounced = (value, delay = 300) => {
    const [debounced, setDebounced] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setDebounced(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);
    return debounced;
};
