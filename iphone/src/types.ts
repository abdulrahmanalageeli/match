import type { MatchFit } from "./compatibility/model";
import type { MarriageBasics, PartnerCriteria } from "./compatibility/marriage";
import type { PublicAvatar } from "./compatibility/appearance";
import type { SignupConsents } from "./legal/consent";
import type { BeenaProfile } from "./beena/model";

export type PortraitRevealPolicy = 'never' | 'matched' | 'serious' | 'family';
export type ProfilePortrait = { id: string; path: string; blur: number; revealPolicy?: PortraitRevealPolicy; hasClear?: boolean; revealed?: boolean };

export type Profile = {
  /** Member-chosen public nickname. */
  displayName: string;
  /** Owner-only identity fields. */
  firstName?: string;
  lastName?: string;
  /** Private date-only Gregorian birthday; never part of public person cards. */
  birthDate?: string;
  age: number;
  gender: "woman" | "man";
  city: string;
  profession: string;
  bio: string;
  lookingFor?: string;
  valuesStatement?: string;
  lifeTogether?: string;
  education?: string;
  marriageIntent?: string;
  marriageBasics?: MarriageBasics;
  publicAvatar?: PublicAvatar | null;
  portrait?: ProfilePortrait | null;
  signupConsents?: SignupConsents;
  appearanceVersion?: "appearance-v1";
  partnerCriteria?: PartnerCriteria;
  personalityAnswers?: Record<string, string>;
  personalityVersion?: "personality-v1" | "personality-v2";
  beena?: BeenaProfile | null;
  contact: string;
  preferredMinAge: number;
  preferredMaxAge: number;
  familyPreference: string;
  interestIds?: string[];
  surveyAnswers?: Record<string, string>;
  assessmentVersion?: "legacy-v0" | "marriage-v1" | "marriage-v2" | "marriage-v3" | "marriage-v4";
  hardRequirements?: string[];
  priorityCategories?: string[];
  /** Set when a relative registered and manages this profile; shown to members as «حساب عائلي». Fixed after the first submission. */
  familyRelation?: 'father' | 'mother' | 'brother' | 'sister' | 'relative';
  /** Sent once, with the first submission of a family-managed profile. */
  familyAttestation?: 'family-managed-v1';
};

export type Proposal = {
  /** Generated portrait for fictional demos only. */
  demoPhoto?: string;
  fit?: MatchFit;
  id: string;
  alias: string;
  age: number;
  city: string;
  occupation: string;
  bio: string;
  interests: string[];
  reasons: string[];
  status: "pending" | "interested" | "mutual";
  contact?: string;
};

export type MembershipReceiptData = {
  id:string; source:'staff'|'scheduled'|'manual'|'apple'|'member'; tier:'premium'|'seriousness';
  kind:'grant'|'extend'|'end'|'apple'; promotion?:boolean; appleTrial?:boolean; startsAt:string; endsAt:string;
};

export type AccountState = {
  prelaunch?: { locked: boolean; subscribed: boolean };
  demoDiscoveryEnabled?: boolean;
  demoInteractionsEnabled?: boolean;
  demoDeviceAlertsEnabled?: boolean;
  testingTrial?: {enabled:boolean;eligible?:boolean;expiresAt:string|null};
  user: {
    id: string;
    email: string | null;
    applicationStatus: "draft" | "pending" | "approved";
    appAccountToken: string;
    paused: boolean;
    /** Member-requested changes awaiting review; existing accepted conversations remain available. */
    profileReviewPending?: boolean;
    /** The screening held the application for a person to decide. */
    screeningHold?: boolean;
    nextPublicProfileEditAt?: string | null;
    nextCompatibilityEditAt?: string | null;
    /** The server accepts a profile registered and managed by a relative; the entry stays hidden without it. */
    familyRegistration?: boolean;
    /** The server records the registration-record agreement and its interaction counts. */
    registrationRecord?: boolean;
  };
  profile: Profile | null;
  currentGiftUntil?:string|null;
  currentMemberGiftUntil?:string|null;
  giftInvitations?:number;
  giftsReady?:number;
  membershipNotice?:MembershipReceiptData|null;
  membershipTesting?: {selected:'actual'|'free'|'premium'|'seriousness'};
  membership: { tier?:"free"|"premium"|"seriousness"; connectionLimit?:number; status?:'free'|'expired'|'trial'|'paid'|'granted'; active: boolean; expiresAt: string | null; canStart: boolean };
  introduction: {
    fit?: MatchFit;
    id: string;
    status: "proposed" | "waiting" | "mutual";
    person: Pick<
      Profile,
      "displayName" | "age" | "city" | "profession" | "bio" | "familyPreference"
    > & { interests?: string[] };
    reasons?: string[];
    contact: string | null;
  } | null;
};

export type Decision = "accept" | "pass" | "block" | "report";

export function toProposal(
  introduction: AccountState["introduction"],
): Proposal | null {
  if (!introduction) return null;
  const { person, status } = introduction;
  return {
    id: introduction.id,
    fit: introduction.fit,
    alias: person.displayName,
    age: person.age,
    city: person.city,
    occupation: person.profession,
    bio: person.bio,
    reasons:
      introduction.reasons ??
      (person.familyPreference ? [person.familyPreference] : []),
    interests: person.interests ?? [],
    status:
      status === "proposed"
        ? "pending"
        : status === "waiting"
          ? "interested"
          : "mutual",
    contact:
      status === "mutual" && introduction.contact
        ? introduction.contact
        : undefined,
  };
}
