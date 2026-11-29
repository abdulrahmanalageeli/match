import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { messagePageSize, withOwnReaction, type CommunitySource, type Message, type ReactionEmoji } from "./data";
import { chatError, denied, outboxFor } from "./chatOutbox";
import { mergeMessages, messageOrder } from "./timeline";
import { refreshHistoricalMessages } from "./messageRefresh";

export type ThreadConnectionState = 'online' | 'offline' | 'reconnecting' | 'unavailable';

export function useThread(source: CommunitySource, requestId: string, showDraftActions = false) {
  const outbox = useMemo(() => outboxFor(source, requestId), [source, requestId]);
  const outgoing = useSyncExternalStore(outbox.subscribe, () => outbox.read().outgoing);
  const replyDraft = useSyncExternalStore(outbox.subscribe, () => outbox.read().reply);
  const hasDraft = useSyncExternalStore(outbox.subscribe, () => showDraftActions && !!outbox.read().draft);
  const [remote, setRemote] = useState<Message[]>([]);
  const remoteRef = useRef(remote); remoteRef.current = remote;
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connectionState, setConnectionState] = useState<ThreadConnectionState>('online');
  const [accessDenied, setAccessDenied] = useState(false);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [reactionChoices, setReactionChoices] = useState<Map<string, ReactionEmoji | null>>(() => new Map());
  const pendingReactionWrites = useRef(new Map<string, symbol>());
  const reactionRevision = useRef(0);
  const settledReactions = useRef(new Map<string, number>());
  const historyStarted = useRef(false);
  const olderRequest = useRef(false);
  const epoch = useRef(0);
  const newest = useRef<string | null>(null);
  const requestRefresh = useRef<() => void>(() => {});
  const requestMessage = useRef<(id: string) => void>(() => {});
  const revoke = useCallback(() => {
    epoch.current++;
    newest.current = null;
    historyStarted.current = false;
    setReady(false);
    setAccessDenied(true);
    setRemote([]);
    setHasOlder(false);
    setLoadingOlder(false);
    pendingReactionWrites.current.clear();
    setReactionChoices(new Map());
    settledReactions.current.clear();
    outbox.clear();
  }, [outbox]);

  useEffect(() => {
    let active = true;
    let fetching = false;
    let dirty = false;
    let initialized = false;
    const changedIds = new Set<string>();
    const inFlightIds = new Set<string>();
    let retries = 0;
    let accessRevoked = false;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    const clearRetry = () => { clearTimeout(retryTimer); retryTimer = undefined; };
    const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;
    async function refresh(incremental = false) {
      if (!active || document.hidden) return;
      if (isOffline()) {
        clearRetry(); setConnectionState('offline'); setLoading(false); return;
      }
      if (retryTimer !== undefined || accessRevoked) return;
      if (fetching) { if (!incremental) dirty = true; return; }
      fetching = true;
      try {
        const snapshot = remoteRef.current;
        const reactionSnapshot = reactionRevision.current;
        let generation = epoch.current;
        const ids = [...changedIds];
        changedIds.clear();
        if (incremental && initialized && source.messageChanges && ids.length && ids.length <= 100) {
          ids.forEach(id => inFlightIds.add(id));
          const changed = await source.messageChanges(requestId, ids);
          if (!active || generation !== epoch.current) return;
          if (changed.length === ids.length) {
            setRemote(previous => mergeMessages(previous, protectRecentReactions(changed, previous, reactionSnapshot)));
            outbox.reconcile(changed);
            setConnectionState(isOffline() ? 'offline' : 'online');
            setError('');
            retries = 0;
            return;
          }
        }
        const page = await source.thread(requestId);
        if (!active || generation !== epoch.current) return;
        const gap = page.length === messagePageSize && newest.current !== null && !page.some((m) => m.id === newest.current);
        if (gap) { historyStarted.current = false; generation = ++epoch.current; setLoadingOlder(false); }
        let history: Message[] = [];
        if (historyStarted.current && !gap) {
          try { history = await refreshHistoricalMessages(source, requestId, snapshot, page); }
          catch (err) {
            if (denied(err)) throw err;
            // Do not keep old sensitive rows visible when their current state cannot be checked.
            historyStarted.current = false; generation = ++epoch.current; setLoadingOlder(false);
          }
        }
        if (!active || generation !== epoch.current) return;
        // Restore only after this session has successfully read the authorized thread.
        await outbox.restore(page).catch(error => { if (denied(error)) throw error; });
        if (!active || generation !== epoch.current) return;
        newest.current = page.at(-1)?.id ?? null;
        const checkedIds = new Set(snapshot.map(row => row.id));
        const retainedIds = new Set([...history, ...page].map(row => row.id));
        setRemote((previous) => historyStarted.current && !gap ? mergeMessages(previous.filter(row => !checkedIds.has(row.id) || retainedIds.has(row.id)), protectRecentReactions([...history, ...page], previous, reactionSnapshot)) : mergeMessages(previous.filter(row => retainedIds.has(row.id)), protectRecentReactions(page, previous, reactionSnapshot)));
        if (!historyStarted.current) setHasOlder(page.length === messagePageSize);
        outbox.reconcile(page);
        initialized = true;
        setReady(true);
        setError("");
        setAccessDenied(false);
        retries = 0;
        setConnectionState(isOffline() ? 'offline' : 'online');
      } catch (err) {
        if (!active) return;
        dirty = false;
        if (denied(err)) { revoke(); accessRevoked = true; setAccessDenied(true); setConnectionState('unavailable'); }
        else if (isOffline()) setConnectionState('offline');
        else if (retries < 3) {
          setConnectionState('reconnecting');
          retryTimer = setTimeout(() => { retryTimer = undefined; void refresh(); }, [2000, 5000, 10000][retries++]);
        } else { setConnectionState('unavailable'); }
        setError(chatError(err));
      } finally {
        inFlightIds.clear();
        fetching = false;
        if (active) {
          setLoading(false);
          if (dirty || changedIds.size) {
            const incremental = !dirty;
            dirty = false; void refresh(incremental);
          }
        }
      }
    }
    function recover() {
      if (document.hidden) return;
      clearRetry(); retries = 0; accessRevoked = false;
      setConnectionState(previous => isOffline() ? 'offline' : previous === 'online' ? 'online' : 'reconnecting');
      void refresh();
    }
    const offline = () => { clearRetry(); setConnectionState('offline'); };
    requestRefresh.current = recover;
    void refresh();
    const onMessage = (id: string) => {
      if (!active) return;
      changedIds.add(id);
      void refresh(true);
    };
    // An acknowledgement just needs an existing read. A new server signal can
    // represent another change after that read took its snapshot.
    requestMessage.current = id => { if (!inFlightIds.has(id)) onMessage(id); };
    const unwatch = source.watch(refresh, {threadId: requestId, onMessage, onReceipt() {
      if (!initialized || fetching) { void refresh(); return; }
      for (const row of remoteRef.current) {
        if (row.senderIsMe && !row.deletedAt && !row.readAt && !row.readByPeer) changedIds.add(row.id);
      }
      if (changedIds.size) void refresh(true);
    }});
    document.addEventListener('visibilitychange', recover);
    window.addEventListener('online', recover);
    window.addEventListener('offline', offline);
    window.addEventListener('nisfayn:retry-reads', recover);
    return () => { active = false; clearRetry(); epoch.current++; pendingReactionWrites.current.clear(); setReactionChoices(new Map()); settledReactions.current.clear(); unwatch(); document.removeEventListener('visibilitychange', recover); window.removeEventListener('online', recover); window.removeEventListener('offline', offline); window.removeEventListener('nisfayn:retry-reads', recover); requestRefresh.current = () => {}; };
  }, [source, requestId, outbox, revoke]);

  // Also repair a missed broadcast or a response lost after the server committed.
  const previousSettlements = useRef(new Map<string, string>());
  useEffect(() => {
    const next = new Map<string, string>();
    let uncertain = false;
    const saved: string[] = [];
    for (const row of outgoing) {
      if (row.status === 'sending') continue;
      next.set(row.clientId, row.status);
      if (previousSettlements.current.get(row.clientId) === row.status) continue;
      if (row.status === 'saved') saved.push(row.id);
      else uncertain = true;
    }
    previousSettlements.current = next;
    if (uncertain) requestRefresh.current();
    else saved.forEach(id => requestMessage.current(id));
  }, [outgoing]);

  // A poll begun before a successful write must not briefly undo its result.
  function protectRecentReactions(incoming: Message[], previous: Message[], snapshot: number) {
    const reactions = new Map(previous.map(message => [message.id, message.reactions]));
    return incoming.map(message => !message.deletedAt && (settledReactions.current.get(message.id) ?? 0) > snapshot
      ? { ...message, reactions: reactions.get(message.id) ?? message.reactions } : message);
  }

  async function reactToMessage(messageId: string, reaction: ReactionEmoji | null) {
    if (!source.reactToMessage || !ready || pendingReactionWrites.current.has(messageId)) return;
    const message = remoteRef.current.find(row => row.id === messageId)
      ?? outbox.read().outgoing.find(row => row.id === messageId && row.status === 'saved');
    if (!message || message.deletedAt) return;
    const token = Symbol(messageId), generation = epoch.current;
    pendingReactionWrites.current.set(messageId, token);
    setReactionChoices(previous => new Map(previous).set(messageId, reaction));
    try {
      const reactions = await source.reactToMessage(requestId, messageId, reaction);
      if (generation !== epoch.current || pendingReactionWrites.current.get(messageId) !== token) return;
      settledReactions.current.set(messageId, ++reactionRevision.current);
      setRemote(previous => previous.map(row => row.id === messageId && !row.deletedAt ? { ...row, reactions } : row));
    } catch (cause) {
      if (generation !== epoch.current || pendingReactionWrites.current.get(messageId) !== token) return;
      if (denied(cause)) revoke();
      throw cause;
    } finally {
      if (pendingReactionWrites.current.get(messageId) === token) {
        pendingReactionWrites.current.delete(messageId);
        setReactionChoices(previous => { const next = new Map(previous); next.delete(messageId); return next; });
        requestRefresh.current();
      }
    }
  }

  async function older() {
    const first = remote[0];
    if (!first || olderRequest.current || !hasOlder || !ready) return;
    olderRequest.current = true;
    setLoadingOlder(true);
    const generation = epoch.current;
    const reactionSnapshot = reactionRevision.current;
    try {
      const page = await source.thread(requestId, first.id);
      if (epoch.current !== generation) return;
      historyStarted.current = true;
      setRemote((previous) => mergeMessages(previous, protectRecentReactions(page, previous, reactionSnapshot)));
      outbox.reconcile(page);
      setHasOlder(page.length === messagePageSize);
      setError("");
    } catch (err) {
      if (epoch.current !== generation) return;
      if (denied(err)) revoke();
      setError(chatError(err));
    } finally {
      olderRequest.current = false;
      if (epoch.current === generation) setLoadingOlder(false);
    }
  }
  // Resolve server rows by either identity; a delivered RPC response may precede
  // or follow the private realtime wake-up.
  const saved = new Set(remote.flatMap((m) => [m.id, ...(m.clientId && m.senderIsMe ? [m.clientId] : [])]));
  const deleted = new Map(remote.filter(m => m.deletedAt).map(m => [m.id, m.deletedAt]));
  const rows = ready ? [...remote, ...outgoing.filter((m) => !saved.has(m.id) && !saved.has(m.clientId)).map(m => m.reply && deleted.has(m.reply.id) ? { ...m, reply: { ...m.reply, body: 'تم حذف هذه الرسالة', deletedAt: deleted.get(m.reply.id) } } : m)]
    .map(message => !message.deletedAt && reactionChoices.has(message.id)
      ? { ...message, reactions: withOwnReaction(message.reactions, reactionChoices.get(message.id) ?? null) } : message) : [];
  if (outgoing.some(item => item.localFile)) rows.sort(messageOrder);
  return { rows, lastConfirmedId: ready ? remote.at(-1)?.id : undefined, outbox, replyDraft, hasDraft, loading, error, connectionState, accessDenied, hasOlder, loadingOlder, older, ready, reactToMessage, pendingReactionIds: new Set(reactionChoices.keys()), refresh: () => requestRefresh.current() };
}
