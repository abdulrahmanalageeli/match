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
    identity?: { sharedDevice: number; samePerson: boolean; photoReused: number; networkBurst: number; country: string | null;
      familyManaged: string | null; registrationSeconds: number | null };
  };
  rubric: ScreeningRubric | null; rubricAt: string | null;
  /** Why the database kept the application from approving itself; empty when nothing holds it. */
  holdReasons?: string[];
  /** The first week of the member's own messages, as counts. Null before any chat. */
  conduct?: { messages: number; contact: number; contactKinds: string[]; repeatedOpener: number } | null;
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
export const holdReasonLabels: Record<string, string> = {
  shared_device: 'جهاز مستخدم في حساب آخر', same_person: 'الاسم وتاريخ الميلاد يطابقان حسابًا آخر', photo_reused: 'الصورة مستخدمة في حساب آخر',
  suspended_link: 'مرتبط بحساب موقوف', interview_red_flag: 'ملاحظة حمراء من حوار لونا', warning_pattern: 'ثلاث علامات تحذير أو أكثر معًا',
};
const relations: Record<string, string> = { father: 'الأب', mother: 'الأم', brother: 'الأخ', sister: 'الأخت', relative: 'أحد الأقارب' };
const minutes = (seconds: number) => seconds < 60 ? `${number(seconds)} ثانية` : `${number(Math.round(seconds / 60))} دقيقة`;
// Rushing is a share of the cards answered in under a second, on enough cards to mean something.
const rushed = (fast = 0, total = 0, least = 8) => total >= least && fast / total >= 0.6;

export function screeningView(value: RegistrationScreening): ScreeningView {
  const { basics, criteria, readiness, writing, identity } = value.signals, client = value.client ?? {};
  const first: Finding[] = [], second: Finding[] = [], third: Finding[] = [], fourth: Finding[] = [], links: Finding[] = [], chats: Finding[] = [];
  if (identity) {
    if (identity.sharedDevice > 0) links.push({ level: 'hold', text: identity.sharedDevice === 1 ? 'سُجّل من الجهاز نفسه حساب آخر.' : `سُجّل من الجهاز نفسه ${number(identity.sharedDevice)} حسابات أخرى.` });
    if (identity.samePerson) links.push({ level: 'hold', text: 'الاسم الكامل وتاريخ الميلاد يطابقان حسابًا آخر.' });
    if (identity.photoReused > 0) links.push({ level: 'hold', text: 'الصورة نفسها (أو نسخة معدّلة قليلًا منها) في حساب آخر.' });
    if (identity.networkBurst >= 4) links.push({ level: 'flag', text: `${number(identity.networkBurst)} حسابات أخرى سُجّلت من الشبكة نفسها خلال يوم.` });
    else if (identity.networkBurst > 0) links.push({ level: 'note', text: `حساب آخر سُجّل من الشبكة نفسها خلال يوم (قد يكون من نفس البيت أو العمل).` });
    if (identity.country && identity.country !== 'SA') links.push({ level: 'note', text: `التسجيل من خارج السعودية (${identity.country}). قد يكون مسافرًا أو مقيمًا بالخارج.` });
    if (typeof identity.registrationSeconds === 'number')
      links.push(identity.registrationSeconds < 360
        ? { level: 'flag', text: `أنهى التسجيل كاملًا في ${minutes(identity.registrationSeconds)} فقط، وهذا أسرع من قراءة الأسئلة.` }
        : { level: 'note', text: `مدة التسجيل كاملة: ${minutes(identity.registrationSeconds)}.` });
    if (identity.familyManaged) links.push({ level: 'note', text: `يدير الحساب ${relations[identity.familyManaged] ?? 'أحد الأهل'}؛ تأكد أن الحوار يتكلم عن صاحب الملف.` });
  }
  const conduct = value.conduct;
  if (conduct && conduct.messages > 0) {
    if (conduct.contact > 0) chats.push({ level: 'hold', text: `أرسل وسيلة تواصل خارج وُدَين في ${number(conduct.contact)} رسالة خلال أول أسبوع (${conduct.contactKinds.map(kind => contactKinds[kind] ?? kind).join('، ')}).` });
    if (conduct.repeatedOpener >= 3) chats.push({ level: 'flag', text: `بدأ ${number(conduct.repeatedOpener)} محادثات بالرسالة نفسها حرفيًا.` });
    if (!chats.length) chats.push({ level: 'good', text: `${number(conduct.messages)} رسالة في أول أسبوع، بلا وسائل تواصل خارجية أو رسائل منسوخة.` });
  }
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
    { id: 'identity', title: 'حساب واحد لكل شخص', findings: links },
    { id: 'conduct', title: 'أول أسبوع في المحادثات', findings: chats },
  ].filter(stage => stage.id !== 'conduct' || stage.findings.length);
  const all = stages.flatMap(stage => stage.findings), flags = all.filter(item => item.level === 'flag').length;
  const redFlags = value.rubric?.redFlags.length ?? 0;
  // «No notes» needs evidence: device timings and a rated Luna interview. Missing either is not a clean result.
  const complete = timed && !!value.rubric;
  // Several independent notes together (rushing, a fake name, noise text…) are a pattern, not a detail.
  const route = all.some(item => item.level === 'hold') || redFlags || flags >= 3 || (value.holdReasons?.length ?? 0) > 0 ? 'hold' : flags || !complete ? 'review' : 'clear';
  return { route, stages, routeLabel: route === 'hold' ? 'يحتاج نظرة قبل القرار' : flags ? 'مراجعة عادية مع ملاحظات'
    : route === 'review' ? 'الفحص غير مكتمل: راجع الطلب بنفسك' : 'لا ملاحظات من الفحص' };
}
