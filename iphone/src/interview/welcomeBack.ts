/** Luna's line when a member returns to an unfinished session: where they stopped and, in the conversation, their own last words. */
export function welcomeBack({ gender, name, topic, lastAnswer, remaining }: {
  gender?: 'woman' | 'man'; name?: string; topic?: string; lastAnswer?: string; remaining?: number;
}): string {
  const she = gender === 'woman';
  const hello = `أهلًا من جديد${name ? ` يا ${name}` : ''}.`;
  const said = lastAnswer?.replace(/\s+/gu, ' ').trim();
  if (said) {
    const words = said.split(' ');
    let excerpt = '';
    for (const word of words) { if ((excerpt + ' ' + word).trim().length > 60) break; excerpt = (excerpt + ' ' + word).trim(); }
    if (!excerpt) excerpt = said.slice(0, 60);
    const quote = `«${excerpt}${excerpt.length < said.length ? '…' : ''}»`;
    return `${hello} وقفنا ${topic ? `عند «${topic}»` : 'في حوارنا'}، ${she ? 'وكنتِ تقولين' : 'وكنت تقول'}: ${quote}`;
  }
  if (remaining && remaining > 0) {
    const count = new Intl.NumberFormat('ar-SA').format(remaining);
    return `${hello} حوارنا محفوظ، وباقي لك ${remaining === 1 ? 'سؤال واحد' : remaining === 2 ? 'سؤالان' : remaining <= 10 ? `${count} أسئلة` : `${count} سؤالًا`} من الأسئلة السريعة.`;
  }
  return `${hello} كل اللي كتبته محفوظ، ونكمّل من وين وقفنا.`;
}
