import type { Answers } from './draft';
import interestLabels from '../compatibility/interests.json' with { type: 'json' };

const occupationalStatements: Record<string, string> = {
  'أعمال حرة وريادة أعمال': 'أعمل في ريادة الأعمال.',
  'عمل مستقل': 'أعمل بشكل مستقل.',
  'طالب / طالبة': 'أدرس حاليًا.',
  'متفرغ / متفرغة للمنزل': 'أتفرّغ حاليًا للمنزل.',
  'باحث / باحثة عن عمل': 'أبحث حاليًا عن عمل.',
  'متقاعد / متقاعدة': 'تقاعدت من العمل.',
  'لا أعمل حاليًا': 'لا أعمل حاليًا.',
  'مجال مهني آخر': '',
};

/** «القراءة والسفر والطبخ»: an Arabic list joins every item with و. */
function joined(items: string[]) {
  return items.join(' و');
}

/** Only facts already destined for the public profile may seed its biography: never Luna's
 * conversation, preferences or anything else the member keeps private. */
export function generatedBio({ city, profession, interestIds }: Answers, variant = 0) {
  const residence = city.trim();
  const work = profession.trim();
  const occupation = occupationalStatements[work] ?? (work && (variant % 2 ? `مجالي ${work}.` : `أعمل في مجال ${work}.`));
  // Public interests the member picked give the draft something personal to say.
  const labels: Record<string, string> = interestLabels;
  const liked = (interestIds ?? []).map(id => labels[id]).filter((label): label is string => Boolean(label)).slice(0, 3);
  // Interests round out a draft; alone they would be a fragment, not a biography.
  const leisure = liked.length && (residence || occupation) ? (variant % 2 ? `من اهتماماتي ${joined(liked)}.` : `أحب ${joined(liked)}.`) : '';
  const parts = variant % 2
    ? [occupation, residence && `أقيم في ${residence}.`, leisure]
    : [residence && `أعيش في ${residence}.`, occupation, leisure];
  return parts.filter(Boolean).join(' ');
}
