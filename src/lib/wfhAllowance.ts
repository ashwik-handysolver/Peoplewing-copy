// The dashboard's core load already reads this member's yearly WFH allowance
// row. Secondary widgets may reuse that row instead of re-reading it, but only
// when it belongs to the exact same member and the exact same year.

export interface RememberedAllowance<T = any> {
  userId: string;
  year: number;
  data: T;
}

/**
 * Returns the remembered allowance row, or `undefined` when it cannot be
 * reused (nothing remembered yet, or it belongs to another member or year).
 * A remembered "no allowance row" is `{ data: null }`, which is reusable.
 */
export function reusableAllowance<T>(
  remembered: RememberedAllowance<T> | null | undefined,
  userId: string,
  year: number,
): { data: T } | undefined {
  if (!remembered) return undefined;
  if (remembered.userId !== userId) return undefined;
  if (remembered.year !== year) return undefined;
  return { data: remembered.data };
}
