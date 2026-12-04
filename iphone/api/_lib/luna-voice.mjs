import openingPrompts from '../../src/interview/opening-prompts.json' with { type: 'json' };

// Every fixed line Luna says around the opening, in the right voice:
// a member about themself, or a relative filling in a family-managed registration
// (`familyRelation`) about the member, who is spoken of in the third person.
export const familyRelations = ['father', 'mother', 'brother', 'sister', 'relative'];
const speakerOf = { father: 'man', brother: 'man', mother: 'woman', sister: 'woman' };
const relationWords = { father: 'والد', mother: 'والدة', brother: 'أخو', sister: 'أخت', relative: 'أحد أقارب' };

export function validFamilyRelation(value) {
  return familyRelations.includes(value) ? value : null;
}

function pick(list, seed) {
  let hash = 0;
  for (const char of String(seed ?? '')) hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return list[hash % list.length];
}

const variants = openingPrompts.nextStepVariants;
export const nextStepPrompts = [openingPrompts.nextStep, openingPrompts.nextStepWoman, ...Object.values(variants).flat()];

export function lunaVoice({ gender, familyRelation = null, seed = '' }) {
  const she = gender === 'woman';
  const relation = validFamilyRelation(familyRelation);
  if (!relation) {
    return {
      family: null,
      introduction: she ? openingPrompts.introductionWoman : openingPrompts.introduction,
      again: she ? 'احكي لي بكلماتك عنك وعن الزواج اللي تتمنينه، الاثنين مع بعض.' : 'احكِ لي بكلماتك عنك وعن الزواج اللي تتمناه، الاثنين مع بعض.',
      againLead: she ? 'خذي راحتك، ما فيه إجابة صح أو غلط.' : 'خذ راحتك، ما فيه إجابة صح أو غلط.',
      nextStep: pick(variants[she ? 'woman' : 'man'], seed),
      filed: count => she ? `من كلامك جهّزت لك ${answers(count)}، تلقينها جاهزة في الأسئلة وتقدرين تعدّلينها.` : `من كلامك جهّزت لك ${answers(count)}، تلقاها جاهزة في الأسئلة وتقدر تعدّلها.`,
      meaning: she
        ? 'أقصد أول خطوة عملية تشوفينها لو لقيتِ الشخص المناسب، مثل إنك تعرّفين أهلك عليه، أو لقاء بحضور الأهل، أو يتقدّم رسميًا.'
        : 'أقصد أول خطوة عملية تشوفها لو لقيت الشخص المناسب، مثل إنك تكلّم أهلك، أو لقاء بحضور الأهل، أو تتقدّم رسميًا.',
      why: she
        ? 'السؤال يساعدني أفهم وش يناسبك بعد القبول، عشان تكون الخطوات اللي نقترحها أقرب لك. وإذا ما ودّك تجاوبين، تقدرين تتخطينه.'
        : 'السؤال يساعدني أفهم وش يناسبك بعد القبول، عشان تكون الخطوات اللي نقترحها أقرب لك. وإذا ما ودّك تجاوب، تقدر تتخطاه.',
      reflect: ({ first, second, label, partner }) =>
        `${she ? 'قلتِ' : 'قلت'} «${first}» و «${second}»، فأفهم إن الأقرب لك${partner ? (she ? ' في شريكك' : ' في شريكتك') : ''}: ${label}. صح؟`,
      reflectDeclined: she ? 'تمام، نخليها لك تختارينها بنفسك في الأسئلة.' : 'تمام، نخليها لك تختارها بنفسك في الأسئلة.',
      reflectConfirmed: she ? 'تمام، اعتمدتها لك، وتقدرين تغيّرينها في الأسئلة.' : 'تمام، اعتمدتها لك، وتقدر تغيّرها في الأسئلة.',
      mismatch: ({ field, saved, quote }) => `في بياناتك «${field}»: «${saved}»، وهنا ${she ? 'قلتِ' : 'قلت'} «${quote}». أي واحد أعتمد؟`,
      mismatchKept: 'تمام، خلّيتها مثل ما هي في بياناتك.',
      mismatchChanged: she ? 'تمام، أخذت بكلامك هنا، وتراجعينها قبل الحفظ.' : 'تمام، أخذت بكلامك هنا، وتراجعها قبل الحفظ.',
      later: she ? 'أكيد، اللي كتبتِه محفوظ، وتقدرين ترجعين له وقت ما يناسبك.' : 'أكيد، اللي كتبته محفوظ، وتقدر ترجع له وقت ما يناسبك.',
      introMeaning: she
        ? 'أقصد تكتبين عن نفسك بكلماتك: شغلك وحياتك اليوم، ووش تتمنين في شريكك وفي زواجكم.'
        : 'أقصد تكتب عن نفسك بكلماتك: شغلك وحياتك اليوم، ووش تتمنى في شريكتك وفي زواجكم.',
      forRelative: she
        ? 'هذا الحساب لك أنتِ، والاقتراحات تُبنى على كلامك عن نفسك. وإذا تبين تسجّلين عن قريبتك، يكون بحساب جديد تختارين فيه «وليّ أمر أو أحد الأهل؟» من أول خطوة.'
        : 'هذا الحساب لك أنت، والاقتراحات تُبنى على كلامك عن نفسك. وإذا تبي تسجّل عن قريبك، يكون بحساب جديد تختار فيه «وليّ أمر أو أحد الأهل؟» من أول خطوة.',
    };
  }
  // A relative whose own gender is unknown («أحد الأقارب») is addressed in the usual masculine.
  const speakerShe = speakerOf[relation] === 'woman';
  const tell = speakerShe ? 'احكي' : 'احكِ';
  return {
    family: { relation, words: relationWords[relation] + (she ? ' صاحبة الملف' : ' صاحب الملف'), speaker: speakerOf[relation] ?? null },
    introduction: she
      ? `${tell} لي عنها: حياتها اليوم، والزواج اللي تتمناه، واللي يهمّها في شريك حياتها.`
      : `${tell} لي عنه: حياته اليوم، والزواج اللي يتمناه، واللي يهمّه في شريكة حياته.`,
    again: she ? `${tell} لي بكلماتك عنها وعن الزواج اللي تتمناه.` : `${tell} لي بكلماتك عنه وعن الزواج اللي يتمناه.`,
    againLead: speakerShe ? 'خذي راحتك، ما فيه إجابة صح أو غلط.' : 'خذ راحتك، ما فيه إجابة صح أو غلط.',
    filed: count => speakerShe ? `من كلامك جهّزت ${answers(count)}، تلقينها جاهزة في الأسئلة وتقدرين تعدّلينها.` : `من كلامك جهّزت ${answers(count)}، تلقاها جاهزة في الأسئلة وتقدر تعدّلها.`,
    nextStep: pick(variants[she ? 'familyWoman' : 'familyMan'], seed),
    meaning: she
      ? 'أقصد أول خطوة عملية تتمناها لو لقت الشخص المناسب، مثل تعريف أهلها عليه، أو لقاء بحضور الأهل، أو يتقدّم رسميًا.'
      : 'أقصد أول خطوة عملية يتمناها لو لقى الشريكة المناسبة، مثل إنه يكلّم أهله، أو لقاء بحضور الأهل، أو يتقدّم رسميًا.',
    why: (she ? 'السؤال يساعدني أفهم وش يناسبها بعد القبول، عشان تكون الخطوات المقترحة أقرب لها.' : 'السؤال يساعدني أفهم وش يناسبه بعد القبول، عشان تكون الخطوات المقترحة أقرب له.')
      + (speakerShe ? ' وإذا ما ودّك تجاوبين، تقدرين تتخطينه.' : ' وإذا ما ودّك تجاوب، تقدر تتخطاه.'),
    reflect: ({ first, second, label }) =>
      `${speakerShe ? 'قلتِ' : 'قلت'} ${she ? 'عنها' : 'عنه'} «${first}» و «${second}»، فأفهم إن الأقرب ${she ? 'لها' : 'له'}: ${label}. صح؟`,
    reflectDeclined: speakerShe ? 'تمام، نخليها لك تختارينها في الأسئلة.' : 'تمام، نخليها لك تختارها في الأسئلة.',
    reflectConfirmed: speakerShe ? 'تمام، اعتمدتها، وتقدرين تغيّرينها في الأسئلة.' : 'تمام، اعتمدتها، وتقدر تغيّرها في الأسئلة.',
    mismatch: ({ field, saved, quote }) => `في البيانات «${field}»: «${saved}»، وهنا ${speakerShe ? 'قلتِ' : 'قلت'} «${quote}». أي واحد أعتمد؟`,
    mismatchKept: 'تمام، خلّيتها مثل ما هي في البيانات.',
    mismatchChanged: speakerShe ? 'تمام، أخذت بكلامك هنا، وتراجعينها قبل الحفظ.' : 'تمام، أخذت بكلامك هنا، وتراجعها قبل الحفظ.',
    later: speakerShe ? 'أكيد، اللي كتبتِه محفوظ، وتقدرين ترجعين له وقت ما يناسبك.' : 'أكيد، اللي كتبته محفوظ، وتقدر ترجع له وقت ما يناسبك.',
    introMeaning: (speakerShe ? 'أقصد تكتبين' : 'أقصد تكتب') + (she
      ? ' عنها بكلماتك: شغلها وحياتها اليوم، ووش تتمنى في شريكها وفي زواجها.'
      : ' عنه بكلماتك: شغله وحياته اليوم، ووش يتمنى في شريكته وفي زواجه.'),
    forRelative: null,
  };
}

