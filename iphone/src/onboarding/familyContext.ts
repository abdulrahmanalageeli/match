import type { MarriageBasics } from '../compatibility/marriage';

export function familyContext(gender: string | undefined, basics: MarriageBasics = {}) {
  return {
    askWifeCount: gender === 'man' && basics.maritalStatus === 'married',
  };
}

export function applicableFamilyAnswers<T extends { gender?: string; marriageBasics?: MarriageBasics }>(answers: T): T {
  const basics = answers.marriageBasics;
  if (!basics || basics.currentWives === undefined || familyContext(answers.gender, basics).askWifeCount) return answers;
  const { currentWives: _inapplicable, ...applicable } = basics;
  return { ...answers, marriageBasics: applicable };
}
