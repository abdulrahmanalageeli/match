import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { CommunitySource } from './data';

type ReadingAnchor = { id: string; offset: number };
const recentPositions = new WeakMap<CommunitySource, Map<string, ReadingAnchor>>();

export function useChatReading(source: CommunitySource, id: string, log: RefObject<HTMLDivElement | null>,
  atBottom: RefObject<boolean>, thread: { ready: boolean }, visible: boolean) {
  const [firstUnreadId, setFirstUnreadId] = useState<string | null>(null);
  const [positioned, setPositioned] = useState(false);
  const restore = useRef(true);
  const position = useRef<ReadingAnchor | null>(null);
  function remember() {
    const element = log.current;
    if (!element || !positioned) return;
    const top = element.getBoundingClientRect().top;
    const row = atBottom.current ? undefined : Array.from(element.querySelectorAll<HTMLElement>('[data-row-id]'))
      .find(item => item.getBoundingClientRect().bottom > top);
    position.current = row?.dataset.rowId ? {id: row.dataset.rowId, offset: row.getBoundingClientRect().top - top} : null;
  }
  function rememberConversation() {
    if (!log.current || !positioned) return;
    remember();
    const saved = recentPositions.get(source) ?? new Map<string, ReadingAnchor>();
    saved.delete(id);
    if (position.current) saved.set(id, position.current);
    if (saved.size > 20) saved.delete(saved.keys().next().value!);
    recentPositions.set(source, saved);
  }
  useLayoutEffect(() => {
    let active = true;
    restore.current = true;
    position.current = recentPositions.get(source)?.get(id) ?? null;
    setPositioned(false);
    setFirstUnreadId(null);
    if (source.readState) void source.readState(id).then(value => {
      if (active) setFirstUnreadId(value.firstUnreadId);
    }).catch(() => {});
    return () => { active = false; };
  }, [source, id]);
  useLayoutEffect(() => {
    if (!visible) { restore.current = true; return; }
    const element = log.current;
    if (!element || !thread.ready || !restore.current) return;
    const saved = position.current;
    const row = saved && Array.from(element.querySelectorAll<HTMLElement>('[data-row-id]')).find(item => item.dataset.rowId === saved.id);
    element.scrollTop = row && saved ? element.scrollTop + row.getBoundingClientRect().top - element.getBoundingClientRect().top - saved.offset : element.scrollHeight;
    atBottom.current = element.scrollHeight - element.scrollTop - element.clientHeight < 60;
    restore.current = false;
    setPositioned(true);
  }, [source, id, visible, thread.ready, log, atBottom]);
  return { firstUnreadId, positioned: positioned && visible, remember, rememberConversation };
}
