import { deepSections, deepSnapshot, type DeepFinding, type DeepSnapshot } from './deepCompatibilityModel';

export const deepReportTitle = 'تحليل وُدَين المعمّق';
export const deepResearchUrl = 'https://sites.lsa.umich.edu/whirl/wp-content/uploads/sites/792/2020/08/Joel-et-al-2020-PNAS.pdf';
export const deepMethodCopy = 'تعرض القراءة نقاط الاتفاق والاختلاف في إجاباتكما. لا تشخّص الشخصية أو تتنبأ بنجاح الزواج.';
export const deepResearchCopy = 'وجدت دراسة شملت ٤٣ مجموعة بيانات لأزواج أن التنبؤ بتغيّر جودة العلاقة من التقارير الذاتية محدود. هذا مرجع لفهم حدود القراءة، وليس اعتمادًا علميًا لتحليل وُدَين.';
export const deepKindCopy = { strength: 'نقطة قوة', manageable: 'مساحة للنقاش', incompatibility: 'تعارض مع شرط أساسي', uncertain: 'يحتاج توضيحًا' };
const count = new Intl.NumberFormat('ar-SA');
const sectionTitles = new Set<string>(Object.values(deepSections));
const titleKey = (title: string) => title.replace(/[.!؟?]+$/u, '').trim();

function readingCopy(text: string) {
  // Older local reports appended labeled questionnaire responses to the interpretation.
  const paragraphs = text.trim().split(/\r?\n\s*\r?\n/).filter(paragraph =>
    !/^(?:«[^»]+»\r?\n)?(?:إجابتك|إجابة [^:«»\n]+|تفضيلك المحفوظ بخصوص الشريك|تفضيل [^:«»\n]+ بخصوص الشريك):\s*«/.test(paragraph));
  const [first = '', ...body] = paragraphs;
  const startsWithLabel = /^(?:إليك|إلى [^:\n]{1,70}|لكلٍّ منكما|الطرف [أب]|فرصة بينكما|ما قد يصعب|من الآن)\s*[:：]/u.test(first);
  return body.length && first.length <= 110 && !startsWithLabel ? { title: first, body } : { title: '', body: paragraphs };
}

export function reportReadings(findings: readonly DeepFinding[]) {
  const readings = findings.map(item => ({ ...item, ...readingCopy(item.text) }));
  const supplied = new Set(readings.map(item => titleKey(item.title)));
  const used = new Set<string>();
  const nextNumber = new Map<DeepFinding['section'], number>();
  return readings.map(item => {
    const key = titleKey(item.title);
    if (item.title && !sectionTitles.has(key) && !used.has(key)) {
      used.add(key);
      return item;
    }

    // Derive legacy titles from the report's own approved interpretation.
    const [first = '', ...rest] = item.body;
    const opening = first.match(/^[^:：.!؟?\n]{8,109}[.!؟?](?=\s|$)/u)?.[0];
    const heading = opening && titleKey(opening);
    const retainedTitle = item.title && !sectionTitles.has(key) ? [item.title] : [];
    if (opening && heading && !sectionTitles.has(heading) && !supplied.has(heading) && !used.has(heading)) {
      used.add(heading);
      const remainder = first.slice(opening.length).trimStart();
      return { ...item, title: heading, body: [...retainedTitle, ...(remainder ? [remainder] : []), ...rest] };
    }
    let number = nextNumber.get(item.section) ?? 1;
    let title = `${deepSections[item.section]} · ${count.format(number)}`;
    while (supplied.has(title) || used.has(title)) {
      title = `${deepSections[item.section]} · ${count.format(++number)}`;
    }
    nextNumber.set(item.section, number + 1);
    used.add(title);
    return { ...item, title, body: [...retainedTitle, ...item.body] };
  });
}

const escape = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

const arabicDigits = new Intl.NumberFormat('ar-SA', { minimumIntegerDigits: 2, useGrouping: false });
const kindTone: Record<keyof typeof deepKindCopy, string> = { strength: 'strength', manageable: 'talk', incompatibility: 'decide', uncertain: 'explore' };

