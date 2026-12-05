import { applicableFamilyAnswers, familyContext } from './familyContext';
import { ageFromBirthday } from "../profile/birthday";
import { familyAttestationVersion } from "../family/managed";
import type { Profile } from "../types";
import { assessmentVersion, dimensionsForVersion, practicalAnswerKeys, hasPartnerQuestion, applicableDimensions } from "../compatibility/model";
import { criterionLabels, languageOptions, missingComparedDetails, requiredCriteriaFor, validMarriageBasics, validPartnerCriteria, type MarriageBasics } from "../compatibility/marriage";
import { personalityVersion, personalityQuestionsFor } from "../compatibility/personality";
import { validPublicAvatar } from "../compatibility/appearance";
import { validBeenaProfile } from "../beena/model";
import { canonicalCity, canonicalNationality } from '../profile/profileOptions';
import type { LunaDraftFields } from './lunaDraftFields';
import type { MembershipReadiness } from './membershipReadiness';

export const chapters = [
  { key: "identity", label: "الأساسيات", title: "يا هلا، خلّنا نتعرّف عليك", note: "وش الاسم اللي تحب تظهر فيه؟ نبدأ بمعلوماتك الأساسية، وبعدها نأخذ راحتنا في التفاصيل." },
  { key: "story", label: "حياتك", title: "لمحة عن حياتك", note: "اكتب بطريقتك، مو لازم كلام مرتب. وش تحب في يومك؟ ووش ودّك يشاركه معك شريك حياتك؟" },
  { key: "details", label: "تفاصيلك", title: "تفاصيل تُكمل الصورة", note: "شارك التفاصيل اللي ترتاح لها. الهدف تكون الصورة واضحة من البداية." },
  { key: "avatar", label: "صورتك", title: "صورتك، بالطريقة اللي تريحك", note: "خلّ ظهورك يعكسك. خيارات الصورة والخصوصية قدّامك، وتقدر تغيّرها لاحقًا." },
  { key: "criteria", label: "ما يناسبك", title: "ما يهمك في الشريك", note: "وش أساسي عندك، ووش ممكن تتفاهمون عليه؟ مو لازم يكون كل شيء شرط." },
  { key: "compatibility", label: "جلسة التوافق", title: "خلّنا نسمع منك", note: "نتكلم عن حياتك واللي تتمناه في شريكك. بعدها تشوف وش فهمنا، وتعدّل وتؤكد بنفسك." },
  { key: "personality", label: "شخصيتك", title: "أقرب إلى طبيعتك", note: "نبني على الكلام اللي أكدته، ما نطلب منك تعيده. وإذا بقي شيء، تكمله بالحوار أو من الأسئلة." },
  { key: "beena", label: "بيننا", title: "بيننا · سؤال وجواب", note: "سؤال تختاره وإجابة بكلماتك. المشاركة اختيارية، وتختار بنفسك ما يظهر في ملفك." },
  { key: "preferences", label: "تفضيلاتك", title: "كيف تود أن يبدأ التعارف؟", note: "وش يناسبك في بداية التعارف؟ ومتى تحب تكون الخطوة مع الأهل؟" },
  { key: "readiness", label: "الجاهزية", title: "قبل الخطوة الرسمية", note: "موقفان قصيران عن إشراك الأهل وخطوتك القادمة، ثم اتفاق العضوية." },
  { key: "review", label: "المراجعة", title: "راجع ملفك", note: "خذ نظرة أخيرة. هذا اللي بيشوفه الطرف الآخر، وتقدر تعدّل أي شيء قبل الإرسال." },
] as const;

export type Chapter = (typeof chapters)[number]["key"];
export type Answers = Omit<Profile, "age" | "gender" | "preferredMinAge" | "preferredMaxAge"> & {
  /** A relative is registering this profile; kept in the draft from the first tap, before the relation is chosen. */
  familyManaged?: boolean;
  age: string;
  gender: Profile["gender"] | "";
  preferredMinAge: string;
  preferredMaxAge: string;
  membershipReadiness?: MembershipReadiness;
};
export type ApplicationDraft = {
  owner: string;
  baseline: string;
  answers: Answers;
  step: Chapter;
  returnToReview: boolean;
  consent: boolean;
  lunaFields?: LunaDraftFields;
  permissions?: { version: string; sensitiveProfile: boolean; sensitivePublication?: boolean; assessment: boolean; interview?: boolean };
};
const numbers = new Intl.NumberFormat("ar-SA", { numberingSystem: "arab", useGrouping: false });
export const arabicNumber = (n: number) => numbers.format(n);

