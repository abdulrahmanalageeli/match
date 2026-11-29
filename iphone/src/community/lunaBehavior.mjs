import interestLabels from '../compatibility/interests.json' with {type:'json'};
import {traitCues} from './lunaTraitCues.mjs';

// The planner describes evidence to look for. Only Wudayn reads the published card.
const fold = value => value.toLowerCase().normalize('NFKC')
  .replace(/[ًٌٍَُِّْـ]/gu, '').replace(/[أإآ]/gu, 'ا').replace(/ى/gu, 'ي').replace(/ة/gu, 'ه');
const wordsOnly = value => fold(value).replace(/[^\p{L}\p{N}'’]+/gu, ' ').trim();

// Common ways Saudi profiles express the same concrete action. Preserve roles:
// appreciating a gesture, offering it, and asking a partner to do it differ.
const equivalents = [
  ['تقدير', 'اقدر', 'تعجبني', 'احب', 'افرح', 'انبسط', 'يفرحني', 'تفرحني', 'يسعدني', 'تسعدني', 'تعني لي', 'تفرق معي', 'يفرق معي', 'تفرق عندي', 'يفرق عندي', 'تسوى عندي', 'يبسطني', 'تبسطني', 'يفرحها', 'تفرحها', 'يسعدها', 'تسعدها', 'يفرحه', 'تفرحه', 'يسعده', 'تسعده'],
  ['رساله', 'رساله', 'رسائل', 'مسيج', 'مسج', 'برساله', 'برسائل', 'بمسج'],
  ['بسيط', 'بسيطه', 'بسيط', 'صغيره', 'صغير', 'خفيفه'],
  ['اطمئن', 'اطمن', 'اطمئن', 'اتطمن', 'اتطمن عليه'],
  ['اسولف', 'اسولف', 'ادردش', 'اتكلم', 'اتحدث'],
  ['انصت', 'اصغي', 'انصت', 'اسمع له', 'اسمع لها', 'استمع'],
  ['كلام', 'كلام', 'كلمات'],
  ['حلو', 'حلو', 'حلوه', 'لطيف', 'لطيفه'],
  ['زحمه', 'زحمه', 'انشغال'],
  ['خلاف', 'خلاف', 'اختلاف', 'زعل', 'نزاع'],
  ['تخطيط', 'اخطط', 'ارتب اموري', 'انظم اموري', 'ارتب وقتي', 'انظم وقتي', 'ارتب جدولي'],
];
const rewrites = new Map(equivalents.flatMap(([key, ...words]) => words.map(word => [word, key])));
const fillers = new Set('انا اني ان معي لي علي على في من عن مع لو اذا ان الي اللي هذا هذي هذه هو هي احد شي شيء وقت جدا دايم دائما مره شوي كل'.split(' '));
const activityVerbs = String.raw`[اأ](?:قرا|طبخ|مشي|سافر|صور|لعب|زور|كتب)`;
const joinedMa = String.raw`م[اآ](?:[أإا]?حب|[أإا]بي|[أإا]بغ|ودي|[أإا]فضل|[أإا]فرح|[أإا]نبسط|[أإا]قدر|[أإا]هتم|عجب|[أإا]رسل|[أإا]دلع|${activityVerbs}|[يت](?:حب|عجب|فرح|سعد|بسط|فرق|عن|ناسب))\p{L}*`;
const negation = new RegExp(String.raw`(?:^|\s)(?:[وف]?(?:ما\s+(?:[ايتن]\p{L}+|حب\p{L}*|ودي|عمري|راح|قدرت|عندي)|${joinedMa}|ماني\p{L}*|مب|مو|موب|مهو|مهي|لست|لا|ليس\p{L}*|اكره|اتجنب|مستحيل|بدون)|never|not|dislike|hate|don['’]?t)(?=\s|$)`, 'u');
const partnerWish = /(?:^|\s)(?:[وف]?(?:(?:ادور|ابحث)\s+(?:عن|علي)|(?:ابي|ابغي|ابغا|ودي|اتمني|افضل|احتاج|نفسي)\s+(?:في\s+)?(?:احد|شخص|شريك\S*|زوج\S*|بنت|رجل|وحده|واحد)|شريك\S*\s+(?:يكون|تكون))|looking for|my partner should)(?=\s|$)/u;
const otherSpeaker = /(?:^|\s)(?:[وف]?(?:اختي|اخوي|امي|ابوي|صديقتي|صاحبي|زوجتي|زوجي)|my friend|my sister|my brother)(?=\s|$)/u;
const familySubject = /^[وف]?(?:بنتي|ابنتي|ولدي|ابني|اختي|اخوي|اخي|ابنتنا|ابننا)\s+/u;
const familyFirstPerson = /(?:^|\s)[وف]?(?:انا|اني|احب|اقدر|افرح|انبسط|معي|عندي|لي|[يت](?:فرحني|سعدني|بسطني|دلعني|سمعني|طمني|عجبني)|ادلع|ارسل|اهدي|ابادر)(?=\s|$)/u;
const familyReceiving = /(?:^|\s)[وف]?[يت](?:فرح|سعد)(?:ها|ه)(?=\s|$)/u;
const giving = /(?:^|\s)[وف]?(?:ادلع(?:ه|ها)?|ارسل(?:ه|ها|ت)?|اهدي(?:ه|ها|ت)?|ابادر|اقول|اسمع\s+(?:له|لها))(?=\s|$)/u;
const receiving = /(?:^|\s)[وف]?(?:[يت](?:دلعني|فرحني|سعدني|بسطني|سمعني|طمني|فرق\s+(?:معي|عندي)|رسل\s+لي)|تعني\s+لي|افرح|انبسط)(?=\s|$)/u;
// Keep a new self-description separate from a preceding negated or third-party
// statement. Leave ordinary conjunctions inside a single piece of evidence.
const clauseBoundary = new RegExp(String.raw`[.!?؟؛;،,\n…]+|\s+(?:[وف]?(?:بس|لكن)|بل)\s+|\s+(?=[وف](?:[اأ]نا|[اأ]ني|[اأ]حب|[اأ]فرح|[اأ]نبسط|[اأ]قدر|[اأ]دلع|[اأ]رسل|[اأ]هدي|[يت](?:فرحني|سعدني|بسطني)|${joinedMa}|ما|مو|مب|لا)(?=[^\p{L}]|$))`, 'u');
const roleWords = new Set(['ادلع','يدلعني','تدلعني','يدلع','تدلع','ارسل','ترسل','يرسل','اسمع','يسمعني','تسمعني']);

// Activity phrases describe a member doing or enjoying the activity. Requiring
// that context keeps isolated nouns and occupations from counting as hobbies.
const activityPatterns = {
  reading: /(?:^|\s)(?:[وف]?(?:اقرا (?:الكتب|كتب|كتاب|الروايات|روايات|روايه|قصص|اخر سطر من الروايه|قبل النوم)|احب (?:القراءه|قراءه|الكتب|كتب|الروايات|روايات)|استمتع بالقراءه|هوايتي القراءه)|i (?:read (?:books|novels|before bed)|(?:love|enjoy) reading))(?=\s|$)/u,
  cooking: /(?:^|\s)(?:[وف]?(?:اطبخ|احب الطبخ|هوايتي الطبخ|اسوي (?:وصفات|الغدا|العشا))|i (?:cook|(?:love|enjoy) cooking))(?=\s|$)/u,
  walking: /(?:^|\s)(?:[وف]?(?:احب المشي|هوايتي المشي|امشي (?:بعد|قبل|كل|حول|في|عالبحر|علي البحر))|i (?:go for walks|(?:love|enjoy) walking))(?=\s|$)/u,
  travel: /(?:^|\s)(?:[وف]?(?:احب (?:السفر|اسافر)|هوايتي السفر|اسافر (?:في|وقت) (?:الاجازه|الاجازات)|استكشف (?:مدن|اماكن) جديده)|i (?:love|enjoy) travel(?:ing|ling)?)(?=\s|$)/u,
  photography: /(?:^|\s)(?:[وف]?(?:اصور|احب التصوير|هوايتي التصوير)|i (?:take photos|(?:love|enjoy) photography))(?=\s|$)/u,
  board_games: /(?:^|\s)(?:[وف]?(?:العب (?:شطرنج|بلوت|كوتشينه|العاب لوحيه)|احب (?:الشطرنج|البلوت|الالعاب اللوحيه))|i (?:play|(?:love|enjoy)) (?:board games|chess))(?=\s|$)/u,
  museums: /(?:^|\s)(?:[وف]?(?:ازور (?:متاحف|المتاحف)|اروح المتاحف|احب (?:المتاحف|زياره المتاحف))|i (?:visit|(?:love|enjoy) visiting) museums)(?=\s|$)/u,
  creative_writing: /(?:^|\s)(?:[وف]?(?:اكتب (?:قصص|روايات|خواطر|شعر)|احب (?:الكتابه الابداعيه|كتابه القصص|كتابه الشعر))|i write (?:stories|novels|poetry))(?=\s|$)/u,
};
const activities = new Map(Object.entries(interestLabels).map(([id,label]) => [label,activityPatterns[id]]));
const unrealizedActivity = /(?:^|\s)[وف]?(?:ودي|نفسي|اتمني|اريد ان|ابغي اتعلم|ابي اتعلم|كنت|بطلت|توقفت|اعتزلت)(?=\s|$)/u;
const directActivityDenial = /^(?:[وف]?انا )?[وف]?(?:ما ?احب|لا احب|اكره) (.+?)(?: ابدا)?$/u;
const directTraitDenial = /^(?:[وف]?انا )?(?:[وف]?(?:ماني|مانيب|مب|مو|لست|ما انا|ما اني)|i(?: am|['’]m) not) (.+)$/u;

function tokens(text) {
  const words = fold(text).match(/[\p{L}\p{N}]+/gu) ?? [];
  const basic = words.map(word => {
    const bare = word.replace(/^(?:وال|ال)(?=[\u0621-\u064a]{3})/u, '');
    const next = bare.replace(/^[وف]/u, '');
    return rewrites.has(next) || fillers.has(next) || roleWords.has(next) ? next : bare;
  });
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

function direction(text) {
  const sends = giving.test(text), receives = receiving.test(text);
  return sends ? (receives ? 'both' : 'gives') : receives ? 'receives' : undefined;
}

function passages(card) {
  // A relative may be writing in their own voice. Partner wishes, names,
  // interests, photos and private assessments cannot establish this behavior.
  const strings = [card.bio, card.valuesStatement, card.lifeTogether, card.beenaStory?.text];
  return strings.filter(value => typeof value === 'string')
    .flatMap(value => value.split(clauseBoundary))
    .map(value => value.trim()).filter(value => value.length > 2)
    .flatMap(quote => {
      const folded = wordsOnly(quote);
      const negationScope=folded.replace(/(^|\s)([وف]?(?:كل|قبل|بعد)) ما(?=\s)/gu,'$1$2ما');
      if (partnerWish.test(folded)) return [];
      const family = Boolean(card.familyManager);
      if (family ? !familySubject.test(folded) : otherSpeaker.test(folded) || familyReceiving.test(folded)) return [];
      const self = family ? folded.replace(familySubject, '') : folded;
      if (family && familyFirstPerson.test(self)) return [];
      if (negation.test(negationScope)) {
        if (family) return [];
        const deniedActivity=directActivityDenial.exec(self)?.[1];
        const deniedTrait=directTraitDenial.exec(self)?.[1];
        return deniedActivity || deniedTrait ? [{deniedActivity,deniedTrait}] : [];
      }
      return [{quote, self, words:tokens(self), direction:family && familyReceiving.test(self) ? 'receives' : direction(self)}];
    });
}

function matches(passage, {term, cues, direction: expectedDirection}) {
  const words = passage.words;
  if (!cues.length || (expectedDirection && passage.direction && passage.direction !== expectedDirection)) return false;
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

export const isProfileEvidenceCriterion = item => item?.field === 'behavior' || item?.field === 'activity' || item?.field === 'trait';

const behaviorCue = term => ({term,cues:tokens(term),direction:direction(wordsOnly(term))});

function rubric(criteria) {
  if (!Array.isArray(criteria)) return [];
  return criteria.filter(isProfileEvidenceCriterion).map(group => {
    const terms=Array.isArray(group.terms) ? group.terms.filter(term=>typeof term==='string') : [];
    if (group.field==='activity') return {...group,terms:terms.filter(term=>activities.has(term))};
    if (group.field==='trait') {
      const preset=terms.length===1 && Object.hasOwn(traitCues,terms[0]) ? traitCues[terms[0]] : null;
      const facets=Array.isArray(group.signals) ? group.signals.slice(0,4).map(facet=>Array.isArray(facet)
        ? facet.slice(0,4).filter(term=>typeof term==='string').map(behaviorCue) : []) : [];
      return {...group,preset,facets};
    }
    return {...group,cues:terms.map(behaviorCue)};
  });
}

function traitEvidence(sections, {preset,facets}, deniedTraits) {
  if (preset && deniedTraits.some(denial=>preset.direct.test(denial))) return [];
  const observations=sections.filter(({self})=>!unrealizedActivity.test(
    self.replace(/(?:^|\s)(?:اذا|لما) كنت(?=\s|$)/gu,' ')
  ));
  const direct=preset && observations.find(({self})=>preset.direct.test(self));
  if (direct) return [direct];

  // Curated cues can be distinct spans of one sentence. Generated cues need
  // separate observations so paraphrases of one passage cannot confirm a trait.
  const support=(preset?.facets??facets).map(facet=>observations.flatMap(passage=>{
    if (!preset) return facet.some(clue=>matches(passage,clue)) ? [{passage,start:0,end:passage.self.length}] : [];
    const hit=facet.exec(passage.self);
    return hit ? [{passage,start:hit.index,end:hit.index+hit[0].length}] : [];
  }));
  for (const [index,sources] of support.entries()) {
    const otherFacets=support.slice(index+1).flat();
    for (const first of sources) {
      const second=otherFacets.find(second=>first.passage.self!==second.passage.self
        || first.end<=second.start || second.end<=first.start);
      if (second) return [first.passage,second.passage];
    }
  }
  return [];
}

function activityReasons(card, sections, terms) {
  const interest=terms.find(term=>Array.isArray(card.interests) && card.interests.includes(term));
  const quote=!card.familyManager && sections.find(({self})=>!unrealizedActivity.test(self)
    && terms.some(term=>activities.get(term).test(self)))?.quote;
  return [interest && 'من الاهتمامات: '+interest,quote && 'في الملف «'+quote+'»'].filter(Boolean);
}

function readEvidence(card, groups) {
  const passagesFromCard = groups.length ? passages(card) : [];
  const sections=passagesFromCard.filter(passage=>passage.quote);
  const deniedActivities=new Set(passagesFromCard.flatMap(passage=>passage.deniedActivity ? [passage.deniedActivity] : []));
  const deniedTraits=passagesFromCard.flatMap(passage=>passage.deniedTrait ? [passage.deniedTrait] : []);
  const reasons = new Set();
  let score = 0, preferenceHits = 0;
  for (const group of groups) {
    const activity=group.field==='activity';
    const trait=group.field==='trait';
    const hits=activity ? activityReasons(card,sections,group.terms.filter(term=>!deniedActivities.has(fold(term)))) :
      trait ? traitEvidence(sections,group,deniedTraits) :
      sections.filter(passage=>group.cues.some(clue=>matches(passage,clue)));
    if ((group.kind==='exclude' && (activity || trait || hits.length)) || (group.kind==='must' && !hits.length)) {
      return {score:-1,preferenceHits:-1,reasons:[]};
    }
    if (group.kind==='exclude' || !hits.length) continue;
    if (group.kind==='prefer') preferenceHits++;
    // Count independent evidence, not the number of synonyms generated.
    score += 2 + Math.min(2, hits.length-1);
    if (activity) {
      reasons.add(hits.join(' · '));
      continue;
    }
    if (trait) {
      const quotes=[...new Set(hits.map(({quote})=>'«'+quote+'»'))].join('، ');
      const source=card.familyManager?'في وصف الأهل':'في الملف';
      reasons.add('قد يناسب وصفك «'+(group.preset?.label??group.label)+'». ورد '+source+' '+quotes);
      continue;
    }
    const quote = hits.reduce((a,b) => a.quote.length <= b.quote.length ? a : b).quote;
    const source = card.familyManager ? 'في وصف الأهل' : 'في الملف';
    reasons.add('قد يناسب وصفك «' + group.label + '». ورد ' + source + ' «' + quote + '»');
  }
  return {score,preferenceHits,reasons:[...reasons]};
}

export const hasBehavior = criteria => Array.isArray(criteria) && criteria.some(isProfileEvidenceCriterion);
export const rankBehavior = (card, criteria) => readEvidence(card, rubric(criteria)).score;
export const profilePreferenceScore = (card, criteria) => readEvidence(card, rubric(criteria)).preferenceHits;
export const behaviorReasons = (card, criteria) => readEvidence(card, rubric(criteria)).reasons;

const pageSize = 24;
const maxOffset = 100_000; // marriage_browse's maximum raw offset.
// Bound each request to four normal authorized pages. Keep the Luna key even
// when empty: the RPC uses its presence to enforce tier and eligibility.
export const behaviorWindow = 96;

function behaviorPage(cards, groups, options) {
  const matches = new Map();
  for (const card of cards) {
    if (card.eligible === false || matches.has(card.id)) continue;
    const {score,preferenceHits} = readEvidence(card, groups);
    const structuredScore=Number.isFinite(card.lunaPreferenceScore) ? card.lunaPreferenceScore : 0;
    if (score >= 0) matches.set(card.id,{card,score,preferences:preferenceHits+structuredScore});
  }
  return [...matches.values()].sort((a,b) => {
    if (options.mode === 'recommended' && a.card.recommendationKind !== b.card.recommendationKind)
      return Number(a.card.recommendationKind === 'close') - Number(b.card.recommendationKind === 'close');
    const age = options.sort === 'youngest' ? a.card.age-b.card.age : options.sort === 'oldest' ? b.card.age-a.card.age : 0;
    return age || b.preferences - a.preferences || b.score - a.score;
  }).map(match => match.card);
}

export async function browseLunaPage(options, fetchPage) {
  const offset = options.offset ?? 0;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > maxOffset) throw new RangeError('Invalid Luna page offset');
  const groups = rubric(options.luna);
  const filters = groups.length
    ? {...options,luna:options.luna.filter(item=>!isProfileEvidenceCriterion(item)),eligibleOnly:true}
    : options;
  const rank = cards => groups.length ? behaviorPage(cards, groups, options) : cards;
  if (options.subjectId) {
    const cards = await fetchPage({...filters,offset:0,afterId:undefined});
    return {people:rank(cards.filter(card=>card.id===options.subjectId)),nextOffset:null,offset};
  }
  if (options.mode === 'recommended') {
    const cards = await fetchPage({...filters,offset});
    return {people:rank(cards),nextOffset:null,offset};
  }
  let remaining = groups.length ? behaviorWindow / pageSize : 1;
  let start = offset, people, nextOffset;
  do {
    const cards = await fetchPage({...filters,offset:start});
    people = rank(cards);
    nextOffset = cards.length >= pageSize && start+pageSize <= maxOffset ? start+pageSize : null;
    if (people.length || nextOffset === null) break;
    start = nextOffset;
  } while (--remaining);
  return {people,nextOffset,offset};
}

export async function browseWithBehavior(options, fetchPage) {
  return (await browseLunaPage(options, fetchPage)).people;
}
