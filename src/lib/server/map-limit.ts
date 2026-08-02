export const DEFAULT_ITEM_CONCURRENCY = 2;
export const MAX_ITEM_CONCURRENCY = 4;

export function normalizeItemConcurrency(value: string | number | undefined): number {
  if (value === undefined || value === "") return DEFAULT_ITEM_CONCURRENCY;
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 1) return DEFAULT_ITEM_CONCURRENCY;
  return Math.min(Math.trunc(parsed), MAX_ITEM_CONCURRENCY);
}

/**
 * Runs at most four tasks at once and returns results in input order.
 * The returned promise rejects as soon as a mapper rejects and no new work is
 * scheduled after that failure. Already-running tasks are allowed to settle.
 */
export function mapLimit<T, R>(
  values: readonly T[],
  concurrency: string | number | undefined,
  mapper: (value: T, index: number) => Promise<R> | R,
): Promise<R[]> {
  const limit = normalizeItemConcurrency(concurrency);

  return new Promise<R[]>((resolve, reject) => {
    if (values.length === 0) {
      resolve([]);
      return;
    }

    const results = new Array<R>(values.length);
    let nextIndex = 0;
    let active = 0;
    let completed = 0;
    let settled = false;

    const schedule = () => {
      while (!settled && active < limit && nextIndex < values.length) {
        const index = nextIndex;
        nextIndex += 1;
        active += 1;

        Promise.resolve()
          .then(() => mapper(values[index], index))
          .then(
            (result) => {
              active -= 1;
              if (settled) return;
              results[index] = result;
              completed += 1;
              if (completed === values.length) {
                settled = true;
                resolve(results);
                return;
              }
              schedule();
            },
            (error: unknown) => {
              active -= 1;
              if (settled) return;
              settled = true;
              reject(error);
            },
          );
      }
    };

    schedule();
  });
}
