import { useEffect, useRef, useState } from 'react';
import { BookOpen, Feather, HeartHandshake, Mail, MessageCircle, Route, Send } from "../BrandIcons";
import type { CommunitySource, SeriousnessAgreement, StepProgress } from './data';
import { MotionPressButton, MotionReveal } from '../motion/Reanimated';
import { chooseNextStep, nextStepState, type NextStepAssessment, type NextStepSnapshot, type NextStepState } from './nextStepModel';
import './next-step.css';
import {useMembershipAccess} from '../membership/access';

const compactLabels = {
  request: 'الدعوة', message: 'الرسائل', journey: 'المسار', agreement: 'الميثاق',
  assessment: 'بيننا', capacity: 'الحديث', start: 'الحديث', waiting: 'طلبي',
};

export function NextStep({ source, assessment, onAssessment, onRequest, onConversation, onStateChange }: {
  source: CommunitySource;
  assessment?: NextStepAssessment;
  onAssessment?: () => void;
  onRequest: (id: string) => void;
  onConversation: (id: string, panel?: 'agreement'|'journey') => void;
  onStateChange?: (state: NextStepState) => void;
}) {
  const [snapshot, setSnapshot] = useState<NextStepSnapshot | null>(null);
  const reportState = useRef(onStateChange); reportState.current = onStateChange;
  useEffect(() => {
    let active = true, fetching = false, queued = false;
    setSnapshot(null);
    reportState.current?.({ loaded: false, acceptedCount: 0, exclusive: false, pendingIncomingCount: 0 });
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
        const next = { connections, requiresAgreement: Boolean(source.agreement),
          agreements: new Map(details.flatMap(d => d.agreement ? [[d.id, d.agreement] as [string, SeriousnessAgreement]] : [])),
          progress: new Map(details.flatMap(d => d.progress ? [[d.id, d.progress] as [string, StepProgress]] : [])),
        };
        setSnapshot(next); reportState.current?.(nextStepState(next));
      } catch { if (active) { setSnapshot(null); reportState.current?.({ loaded: false, acceptedCount: 0, exclusive: false, pendingIncomingCount: 0 }); } }
      finally { fetching = false; if (active && queued) { queued = false; void refresh(); } }
    }
    void refresh();
    const unwatch = source.watch(() => void refresh());
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    return () => { active = false; unwatch(); document.removeEventListener('visibilitychange', refresh); window.removeEventListener('online', refresh); };
  }, [source]);
  const {premium,connectionLimit}=useMembershipAccess();
  const next = snapshot && chooseNextStep(snapshot, onAssessment ? assessment : undefined, connectionLimit??(premium?2:1));
  if (!next) return null;
  const showAgreement = next.agreementPeer !== undefined;
  const Icon = next.kind === 'assessment' ? BookOpen : next.kind === 'agreement' || showAgreement ? Feather : next.kind === 'journey' ? Route
    : next.kind === 'capacity' ? HeartHandshake : next.kind === 'waiting' ? Send : next.kind === 'request' ? Mail : MessageCircle;
  const open = () => {
    if (next.target === 'assessment') onAssessment?.();
    else if (next.connectionId && next.target === 'request') onRequest(next.connectionId);
    else if (next.connectionId && showAgreement) onConversation(next.connectionId, 'agreement');
    else if (next.connectionId) onConversation(next.connectionId, next.kind==='agreement'||next.kind==='journey' ? next.kind : undefined);
  };
  const label = showAgreement ? `ميثاق التعارف${next.agreementPeer ? ` مع ${next.agreementPeer}` : ''}` : next.action;
  const fullLabel = showAgreement ? `عرض ${label}` : label;
  return <MotionReveal key={next.key} className="df-next-step" duration={180} distance={0}>
    <MotionPressButton className="df-next-step-action" type="button" onClick={open} aria-label={fullLabel} title={fullLabel}>
      <Icon size={17} strokeWidth={1.75} aria-hidden="true"/>
      <span className="df-next-step-label">{label}</span>
      <span className="df-next-step-short">{showAgreement ? compactLabels.agreement : compactLabels[next.kind]}</span>
    </MotionPressButton>
  </MotionReveal>;
}
