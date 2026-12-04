/** Luna's line when a member returns to an unfinished session: where they stopped and, in the conversation, their own last words. */
export function welcomeBack({ gender, name, lastAnswer, remaining, inConversation = false }: {
  gender?: 'woman' | 'man'; name?: string; lastAnswer?: string; remaining?: number; inConversation?: boolean;
}): string {
  const she = gender === 'woman';
  const hello = `أهلًا من جديد${name ? ` يا ${name}` : ''}.`;
  // In the conversation the member's last message is on screen; quoting it again adds nothing.
  if (inConversation) return `${hello} حوارنا محفوظ، ونكمّل من آخر سؤال.`;
  const said = lastAnswer?.replace(/\s+/gu, ' ').trim();
  let quote = '';
  if (said) {
    let excerpt = '';
    for (const word of said.split(' ')) { if ((excerpt + ' ' + word).trim().length > 60) break; excerpt = (excerpt + ' ' + word).trim(); }
    if (!excerpt) excerpt = said.slice(0, 60);
    quote = ` ${she ? 'كنتِ تقولين' : 'كنت تقول'} في حوارنا: «${excerpt}${excerpt.length < said.length ? '…' : ''}».`;
  }
  if (remaining && remaining > 0) {
    const count = new Intl.NumberFormat('ar-SA').format(remaining);
    return `${hello}${quote} باقي لك ${remaining === 1 ? 'سؤال واحد' : remaining === 2 ? 'سؤالان' : remaining <= 10 ? `${count} أسئلة` : `${count} سؤالًا`} من الأسئلة السريعة.`;
  }
  return `${hello}${quote} كل اللي كتبته محفوظ، ونكمّل من وين وقفنا.`;
}