// Every opening line in every voice, so a saved session is recognised whoever wrote it.
export const openingLines = [false, true].flatMap(she => [null, ...familyRelations].map(relation => lunaVoice({ gender: she ? 'woman' : 'man', familyRelation: relation })))
  .flatMap(voice => [voice.introduction, voice.again]);

// «أسجل عن أختي», «أعبي لبنتي»: someone writing for a relative on their own personal account.
const relativeWord = '(?:أختي|اختي|بنتي|ابنتي|أخوي|اخوي|أخي|اخي|ولدي|ابني|أمي|امي|أبوي|ابوي|خالتي|عمتي|خالي|عمي|صديقتي|صاحبتي|صديقي|بنت\\s+(?:أختي|اختي|أخوي|اخوي|عمي|خالي)|ولد\\s+(?:أختي|اختي|أخوي|اخوي))';
const forRelative = new RegExp(`(?:أسجل|اسجل|أسجّل|أعبي|اعبي|أعبّي|أكتب|اكتب|أجاوب|اجاوب|التسجيل|تسجيل)\\s*(?:عن\\s+|حق\\s+|ل)${relativeWord}`, 'u');
export const writesForRelative = text => typeof text === 'string' && forRelative.test(text);

// Every voice Luna can speak in, so a saved line is recognised whoever it was written for.
// «إجابتين», «٣ إجابات», «١١ إجابة»: Arabic counting with Arabic digits.
function answers(count) {
  const digits = n => String(n).replace(/\d/gu, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  if (count === 1) return 'إجابة';
  if (count === 2) return 'إجابتين';
  return `${digits(count)} ${count <= 10 ? 'إجابات' : 'إجابة'}`;
}
export const allVoices = [false, true].flatMap(she => [null, ...familyRelations].map(relation => lunaVoice({ gender: she ? 'woman' : 'man', familyRelation: relation })));
// A short lead when Luna has nothing specific to say back before a follow-up question.
const acknowledgements = ['تمام.', 'طيب.', 'وصلت.'];
export const acknowledgement = seed => pick(acknowledgements, seed);
export const REFLECTION_CHOICES = ['صح', 'مو بالضبط'];
const plain = text => String(text ?? '').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/[^\p{L}\p{N}\s]/gu, '').trim().toLowerCase();
// One to three agreeing words: «صح», «إيه بالضبط», «إيوه صح», «yes exactly».
const yesWord = '(?:صح|صحيح|ايه|اي|ايوه|ايوا|اوكي|نعم|بالضبط|تمام|اكيد|كذا|هذا|قصدي|yes|yeah|yep|exactly|right|correct)';
export const saysYes = text => new RegExp(`^${yesWord}(?:\\s+${yesWord}){0,2}$`, 'u').test(plain(text)) && !/^(?:هذا|قصدي|كذا)$/u.test(plain(text));
export const saysNo = text => /^(?:مو بالضبط|لا|مو صح|غلط|مش صح|no)$/u.test(plain(text));
