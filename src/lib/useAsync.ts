import { useEffect, useState } from 'react';

export type Async<T> = { data?: T; error?: string; loading: boolean };

/** Run an async loader; re-runs when `key` changes. */
export function useAsync<T>(load: () => Promise<T>, key: unknown[]): Async<T> {
  const [s, setS] = useState<Async<T>>({ loading: true });
  useEffect(() => {
    let live = true;
    setS((p) => ({ data: p.data, loading: true }));
    load().then(
      (data) => live && setS({ data, loading: false }),
      (e: unknown) => live && setS({ error: e instanceof Error ? e.message : String(e), loading: false }),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, key);
  return s;
}

/** Run promise-returning jobs with at most `n` in flight. */
export async function pool<T, R>(items: T[], n: number, fn: (x: T) => Promise<R>): Promise<(R | undefined)[]> {
  const out: (R | undefined)[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          out[i] = await fn(items[i]);
        } catch {
          out[i] = undefined;
        }
      }
    }),
  );
  return out;
}