/** Escaped text with the party letters («أ»، «ب»، «الطرف أ») shown as the two names. */
function named(text: string, ownSide: 'أ' | 'ب', peerName: string, ownName = 'أنت') {
  return escape(text).replace(/(?:الطرف\s)?(?<![ء-ي])([أب])(?![ء-يً-ْ])/g, (_match, letter: string) =>
    letter === ownSide ? `<span class="who own">${escape(ownName)}</span>` : `<span class="who peer">${escape(peerName)}</span>`);
}

function paragraphHtml(paragraph: string, ownSide: 'أ' | 'ب', peerName: string, ownName?: string) {
  const text = paragraph.trim();
  const label = text.match(/^(إليك|إلى [^:\n]{1,70}|لكلٍّ منكما|الطرف [أب]|فرصة بينكما|ما قد يصعب|من الآن)[:：]\s*([\s\S]+)/u);
  if (label) {
    const side = label[1].startsWith('الطرف ') ? (label[1].endsWith(ownSide) ? 'إليك' : `إلى ${peerName}`) : label[1];
    return `<div class="aside"><b>${escape(side)}</b><p>${named(label[2], ownSide, peerName, ownName)}</p></div>`;
  }
  if (text.endsWith('؟')) {
    const split = text.length > 170 ? text.match(/^([\s\S]*[.؛!:])\s+([^.؛!:]+؟)$/u) : null;
    const prompt = (question: string) => `<div class="prompt"><span>سؤال بينكما</span><p>${named(question, ownSide, peerName, ownName)}</p></div>`;
    return split ? `<p>${named(split[1], ownSide, peerName, ownName)}</p>${prompt(split[2])}` : prompt(text);
  }
  return `<p>${named(text, ownSide, peerName, ownName)}</p>`;
}

