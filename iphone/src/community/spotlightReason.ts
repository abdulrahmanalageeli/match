import { dimensionsForVersion, type MatchFit } from '../compatibility/model.ts';
import { readPreferenceEvidence } from '../compatibility/preference-evidence.ts';

/** Short labels for the agreement chips under a recommendation. */
const chipLabels: Record<string, string> = {
  children_plan: 'الأطفال',
  marriage_timeline: 'موعد الخطوة',
  residence_plan: 'مدينة السكن',
  housing_arrangement: 'شكل السكن',
  faith_routine: 'الممارسة الدينية',
  wife_work: 'عمل الزوجة',
  financial_provision: 'مصاريف البيت',
  family_authority: 'دور الأهل',
  money_management: 'الادخار والصرف',
  domestic_labor: 'أعمال البيت',
  parenting_approach: 'تربية الأطفال',
  conflict_response: 'وقت النقاش',
  repair_after_conflict: 'بعد الزعل',
  closeness_pace: 'القرب والمساحة',
  social_rhythm: 'الزيارات والراحة',
  social_boundaries: 'المناسبات',
};
/** The decisions members weigh first lead the list. */
const priority = Object.keys(chipLabels);

export type SpotlightReason = { line: string; shared: { id: string; label: string }[] };

/** Luna's one line for a recommendation, built only from agreements both members recorded. */
export function spotlightReason(fit: MatchFit | undefined): SpotlightReason {
  if (!fit) return { line: 'تتضح نقاط اتفاقكما لما يكمل الطرفان جلسة التوافق.', shared: [] };
  const known = new Set(dimensionsForVersion(fit.version).map(dimension => dimension.id));
  const aligned = new Set(readPreferenceEvidence(fit).topics.filter(topic => topic.status === 'aligned').map(topic => topic.id));
  const shared = priority.filter(id => aligned.has(id) && known.has(id)).map(id => ({ id, label: chipLabels[id] }));
  if (!shared.length) return { line: 'تتضح نقاط اتفاقكما لما يكمل الطرفان جلسة التوافق.', shared };
  const count = new Intl.NumberFormat('ar-SA').format(shared.length);
  return {
    line: shared.length === 1 ? 'تتفقان في أمر مهم:' : shared.length === 2 ? 'تتفقان في أمرين مهمّين:' : `تتفقان في ${count} ${shared.length <= 10 ? 'أمور' : 'أمرًا'} تهمّكما، أبرزها:`,
    shared: shared.slice(0, 3),
  };
}
