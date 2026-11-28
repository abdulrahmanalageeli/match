// The planner describes evidence to look for. Only Wudayn reads the published
// card. A behavioral hit always carries a passage the reader can check.
const fold = value => value.toLowerCase().normalize('NFKC')
  .replace(/[ًٌٍَُِّْـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه');

// Common ways Saudi profiles express the same concrete action. Preserve roles:
// appreciating a gesture, offering it, and asking a partner to do it differ.
const equivalents = [
  ['تقدير', 'اقدر', 'تعجبني', 'احب', 'يفرحني', 'تفرحني', 'يسعدني', 'تسعدني', 'تعني لي', 'تفرق معي', 'يفرق معي', 'تفرق عندي', 'يفرق عندي', 'تسوى عندي', 'يبسطني', 'تبسطني'],
  ['رساله', 'رساله', 'رسائل', 'مسيج', 'مسج'],
  ['بسيط', 'بسيطه', 'بسيط', 'صغيره', 'صغير', 'خفيفه'],
  ['اطمئن', 'اطمن', 'اطمئن', 'اتطمن', 'اتطمن عليه'],
  ['اسولف', 'اسولف', 'ادردش', 'اتكلم', 'اتحدث'],
  ['انصت', 'اصغي', 'انصت', 'اسمع له', 'اسمع لها', 'استمع'],
  ['كلام', 'كلام', 'كلمات'],
  ['حلو', 'حلو', 'حلوه', 'لطيف', 'لطيفه'],
  ['زحمه', 'زحمه', 'انشغال'],
  ['خلاف', 'خلاف', 'اختلاف', 'زعل', 'نزاع'],
  ['التخطيط', 'اخطط', 'ارتب من بدري', 'ارتب مسبقا'],
];
const rewrites = new Map(equivalents.flatMap(([key, ...words]) => words.map(word => [word, key])));
const fillers = new Set('انا اني ان معي لي علي على في من عن مع لو اذا ان الي اللي هذا هذي هذه هو هي احد شي شيء وقت جدا دايم دائما مره شوي كل'.split(' '));
const negation = /(?:^|\s)(?:ما\s+(?:ا(?!حد\b)|ي|ت|ن)\S*|ماحب\S*|مابي|ماني|مب|مو|لست|لا|ليس\S*|اكره|اتجنب|مستحيل|بدون|never|not|dislike|hate|don['’]?t)(?=\s|$)/u;
const partnerWish = /(?:^|\s)(?:(?:ادور|ابحث)\s+(?:عن|علي)|(?:ابي|ابغي|ودي|اتمني|افضل|احتاج)\s+(?:احد|شخص|شريك\S*|زوج\S*|بنت|رجل|وحده|واحد)|شريك\S*\s+(?:يكون|تكون)|looking for|my partner should)(?=\s|$)/u;
const otherSpeaker = /(?:^|\s)(?:اختي|اخوي|امي|ابوي|صديقتي|صاحبي|زوجتي|زوجي|my friend|my sister|my brother)(?=\s|$)/u;
const familySubject = /^(?:بنتي|ابنتي|ولدي|ابني|اختي|اخوي|اخي|ابنتنا|ابننا)\s+/u;
const roleWords = new Set(['ادلع','يدلعني','تدلعني','يدلع','تدلع','ارسل','ترسل','يرسل','اسمع','يسمعني','تسمعني']);

function tokens(text) {
  const words = fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
  const basic = words.map(word => word.replace(/^(?:وال|ال)(?=[\u0621-\u064a]{3})/u, ''));
  const result = [];
  for (let i = 0; i < basic.length; i++) {
    const triple = basic.slice(i,i+3).join(' ');
    if (i + 2 < basic.length && rewrites.has(triple)) {
      result.push(rewrites.get(triple));
      i += 2;
      continue;
    }
    const pair = basic.slice(i,i+2).join(' ');
    if (i + 1 < basic.length && rewrites.has(pair)) {
      result.push(rewrites.get(pair));
      i++;
    } else if (!fillers.has(basic[i])) result.push(rewrites.get(basic[i]) ?? basic[i]);
  }
  return result;
}

function passages(card) {
  // A relative may be writing in their own voice. Partner wishes, names,
  // interests, photos and private assessments cannot establish this behavior.
  const strings = [card.bio, card.valuesStatement, card.lifeTogether, card.beenaStory?.text];
  return strings.filter(value => typeof value === 'string')
    .flatMap(value => value.split(/[.!?؟؛;،,\n]+|\s+(?:بس|لكن)\s+/u))
    .map(value => value.trim()).filter(value => value.length > 2)
    .flatMap(quote => {
      const folded = fold(quote);
      if (negation.test(folded) || partnerWish.test(folded)) return [];
      if (card.familyManager ? !familySubject.test(folded) : otherSpeaker.test(folded)) return [];
      return [{quote, words:tokens(card.familyManager ? folded.replace(familySubject, '') : folded)}];
    });
}

function matches(passage, {term, cues}) {
  const words = passage.words;
  if (!cues.length) return false;
  // An explicit self-description is also valid even if folding would remove
  // its subject and leave only one adjective.
  if (/^(?:انا|اني|i am)\s/u.test(fold(term)) && (' '+fold(passage.quote).split(/[^\p{L}\p{N}]+/u).join(' ')+' ').includes(' '+fold(term)+' ')) return true;
  // Anchor all content cues in one short passage; Arabic word order can vary.
  // A single common word such as "رسالة" is never a behavioral interpretation.
  const unique = [...new Set(cues)];
  if (unique.length < 2 && !(unique.length === 1 && roleWords.has(unique[0]))) return false;
  const size = Math.max(9, unique.length + 4);
  return words.some((word, i) => unique.includes(word)
    && unique.every(cue => words.slice(i,i+size).includes(cue)));
}

function rubric(criteria) {
  if (!Array.isArray(criteria)) return [];
  return criteria.filter(item => item?.field === 'behavior').map(group => ({
    ...group, cues:Array.isArray(group.terms) ? group.terms.filter(term => typeof term === 'string')
      .map(term => ({term, cues:tokens(term)})) : [],
  }));
}

function readEvidence(card, groups) {
  if (!groups.length) return {score:0, reasons:[]};
  const sections = passages(card);
  const reasons = new Set();
  let score = 0;
  for (const group of groups) {
    const hits = sections.filter(passage => group.cues.some(clue => matches(passage, clue)));
    if (group.kind === 'exclude' || (!hits.length && group.kind === 'must')) return {score:-1, reasons:[]};
    if (!hits.length) continue;
    // Count independent evidence, not the number of synonyms generated.
    score += 2 + Math.min(2, hits.length-1);
    const quote = hits.reduce((a,b) => a.quote.length <= b.quote.length ? a : b).quote;
    const source = card.familyManager ? 'في وصف الأهل' : 'في الملف';
    reasons.add('قد يناسب وصفك «' + group.label + '». ورد ' + source + ' «' + quote + '»');
  }
  return {score: score || -1, reasons:[...reasons]};
}

export const hasBehavior = criteria => Array.isArray(criteria) && criteria.some(item => item?.field === 'behavior');
export const rankBehavior = (card, criteria) => readEvidence(card, rubric(criteria)).score;
export const behaviorReasons = (card, criteria) => readEvidence(card, rubric(criteria)).reasons;

// Bound each request to four normal authorized pages. Keep the Luna key even
// when empty: the RPC uses its presence to enforce tier and eligibility.
export const behaviorWindow = 96;
export async function browseWithBehavior(options, fetchPage) {
  if (!hasBehavior(options.luna)) return fetchPage(options);
  const filters = {...options, luna:options.luna.filter(item => item.field !== 'behavior'),
    eligibleOnly:true, afterId:undefined, subjectId:undefined};
  const groups = rubric(options.luna);
  const matches = new Map();
  const pageSize = 24;
  for (let offset = 0; offset < behaviorWindow; offset += pageSize) {
    const page = await fetchPage({...filters, offset});
    for (const card of page) {
      if (card.eligible === false || matches.has(card.id)) continue;
      const score = readEvidence(card, groups).score;
      if (score > 0) matches.set(card.id,{card,score});
    }
    if (options.mode === 'recommended' || page.length < pageSize) break;
  }
  const sorted = [...matches.values()].sort((a,b) => {
    if (options.mode === 'recommended' && a.card.recommendationKind !== b.card.recommendationKind)
      return Number(a.card.recommendationKind === 'close') - Number(b.card.recommendationKind === 'close');
    const age = options.sort === 'youngest' ? a.card.age-b.card.age : options.sort === 'oldest' ? b.card.age-a.card.age : 0;
    return age || b.score - a.score;
  }).map(match => match.card);
  if (options.subjectId) return sorted.filter(card => card.id === options.subjectId);
  const cursor = options.afterId ? sorted.findIndex(card => card.id === options.afterId) : -1;
  if (options.afterId && cursor === -1) return [];
  const start = options.offset ?? cursor+1;
  return sorted.slice(start,start+pageSize);
}
