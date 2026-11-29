import { useCallback, useEffect, useState } from 'react';

/**
 * Tiga keadaan yang diminta rubrik: memuat, gagal, berisi data.
 * `reload` dipakai tombol Coba lagi.
 */
export function useAsync(fn, deps = []) {
  const [state, setState] = useState({ loading: true, error: null, data: null });

  const run = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fn();
      setState({ loading: false, error: null, data });
    } catch (e) {
      setState({ loading: false, error: e.message || 'Terjadi kesalahan', data: null });
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { run(); }, [run]);

  return { ...state, reload: run };
}
