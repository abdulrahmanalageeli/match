import { createContext } from 'react';
import type { FamilyRelationship } from './model';

/**
 * A family-managed profile: a relative registers and manages the profile of an adult
 * family member. The profile, its answers and the decision belong to that person;
 * the relative is only named on it («حساب عائلي · بإدارة والدته»).
 */
export const familyAttestationVersion = 'family-managed-v1' as const;
export type ManagedGender = 'man' | 'woman';
export const familyRelations: readonly FamilyRelationship[] = ['father', 'mother', 'brother', 'sister', 'relative'];
export function validFamilyRelation(value: unknown): value is FamilyRelationship {
  return typeof value === 'string' && (familyRelations as readonly string[]).includes(value);
}

const managers: Record<FamilyRelationship, [man: string, woman: string]> = {
  father: ['والده', 'والدها'], mother: ['والدته', 'والدتها'], brother: ['أخيه', 'أخيها'],
  sister: ['أخته', 'أختها'], relative: ['أحد أقاربه', 'أحد أقاربها'],
};
/** The relative as written after «بإدارة» and «التواصل مع», with the profile owner's pronoun. The server writes the same words. */
export function familyManagerLabel(relation: FamilyRelationship, gender: ManagedGender): string {
  return managers[relation][gender === 'woman' ? 1 : 0];
}
const choices: Record<FamilyRelationship, [man: string, woman: string]> = {
  father: ['والده', 'والدها'], mother: ['والدته', 'والدتها'], brother: ['أخوه', 'أخوها'],
  sister: ['أخته', 'أختها'], relative: ['قريب آخر', 'قريب آخر'],
};
export function familyRelationChoices(gender: ManagedGender) {
  return familyRelations.map(value => ({ value, label: choices[value][gender === 'woman' ? 1 : 0] }));
}

/** Registration wording about the person being registered, so a relative is never asked «وش اسمك؟» about someone else. */
export function familyVoice(gender: ManagedGender | '') {
  const she = gender === 'woman';
  return {
    she,
    /** «ابنك» / «ابنتك» stands in until the name is known. */
    fallbackName: she ? 'قريبتك' : 'قريبك',
    genderTitle: 'تسجّل لمن؟',
    genderSubtitle: 'حتى نكتب الملف بصيغته الصحيحة، ونعرضه للطرف المناسب.',
    relationTitle: she ? 'وش صلتك بها؟' : 'وش صلتك به؟',
    relationSubtitle: she ? 'تظهر صلتك على ملفها: «حساب عائلي».' : 'تظهر صلتك على ملفه: «حساب عائلي».',
    attestation: she ? 'أسجّل بعلمها وموافقتها، وعمرها ١٨ عامًا أو أكثر.' : 'أسجّل بعلمه وموافقته، وعمره ١٨ عامًا أو أكثر.',
    attestationDetail: she ? 'الإجابات تمثّلها هي، وقرار التعارف والزواج لها.' : 'الإجابات تمثّله هو، وقرار التعارف والزواج له.',
    nameTitle: she ? 'وش اسمها؟' : 'وش اسمه؟',
    nameSub: she ? 'هنا تبدأ رحلتها نحو شريك العمر.' : 'هنا تبدأ رحلته نحو شريكة العمر.',
    publicNameTitle: she ? 'وش الاسم اللي يظهر في ملفها؟' : 'وش الاسم اللي يظهر في ملفه؟',
    privateNamesNote: she ? 'اسمها واسم عائلتها ما يظهرون للأعضاء.' : 'اسمه واسم عائلته ما يظهرون للأعضاء.',
    publicNameNote: she ? 'يظهر للأعضاء اسمها المستعار فقط.' : 'يظهر للأعضاء اسمه المستعار فقط.',
    ageAndCityTitle: she ? 'عمرها وإقامتها' : 'عمره وإقامته',
    birthdayTitle: she ? 'متى يوم ميلادها؟' : 'متى يوم ميلاده؟',
    birthdayEmpty: she ? 'اختر تاريخ ميلادها' : 'اختر تاريخ ميلاده',
    birthdayPrivate: she ? 'يظهر عمرها للأعضاء المؤهلين، وتاريخ ميلادها يبقى خاصًا.' : 'يظهر عمره للأعضاء المؤهلين، وتاريخ ميلاده يبقى خاصًا.',
    birthdayStays: she ? 'تاريخ ميلادها يبقى خاصًا.' : 'تاريخ ميلاده يبقى خاصًا.',
    inProfile: she ? 'في ملفها' : 'في ملفه',
    publicNamePlaceholder: she ? 'اسمها المستعار' : 'اسمه المستعار',
    cityTitle: she ? 'مدينة إقامتها وجنسيتها' : 'مدينة إقامته وجنسيته',
    nationalityLabel: she ? 'ما جنسيتها؟' : 'ما جنسيته؟',
    statusTitle: she ? 'حالتها الاجتماعية' : 'حالته الاجتماعية',
    statusSubtitle: she ? 'نسأل لنعرّفها على من يناسب وضعها. تظهر حالتها في ملفها.' : 'نسأل لنعرّفه على من يناسب وضعه. تظهر حالته في ملفه.',
    errors: {
      firstName: 'أدخل الاسم الأول.', lastName: 'أدخل اسم العائلة.',
      displayName: she ? 'وش الاسم اللي يظهر في ملفها؟' : 'وش الاسم اللي يظهر في ملفه؟',
      gender: 'اختر لمن تسجّل.', relation: 'اختر صلتك لإكمال الملف.',
      attestation: she ? 'أكّد أنك تسجّل بعلمها وموافقتها.' : 'أكّد أنك تسجّل بعلمه وموافقته.',
      birthday: 'أدخل تاريخ ميلاد صحيحًا. التسجيل من عمر ١٨ عامًا.',
      city: she ? 'اختر مدينة إقامتها.' : 'اختر مدينة إقامته.', nationality: she ? 'اختر جنسيتها.' : 'اختر جنسيته.',
    },
    /** The line that stays on screen after the identity steps: the questions keep their wording and are answered in the person's voice. */
    answering: (name: string) => `تجيب عن ${name}`,
    answeringHint: she ? 'أجب بما يمثّلها هي.' : 'أجب بما يمثّله هو.',
  };
}

const roles: Record<FamilyRelationship, [man: string, woman: string]> = {
  father: ['والده', 'والدها'], mother: ['والدته', 'والدتها'], brother: ['أخوه', 'أخوها'],
  sister: ['أخته', 'أختها'], relative: ['أحد أقاربه', 'أحد أقاربها'],
};
/** What a family-managed account says to the relative using it: whose profile this is, and in what role. */
export type FamilyAccountContext = { name: string; line: string };
export function familyAccount(profile: { familyRelation?: FamilyRelationship; gender?: string; firstName?: string; displayName?: string } | null | undefined): FamilyAccountContext | null {
  const relation = profile?.familyRelation;
  if (!relation || !validFamilyRelation(relation)) return null;
  const name = profile?.firstName?.trim() || profile?.displayName?.trim() || (profile?.gender === 'woman' ? 'قريبتك' : 'قريبك');
  // Mothers and sisters are addressed in the feminine; anyone else in the general masculine.
  const verb = relation === 'mother' || relation === 'sister' ? 'تديرين' : 'تدير';
  return { name, line: `${verb} ملف ${name} بصفتك ${roles[relation][profile?.gender === 'woman' ? 1 : 0]}` };
}
/** Set by the app for a family-managed account; read where the screens would otherwise speak to the candidate. */
export const FamilyAccount = createContext<FamilyAccountContext | null>(null);
