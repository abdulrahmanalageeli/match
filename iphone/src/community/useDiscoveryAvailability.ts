import { useEffect, useState } from 'react';
import type { CommunitySource, SeriousnessAgreement, StepProgress } from './data';
import { nextStepState, type NextStepState } from './nextStepModel';

const unloaded: NextStepState = { loaded: false, acceptedCount: 0, exclusive: false, pendingIncomingCount: 0 };

export function useDiscoveryAvailability(source: CommunitySource, browsing: boolean) {
  const [availability, setAvailability] = useState(unloaded);
  useEffect(() => {
    if (!browsing) return;
    let active = true, fetching = false, queued = false;
    setAvailability(unloaded);
    async function refresh() {
      if (document.hidden || !navigator.onLine) return;
      if (fetching) { queued = true; return; }
      fetching = true;
      try {
        const connections = await source.inbox();
        const accepted = connections.filter(c => c.status === 'accepted');
        const details = await Promise.all(accepted.map(async c => {
          const [agreement, progress] = await Promise.allSettled([source.agreement?.(c.id), source.progress?.(c.id)]);
          return { id: c.id, agreement: agreement.status === 'fulfilled' ? agreement.value : undefined, progress: progress.status === 'fulfilled' ? progress.value : undefined };
        }));
        if (!active) return;
        setAvailability(nextStepState({ connections,
          agreements: new Map(details.flatMap(d => d.agreement ? [[d.id, d.agreement] as [string, SeriousnessAgreement]] : [])),
          progress: new Map(details.flatMap(d => d.progress ? [[d.id, d.progress] as [string, StepProgress]] : [])),
        }));
      } catch { if (active) setAvailability(unloaded); }
      finally { fetching = false; if (active && queued) { queued = false; void refresh(); } }
    }
    void refresh();
    const unwatch = source.watch(() => void refresh());
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => { active = false; unwatch(); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('online', refresh); };
  }, [source, browsing]);
  return availability;
}
