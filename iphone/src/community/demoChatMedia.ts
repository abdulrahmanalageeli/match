import voiceNotes from './demoVoiceNotes.json' with { type: 'json' };
import galleryCaptions from './demoGalleryCaptions.json' with { type: 'json' };
import type { Message, PublicPerson } from './data';

type VoiceNote = { line: string; duration: number };
const voices: Record<string, VoiceNote> = voiceNotes;
export const demoAlbumCaptions: Readonly<Record<string, readonly string[]>> = galleryCaptions;
export type DemoMedia = { file: Blob; kind: 'audio' | 'photo'; duration?: number; key?: string };
export type DemoMediaReply = { body: string; media?: DemoMedia };
export type LocalObservation = { transcript?: string; labels?: string[]; monochrome?: boolean };
export type DemoMediaAccess = {
  observe(row: Message): Promise<LocalObservation | undefined>;
  gallery(personId: string, index: 1 | 2): Promise<Blob | undefined>;
  voice(personId: string): Promise<Blob | undefined>;
  say(personId: string, line: string): Promise<{ file: Blob; duration: number } | undefined>;
};

function normalized(text: string) {
  return text.replace(/[\u064b-\u065f\u0670ـ]/gu, '').replace(/[إأآ]/gu, 'ا').replace(/ى/gu,'ي');
}

function requestedMedium(value: string) {
  const text = normalized(value);
  const photo = /صور|تصوير/.test(text);
  const voice = /فويس|فويز|تسجيل|صوت[كيا ]|بالصوت/.test(text);
  if (!photo && !voice || /(?:ما (?:ابي|ودي|ابغي|احتاج)|(?:بدون|بلا) (?:ال)?(?:صور|صوت|فويس|تسجيل)|(?:لا|مو لازم) (?:ت?رسل|ت?صور|ت?سجل)|كيف (?:ارسل|اسجل)|ما (?:ترسل|ترسلي))/.test(text)) return;
  const action=/(?:ارسل|ترسل|تسجل|سجل[ي ]|رد[ي ]|ترد|ور[ين]|نشوف|اشوف|اسمع|نسمع|اخر شي صور|شارك)/.test(text);
  const direct=/(?:ممكن|ودي|ابي|ابغي|عندك)\s+(?:لي\s+|ب)?(?:صور|تسجيل|فويس|فويز|صوتك)/.test(text);
  if (!action && !direct) return;
  return photo ? 'photo' : 'audio';
}

// Restrict photo observations to nonsensitive things. Never infer who appears,
// their appearance, religion, location, relationship or other personal details.
const sceneReplies: [RegExp, string][] = [
  [/coffee|espresso|cappuccino|coffeehouse/, 'القهوة اللي في الصورة، تسويها في البيت ولا من مقهى؟'],
  [/flower|bouquet|floral/, 'لفتني الورد في الصورة. وش أكثر نوع تحبه؟'],
  [/book|library|bookshelf/, 'الكتب في الصورة شدتني. فيه واحد تنصح فيه؟'],
  [/baking|bread|pastry|cake|dessert/, 'شكله شيء لذيذ! من يدك؟'],
  [/beach|seashore|ocean|coast/, 'البحر في الصورة يشرح الصدر. تحب تروحه كثير؟'],
  [/mountain|hiking/, 'لفتني منظر الجبال. من طلعة مشي؟'],
  [/garden|forest|botany/, 'الخضار في المكان حلو. تحب تطلع لأماكن كذا؟'],
  [/pottery|ceramic/, 'لفتني الفخار. هذا من شغلك؟'],
];