export function profileBaseline(p: Profile | null) {
  if (!p) return "new";
  const values: unknown[] = [p.displayName, p.gender, p.age, p.city, p.profession, p.bio, p.contact,
    p.preferredMinAge, p.preferredMaxAge, p.familyPreference, [...(p.interestIds ?? [])].sort(),
    Object.entries(p.surveyAnswers ?? {}).sort(([a], [b]) => a.localeCompare(b, "en"))];
  // Unchanged pre-assessment profiles must still accept their saved device draft.
  if (p.hardRequirements?.length || p.priorityCategories?.length) {
    values.push([...(p.hardRequirements ?? [])].sort(), [...(p.priorityCategories ?? [])].sort());
  }
  if (p.lookingFor || p.lifeTogether || p.education || p.marriageIntent || p.valuesStatement) {
    values.push([p.lookingFor ?? "", p.lifeTogether ?? "", p.education ?? "", p.marriageIntent ?? "", p.valuesStatement ?? ""]);
  }
  if (p.marriageBasics || p.partnerCriteria || p.personalityAnswers || p.personalityVersion) {
    values.push(p.marriageBasics ?? {}, p.partnerCriteria ?? {}, p.personalityAnswers ?? {}, p.personalityVersion ?? "");
  }
  if (p.publicAvatar !== undefined || p.appearanceVersion) values.push(p.publicAvatar ?? null, p.appearanceVersion ?? "");
  if (p.portrait !== undefined) values.push(['portrait',p.portrait ? [p.portrait.id,p.portrait.path,p.portrait.blur] : null]);
  if (p.portrait?.revealPolicy) values.push(['portraitReveal',p.portrait.revealPolicy,p.portrait.hasClear===true]);
  if (p.firstName || p.lastName) values.push(['privateNames',p.firstName,p.lastName]);
  if (p.birthDate) values.push(["birthDate",p.birthDate]);
  if (p.beena !== undefined) values.push(['beena',p.beena]);
  return JSON.stringify(values);
}

export function initialDraft(owner: string, initial: Profile | null): ApplicationDraft {
  const hasHistoricalAnswers = Object.keys(initial?.surveyAnswers ?? {}).length > 0 || initial?.personalityVersion === 'personality-v1';
  const version = initial?.assessmentVersion === 'legacy-v0' ? 'marriage-v1'
    : initial?.assessmentVersion ?? (hasHistoricalAnswers ? 'marriage-v3' : assessmentVersion);
  const dimensions = dimensionsForVersion(version);
  const answers: Answers = {
    displayName: "", gender: "", city: "", profession: "", bio: "", contact: "",
    lookingFor: "", lifeTogether: "", education: "", marriageIntent: "", valuesStatement: "",
    familyPreference: "", ...initial,
    birthDate: initial?.birthDate ?? (initial ? undefined : ""),
    age: initial ? String(initial.birthDate ? ageFromBirthday(initial.birthDate) ?? initial.age : initial.age) : "",
    preferredMinAge: String(initial?.preferredMinAge ?? 18),
    preferredMaxAge: String(initial?.preferredMaxAge ?? 110),
    interestIds: initial?.interestIds ?? [], surveyAnswers: Object.fromEntries(dimensions.flatMap(d => practicalAnswerKeys(d, version)).filter(id => initial?.surveyAnswers?.[id]).map(id => [id, initial!.surveyAnswers![id]])),
    assessmentVersion: version, hardRequirements: initial?.hardRequirements?.filter(id => hasPartnerQuestion(id, version)) ?? [], priorityCategories: initial?.priorityCategories ?? [],
    personalityVersion: initial?.personalityVersion ?? (initial && version !== assessmentVersion ? "personality-v1" : personalityVersion), personalityAnswers: initial?.personalityAnswers ?? {},
    appearanceVersion: "appearance-v1",
  };
  return { owner, baseline: profileBaseline(initial), answers, step: "identity", returnToReview: false, consent: false };
}

