import { privateDraftKeychain } from '../session';
import { draftMemberId, draftTTL } from '../onboarding/vault';

const timingWindows: Readonly<Record<string, string>> = { A: 'A', B: 'B', C: 'C', E: 'AB', F: 'ABC' };
const rule = {
  children_plan: (own: string, partner: string) => ['AB', 'BA'].includes(own + partner),
  wife_work: (own: string, partner: string) => ['AB', 'BA'].includes(own + partner),
  family_authority: (own: string, partner: string) => ['AB', 'BA'].includes(own + partner),
  financial_provision: (own: string, partner: string) => ['AB', 'AC', 'BA', 'CA'].includes(own + partner),
  domestic_labor: (own: string, partner: string) => ['AC', 'CA'].includes(own + partner),
  housing_arrangement: (own: string, partner: string) => /^[ABC]{2}$/.test(own + partner) && own !== partner,
  marriage_timeline: (own: string, partner: string) => {
    const ownWindow = timingWindows[own], partnerWindow = timingWindows[partner];
    return Boolean(ownWindow && partnerWindow && ![...ownWindow].some(window => partnerWindow.includes(window)));
  },
};

type Choices = Readonly<Record<string, readonly string[]>>;
type ReviewField = { id: string; label: string; options: readonly { code: string; label: string }[] };

/** Compare shared decisions only. Different personal behaviors can be complementary. */
export function assessmentReviewPairs(fields: readonly ReviewField[], choices: Choices, unconfirmed: ReadonlySet<string>) {
  const byId = new Map(fields.map(field => [field.id, field]));
  return Object.entries(rule).flatMap(([topic, differs]) => {
    const ownId = `preference:${topic}:self`, partnerId = `preference:${topic}:partner`;
    if (unconfirmed.has(ownId) || unconfirmed.has(partnerId)) return [];
    const ownField = byId.get(ownId), partnerField = byId.get(partnerId);
    const own = ownField?.options.find(option => choices[ownId]?.length === 1 && choices[ownId][0] === option.code);
    const partner = partnerField?.options.find(option => choices[partnerId]?.length === 1 && choices[partnerId][0] === option.code);
    if (!ownField || !own || !partner) return [];
    return [{ topic, ownId, partnerId, label: ownField.label, own: own.label, partner: partner.label,
      signature: own.code + ':' + partner.code, differs: differs(own.code, partner.code) }];
  });
}

export type AssessmentReviewPair = ReturnType<typeof assessmentReviewPairs>[number];
type ReviewEntry = { signature: string; time: number };
type Reviews = Record<string, ReviewEntry>;
type Store = NonNullable<ReturnType<typeof privateDraftKeychain>>;
type Versions = Record<string, Reviews>;

const catalogIds = ['legacy-v0', 'marriage-v1', 'marriage-v2', 'marriage-v3', 'marriage-v4'];
export function createAssessmentReviewStore(getStore: () => Store | null, now = Date.now) {
  const queues = new Map<string, Promise<void>>();
  const keyFor = (owner: string) => 'wudayn.assessment.review.' + owner;
  function run<T>(owner: string, work: (store: Store, key: string) => Promise<T>) {
    const store = getStore();
    if (!store || !draftMemberId.test(owner)) return Promise.resolve(null);
    const task = (queues.get(owner) ?? Promise.resolve()).then(() => work(store, keyFor(owner)));
    const tail = task.then(() => {}, () => {});
    queues.set(owner, tail);
    void tail.then(() => { if (queues.get(owner) === tail) queues.delete(owner); });
    return task;
  }
  async function load(store: Store, key: string): Promise<Versions> {
    const text = await store.read(key);
    const valid: Versions = {};
    if (!text) return valid;
    try {
      const parsed = JSON.parse(text);
      const time = now();
      for (const version of catalogIds) {
        const entries = parsed?.[version];
        for (const [topic, differs] of Object.entries(rule)) {
          const saved = entries?.[topic];
          if (typeof saved?.signature !== 'string' || !/^[A-F]:[A-F]$/.test(saved.signature) ||
              !Number.isFinite(saved.time) || saved.time > time || time - saved.time >= draftTTL) continue;
          const [own, partner] = saved.signature.split(':');
          if (differs(own, partner)) (valid[version] ??= {})[topic] = { signature: saved.signature, time: saved.time };
        }
      }
    } catch { /* A malformed stored review cannot stand in for acknowledgment. */ }
    return valid;
  }
  return {
    available: (owner: string) => draftMemberId.test(owner) && Boolean(getStore()),
    read(owner: string, version: string) {
      return run(owner, async (store, key) => (await load(store, key))[version] ?? {});
    },
    keep(owner: string, version: string, pair: AssessmentReviewPair) {
      return run(owner, async (store, key) => {
        const current = await load(store, key);
        const stamp = { signature: pair.signature, time: now() };
        (current[version] ??= {})[pair.topic] = stamp;
        await store.write(key, JSON.stringify(current));
        return stamp;
      });
    },
    discardChanged(owner: string, version: string, signatures: Readonly<Record<string, string>>) {
      return run(owner, async (store, key) => {
        const current = await load(store, key);
        const entries = current[version];
        if (!entries) return;
        let changed = false;
        for (const [topic, entry] of Object.entries(entries)) {
          if (signatures[topic] && signatures[topic] !== entry.signature) {
            delete entries[topic];
            changed = true;
          }
        }
        if (changed) await store.write(key, JSON.stringify(current));
      });
    },
    clear(owner: string) { return run(owner, (store, key) => store.remove(key)); },
  };
}

export const assessmentReviewStore = createAssessmentReviewStore(privateDraftKeychain);