export async function demoMediaReply(
  person: PublicPerson, last: Message, rows: readonly Message[], access: DemoMediaAccess,
  replyToWords: (words: string) => string,
): Promise<DemoMediaReply | undefined> {
  const voice = voices[person.id];
  if (!voice) return;
  const received = last.attachment;
  const observed = received && !received.viewOnce ? await access.observe(last).catch(() => undefined) : undefined;
  const words = observed?.transcript?.trim().slice(0, 1000) || (received ? '' : last.body);
  const request = requestedMedium(words);
  const seen = last.reply ? rows.find(row=>row.id===last.reply!.id && !row.senderIsMe && !row.deletedAt) :
    rows.filter(row=>!row.senderIsMe && !row.deletedAt).at(-1);
  if (!request && /وش|ايش|وين|فين|احك|قول|وضح|قصة|حكاية|اي واحد|هذا ايه/.test(normalized(words)) && seen?.demoAsset) {
    if (seen.demoAsset==='voice-introduction' && (last.reply || /الصوت|التسجيل|قلت|قلتي/.test(words))) return {body:voice.line};
    const frame=seen.demoAsset==='gallery-1' ? 0 : seen.demoAsset==='gallery-2' ? 1 : -1;
    if (frame>=0 && (last.reply || /صورة|الصوره|اللقطة|المكان|هذي|وهذا/.test(words))) return {body:demoAlbumCaptions[person.id][frame]};
  }
  if (request === 'photo') {
    if (/(?:وجه|سيلفي|صورتك|صورك (?:الشخصي|الخاص)|صورتها|صورته(?: |$)|شكلك|صور(?:ة|ت)? (?:بنتك|ولدك|اختك))/.test(normalized(words))) {
      return { body: person.familyManager ? 'الصور الشخصية قرار يرجع لصاحب الملف. نقدر نتكلم هنا عن اللي يهمك في التعارف.' : 'أفضل أخلي الصور الشخصية للوقت اللي نكون فيه مرتاحين أكثر.' };
    }
    const used = new Set(rows.filter(r => !r.senderIsMe && !r.deletedAt).map(r => r.demoAsset));
    const topics=['كتاب','متحف','بحر','مشي','ورد','قهوة','اكل','فخار','لعب','مدرس','مزرعة','كاميرا','خبز','خريطة','قماش'];
    const topicsRequested=topics.filter(topic=>normalized(words).includes(topic));
    const matches=(index:1|2)=>topicsRequested.some(topic=>normalized(demoAlbumCaptions[person.id][index-1]).includes(topic));
    const frames: (1|2)[]=[1,2];
    if (topicsRequested.length && !frames.some(matches)) return {body:'ما عندي صورة لهالشي هنا.'};
    for (const index of topicsRequested.length ? frames.filter(matches) : frames) {
      const key = 'gallery-' + index;
      if (used.has(key)) continue;
      const file = await access.gallery(person.id,index).catch(() => undefined);
      if (file) return { body: 'صورة', media: { file, kind: 'photo', key } };
    }
    return { body: used.size ? 'هذي الصور اللي عندي هنا. أي وحدة عجبتك؟' : 'ما عندي صورة مناسبة أرسلها الحين.' };
  }
  if (request === 'audio') {
    const contentQuestion = /دوام|شغل|عمل|زواج|اهل|بيت|سكن|خلاف|نقاش|شريك|ويكند|هواي|فراغ/.test(normalized(words));
    const used = rows.some(r => !r.senderIsMe && !r.deletedAt && r.demoAsset === 'voice-introduction');
    if (!used && (!contentQuestion || /ويكند|هواي|فراغ/.test(normalized(words)))) {
      const file = await access.voice(person.id).catch(() => undefined);
      if (file) return { body: 'رسالة صوتية', media: { file, kind: 'audio', duration: voice.duration, key: 'voice-introduction' } };
    }
    const line = contentQuestion ? replyToWords(words) : 'وش ودك تعرف؟ أقدر أجاوبك هنا.';
    const recording = await access.say(person.id,line).catch(() => undefined);
    return recording ? { body: 'رسالة صوتية', media: { ...recording, kind: 'audio' } } : { body: line };
  }
  if (!received) return;
  if (observed?.transcript) return { body: replyToWords(words) };
  if (received.viewOnce) return { body: 'وصلت الصورة. وش ودك نتكلم عنه فيها؟' };
  if (received.kind === 'audio') return { body: 'وصلني التسجيل. ممكن تكتب لي آخر نقطة عشان أردّ عليها؟' };
  const scene = (observed?.labels ?? []).join(' ');
  const response = sceneReplies.find(([match]) => match.test(scene))?.[1];
  return { body: response ?? (observed?.monochrome ? 'تصوير بالأبيض والأسود؟ وش قصة اللقطة؟' : 'وصلت الصورة، وش قصتها؟') };
}

export async function bundledDemoVoice(personId: string) {
  if (!Object.hasOwn(voices,personId)) return;
  const response = await fetch('/demo/voice/' + personId + '.m4a');
  if (!response.ok || !/^(?:audio|video)\/(?:mp4|x-m4a)/i.test(response.headers.get('content-type') ?? '')) return;
  const data = await response.blob();
  if (data.size) return new Blob([data],{type:'audio/mp4'});
}
