import { useState } from 'react';
import { heardAbout, heardAboutOptions, rememberHeardAbout, syncAcquisition, type HeardAbout } from '../growth';
import './leave-reason.css';

/** One optional tap on the final review: how did you hear about Wudayn? */
export function HeardAboutChips({ live }: { live: boolean }) {
  const [value, setValue] = useState<HeardAbout | null>(() => heardAbout());
  function choose(next: HeardAbout) {
    setValue(next); rememberHeardAbout(next);
    if (live) void syncAcquisition();
  }
  return <fieldset className="wd-leave-reason wd-heard-about">
    <legend>كيف عرفت عن وُدَين؟ <small>اختياري</small></legend>
    <div>{heardAboutOptions.map(([code, label]) => <button key={code} type="button" aria-pressed={value === code} onClick={() => choose(code)}>{label}</button>)}</div>
  </fieldset>;
}
