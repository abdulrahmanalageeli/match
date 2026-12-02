import { personalityProfile, personalityVersion } from '../compatibility/personality.ts';
import personalityCatalog from '../compatibility/personality-catalog.json' with { type: 'json' };

// Luna's voice during the questions and in her closing reading.
//
// Everything here is derived from what the member chose or wrote: no model call, no score, and
// nothing about a person that they did not say themselves. A trait is said back only where the
// member's own ratings lean clearly one way, and both ends of every scale are worded as equally
// fine ways to be.

type Choices = Readonly<Record<string, readonly string[] | undefined>>;
type Field = { id: string };

export type TraitDomain = 'stability' | 'reliability' | 'warmth' | 'social_energy' | 'openness';

// [man, woman] for each end of the scale.
const mirrors: Record<TraitDomain, { title: string; high: readonly [string, string]; low: readonly [string, string] }> = {
  stability: {
    title: 'وقت الضغط',
    high: ['تهدأ قبل ما تتصرف، وترجع لطبيعتك بسرعة بعد الضغط', 'تهدين قبل ما تتصرفين، وترجعين لطبيعتك بسرعة بعد الضغط'],
    low: ['الضغط ياخذ منك وقت، وتحتاج مساحة لين ترجع لطبيعتك', 'الضغط ياخذ منك وقت، وتحتاجين مساحة لين ترجعين لطبيعتك'],
  },
  reliability: {
    title: 'التزامك',
    high: ['إذا التزمت نفّذت، وتحب ترتّب أمورك قبل وقتها', 'إذا التزمتِ نفّذتِ، وتحبين ترتّبين أمورك قبل وقتها'],
    low: ['تمشي مع يومك أكثر من الخطة، وما تحب تقيّد نفسك', 'تمشين مع يومك أكثر من الخطة، وما تحبين تقيّدين نفسك'],
  },
  warmth: {
    title: 'مع الناس',
    high: ['تسمع وجهة نظر غيرك قبل ما تحكم، وتعترف إذا أخطأت', 'تسمعين وجهة نظر غيرك قبل ما تحكمين، وتعترفين إذا أخطأتِ'],
    low: ['تقول اللي في خاطرك بصراحة، حتى وقت الزعل', 'تقولين اللي في خاطرك بصراحة، حتى وقت الزعل'],
  },
  social_energy: {
    title: 'طاقتك',
    high: ['الناس تعطيك طاقة، وتبادر بالكلام مع الجديد', 'الناس تعطيك طاقة، وتبادرين بالكلام مع الجديد'],
    low: ['ترتاح في الهدوء أكثر من التجمعات الكبيرة', 'ترتاحين في الهدوء أكثر من التجمعات الكبيرة'],
  },
  openness: {
    title: 'الجديد',
    high: ['تحب تجرّب الجديد وتفهم الرأي اللي يختلف عنك', 'تحبين تجرّبين الجديد وتفهمين الرأي اللي يختلف عنك'],
    low: ['تميل للمألوف واللي جرّبته وارتحت له', 'تميلين للمألوف واللي جرّبتيه وارتحتِ له'],
  },
};

const traitId = (fieldId: string) => fieldId.startsWith('personality:') ? fieldId.split(':')[1] : undefined;

function traitAnswers(choices: Choices, excluded: ReadonlySet<string>) {
  const answers: Record<string, string> = {};
  for (const [id, values] of Object.entries(choices)) {
    const trait = traitId(id);
    if (trait && values?.length === 1 && !excluded.has(id)) answers[trait] = values[0];
  }
  return answers;
}

export type TraitMirror = { domain: TraitDomain; title: string; text: string; lean: number };

/**
 * The member's own ratings said back, strongest lean first. A domain appears only once every
 * statement in it is answered and the mean sits clearly toward one end (4 or more, 2 or less, of 5).
 */
export function traitMirrors(choices: Choices, gender?: string, excluded: ReadonlySet<string> = new Set()): TraitMirror[] {
  const voice = gender === 'woman' ? 1 : 0;
  return personalityProfile(personalityVersion, traitAnswers(choices, excluded)).flatMap(({ id, mean }) => {
    const copy = mirrors[id as TraitDomain];
    const side = mean >= 4 ? 'high' : mean <= 2 ? 'low' : undefined;
    return copy && side ? [{ domain: id as TraitDomain, title: copy.title, text: copy[side][voice], lean: Math.abs(mean - 3) }] : [];
  }).sort((a, b) => b.lean - a.lean);
}

const arabicNumber = new Intl.NumberFormat('ar-SA');
const you = (gender: string | undefined, man: string, woman: string) => gender === 'woman' ? woman : man;
const called = (name?: string) => name ? ` يا ${name}` : '';

