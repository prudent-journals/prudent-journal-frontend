'use client';

import { ReactNode } from 'react';
import { AlertTriangle, Loader2, LucideIcon, X } from 'lucide-react';
import { Bulk } from '@/lib/use-bulk';
import { cn } from '@/lib/utils';

/** Row checkbox. The label gives it a full size tap target on a phone. */
export function SelectBox({
  checked, onChange, label, disabled, showLabel,
}: {
  checked: boolean; onChange: () => void; label: string; disabled?: boolean; showLabel?: boolean;
}) {
  return (
    <label className={cn(
      'inline-flex items-center justify-center gap-2 min-w-[2.75rem] min-h-[2.75rem] flex-shrink-0',
      disabled ? 'cursor-not-allowed' : 'cursor-pointer',
    )}>
      <input
        type="checkbox"
        aria-label={showLabel ? undefined : label}
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        className="w-4 h-4 accent-navy-900 disabled:opacity-30"
      />
      {showLabel && <span className="font-sans text-sm text-navy-600">{label}</span>}
    </label>
  );
}

/** Why some records were left alone by the last bulk action. */
export function BulkFailures({ bulk }: { bulk: Bulk }) {
  if (!bulk.failures.length) return null;
  return (
    <div role="alert" className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-5">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="font-sans font-semibold text-sm text-navy-900">
            {bulk.failures.length} skipped
          </p>
          <ul className="mt-2 space-y-1.5 max-h-60 overflow-y-auto font-sans text-sm text-navy-600">
            {bulk.failures.map((f) => (
              <li key={f.id} className="break-words">
                <span className="font-medium text-navy-800">{f.label}</span>: {f.reason}
              </li>
            ))}
          </ul>
        </div>
        <button type="button" onClick={bulk.dismissFailures} aria-label="Dismiss"
          className="p-3 -m-2 text-navy-400 hover:text-navy-800">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

export function BulkButton({
  icon: Icon, children, onClick, danger, disabled,
}: {
  icon: LucideIcon; children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled}
      className={cn(
        'inline-flex items-center gap-2 px-3 min-h-[2.75rem] rounded-xl text-sm font-medium transition-colors',
        'disabled:opacity-40 disabled:cursor-not-allowed',
        danger ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-navy-800 text-parchment-50 hover:bg-navy-700',
      )}>
      <Icon className="w-4 h-4" /> {children}
    </button>
  );
}

/** A dropdown that acts as soon as something is picked, then resets itself. */
export function BulkSelect({
  label, options, onPick,
}: {
  label: string; options: { value: string; label: string }[]; onPick: (value: string) => void;
}) {
  return (
    <select aria-label={label} value="" onChange={(e) => e.target.value && onPick(e.target.value)}
      className="min-h-[2.75rem] max-w-[12rem] rounded-xl bg-navy-800 text-parchment-50 text-sm px-3 border-0 cursor-pointer">
      <option value="">{label}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

/** Floating actions, shown while anything is selected. Place it last on the page. */
export default function BulkBar({ bulk, children }: { bulk: Bulk; children: ReactNode }) {
  if (!bulk.count) return null;
  return (
    <>
      {/* Lets the last row scroll clear of the bar. */}
      <div className="h-40 md:h-24" aria-hidden="true" />
      <div role="region" aria-label="Bulk actions"
        className="fixed bottom-4 inset-x-4 md:left-[17rem] z-20 rounded-2xl bg-navy-900 text-parchment-50 shadow-lg p-3">
        <fieldset disabled={bulk.busy} className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="px-2 font-sans text-sm font-medium inline-flex items-center gap-2" aria-live="polite">
            {bulk.busy && <Loader2 className="w-4 h-4 animate-spin" />}
            {bulk.count} selected
          </span>
          {children}
          <button type="button" onClick={bulk.clear}
            className="ml-auto inline-flex items-center gap-1.5 px-3 min-h-[2.75rem] rounded-xl text-sm text-parchment-300 hover:text-white">
            <X className="w-4 h-4" /> Clear
          </button>
        </fieldset>
      </div>
    </>
  );
}
