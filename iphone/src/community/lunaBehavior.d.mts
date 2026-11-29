import type {Filters, PublicPerson} from './data';
export function hasBehavior(criteria:unknown): boolean;
export function isProfileEvidenceCriterion(item:unknown):item is {field:'behavior'|'activity'|'trait'};
export function rankBehavior(card:Partial<PublicPerson>, criteria:unknown): number;
export function profilePreferenceScore(card:Partial<PublicPerson>, criteria:unknown): number;
export function behaviorReasons(card:Partial<PublicPerson>, criteria:unknown): string[];
export const behaviorWindow: 96;
export function browseLunaPage<F extends Filters, P extends Pick<PublicPerson,'id'>>(
  options:F, fetchPage:(options:F) => Promise<P[]>
):Promise<{people:P[];nextOffset:number|null;offset:number}>;
export function browseWithBehavior<F extends Filters, P extends Pick<PublicPerson,'id'>>(
  options:F, fetchPage:(options:F) => Promise<P[]>
):Promise<P[]>;