export function latinDigits(value: string) {
  return value.replace(/[٠-٩]/g, char => String(char.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, char => String(char.charCodeAt(0) - 0x6f0));
}

export function withSignupPreferredLanguage(answers: Answers): Answers {
  const basics = answers.marriageBasics;
  if (basics?.preferredLanguage !== undefined || basics?.spokenLanguages?.length !== 1) return answers;
  const [language] = basics.spokenLanguages;
  if (!languageOptions.includes(language)) return answers;
  return { ...answers, marriageBasics: { ...basics, preferredLanguage: language } };
}
function validAge(value: string) {
  return /^\d{2,3}$/.test(value) && Number(value) >= 18 && Number(value) <= 110;
}
export type Issue = { field: keyof Answers | "consent" | "applicationIntegrity" | "registrationRecord"; text: string; criterion?: keyof NonNullable<Answers["partnerCriteria"]> };

/** Only unresolved requirements belong on the forward signup path. */
export function remainingDetailFields(p: Answers, sensitive: boolean) {
  const basics = p.marriageBasics ?? {};
  const family = familyContext(p.gender, basics);
  const validRange = (value: number | undefined, min: number, max: number) =>
    value !== undefined && Number.isInteger(value) && value >= min && value <= max;
  const fields: [slide: number, field: keyof MarriageBasics, answered: boolean][] = [
    [1, 'heightCm', validRange(basics.heightCm,120,230)],
    [1, 'weightKg', validRange(basics.weightKg,35,250)],
    [1, 'skinTone', !sensitive || Boolean(basics.skinTone)],
    [1, 'dressStyle', p.gender !== 'woman' || Boolean(basics.dressStyle)],
    [1, 'dressFlexibility', p.gender !== 'woman' || Boolean(basics.dressFlexibility) && basics.dressFlexibility !== 'prefer_not_to_say'],
    [2, 'spokenLanguages', Boolean(basics.spokenLanguages?.length)],
    [2, 'preferredLanguage', Boolean(basics.preferredLanguage && basics.spokenLanguages?.includes(basics.preferredLanguage))],
    [2, 'languageOpenness', Boolean(basics.languageOpenness)],
    [3, 'nationality', Boolean(basics.nationality)],
    [3, 'tribalBackground', !sensitive || basics.tribalBackground === 'tribal' || basics.tribalBackground === 'non_tribal'],
    [4, 'marriageTimeline', Boolean(basics.marriageTimeline)],
    [4, 'meetingPreference', Boolean(basics.meetingPreference)],
    [5, 'maritalStatus', Boolean(basics.maritalStatus) && !(p.gender !== 'man' && basics.maritalStatus === 'married')],
    [5, 'currentWives', !family.askWifeCount || validRange(basics.currentWives,1,3)],
    [5, 'polygynyPreference', Boolean(basics.polygynyPreference)],
    [6, 'childrenCount', validRange(basics.childrenCount,0,20)],
    [6, 'smoking', Boolean(basics.smoking)],
    [6, 'hobbies', Boolean(basics.hobbies?.length)],
  ];
  return fields.filter(([, , answered]) => !answered).map(([slide, field]) => ({slide, field}));
}

export function validateStep(step: Chapter, p: Answers, consent: boolean, requireBirthday = false, requireAssessment = false, requireSkinTone = false): Issue | null {
  p = applicableFamilyAnswers(p);
  const dimensions = applicableDimensions(p.assessmentVersion,p.surveyAnswers,p.marriageBasics?.childrenCount,p.partnerCriteria?.children);
  const personalityQuestions = personalityQuestionsFor(p.personalityVersion);
  switch (step) {
    case 'compatibility':
      if (requireAssessment && dimensions.some(d => practicalAnswerKeys(d, p.assessmentVersion).some(key => !d.options.some(o => o.code === p.surveyAnswers?.[key])))) return { field: 'surveyAnswers', text: 'نكمل كل نقاط التوافق أولًا، ثم نتابع إعداد ملفك.' };
      if (requireAssessment && personalityQuestions.some(q => !q.options.some(o => o.code === p.personalityAnswers?.[q.id]))) return { field: 'personalityAnswers', text: 'بقيت نقاط عن شخصيتك. أكملها في الجلسة قبل المتابعة.' };
      return null;
    case 'personality':
      return requireAssessment && personalityQuestions.some(q => !q.options.some(o => o.code === p.personalityAnswers?.[q.id])) ? { field: 'personalityAnswers', text: 'أكمل إجابات الشخصية قبل المتابعة.' } : null;
    case "identity":
      if (requireBirthday || p.firstName !== undefined || p.lastName !== undefined) {
        if (!p.firstName?.trim()) return { field: 'firstName', text: 'أدخل اسمك الأول.' };
        if (!p.lastName?.trim()) return { field: 'lastName', text: 'أدخل اسم العائلة.' };
      }
      if (!p.displayName.trim()) return { field: "displayName", text: "أدخل اسمًا يظهر في ملفك." };
      if (!p.gender) return { field: "gender", text: "اختر الجنس لإكمال ملفك." };
      if (isFamilyManaged(p) && (!p.familyRelation || p.familyAttestation !== familyAttestationVersion && requireBirthday)) return { field: "familyRelation", text: "اختر صلتك بصاحب الملف وأكّد علمه وموافقته." };
      if ((requireBirthday || p.birthDate !== undefined) && (ageFromBirthday(p.birthDate ?? '') === null || ageFromBirthday(p.birthDate ?? '')! < 18 || ageFromBirthday(p.birthDate ?? '')! > 110)) return { field: "birthDate", text: "أدخل تاريخ ميلاد صحيحًا. وُدَين متاح لمن أتمّ ١٨ عامًا، حتى ١١٠ أعوام." };
      if (!validAge(p.birthDate ? String(ageFromBirthday(p.birthDate ?? '')) : p.age)) return { field: "age", text: "أدخل عمرًا صحيحًا بين ١٨ و١١٠ أعوام." };
      if (!p.city.trim()) return { field: "city", text: "اختر المدينة التي تقيم فيها." };
      if (requireAssessment && (!p.marriageBasics?.maritalStatus || (familyContext(p.gender,p.marriageBasics).askWifeCount && !p.marriageBasics.currentWives))) return { field: 'marriageBasics', text: 'أكمل حالتك الاجتماعية الحالية قبل جلسة التوافق.' };
      if (requireAssessment && p.marriageBasics?.maritalStatus === 'married' && p.gender !== 'man') return { field: 'marriageBasics', text: 'هذا المسار لا يتيح البحث عن زواج لحساب امرأة متزوجة حاليًا.' };
      if (requireAssessment && p.marriageBasics?.currentWives === 4) return { field: 'marriageBasics', text: 'لا يدعم وُدَين بدء تعارف لزواج إضافي مع وجود أربع زوجات حاليًا.' };
      return null;
    case "story":
      if (!p.profession.trim()) return { field: "profession", text: "اختر مجال العمل أو الوضع المهني." };
      if (!p.bio.trim()) return { field: "bio", text: "اكتب نبذة قصيرة تعبّر عنك." };
      for (const key of ["lookingFor", "lifeTogether", "education", "marriageIntent", "valuesStatement"] as const) {
        if (requireAssessment && !p[key]?.trim()) return { field: key, text: 'أكمل هذه الإجابة لتكتمل حكايتك. جملة قصيرة تكفي.' };
        if ((p[key]?.length ?? 0) > (key === "education" ? 100 : key === "marriageIntent" ? 100 : 600)) return { field: key, text: "اختصر إجابتك ضمن المساحة المتاحة." };
      }
      return null;
    case "preferences":
      if (requireAssessment && !p.familyPreference.trim()) return { field: "familyPreference", text: "حدّد متى تفضّل إشراك الأهل." };
      if (!validAge(p.preferredMinAge)) return { field: "preferredMinAge", text: "أدخل حدًا أدنى بين ١٨ و١١٠ أعوام." };
      if (!validAge(p.preferredMaxAge)) return { field: "preferredMaxAge", text: "أدخل حدًا أعلى بين ١٨ و١١٠ أعوام." };
      if (Number(p.preferredMinAge) > Number(p.preferredMaxAge)) {
        return { field: "preferredMaxAge", text: "يجب أن يكون الحد الأعلى مساويًا للحد الأدنى أو أكبر منه." };
      }
      if (requireBirthday && !p.familyPreference?.trim()) return { field: "familyPreference", text: "اختر متى تفضّل إشراك الأهل." };
      if (!p.contact.trim()) return { field: "contact", text: "أدخل وسيلة تواصل لاستخدامها بعد الموافقة المتبادلة." };
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.contact.trim()) && !/^\+?\d{8,15}$/.test(latinDigits(p.contact).replace(/[\s()-]/g, ""))) return { field: "contact", text: "أدخل بريدًا إلكترونيًا صحيحًا أو رقم جوال مع رمز الدولة." };
      return null;
    case "details":
      if (requireSkinTone && !p.marriageBasics?.skinTone) return { field: "marriageBasics", text: "اختر درجة البشرة الأقرب لك لإكمال تفاصيلك." };
      if (requireAssessment) {
        const compared = missingComparedDetails(p.gender, p.marriageBasics, requireSkinTone);
        if (compared.includes('dressStyle') || compared.includes('dressFlexibility')) return { field: 'marriageBasics', text: 'اختاري لباسك الحالي وموقفك من تغييره.' };
        if (compared.includes('tribalBackground')) return { field: 'marriageBasics', text: 'اختر خلفيتك القبلية لإكمال تفاصيلك.' };
      }
      if (requireAssessment && !p.marriageBasics?.hobbies?.length) return { field: 'marriageBasics', text: 'أضف هواية واحدة على الأقل.' };
      if (requireAssessment && p.marriageBasics?.childrenCount === undefined) return { field: 'marriageBasics', text: 'اختر عدد أبنائك، أو اختر «دون أبناء».' };
      if (requireAssessment && (['heightCm','weightKg','preferredLanguage','languageOpenness','nationality','maritalStatus','polygynyPreference','smoking','marriageTimeline','meetingPreference'] as const).some(key => p.marriageBasics?.[key] === undefined || p.marriageBasics?.[key] === '') || requireAssessment && !p.marriageBasics?.spokenLanguages?.length) return { field: 'marriageBasics', text: 'أكمل تفاصيلك الأساسية في كل مجموعة، بما فيها اللغات.' };
      if (requireAssessment && !p.marriageBasics?.spokenLanguages?.includes(p.marriageBasics.preferredLanguage ?? '')) return { field: 'marriageBasics', text: 'اختر لغة التواصل المفضّلة من اللغات التي تتحدثها.' };
      if(p.marriageBasics?.maritalStatus==='married'&&p.gender!=='man')return{field:'marriageBasics',text:'هذا المسار لا يتيح البحث عن زواج لحساب امرأة متزوجة حاليًا.'};
      if(p.marriageBasics?.currentWives===4)return{field:'marriageBasics',text:'لا يدعم وُدَين بدء تعارف لزواج إضافي مع وجود أربع زوجات حاليًا.'};
      if (p.marriageBasics && !validMarriageBasics(p.marriageBasics)) return { field: "marriageBasics", text: "راجع التفاصيل: الطول من ١٢٠ إلى ٢٣٠ سم، والوزن من ٣٥ إلى ٢٥٠ كجم بأعداد صحيحة، والأبناء من صفر إلى ٢٠. اسم القبيلة اختياري للخلفية القبلية فقط." };
      return null;
    case "criteria":
      for (const key of Object.keys(criterionLabels) as (keyof typeof criterionLabels)[]) {
        const rule = p.partnerCriteria?.[key];
        if (!rule && requireAssessment && requiredCriteriaFor(p.gender, requireSkinTone).includes(key))
          return { field: 'partnerCriteria', criterion:key, text:`حدّد تفضيلك في «${criterionLabels[key]}».` };
        if (rule && !validPartnerCriteria({[key]:rule},p.marriageBasics))
          return { field: 'partnerCriteria', criterion:key, text:key === 'sharedLanguage' && !p.marriageBasics?.spokenLanguages?.length
            ? 'أضف لغة تتحدثها في «تفاصيلك» أو اختر «لا يهمني» للغة المشتركة.'
            : `أكمل اختيارك في «${criterionLabels[key]}» أو اختر «لا يهمني».` };
      }
      if (p.partnerCriteria && !validPartnerCriteria(p.partnerCriteria,p.marriageBasics))
        return {field:'partnerCriteria',text:'راجع معايير الشريك المحفوظة.'};
      return null;
    case "avatar":
      if (p.publicAvatar !== undefined && !validPublicAvatar(p.publicAvatar)) return { field: "publicAvatar", text: "اختاري شكل الصورة الرمزية ودرجة البشرة، أو تابعي دون صورة." };
      return null;
    case "review":
      return consent ? null : { field: "consent", text: "اقرأ الإقرار وحدّد موافقتك قبل الإرسال." };
    case "beena":
      return p.beena == null || validBeenaProfile(p.beena) ? null : { field: "beena", text: "راجع إجابات المواقف. قصتك لا تتجاوز ٥٠٠ حرف." };
    default: return null;
  }
}

