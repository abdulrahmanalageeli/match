import { demoAssessmentSeeds, demoSurvey } from '../../src/community/demoAssessmentSeeds.mjs';
import interestLabels from '../../src/compatibility/interests.json' with { type: 'json' };
import type { MemberDetail, MemberRow } from './types';

// This namespace never overlaps an Auth UUID. Keep member-app persona IDs stable.
export const discoveryIdPattern = 'demo-w?p[0-9]{2}';
export const isDiscoveryId = (id: string) => id.startsWith('demo-');

export type DiscoveryState = Record<string, Pick<MemberRow, 'status' | 'revision' | 'suspended' | 'paused'>
  & Partial<Pick<MemberDetail, 'displayName' | 'profession' | 'bio'>>>;

export function discoveryRoster(states?: DiscoveryState): MemberDetail[] {
  return demoAssessmentSeeds.filter(({ id }) => !states || Object.hasOwn(states, id)).map(({ id, seed, index, genderIndex }) => ({
    memberId: 'demo-' + id, accountSource: 'discovery_demo', isDummy: true,
    displayName: seed.alias, gender: genderIndex === 1 ? 'woman' : 'man',
    age: seed.age, city: seed.city, profession: seed.occupation, education: seed.education,
    bio: seed.bio, lifeTogether: seed.home, lookingFor: seed.lookingFor, valuesStatement: seed.values,
    interests: seed.interests.map(key => interestLabels[key as keyof typeof interestLabels] ?? key),
    familyManager: seed.familyManager,
    familyPreference: ['family_before_formal', 'after_formal'].includes(seed.meeting) ? 'من البداية' : 'بعد التعارف الأول',
    marriageIntent: seed.timeline === 'when_ready' ? 'تعارف جاد على مهل' : 'تعارف جاد يهدف إلى الزواج',
    preferredMinAge: Math.max(22, seed.age - 7), preferredMaxAge: Math.min(48, seed.age + 9),
    membershipTier: seed.membershipTier,
    beenaStory: seed.beena.story?.share ? { scenarioId: seed.beena.story.scenarioId, text: seed.beena.story.text } : undefined,
    status: 'approved', suspended: false, revision: '1', submittedAt: null,
    consentVersion: null, consentedAt: null, assessmentVersion: 'marriage-v4',
    answeredTopics: Object.keys(demoSurvey(seed, index, 'marriage-v4')).length + seed.currentTraits.length + seed.partnerTraits.length,
    ...states?.[id],
  }));
}

// Remote pages use a UUID keyset. Only append catalog rows when that keyset
// ends, then page within the catalog without sending its IDs to a database RPC.
export async function directoryPage(status: string, before: string | undefined,
  remote: (status: string, before?: string) => Promise<MemberRow[]>,
  state: () => Promise<DiscoveryState>): Promise<MemberRow[]> {
  const catalogPage = before && isDiscoveryId(before);
  const members = catalogPage ? [] : await remote(status, before);
  if (members.length >= 50 || !['all', 'approved', 'pending', 'suspended', 'dummy'].includes(status)) return members;
  const roster = discoveryRoster(await state()).filter(row =>
    (!catalogPage || row.memberId < before!) && (['all', 'dummy'].includes(status) ||
      (status === 'suspended' ? row.suspended : !row.suspended && row.status === status)));
  roster.sort((a, b) => b.memberId.localeCompare(a.memberId));
  return [...members, ...roster].slice(0, 50);
}
