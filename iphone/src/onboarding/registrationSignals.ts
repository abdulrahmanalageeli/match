// Interaction counts kept on the device during registration and sent with the application once
// the member agrees to the record. Counts only: no text, no answers. Staff read them as
// indications (rushing through cards, a pasted block), never as proof.
export const REGISTRATION_RECORD_VERSION = 'registration-record-v1';
export const registrationRecordAgreement = {
  title: 'أوافق على حفظ بيانات طلبي لمراجعته',
  detail: 'يحفظ وُدَين كل ما أدخلته في التسجيل وحواري مع لونا، وطريقة تعبئتي للطلب، ليراجع الفريق الطلب ويدقّقه ويحسّن الخدمة. لا يظهر هذا لأي عضو.',
  familyDetail: 'يحفظ وُدَين كل ما أُدخل في التسجيل والحوار مع لونا، وطريقة تعبئة الطلب، ليراجع الفريق الطلب ويدقّقه ويحسّن الخدمة. لا يظهر هذا لأي عضو.',
  missing: 'وافق على حفظ بيانات طلبك لمراجعته قبل الإرسال.',
};

type Stored = { ageEdits: number; statusEdits: number; criteria: number[]; cards: number[]; pastes: number; largestPaste: number };
export type RegistrationSignals = Partial<Record<'ageEdits' | 'statusEdits' | 'criteriaCards' | 'criteriaFast' | 'cards' | 'cardsFast' | 'cardsMedianMs' | 'pastes' | 'largestPaste', number>>;
const FAST_MS = 1000, MAX_TIMES = 120, LARGE_PASTE = 80;
const key = (owner: string) => 'wudayn:registration-signals:' + owner;
const empty = (): Stored => ({ ageEdits: 0, statusEdits: 0, criteria: [], cards: [], pastes: 0, largestPaste: 0 });
const whole = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
const times = (value: unknown) => Array.isArray(value) ? value.slice(-MAX_TIMES).map(whole) : [];

function read(owner: string): Stored {
  try {
    const saved = JSON.parse(localStorage.getItem(key(owner)) ?? 'null');
    if (!saved || typeof saved !== 'object') return empty();
    return { ageEdits: whole(saved.ageEdits), statusEdits: whole(saved.statusEdits), criteria: times(saved.criteria), cards: times(saved.cards),
      pastes: whole(saved.pastes), largestPaste: whole(saved.largestPaste) };
  } catch { return empty(); }
}
function change(owner: string | undefined, apply: (value: Stored) => void) {
  if (!owner) return;
  const value = read(owner);
  apply(value);
  try { localStorage.setItem(key(owner), JSON.stringify(value)); } catch { /* Private mode or a full store: the counters are optional. */ }
}

/** The birth date or marital status was changed after it had been answered. */
export function noteIdentityEdit(owner: string | undefined, field: 'age' | 'status') {
  change(owner, value => { if (field === 'age') value.ageEdits++; else value.statusEdits++; });
}
/** One card answered, with the time it was on screen. */
export function noteCard(owner: string | undefined, kind: 'criteria' | 'cards', ms: number) {
  if (!Number.isFinite(ms) || ms < 0) return;
  change(owner, value => { value[kind] = [...value[kind], Math.min(Math.round(ms), 600000)].slice(-MAX_TIMES); });
}
/** A block of text pasted into a writing field. Short pastes (a word, a city) are not counted. */
export function notePaste(owner: string | undefined, length: number) {
  if (length < LARGE_PASTE) return;
  change(owner, value => { value.pastes++; value.largestPaste = Math.max(value.largestPaste, Math.min(length, 100000)); });
}
export function registrationSignals(owner: string | undefined): RegistrationSignals {
  if (!owner) return {};
  const value = read(owner), sorted = [...value.cards].sort((a, b) => a - b);
  return {
    ...(value.ageEdits ? { ageEdits: value.ageEdits } : {}), ...(value.statusEdits ? { statusEdits: value.statusEdits } : {}),
    ...(value.criteria.length ? { criteriaCards: value.criteria.length, criteriaFast: value.criteria.filter(ms => ms < FAST_MS).length } : {}),
    ...(sorted.length ? { cards: sorted.length, cardsFast: sorted.filter(ms => ms < FAST_MS).length, cardsMedianMs: sorted[Math.floor(sorted.length / 2)] } : {}),
    ...(value.pastes ? { pastes: value.pastes, largestPaste: value.largestPaste } : {}),
  };
}
export function clearRegistrationSignals(owner: string | undefined) {
  if (!owner) return;
  try { localStorage.removeItem(key(owner)); } catch { /* Nothing to clear. */ }
}
