import type {LunaResults} from './lunaSearchClient';

// What Luna understood from a search, as parts the member can remove or loosen without a new request.
export type LunaOptions = LunaResults['options'];
type Kind = 'must' | 'prefer' | 'exclude';
type Criterion = {kind:Kind; field?:string; terms:string[]; label?:string};
export type PlanChip = {
  key:string; label:string; kind:Kind;
  /** The same search without this part. */
  without:LunaOptions;
  /** The same search with this condition kept as a preference that only affects order. */
  softened?:LunaOptions;
};
export type ViewerSearchProfile = {scope:string; gender?:'man'|'woman'; city?:string; interests:string[]};

const numbers = new Intl.NumberFormat('ar-SA', {numberingSystem:'arab', useGrouping:false});
const smoking: Record<string,string> = {never:'لا يدخن', cigarettes:'يدخن السجائر', vape:'يستخدم الفيب', shisha:'يدخن الشيشة', sometimes:'يدخن أحيانًا', yes:'يدخن'};
const marital: Record<string,string> = {never_married:'لم يسبق له الزواج', divorced:'مطلّق', widowed:'أرمل', married:'متزوج'};
const criterion = (value:unknown): value is Criterion => Boolean(value) && typeof value === 'object'
  && ['must','prefer','exclude'].includes((value as Criterion).kind) && Array.isArray((value as Criterion).terms);

function ageLabel(min:unknown, max:unknown) {
  const lo = typeof min === 'number' ? numbers.format(min) : null, hi = typeof max === 'number' ? numbers.format(max) : null;
  return lo && hi ? `العمر من ${lo} إلى ${hi}` : lo ? `العمر ${lo} فأكثر` : `العمر حتى ${hi}`;
}

/** Each part of the plan, in the order Luna applied it, with the edited searches it leads to. */
export function planChips(options:LunaOptions): PlanChip[] {
  const fields = options.lunaFields ?? {}, luna = options.luna ?? [];
  const base = (lunaFields:Record<string,unknown>, list:unknown[]): LunaOptions => ({...options, lunaFields, luna:list, offset:0});
  const chips: PlanChip[] = [];
  const top = (key:string, label:string, drop:string[], soft:Criterion) => {
    const rest = Object.fromEntries(Object.entries(fields).filter(([name]) => !drop.includes(name)));
    chips.push({key, label, kind:'must', without:base(rest, luna), softened:base(rest, [...luna, soft])});
  };
  if (fields.minAge != null || fields.maxAge != null) {
    const label = ageLabel(fields.minAge, fields.maxAge);
    top('age', label, ['minAge','maxAge'], {field:'age', kind:'prefer', label, terms:[`${fields.minAge ?? 18}..${fields.maxAge ?? 110}`]});
  }
  if (typeof fields.city === 'string') top('city', `من ${fields.city}`, ['city'], {field:'city', kind:'prefer', label:`من ${fields.city}`, terms:[fields.city]});
  if (typeof fields.smoking === 'string') top('smoking', smoking[fields.smoking] ?? 'التدخين', ['smoking'],
    {field:'smoking', kind:'prefer', label:smoking[fields.smoking] ?? 'التدخين', terms:[fields.smoking]});
  if (typeof fields.maritalStatus === 'string') top('maritalStatus', marital[fields.maritalStatus] ?? 'الحالة الاجتماعية', ['maritalStatus'],
    {field:'maritalStatus', kind:'prefer', label:marital[fields.maritalStatus] ?? 'الحالة الاجتماعية', terms:[fields.maritalStatus]});
  luna.forEach((item, index) => {
    if (!criterion(item)) return;
    const label = (typeof item.label === 'string' && item.label.trim()) || item.terms.slice(0, 2).join('، ');
    if (!label) return;
    const others = luna.filter((_, position) => position !== index);
    chips.push({key:'luna-' + index, label, kind:item.kind, without:base(fields, others),
      ...(item.kind === 'must' && {softened:base(fields, luna.map((other, position) => position === index ? {...item, kind:'prefer'} : other))})});
  });
  return chips;
}

export const planIsEmpty = (options:LunaOptions) => !Object.values(options.lunaFields ?? {}).some(value => value != null) && !(options.luna ?? []).length;