/** True from the moment a relative chooses to register for a family member. */
export function isFamilyManaged(p: Pick<Answers, 'familyManaged' | 'familyRelation'>): boolean {
  return Boolean(p.familyManaged || p.familyRelation);
}

export function toProfile(p: Answers): Profile {
  p = applicableFamilyAnswers(p);
  if (!hasPartnerQuestion('residence_plan', p.assessmentVersion)) {
    const { partner_residence_plan: _retired, ...surveyAnswers } = p.surveyAnswers ?? {};
    p = { ...p, surveyAnswers, hardRequirements: p.hardRequirements?.filter(id => id !== 'residence_plan') };
  }
  if (!p.gender) throw new Error("اختر الجنس لإكمال ملفك.");
  return {
    ...publicApplicationAnswers(p), firstName: p.firstName?.trim() || undefined, lastName: p.lastName?.trim() || undefined, assessmentVersion: p.assessmentVersion ?? assessmentVersion, personalityVersion: p.personalityVersion ?? personalityVersion, appearanceVersion: "appearance-v1", hardRequirements: p.hardRequirements ?? [],
    priorityCategories: p.priorityCategories ?? [], gender: p.gender, age: p.birthDate ? ageFromBirthday(p.birthDate ?? '')! : Number(p.age), preferredMinAge: Number(p.preferredMinAge),
    preferredMaxAge: Number(p.preferredMaxAge), displayName: p.displayName.trim(),
    city: canonicalCity(p.city), profession: p.profession.trim(), bio: p.bio.trim(), contact: p.contact.trim(),
    ...(p.marriageBasics ? { marriageBasics: { ...p.marriageBasics, ...(p.marriageBasics.nationality ? { nationality: canonicalNationality(p.marriageBasics.nationality) } : {}) } } : {}),
    ...(p.partnerCriteria?.nationality?.values ? { partnerCriteria: { ...p.partnerCriteria, nationality: { ...p.partnerCriteria.nationality, values: [...new Set(p.partnerCriteria.nationality.values.map(canonicalNationality))] } } } : {}),
    lookingFor: p.lookingFor?.trim() ?? "", lifeTogether: p.lifeTogether?.trim() ?? "",
    valuesStatement: p.valuesStatement?.trim() ?? "",
    education: p.education?.trim() ?? "", marriageIntent: p.marriageIntent?.trim() ?? "",
    familyRelation: isFamilyManaged(p) ? p.familyRelation : undefined, familyAttestation: isFamilyManaged(p) && p.familyRelation ? p.familyAttestation : undefined,
  };
}

function publicApplicationAnswers({ membershipReadiness: _private, familyManaged: _draftOnly, ...answers }: Answers) {
  return answers;
}