export type VoiceInput = {
  name?: string;
  gender?: string;
  /** Every question in the order it is asked. */
  fields: readonly Field[];
  activeId: string;
  choices: Choices;
  /** Luna's proposals awaiting the member, and partner answers copied from their own: never said back. */
  excluded?: ReadonlySet<string>;
  /** The theme (0-based) each question belongs to, and the themes' titles. */
  themeOf: (fieldId: string) => number | undefined;
  themeTitles: readonly string[];
  /** A sentence in the member's own words for an answered question, where one reads well alone. */
  phraseOf: (fieldId: string) => string | undefined;
  /** Answers Luna took from the member's story. */
  carried?: number;
  remaining: number;
};

export type LunaLine = { kind: 'greeting' | 'mirror' | 'theme' | 'self' | 'pace'; text: string; /** A mirror names the domain it read, so the member can correct it. */ domain?: TraitDomain };

/**
 * What Luna says above the current question, or nothing. She speaks at the opening, when a
 * theme closes, when the member's own ratings show a clear lean, and near the end; otherwise
 * the question stands alone. The line depends only on saved state, so it is the same on return.
 */
export function lunaLine({ name, gender, fields, activeId, choices, excluded = new Set(), themeOf, themeTitles, phraseOf, carried = 0, remaining }: VoiceInput): LunaLine | undefined {
  const at = fields.findIndex(field => field.id === activeId);
  if (at < 0) return;
  const chosen = (field: Field) => choices[field.id]?.length === 1 && !excluded.has(field.id);
  const answered = fields.filter(chosen);
  if (!answered.length) {
    const heard = carried > 0
      ? `سمعتك زين، واختصرت لك ${carried === 1 ? 'سؤالًا' : carried === 2 ? 'سؤالين' : `${arabicNumber.format(carried)} أسئلة`} من كلامك. نكمّل الباقي سوا.`
      : `نمشيها سوا، سؤال سؤال، ${you(gender, 'وأنت اللي تعتمد', 'وأنتِ اللي تعتمدين')} كل شي.`;
    return { kind: 'greeting', text: `حيّاك${called(name)}. ${heard}` };
  }
  const previous = fields[at - 1];
  const previousTrait = previous && traitId(previous.id);
  // A trait domain just closed: its last statement in asking order is the question before this one.
  if (previousTrait && chosen(previous)) {
    const laterInDomain = (domain: TraitDomain) => fields.slice(at).some(field => {
      const trait = traitId(field.id);
      return trait !== undefined && domainOf(trait) === domain;
    });
    const domain = domainOf(previousTrait);
    const mirror = domain && !laterInDomain(domain) ? traitMirrors(choices, gender, excluded).find(item => item.domain === domain) : undefined;
    if (mirror) return { kind: 'mirror', domain: mirror.domain, text: `من إجاباتك${called(name)}: ${mirror.text}.` };
  }
  const theme = themeOf(activeId), before = previous ? themeOf(previous.id) : undefined;
  if (previous && theme !== undefined && before !== undefined && theme !== before && chosen(previous)) {
    const said = fields.filter(field => themeOf(field.id) === before && chosen(field))
      .flatMap(field => phraseOf(field.id) ?? []).slice(0, 2);
    const title = themeTitles[theme];
    if (said.length && title) return { kind: 'theme', text: `${said.map(item => `«${item}»`).join('، و')}. سجّلتها بكلامك. الحين: ${title}.` };
  }
  if (traitId(activeId) && !answered.some(field => traitId(field.id))) {
    return { kind: 'self', text: `هذي عنك ${you(gender, 'أنت', 'أنتِ')}. ما فيه صح وغلط، ${you(gender, 'جاوب', 'جاوبي')} بأول إحساس.` };
  }
  if (remaining === 1) return { kind: 'pace', text: `آخر سؤال${called(name)}، وتكتمل لوحتك.` };
  if (remaining === 3) return { kind: 'pace', text: 'باقي ثلاثة وتكتمل لوحتك.' };
  if (remaining === Math.floor(fields.length / 2)) return { kind: 'pace', text: `نص الطريق${called(name)}. لوحتك صار لها ملامح.` };
}

function domainOf(trait: string): TraitDomain | undefined {
  return personalityCatalog.find(item => item.id === trait)?.domain as TraitDomain | undefined;
}

/** The trait domain a question belongs to, if it is one of the statements about the member. */
export function traitDomainOf(fieldId: string): TraitDomain | undefined {
  const trait = traitId(fieldId);
  return trait ? domainOf(trait) : undefined;
}