/** Only the fresh, participant-authorized shared projection may leave the app. */
export function deepReportDocument(value: DeepSnapshot, peerName: string, exportedAt = new Date(), ownName?: string): string {
  const snapshot = deepSnapshot(value);
  if (snapshot.status !== 'shared' || !snapshot.findings.length) throw Error('التقرير المشترك غير متاح للحفظ الآن.');
  const ownSide = snapshot.requestedByMe ? 'أ' : 'ب';
  const readings = reportReadings(Object.keys(deepSections).flatMap(section => snapshot.findings.filter(item => item.section === section)));
  const chapters = Object.entries(deepSections).map(([key, label]) => ({ key, label, findings: readings.filter(item => item.section === key) })).filter(chapter => chapter.findings.length);
  const peer = escape(peerName), own = ownName?.trim() ? escape(ownName.trim()) : 'أنت';
  const date = escape(exportedAt.toLocaleDateString('ar-SA', { dateStyle: 'long' }));
  const kinds = (Object.keys(deepKindCopy) as (keyof typeof deepKindCopy)[]).map(kind => ({ kind, total: readings.filter(item => item.kind === kind).length })).filter(item => item.total);
  const contents = chapters.map((chapter, index) => `<li><span class="n">${arabicDigits.format(index + 1)}</span><span class="t">${chapter.label}</span><span class="c">${count.format(chapter.findings.length)}</span></li>`).join('');
  const body = chapters.map((chapter, index) => `<section class="chapter"><div class="chapter-head"><span class="n">${arabicDigits.format(index + 1)}</span><h2>${chapter.label}</h2></div>${chapter.findings.map(item =>
    `<article class="${kindTone[item.kind]}"><div class="head"><div class="kind"><i></i>${deepKindCopy[item.kind]}</div><h3>${escape(item.title)}</h3></div>${item.body.map(paragraph => paragraphHtml(paragraph, ownSide, peerName, ownName)).join('')}</article>`).join('')}</section>`).join('');
  // No remote assets, scripts, images, tracking, identifiers, private reviews, or raw evidence.
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${deepReportTitle}</title><style>
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#fff;color:#1f1418;font:15px/1.95 -apple-system,"SF Arabic","Geeza Pro",BlinkMacSystemFont,"Arial",sans-serif}
main{max-width:620px;margin:auto;padding:24px}
.cover{position:relative;overflow:hidden;min-height:700px;padding:44px 34px 36px;border-radius:28px;background:#54152a;color:#fff;page-break-after:always;break-after:page}
.cover:before{content:"";position:absolute;width:520px;height:520px;left:-210px;bottom:-250px;border-radius:50%;border:1px solid rgba(255,255,255,.12);box-shadow:0 0 0 40px rgba(255,255,255,.03),0 0 0 90px rgba(255,255,255,.025)}
.brand{font-size:30px;font-weight:800;letter-spacing:.5px}
.eyebrow{display:inline-block;margin-top:120px;padding:3px 14px;border-radius:999px;background:rgba(255,255,255,.14);font-size:13px;font-weight:700}
h1{margin:14px 0 6px;font-size:40px;line-height:1.3;font-weight:800}
.cover .lead{margin:0;color:rgba(255,255,255,.78);font-size:16px}
.pair{position:relative;height:120px;margin:46px 0 30px}
.orb{position:absolute;top:30px;width:58px;height:58px;border-radius:50%}
.orb.own{right:120px;background:radial-gradient(circle at 38% 34%,#ffe9f1,#e39ab4 45%,#a8456b);box-shadow:0 0 34px rgba(255,183,207,.55)}
.orb.peer{left:120px;background:radial-gradient(circle at 38% 34%,#fff,#f3d6e0 50%,#c48aa0);box-shadow:0 0 34px rgba(255,255,255,.35)}
.arc{position:absolute;top:6px;left:150px;right:150px;height:70px;border:1.5px solid rgba(255,255,255,.55);border-bottom:0;border-radius:140px 140px 0 0}
.who-label{position:absolute;top:96px;width:120px;text-align:center;font-size:14px;font-weight:700;color:rgba(255,255,255,.9)}
.who-label.own{right:89px}.who-label.peer{left:89px}
.meta{display:flex;gap:10px;flex-wrap:wrap;margin-top:8px}
.meta span{padding:6px 14px;border-radius:14px;background:rgba(255,255,255,.1);font-size:13px}
.private{position:absolute;bottom:30px;right:34px;left:34px;color:rgba(255,255,255,.62);font-size:12px}
.toc{padding:8px 4px 12px;page-break-after:always;break-after:page}
.toc h2,.closing h2{margin:6px 0 4px;font-size:28px;font-weight:800;color:#1f1418}
.toc .sub{margin:0 0 16px;color:#8a7880}
.toc ol{list-style:none;margin:0;padding:0;border-radius:20px;background:#f5f0f2;overflow:hidden}
.toc li{display:flex;align-items:center;gap:14px;padding:10px 18px;border-top:1px solid #e3d7dc}
.toc li:first-child{border-top:0}
.toc .n{color:#c99aac;font-weight:800;font-size:18px;min-width:28px}
.toc .t{flex:1;font-weight:700;font-size:16px}
.toc .c{min-width:28px;padding:1px 9px;border-radius:999px;background:#fff;color:#5d1832;font-weight:700;font-size:13px;text-align:center}
.mapping{margin:16px 2px 0;color:#8a7880;font-size:13px}
.legend{display:flex;flex-wrap:wrap;gap:8px;margin-top:22px}
.legend span{display:inline-flex;align-items:center;gap:7px;padding:5px 12px;border-radius:999px;background:#f5f0f2;font-size:13px;font-weight:600}
.legend i,.kind i{display:inline-block;width:9px;height:9px;border-radius:50%;background:#5d1832}
.legend .strength i,.strength .kind i{background:#c0607f}.legend .explore i,.explore .kind i{background:#d9b9c6}.legend .decide i,.decide .kind i{background:#2b0a16}
.chapter{margin-top:30px}
.chapter-head{display:flex;align-items:baseline;gap:12px;padding-bottom:10px;margin-bottom:14px;border-bottom:2px solid #5d1832;page-break-after:avoid;break-after:avoid}
.chapter-head .n{color:#c99aac;font-size:26px;font-weight:800}
h2{margin:0;font-size:22px;font-weight:800;color:#5d1832}
article{margin:0 0 16px;padding:20px 22px;border-radius:22px;background:#faf7f8;border:1px solid #efe5e9}
.head{page-break-inside:avoid;break-inside:avoid;page-break-after:avoid;break-after:avoid}.head+p{orphans:3}.prompt,.aside{page-break-inside:avoid;break-inside:avoid}
.kind{display:inline-flex;align-items:center;gap:7px;padding:2px 12px 2px 11px;border-radius:999px;background:#fff;color:#5d1832;font-size:12px;font-weight:700}
h3{margin:10px 0 8px;font-size:20px;line-height:1.5;font-weight:800;color:#1f1418}
p{margin:8px 0;white-space:pre-line;overflow-wrap:anywhere}
.who{padding:0 7px;border-radius:999px;background:#f3ecef;color:#5d1832;font-weight:700}
.who.peer{background:#f6e1e9}
.prompt{margin:12px 0 4px;padding:14px 16px;border-radius:18px;background:#54152a;color:#fff}
.prompt span{display:block;color:rgba(255,255,255,.7);font-size:12px;font-weight:700}
.prompt p{margin:2px 0 0;font-weight:600}
.prompt .who{background:rgba(255,255,255,.16);color:#fff}
.aside{margin:10px 0;padding:12px 16px;border-radius:16px;background:#fff;border:1px solid #efe5e9}
.aside b{color:#5d1832;font-size:13px}.aside p{margin:2px 0 0}
.closing{margin-top:34px;padding:24px;border-radius:22px;background:#f5f0f2;page-break-inside:avoid;break-inside:avoid}
.closing h2{font-size:22px}.closing p{color:#5a4b52}
a{color:#5d1832}
footer{margin:22px 4px 0;color:#8a7880;font-size:12px}
@media print{main{padding:0;max-width:none}body{font-size:12.5pt}}
</style></head><body><main>
<section class="cover"><div class="brand">وُدَين</div><span class="eyebrow">نسخة خاصة بكما</span><h1>${deepReportTitle}</h1><p class="lead">${own} و${peer} · قراءة مشتركة لما يستحق الحديث بينكما</p>
<div class="pair"><span class="arc"></span><span class="orb own"></span><span class="orb peer"></span><span class="who-label own">${own}</span><span class="who-label peer">${peer}</span></div>
<div class="meta"><span>${count.format(readings.length)} قراءة</span><span>${count.format(chapters.length)} محاور</span><span>${date}</span></div>
<p class="private">تشمل هذه النسخة ما وافقتما على مشاركته فقط. لا تشخّص الشخصية ولا تتنبأ بنجاح الزواج.</p></section>
<section class="toc"><h2>ما في هذه القراءة</h2><p class="sub">${count.format(readings.length)} قراءة في ${count.format(chapters.length)} محاور</p><ol>${contents}</ol><p class="mapping">أنت الطرف ${ownSide} · ${peer} الطرف ${ownSide === 'أ' ? 'ب' : 'أ'}</p><div class="legend">${kinds.map(item => `<span class="${kindTone[item.kind]}"><i></i>${deepKindCopy[item.kind]} · ${count.format(item.total)}</span>`).join('')}</div></section>
${body}
<section class="closing"><h2>المنهجية والمرجع البحثي</h2><p>${deepMethodCopy}</p><p>${deepResearchCopy}</p><a href="${deepResearchUrl}">Joel وآخرون · PNAS · 2020</a></section>
<footer>تاريخ الحفظ ${date}. سحب المشاركة داخل وُدَين لا يحذف النسخ المحفوظة خارجه.</footer></main></body></html>`;
}
