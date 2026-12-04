import { createContext } from 'react';

/** Puts a question into the open conversation's composer. Undefined wherever no conversation can receive it. */
export const AskInChat = createContext<((text: string) => void) | undefined>(undefined);
/** The member's own display name, for readings that speak about both people by name. */
export const ViewerName = createContext<string | undefined>(undefined);
/** Opens the move to the current compatibility questions; set only for a member on an older assessment. */
export const AssessmentUpdate = createContext<(() => void) | undefined>(undefined);

const key = (scope: string) => `wudayn:discussed:${scope}`;
/** Questions the member marked as discussed, kept on this device per connection. */
export function readDiscussed(scope: string): Set<string> {
  try { const value = JSON.parse(localStorage.getItem(key(scope)) ?? '[]'); return new Set(Array.isArray(value) ? value.filter(item => typeof item === 'string').slice(0, 200) : []); }
  catch { return new Set(); }
}
export function writeDiscussed(scope: string, ids: Set<string>) {
  try { localStorage.setItem(key(scope), JSON.stringify([...ids].slice(0, 200))); } catch { /* private mode: the tick lasts for this visit only */ }
}

/** The viewer's own city and interests, so Luna's search can open with ideas written for them. */
export const ViewerSearch = createContext<import('./lunaPlan').ViewerSearchProfile | undefined>(undefined);
