'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import { BulkFailure, BulkResult } from '@/types';
import { getErrorMessage } from '@/lib/utils';

// The most ids the API accepts in one bulk request. Longer selections are sent
// in batches.
const BATCH = 200;

/**
 * Selection and bulk actions for one admin list.
 *
 * `visibleIds` is what is on screen now. Only selected rows that are also
 * visible count, so changing a filter can never leave an action pointed at
 * something the administrator can no longer see.
 */
export function useBulk(visibleIds: number[], reload: () => unknown) {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState<BulkFailure[]>([]);

  const ids = visibleIds.filter((id) => selected.has(id));
  const allSelected = visibleIds.length > 0 && ids.length === visibleIds.length;

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const clear = () => setSelected(new Set());
  const toggleAll = () => (allSelected ? clear() : setSelected(new Set(visibleIds)));

  /** `done` completes the sentence "3 ...", such as "deleted". */
  const run = async (
    request: (ids: number[]) => Promise<{ data: BulkResult }>,
    done: string,
    targets: number[] = ids,
  ) => {
    if (!targets.length || busy) return;
    setBusy(true);
    setFailures([]);
    let ok = 0;
    const failed: BulkFailure[] = [];
    try {
      for (let i = 0; i < targets.length; i += BATCH) {
        const { data } = await request(targets.slice(i, i + BATCH));
        ok += data.succeeded.length;
        failed.push(...data.failed);
      }
      clear();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      if (ok) toast.success(`${ok} ${done}`);
      if (failed.length) toast.error(`${failed.length} skipped, see the reasons on the page`);
      setFailures(failed);
      await reload();
      setBusy(false);
    }
  };

  return {
    ids, count: ids.length, busy, failures, allSelected,
    isSelected: (id: number) => selected.has(id),
    toggle, toggleAll, clear, run,
    dismissFailures: () => setFailures([]),
  };
}

export type Bulk = ReturnType<typeof useBulk>;

/** Asks before something irreversible, naming what is about to go. */
export function confirmBulk(question: string, names: string[], consequence: string): boolean {
  const shown = names.slice(0, 8).map((n) => `- ${n}`);
  if (names.length > shown.length) shown.push(`...and ${names.length - shown.length} more`);
  return window.confirm(`${question}\n\n${shown.join('\n')}\n\n${consequence}`);
}
