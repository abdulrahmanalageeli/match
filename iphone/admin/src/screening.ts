// Registration screening for staff: turns the stored signals into plain lines, grouped by the
// stage they come from. It is a triage aid. Nothing here approves or rejects an applicant.
export type ScreeningRating = 'strong' | 'mixed' | 'weak' | 'unclear';
export type ScreeningRubric = Record<'intent' | 'concreteness' | 'consistency' | 'effort', { rating: ScreeningRating; quotes: string[]; note?: string }> & {
  redFlags: Array<{ kind: string; quote: string }>;
};
export type RegistrationScreening = {
  agreedAt: string | null; computedAt: string | null; client: Record<string, number>;
  signals: {
    basics?: { name: string | null; throwawayEmail: boolean; linkedAccount: boolean };
    criteria?: { required: number; sameAnswer: string | null };
    readiness?: { nextStep: string | null; family: string | null; timeline: string | null; writtenNextStep: boolean };
    writing?: { contact: Array<{ field: string; kind: string }>; copied: string[]; gibberish?: string[] };
  };
  rubric: ScreeningRubric | null; rubricAt: string | null;
};
export type Finding = { level: 'hold' | 'flag' | 'note' | 'good'; text: string };
export type ScreeningView = { route: 'hold' | 'review' | 'clear'; routeLabel: string; stages: Array<{ id: string; title: string; findings: Finding[] }> };

const number = (value: number) => new Intl.NumberFormat('ar-SA').format(value);
const nameIssues: Record<string, string> = {
  placeholder: 'الاسم يبدو تجريبيًا وليس اسم شخص.', digits: 'الاسم يحتوي أرقامًا.', repeated: 'الاسم حروف مكرّرة.',
  symbols: 'الاسم يحتوي رموزًا أو إيموجي.', too_short: 'الاسم أقصر من أن يكون اسمًا.',
};
const fields: Record<string, string> = { bio: 'النبذة', lookingFor: 'الشريك الذي أتمناه', lifeTogether: 'الحياة التي أتخيلها', valuesStatement: 'ما أقدّره في العلاقة', marriageIntent: 'نية الزواج' };
const contactKinds: Record<string, string> = { number: 'رقم', link: 'رابط أو بريد', handle: 'معرّف حساب', platform: 'اسم منصة تواصل', invitation: 'دعوة للتواصل خارج وُدَين' };
const nextSteps: Record<string, Finding> = {
  soon: { level: 'good', text: 'يقدر يبدأ خطوة رسمية قريبًا.' },
  after_agreement: { level: 'note', text: 'يحتاج الاتفاق على الخطوة والوقت أولًا.' },
  not_yet: { level: 'flag', text: 'لا يقدر يبدأ خطوة رسمية الآن.' },
};
const families: Record<string, Finding> = {
  early: { level: 'good', text: 'يرتاح لإشراك الأهل من البداية.' },
  discuss: { level: 'note', text: 'يتفق على توقيت إشراك الأهل.' },
  later: { level: 'note', text: 'يفضّل وقتًا أطول قبل إشراك الأهل.' },
};
const timelines: Record<string, string> = { within_3_months: 'خلال ٣ أشهر', three_to_six_months: 'خلال ٣–٦ أشهر', six_to_twelve_months: 'خلال ٦–١٢ شهرًا', over_a_year: 'بعد أكثر من سنة' };
export const ratingLabels: Record<ScreeningRating, string> = { strong: 'واضح', mixed: 'متفاوت', weak: 'ضعيف', unclear: 'غير كافٍ للحكم' };
export const rubricLabels = { intent: 'وضوح النية', concreteness: 'خطة محددة', consistency: 'الاتساق بين النموذج والحوار', effort: 'الجهد في الإجابة' } as const;
export const redFlagLabels: Record<string, string> = {
  off_app_contact: 'طلب تواصل خارج وُدَين', money: 'ذكر المال أو طلبه', secret_marriage: 'زواج سري', not_marriage: 'غرض غير الزواج',
  hidden_marriage: 'زواج قائم غير مذكور', other: 'ملاحظة أخرى',
};
// Rushing is a share of the cards answered in under a second, on enough cards to mean something.
const rushed = (fast = 0, total = 0, least = 8) => total >= least && fast / total >= 0.6;

