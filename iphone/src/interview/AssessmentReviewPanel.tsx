import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { assessmentReviewStore, type AssessmentReviewPair } from './assessmentReview';
import { ArrowLeft, Pencil } from '../BrandIcons';
import { Sheet } from '../community/Sheet';
import { feedback } from '../feedback/haptics';
import './assessment-review.css';

type Review = Record<string, { signature: string; time: number }>;
type ReviewState = { scope: string; entries: Review };

export function useAssessmentReviews(owner: string, version: string, pairs: readonly AssessmentReviewPair[]) {
  const scope = owner + ':' + version;
  const persisted = assessmentReviewStore.available(owner);
  const [saved, setSaved] = useState<ReviewState>(() => ({ scope: persisted ? '' : scope, entries: {} }));
  const [busy, setBusy] = useState<{ scope: string; topic: string }>();
  const [failure, setFailure] = useState<{ scope: string; topic: string }>();
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const inFlight = useRef<{ scope: string; topic: string }>(undefined);
  const signatures = JSON.stringify(Object.fromEntries(pairs.map(pair => [pair.topic, pair.signature])));
  const ready = saved.scope === scope;

  useEffect(() => {
    let active = true;
    if (!persisted) setSaved({ scope, entries: {} });
    else void assessmentReviewStore.read(owner, version).then(
      entries => { if (active) setSaved({ scope, entries: entries ?? {} }); },
      () => { if (active) setSaved({ scope, entries: {} }); },
    );
    return () => { active = false; };
  }, [scope, owner, version, persisted]);

  useEffect(() => {
    if (saved.scope !== scope) return;
    const current: Record<string, string> = JSON.parse(signatures);
    const entries = Object.fromEntries(Object.entries(saved.entries).filter(([topic, entry]) =>
      !current[topic] || current[topic] === entry.signature));
    if (Object.keys(entries).length === Object.keys(saved.entries).length) return;
    setSaved({ scope, entries });
    if (persisted) void assessmentReviewStore.discardChanged(owner, version, current).catch(() => {});
  }, [signatures, saved, scope, owner, version, persisted]);

  async function keep(pair: AssessmentReviewPair) {
    if (!ready || inFlight.current?.scope === scope) return false;
    const request = { scope, topic: pair.topic };
    inFlight.current = request;
    setBusy(request);
    setFailure(undefined);
    try {
      const entry = persisted
        ? await assessmentReviewStore.keep(owner, version, pair)
        : { signature: pair.signature, time: Date.now() };
      if (!entry) throw new Error('Assessment review storage is unavailable');
      if (currentScope.current === scope) setSaved(previous => previous.scope === scope
        ? { scope, entries: { ...previous.entries, [pair.topic]: entry } } : previous);
      return currentScope.current === scope;
    } catch {
      if (currentScope.current === scope) setFailure(request);
      return false;
    } finally {
      if (inFlight.current === request) {
        inFlight.current = undefined;
        setBusy(undefined);
      }
    }
  }

  return {
    keep,
    outstanding: ready ? pairs.filter(pair => pair.differs && pair.signature !== saved.entries[pair.topic]?.signature) : [],
    busy: busy?.scope === scope ? busy.topic : undefined,
    failure: failure?.scope === scope ? failure.topic : undefined,
  };
}

export function AssessmentReview({ review, disabled, edit, onKept }: {
  review: ReturnType<typeof useAssessmentReviews>;
  disabled: boolean;
  edit: (id: string) => void;
  onKept: () => void;
}) {
  const [activeTopic, setActiveTopic] = useState<string>();
  const restoreAfterKeep = useRef(false);
  const active = review.outstanding.find(pair => pair.topic === activeTopic);
  const busy = Boolean(review.busy);
  const title = (pair: AssessmentReviewPair) => pair.topic === 'children_plan'
    ? 'نراجع اختيارين عن الإنجاب؟'
    : `نراجع اختيارين عن ${pair.label}؟`;

  useLayoutEffect(() => {
    if (activeTopic || !restoreAfterKeep.current) return;
    restoreAfterKeep.current = false;
    onKept();
  }, [activeTopic, onKept]);

  return <>
    {review.outstanding.map(pair => <div key={pair.topic} className="wi-answer-difference">
      <button type="button" className="wi-difference-trigger" aria-haspopup="dialog" aria-expanded={pair === active}
        disabled={disabled || busy} onClick={event => {
          event.currentTarget.focus({preventScroll: true});
          setActiveTopic(pair.topic);
        }}>
        <strong>{title(pair)}</strong><ArrowLeft size={16} aria-hidden="true"/>
      </button>
    </div>)}
    {active && <Sheet title={title(active)} onClose={() => setActiveTopic(undefined)} className="wi-context-sheet wi-resolution-sheet"
      localBack swipeToDismiss dismissDisabled={busy}>
      <div className="wi-context-sheet-body">
        <p>تقدر تحتفظ بالاختيارين أو تعدّل أي واحد قبل الاعتماد.</p>
        <div className="wi-resolution-choices">
          {[
            {id: active.ownId, label: 'اختيارك', value: active.own},
            {id: active.partnerId, label: 'تفضيلك في الشريك', value: active.partner},
          ].map(({id, label, value}) => <button type="button" key={id} disabled={disabled || busy} onClick={() => {
            setActiveTopic(undefined);
            edit(id);
          }}>
            <span><small>{label}</small><strong>{value}</strong></span><Pencil size={17} aria-hidden="true"/>
          </button>)}
        </div>
      </div>
      <div className="wi-resolution-actions">
        {review.failure === active.topic && <p role="alert">تعذّر حفظ تأكيدك. تقدر تحاول مرة ثانية.</p>}
        <button type="button" className="wi-button wi-button-primary wi-wide" disabled={disabled || busy}
          onClick={() => void review.keep(active).then(kept => {
            if (!kept) return;
            restoreAfterKeep.current = true;
            feedback('selection');
            setActiveTopic(undefined);
          })}>
          {busy ? 'جارٍ الحفظ…' : 'أحتفظ بالاختيارين'}
        </button>
      </div>
    </Sheet>}
  </>;
}