/** Ways to loosen a search that found nobody, most specific first. */
export function relaxations(options:LunaOptions): {key:string; label:string; action:'soften'|'remove'; options:LunaOptions}[] {
  const strict = planChips(options).filter(chip => chip.kind !== 'prefer');
  const single = strict.slice(0, 4).map(chip => chip.softened
    ? {key:chip.key, label:chip.label, action:'soften' as const, options:chip.softened}
    : {key:chip.key, label:chip.label, action:'remove' as const, options:chip.without});
  if (strict.length < 2) return single;
  // Every condition becomes a preference: the closest people first, nobody hidden.
  let all = options;
  for (;;) {
    const next = planChips(all).find(chip => chip.kind !== 'prefer');
    if (!next) break;
    all = next.softened ?? next.without;
  }
  return [...single, {key:'all', label:'كل الشروط', action:'soften', options:all}];
}

/** Opening ideas written from the member's own profile; each is a sentence they can edit before searching. */
export function lunaStarters(viewer:ViewerSearchProfile|undefined, family = false): string[] {
  // The partner is addressed in the grammatical gender opposite the member's.
  const she = viewer?.gender === 'man', known = viewer?.gender !== undefined && !family;
  const likes = she ? 'تحب' : 'يحب', calm = she ? 'هادية وتحب' : 'هادي ويحب', plans = she ? 'تهتم بأهلها وتخطط' : 'يهتم بأهله ويخطط';
  const [first, second] = viewer?.interests ?? [];
  const ideas: string[] = [];
  if (!family && viewer?.interests.length) ideas.push('يشاركني اهتماماتي وتوافقنا عالي');
  if (!family && viewer?.city && first && known) ideas.push(`من مدينتي و${likes} ${first}`);
  else if (!family && viewer?.city) ideas.push('من نفس مدينتي ومتاح للتعارف');
  ideas.push(known ? `${calm} الجلسات الصغيرة` : 'شخص هادئ يحب الجلسات الصغيرة');
  if (second && known) ideas.push(`${likes} ${second} و${she ? 'موثّقة' : 'موثّق'} الهوية`);
  ideas.push(known ? `${plans} من بدري` : 'شخص يهتم بأهله ويخطط من بدري');
  ideas.push('متصل الآن وتوافقنا فوق ٨٠٪');
  return [...new Set(ideas)].slice(0, 4);
}

// Recent searches stay on this device. Each keeps Luna's plan, so opening one again reads fresh
// results without a new request to Luna and without using one of the day's searches.
export type RecentSearch = {query:string; luna:unknown[]; lunaFields:Record<string,unknown>; at:number};
const recentKey = (scope:string) => `wudayn:luna-recent:${scope}`;
export function readRecent(scope:string|undefined): RecentSearch[] {
  if (!scope) return [];
  try {
    const stored = JSON.parse(localStorage.getItem(recentKey(scope)) ?? '[]');
    if (!Array.isArray(stored)) return [];
    return stored.filter((item): item is RecentSearch => typeof item?.query === 'string' && item.query.length >= 3 && item.query.length <= 600
      && Array.isArray(item.luna) && item.luna.length <= 10 && Boolean(item.lunaFields) && typeof item.lunaFields === 'object'
      && typeof item.at === 'number').slice(0, 4);
  } catch { return []; }
}
/** Saves a search under its words. An edited plan carries its edit in the words and replaces the plan it came from. */
export function rememberSearch(scope:string|undefined, query:string, options:LunaOptions, replaces?:string) {
  if (!scope || planIsEmpty(options)) return;
  try {
    const key = recentKey(scope), stored = JSON.parse(localStorage.getItem(key) ?? '[]');
    const kept = (Array.isArray(stored) ? stored : []).filter(item => item?.query !== query && item?.query !== replaces).slice(0, 5);
    localStorage.setItem(key, JSON.stringify([{query, luna:options.luna, lunaFields:options.lunaFields, at:Date.now()}, ...kept]));
  } catch { /* storage is optional */ }
}
export function forgetSearches(scope:string|undefined) {
  if (!scope) return;
  try { localStorage.removeItem(recentKey(scope)); } catch { /* storage is optional */ }
}
