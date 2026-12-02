import { createContext, useEffect, useState } from 'react';
import type { CommunitySource } from './data';

/**
 * "I prefer writing": `mine` is the viewer's own switch, `peer` the other person's in this conversation.
 * It states a preference and nothing about why. While either is on, the conversation offers no voice
 * notes or calls, and a voice note that still arrives can be answered with a request to write it.
 */
export type TextFirstState = { mine: boolean; peer: boolean };
export const TextFirst = createContext<TextFirstState>({ mine: false, peer: false });
export const writeItRequest = 'ممكن تكتبها لي؟ أفضّل الرسائل المكتوبة.';

export function useTextFirst(source: CommunitySource, connectionId: string | undefined): TextFirstState {
  const [state, setState] = useState<TextFirstState>({ mine: false, peer: false });
  useEffect(() => {
    if (!connectionId || !source.textFirst || !source.textFirstPeers) { setState({ mine: false, peer: false }); return; }
    let alive = true, reading = false;
    const read = async () => {
      if (reading) return;
      reading = true;
      try {
        const [mine, peers] = await Promise.all([source.textFirst!(), source.textFirstPeers!()]);
        if (alive) setState(previous => { const next = { mine, peer: peers.includes(connectionId) }; return previous.mine === next.mine && previous.peer === next.peer ? previous : next; });
      } catch { /* keep the last known state; voice stays as it was */ }
      finally { reading = false; }
    };
    void read();
    const stop = source.watch(() => void read(), 'nonChat');
    return () => { alive = false; stop(); };
  }, [source, connectionId]);
  return state;
}
