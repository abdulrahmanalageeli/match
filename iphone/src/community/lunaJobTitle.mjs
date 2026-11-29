// Keep the published title rules aligned with marriage.luna_job_title_matches.
const fold = value => value.toLowerCase().replace(/[ًٌٍَُِّْـ]/gu,'')
  .replace(/[أإآ]/gu,'ا').replace(/ى/gu,'ي').replace(/ة/gu,'ه').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

const selfAssertion = /^(?:[وف] ?)?(?:انا (?:(?:اعمل|اشتغل) )?|(?:اعمل|اشتغل|مهنتي|وظيفتي|مسماي الوظيفي) )|^(?:i (?:am|m|work as)|my (?:job|occupation|profession) is) (?:an? )?/u;
const context = /^ (?:في .+|بمستشفي .+|بمركز .+|و ?(?:اسكن|اعيش|احب|اهتم) .+|(?:in|at|and i) .+)$/u;
const ungrounded = /(^| )(?:سابقا|سابق|سابقه|في السابق|متقاعد|متقاعده|كنت|توقفت|اعتزلت|تركت|في المستقبل|في احلامي|في مسلسل|في فيلم|former|formerly|previously|retired|no longer|used to|not anymore|in the future|in my dreams|in a film|in a movie|in a tv show)( |$)/u;
const aside = /^(?:سابقا|في السابق|في المستقبل|formerly|previously|in the past|in the future|not anymore)$/u;

export function matchLunaJobTitle(person, terms) {
  const occupation = typeof person.occupation === 'string' ? fold(person.occupation) : '';
  const clauses = person.familyManager?.trim() || typeof person.bio !== 'string' ? [] :
    [...person.bio.matchAll(/([^.!?؟،,؛;\r\n]+)([.!?؟،,؛;\r\n]+|$)/gu)].map(([,clause,separator])=>[fold(clause),separator]);
  const assertions = clauses.flatMap(([clause,separator],index)=>{
    if (/[?؟]/u.test(separator) || !selfAssertion.test(clause) || ungrounded.test(clause)
        || (/[،,]/u.test(separator) && aside.test(clauses[index+1]?.[0] ?? ''))) return [];
    return [clause.replace(selfAssertion,'')];
  });
  return terms.find(term=>{
    const title=fold(term);
    return title.length>=2 && (occupation===title || assertions.some(assertion=>{
      const body=assertion.startsWith('ك'+title) ? assertion.slice(1) : assertion;
      return body===title || (body.startsWith(title) && context.test(body.slice(title.length)));
    }));
  });
}
