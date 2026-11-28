import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { MessageCirclePlus } from 'lucide-react';
import { Chat } from '../../../src/community/Community';
import { createChatDrafts } from '../../../src/community/chatDrafts';
import { messagePageSize, resolveReply, searchMessageRows, type ChatAttachment, type CommunitySource, type Connection, type Message } from '../../../src/community/data';
import { routeUpdate, type ChatSignal } from '../../../src/community/updates';
import { initializeKeyboardViewport } from '../../../src/mobile/keyboardViewport';
import fixture from './chat-comparison.json';
import voiceUrl from './comparison-voice.m4a?url';
import '../../../src/design.css';
import '../../../src/flows.css';
import '../../../src/screens.css';
import '../../../src/motion.css';
import '../../../src/mobile/keyboard.css';
import '../../../src/community/arrivalDiscovery.css';
import '../../../src/community/arrivalChat.css';
import '../../../src/arrivalSurfaces.css';
import '../../../src/typography.css';
import '../../../src/accessibility.css';

const params = new URLSearchParams(location.search);
const owner = 'chat-comparison-' + (params.get('session') || 'local');
const rowsKey = owner + '-messages';
if (params.get('reset') === '1') {
  localStorage.removeItem(rowsKey);
  localStorage.removeItem('wudayn.chat.drafts.v1.' + owner);
}
const photoUrl = '/brand/arrival/' + fixture.photoAsset;
const avatarUrl = '/demo/portraits/' + fixture.avatarAsset;
const seeded: Message[] = fixture.messages.map(({ id, mine, text, kind, time }) => {
  const attachment: ChatAttachment | undefined = kind === 'photo'
    ? { id, kind: 'photo', mime: 'image/webp', size: 84658 }
    : kind === 'voice' ? { id, kind: 'audio', mime: 'audio/mp4', size: 42572, duration: fixture.voiceDuration } : undefined;
  return { id, senderIsMe: mine, body: text, createdAt: time, attachment, ...(mine && { readByPeer: true, readAt: time }) };
});
const room: Connection = {
  id: 'comparison-room', direction: 'incoming', status: 'accepted',
  person: { id: 'comparison-peer', alias: fixture.peerName, city: 'الرياض', age: 31, occupation: '', bio: '', interests: [], reasons: [], demoPhoto: avatarUrl, isDemo: true },
};

// The comparison target has its own web data store. Only text written in this room
// is persisted; optional user-selected attachment bytes live for this page session.
const added: Message[] = JSON.parse(localStorage.getItem(rowsKey) || '[]');
const rows = [...seeded, ...added];
const uploads = new Map<string, Blob>();
const listeners = new Set<(signal?: ChatSignal) => void>();
const unavailable = async (): Promise<never> => { throw new Error('غير متاح في المعاينة.'); };
function append(message: Omit<Message, 'id' | 'createdAt'>) {
  if (message.clientId) {
    const existing = rows.find(row => row.clientId === message.clientId);
    if (existing) return existing.id;
  }
  const row = { ...message, id: crypto.randomUUID(), createdAt: new Date(Date.parse(rows[rows.length - 1].createdAt) + 60000).toISOString() };
  rows.push(row);
  const quotedUpload = row.reply && rows.find(item => item.id === row.reply?.id)?.attachment?.id.startsWith('upload-');
  if (!row.attachment && !quotedUpload) {
    added.push(row);
    localStorage.setItem(rowsKey, JSON.stringify(added));
  }
  listeners.forEach(notify => notify({ kind: 'message', requestId: room.id, messageId: row.id }));
  return row.id;
}
function incoming() { append({ senderIsMe: false, body: fixture.incomingText }); }

const source: CommunitySource = {
  drafts: createChatDrafts({
    getItem: async key => localStorage.getItem(key),
    setItem: async (key, value) => localStorage.setItem(key, value),
    removeItem: async key => localStorage.removeItem(key),
  }, owner),
  discover: async () => [], inbox: async () => [room], request: unavailable, act: unavailable,
  portraitUrl: async () => avatarUrl, setPortrait: unavailable, setPortraitPolicy: unavailable, removePortrait: unavailable,
  thread: async (_room, beforeId) => {
    const end = beforeId ? rows.findIndex(row => row.id === beforeId) : rows.length;
    return end < 0 ? [] : rows.slice(Math.max(0, end - messagePageSize), end);
  },
  messageChanges: async (_room, ids) => rows.filter(row => ids.includes(row.id)),
  searchMessages: async (_room, query, before, kind) => searchMessageRows(rows, query, before, kind),
  unreadCount: async () => 0, markRead: async () => {},
  send: async (_room, body, clientId, target, atSeconds) => append({
    senderIsMe: true, body, clientId, reply: resolveReply(rows, target, atSeconds),
  }),
  sendMedia: async (_room, file, kind, clientId, duration, viewOnce, target, atSeconds) => {
    const id = 'upload-' + clientId;
    uploads.set(id, file);
    return append({ senderIsMe: true, clientId, body: kind === 'photo' ? 'صورة' : 'رسالة صوتية',
      attachment: { id, kind, mime: file.type, size: file.size, duration, viewOnce },
      reply: resolveReply(rows, target, atSeconds) });
  },
  mediaUrl: async (_room, id) => {
    const entry = rows.find(row => row.attachment?.id === id)?.attachment;
    if (!entry || entry.viewOnce) return unavailable();
    const upload = uploads.get(id);
    if (upload) return URL.createObjectURL(upload);
    // Production hands the media renderer a Blob URL. Its waveform decoder
    // uses that exact contract; serve identical local bytes in this fixture.
    const file = await fetch(entry.kind === 'photo' ? photoUrl : voiceUrl);
    if (!file.ok) return unavailable();
    return URL.createObjectURL(await file.blob());
  },
  watch(refresh, scope) {
    const notify = routeUpdate(refresh, scope);
    listeners.add(notify);
    return () => { listeners.delete(notify); };
  },
};

function Comparison() {
  const [open, setOpen] = useState(true);
  const [header, setHeader] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setHeader(open ? document.querySelector<HTMLElement>('.cm-chat-head') : null);
  }, [open]);
  useEffect(() => {
    window.addEventListener('preview-incoming', incoming);
    return () => window.removeEventListener('preview-incoming', incoming);
  }, []);
  function back() {
    const host = (window as Window & { webkit?: { messageHandlers?: { chatComparison?: { postMessage(value: string): void } } } }).webkit;
    setOpen(false);
    host?.messageHandlers?.chatComparison?.postMessage('back');
  }
  return <div className="phone-app" dir="rtl"><main className="app-screen cm-shell">
    {open ? <Chat source={source} connection={room} viewerGender="woman" back={back} close={back} backLabel="رجوع"/>
      : <button onClick={() => setOpen(true)}>فتح المحادثة مع {fixture.peerName}</button>}
    {header && open && createPortal(<button className="cm-guide-button" id="preview-incoming" aria-label="محاكاة رسالة واردة"
      onMouseDown={e => e.preventDefault()} onClick={incoming}><MessageCirclePlus size={19} aria-hidden="true"/></button>, header)}
  </main></div>;
}

const stopKeyboard = initializeKeyboardViewport();
if (import.meta.hot) import.meta.hot.dispose(stopKeyboard);
createRoot(document.getElementById('root')!).render(<Comparison/>);
