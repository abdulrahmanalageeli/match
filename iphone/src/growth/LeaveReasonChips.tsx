import { leaveReasonOptions } from '../growth';
import './leave-reason.css';

/** Optional, one tap, never required to continue. Stored without the account. */
export function LeaveReasonChips({ kind, value, onChange, disabled }: { kind: 'delete' | 'pause'; value: string | null; onChange: (value: string | null) => void; disabled?: boolean }) {
  return <fieldset className="wd-leave-reason" disabled={disabled}>
    <legend>{kind === 'delete' ? 'تحب تخبرنا ليش؟' : 'وش السبب؟'} <small>اختياري</small></legend>
    <div>{leaveReasonOptions[kind].map(([code, label]) => <button key={code} type="button" aria-pressed={value === code}
      onClick={() => onChange(value === code ? null : code)}>{label}</button>)}</div>
  </fieldset>;
}
