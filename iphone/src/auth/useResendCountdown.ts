import { useEffect, useState } from 'react';

/** iOS can suspend the page while the member reads a message. */
export function useResendCountdown(deadline: number) {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    if (!deadline) { setRemaining(0); return; }
    let timer: number | undefined;
    function stop() {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pageshow', sync);
    }
    function sync() {
      window.clearTimeout(timer);
      const ms = Math.max(0, deadline - Date.now());
      setRemaining(Math.ceil(ms / 1000));
      if (ms === 0) stop();
      else if (!document.hidden) timer = window.setTimeout(sync, (ms - 1) % 1000 + 1);
    }
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pageshow', sync);
    sync();
    return stop;
  }, [deadline]);
  return remaining;
}