export function screeningView(value: RegistrationScreening): ScreeningView {
  const { basics, criteria, readiness, writing } = value.signals, client = value.client ?? {};
  const first: Finding[] = [], second: Finding[] = [], third: Finding[] = [], fourth: Finding[] = [];
  if (basics?.linkedAccount) first.push({ level: 'hold', text: 'رقم الجوال أو الجهاز مرتبط بحساب موقوف.' });
  if (basics?.name) first.push({ level: 'flag', text: nameIssues[basics.name] ?? 'الاسم يحتاج نظرة.' });
  if (basics?.throwawayEmail) first.push({ level: 'flag', text: 'بريد مؤقت يُستخدم لمرة واحدة.' });
  if ((client.ageEdits ?? 0) >= 3) first.push({ level: 'flag', text: `غيّر تاريخ الميلاد ${number(client.ageEdits)} مرات.` });
  if ((client.statusEdits ?? 0) >= 3) first.push({ level: 'flag', text: `غيّر الحالة الاجتماعية ${number(client.statusEdits)} مرات.` });

  // An app without the counters (older builds, or no record agreement) can't show rushing; say so.
  const timed = typeof client.cards === 'number';
  if (!timed) second.push({ level: 'flag', text: 'لا توجد توقيتات للإجابات (إصدار أقدم من التطبيق)، فلا يُعرف إن كانت الإجابات عشوائية.' });
  if (rushed(client.cardsFast, client.cards)) second.push({ level: 'flag', text: `أجاب عن ${number(client.cardsFast)} من ${number(client.cards)} بطاقة في أقل من ثانية لكل واحدة.` });
  if (rushed(client.criteriaFast, client.criteriaCards, 4)) second.push({ level: 'flag', text: `اختار ${number(client.criteriaFast)} من ${number(client.criteriaCards)} معايير في أقل من ثانية.` });
  if (criteria?.sameAnswer) second.push({ level: 'flag', text: 'اختار الإجابة نفسها في كل عبارات الشخصية.' });
  if ((criteria?.required ?? 0) >= 3) second.push({ level: 'note', text: `${number(criteria!.required)} شروط أساسية: يضيّق الترشيحات، وليس مؤشرًا على الجدية.` });

  if (readiness?.nextStep && nextSteps[readiness.nextStep]) third.push(nextSteps[readiness.nextStep]);
  if (readiness?.family && families[readiness.family]) third.push(families[readiness.family]);
  if (readiness?.timeline && timelines[readiness.timeline]) third.push({ level: 'good', text: `توقيت محدد: ${timelines[readiness.timeline]}.` });
  else if (readiness?.timeline === 'when_ready') third.push({ level: 'note', text: 'التوقيت «حسب التوافق والاستعداد»، بلا مدة محددة.' });
  if (readiness?.writtenNextStep) third.push({ level: 'good', text: 'وصف خطوته القادمة بكلماته في الحوار.' });

  for (const item of writing?.contact ?? []) fourth.push({ level: 'hold', text: `وسيلة تواصل في «${fields[item.field] ?? 'نص الملف'}»: ${contactKinds[item.kind] ?? 'وسيلة تواصل'}.` });
  for (const field of writing?.copied ?? []) fourth.push({ level: 'flag', text: `«${fields[field] ?? 'نص الملف'}» مطابق حرفيًا لنص في ملف عضو آخر.` });
  for (const field of writing?.gibberish ?? []) fourth.push({ level: 'flag', text: `«${fields[field] ?? 'نص الملف'}» حروف مكرّرة أو عشوائية، وليس نصًا.` });
  if ((client.largestPaste ?? 0) >= 300) fourth.push({ level: 'note', text: `لصق نصًا طويلًا دفعة واحدة (${number(client.largestPaste)} حرفًا).` });

  const stages = [
    { id: 'readiness', title: 'الجاهزية', findings: third },
    { id: 'basics', title: 'الأساسيات', findings: first },
    { id: 'criteria', title: 'المعايير والبطاقات', findings: second },
    { id: 'writing', title: 'كتابة الملف', findings: fourth },
  ];
  const all = stages.flatMap(stage => stage.findings), flags = all.filter(item => item.level === 'flag').length;
  const redFlags = value.rubric?.redFlags.length ?? 0;
  // «No notes» needs evidence: device timings and a rated Luna interview. Missing either is not a clean result.
  const complete = timed && !!value.rubric;
  // Several independent notes together (rushing, a fake name, noise text…) are a pattern, not a detail.
  const route = all.some(item => item.level === 'hold') || redFlags || flags >= 3 ? 'hold' : flags || !complete ? 'review' : 'clear';
  return { route, stages, routeLabel: route === 'hold' ? 'يحتاج نظرة قبل القرار' : flags ? 'مراجعة عادية مع ملاحظات'
    : route === 'review' ? 'الفحص غير مكتمل: راجع الطلب بنفسك' : 'لا ملاحظات من الفحص' };
}
