import { useSyncExternalStore } from 'react';
import type { Profile } from '../types';

/** What the tab bar needs to show the member to themselves: no network, no private photo. */
export type MemberIdentity = { name?: string; avatar?: Profile['publicAvatar']; photo?: string };

let identity: MemberIdentity = {};
const listeners = new Set<() => void>();

export function setMemberIdentity(next: MemberIdentity) {
  if (next.name === identity.name && next.avatar === identity.avatar && next.photo === identity.photo) return;
  identity = next;
  listeners.forEach(listener => listener());
}

export function useMemberIdentity() {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => listeners.delete(listener); }, () => identity, () => identity);
}
