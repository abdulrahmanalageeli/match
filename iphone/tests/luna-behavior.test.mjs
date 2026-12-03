import assert from 'node:assert/strict';
import test from 'node:test';
import personas from '../src/community/demoPersonas.json' with {type:'json'};
import {behaviorReasons, browseLunaPage, browseWithBehavior, profilePreferenceScore, rankBehavior} from '../src/community/lunaBehavior.mjs';

const gestures = {field:'behavior',kind:'prefer',label:'تقدير اللفتات الصغيرة',terms:['تفرحني رسالة بسيطة']};
const required = {...gestures,kind:'must'};
const excluded = {...gestures,kind:'exclude'};

test('an actual fictional profile supports the interpretation without using the requested adjective or planner phrase', () => {
  const profile = personas.find(p => p.id === 'wp06');
  const card = {bio:profile.bio,valuesStatement:profile.values};
  assert.ok(!JSON.stringify(card).includes('دلوعة'));
  assert.ok(!JSON.stringify(card).includes(gestures.terms[0]));
  assert.deepEqual(behaviorReasons(card,[gestures]), [
    'قد يناسب وصفك «تقدير اللفتات الصغيرة». ورد في الملف «رسالة صغيرة وقت الزحمة تفرق معي»',
  ]);
});

test('a claim requires a published statement by or clearly about this member', () => {
  const quote = 'تفرحني رسالة بسيطة';
  for (const card of [{lookingFor:quote}, {internalNotes:quote}, {bio:'أختي تقول: تفرحني رسالة بسيطة'},
    {bio:'وأفضل شريكة تفرحني رسالة بسيطة'}, {bio:'أبحث عن زوجة تفرحني رسالة بسيطة'},
    {bio:quote,familyManager:'والدتها'}, {bio:'بنتي تفرحني رسالة بسيطة',familyManager:'والدتها'},
    {bio:'بنتي تقول لي تفرحني رسالة بسيطة',familyManager:'والدتها'},
    {bio:'تفرحها رسالة بسيطة'}, {bio:'أحب أرسل رسالة بسيطة'}]) {
    assert.equal(rankBehavior(card,[required]),-1);
    assert.equal(rankBehavior(card,[gestures]),0);
    assert.deepEqual(behaviorReasons(card,[gestures]),[]);
  }
  assert.ok(rankBehavior({bio:'بنتي تفرحها رسالة بسيطة',familyManager:'والدتها'},[required])>0);
  const giving = {field:'behavior',kind:'must',label:'المبادرة بالدلع',terms:['أحب أدلع']};
  assert.equal(rankBehavior({bio:'أحب أحد يدلعني'},[giving]),-1);
  assert.ok(rankBehavior({bio:'أحب أدلع اللي معي'},[giving])>0);
  assert.ok(rankBehavior({bio: 'أنا دلوعة'},[{...giving,terms:['أنا دلوعه']}])>0);
});

test('Saudi negation does not become evidence, even when attached or quoted', () => {
  for (const bio of [
    'ما تفرحني رسالة بسيطة', 'وما تفرحني رسالة بسيطة', 'فما تفرحني رسالة بسيطة',
    'ومايفرحني مسج بسيط', 'فماتفرحني رسالة بسيطة', 'ومو شرط تفرحني رسالة بسيطة',
    'ومب دايم تفرحني رسالة بسيطة', 'ولا تفرحني رسالة بسيطة', 'ما أحب رسالة بسيطة',
    'ماني من اللي تفرحني رسالة بسيطة', '«وما تفرحني رسالة بسيطة»',
    'أحب الكلام الحلو وما تفرحني رسالة بسيطة',
  ]) {
    const card={bio};
    assert.equal(rankBehavior(card,[gestures]),0,bio);
    assert.equal(rankBehavior(card,[required]),-1,bio);
    assert.equal(rankBehavior(card,[excluded]),0,bio);
    assert.deepEqual(behaviorReasons(card,[gestures]),[],bio);
  }
});

test('negation stays with its clause and does not erase separate self-described evidence', () => {
  for (const bio of [
    'ما أحب الهدايا، لكن تفرحني رسالة بسيطة',
    'ما أحب الهدايا وأفرح برسالة صغيرة',
    'تفرحني رسالة بسيطة ومااحب الهدايا',
    'صديقتي ما تحب الرسائل؛ وأنا أفرح برسالة بسيطة',
  ]) {
    const card={bio};
    assert.ok(rankBehavior(card,[required])>0,bio);
    assert.equal(rankBehavior(card,[excluded]),-1,bio);
    const [reason]=behaviorReasons(card,[gestures]);
    assert.ok(reason && !reason.includes('ما أحب') && !reason.includes('صديقتي'),reason);
  }
});

test('behavior can rank a preference, require a hit, or reject a hit explicitly', () => {
  const hit={bio:'تفرق معي رسالة بسيطة'}, miss={bio:'أرسم في وقت الفراغ'};
  assert.ok(rankBehavior(hit,[gestures])>0);
  assert.equal(rankBehavior(miss,[gestures]),0);
  assert.equal(rankBehavior(miss,[required]),-1);
  assert.equal(rankBehavior(miss,[excluded]),0);
  assert.equal(rankBehavior(hit,[excluded]),-1);
  assert.deepEqual(behaviorReasons(hit,[excluded]),[]);
  assert.deepEqual(behaviorReasons(miss,[excluded]),[]);
});

const activity = (label,kind='prefer')=>({field:'activity',kind,label,terms:[label]});
const planning = {field:'behavior',kind:'prefer',label:'التخطيط من بدري',terms:['أخطط من بدري']};

test('introversion and charisma can match two indirect observations in real demo bios',()=>{
  const introversion={field:'trait',kind:'must',terms:['introversion'],label:'الانطوائية'};
  const charisma={field:'trait',kind:'must',terms:['charisma'],label:'الكاريزما'};
  // Sentences from earlier demo bios: the logic is under test, not today's demo wording.
  const amal={bio:'معلمة ابتدائي بالرياض. أحب البيت والجمعة الصغيرة مع أهلي. أفضل التعارف عن طريق الأهل من البداية.'};
  const abdulmajeed={bio:'لي محل جوالات في الطائف، وأغلب صوري لإصلاحات محد مهتم يشوفها غيري. أحب اللمة وأطول السالفة إذا ضحك اللي قدامي. أحاول أخلي يوم بالأسبوع ما آخذ فيه شغل للبيت.'};
  const introReason=behaviorReasons({bio:amal.bio},[introversion]);
  const charismaReason=behaviorReasons({bio:abdulmajeed.bio},[charisma]);
  assert.match(introReason[0],/قد يناسب وصفك.*أحب البيت والجمعة الصغيرة مع أهلي/u);
  assert.match(charismaReason[0],/قد يناسب وصفك.*أطول السالفة إذا ضحك اللي قدامي/u);
  assert.ok(!amal.bio.includes('انطوائ') && !abdulmajeed.bio.includes('كاريزم'));
  assert.ok(profilePreferenceScore({bio:'أنا انطوائي.'},[introversion])>=0);
  assert.equal(profilePreferenceScore({bio:'أرتاح إذا كنت لحالي. دائرة أصدقائي صغيرة.'},[introversion]),0);
  for (const weak of [
    {bio:'أبرمج من البيت وأمشي عالبحر.',interests:['القراءة','المشي']},
    {bio:'أحب أقعد في البيت.'},
    {bio:'أحب البيت. وما أحب اللمة الصغيرة.'},
    {bio:'ماني انطوائي. أحب البيت ودائرتي صغيرة.'},
    {bio:'أختي تحب البيت وتفضل اللمة الصغيرة.',lookingFor:'أحب البيت ودائرتي صغيرة'},
  ]) {
    assert.equal(profilePreferenceScore(weak,[introversion]),-1,weak.bio);
    assert.equal(profilePreferenceScore(weak,[{...introversion,kind:'prefer'}]),0,weak.bio);
  }
  assert.equal(profilePreferenceScore({bio:'عندي أصدقاء كثير وأتكلم بصوت عالي.'},[charisma]),-1);
});

test('a composed trait requires separate grounded observations and counts as one preference',()=>{
  const considerate={field:'trait',kind:'prefer',terms:[],label:'مراعاة الطرف الثاني',signals:[
    ['أسأل إذا حسيت أحد متضايق'],['أسمع له قبل أعطي رأيي'],
  ]};
  const first='أسأل إذا حسيت أحد متضايق';
  const second='أسمع له قبل أعطي رأيي';
  const card={bio:first,valuesStatement:second};
  assert.equal(profilePreferenceScore(card,[considerate]),1);
  assert.match(behaviorReasons(card,[considerate])[0],/أسأل إذا حسيت أحد متضايق.*أسمع له قبل أعطي رأيي/u);
  assert.equal(profilePreferenceScore({bio:first,lookingFor:second},[considerate]),0);
  assert.equal(profilePreferenceScore({bio:first,valuesStatement:'وما '+second},[considerate]),0);
  assert.equal(profilePreferenceScore({bio:first,valuesStatement:first},[{...considerate,signals:[[first],[first]]}]),0);
});

test('an activity can be grounded in an actual demo bio even when the matching label is absent',()=>{
  const photography=activity('التصوير','must');
  const photographer=personas.find(person=>person.id==='p03');
  assert.ok(!photographer.bio.includes('التصوير'));
  const card={bio:photographer.bio,interests:[]};
  assert.equal(profilePreferenceScore(card,[photography]),0);
  assert.match(behaviorReasons(card,[photography]).join(' '),/أصور البيوت القديمة/);

  const reader=personas.find(person=>person.id==='p10');
  const preferred=[activity('القراءة'),activity('المشي')];
  assert.equal(profilePreferenceScore({bio:reader.bio},preferred),2);
  assert.match(behaviorReasons({bio:reader.bio},preferred).join(' '),/أحب كتب التاريخ.*أمشي بعد العشا/);
  const novelReader=personas.find(person=>person.id==='wp01');
  assert.match(behaviorReasons({bio:novelReader.bio},preferred).join(' '),/أحب الروايات/);
});

test('an activity needs a published choice or affirmative self-evidence',()=>{
  const photography=activity('التصوير','must');
  for(const person of [{bio:'ومااصور بيوت جدة القديمة.'},{bio:'أبحث عن زوجة تحب التصوير.'},
    {bio:'أختي قالت إني أحب التصوير.'},{bio:'ودي أصور بيوت جدة القديمة.'},{lookingFor:'أحب التصوير.'},
    {occupation:'التصوير'},{bio:'أصور بيوت جدة القديمة.',familyManager:'والده'}]) {
    assert.equal(profilePreferenceScore(person,[photography]),-1);
  }
  assert.equal(profilePreferenceScore({bio:'ما أحب أقرأ وأكتب القصص.'},[activity('الكتابة الإبداعية','must')]),-1);
  assert.equal(profilePreferenceScore({bio:'أقرأ التقارير في الدوام.'},[activity('القراءة','must')]),-1);
  assert.equal(profilePreferenceScore({bio:'أسافر بحكم شغلي في الحجوزات.'},[activity('السفر','must')]),-1);
  assert.equal(profilePreferenceScore({bio:'أحب التصوير.'},[activity('التصوير','exclude')]),-1);
  assert.equal(profilePreferenceScore({bio:'أقرأ كل يوم.'},[activity('التصوير','exclude')]),-1);
  assert.deepEqual(behaviorReasons({interests:['التصوير']},[photography]),['من الاهتمامات: التصوير']);
});

test('a direct first-person denial overrides only the contradicted activity',()=>{
  const photography=activity('التصوير');
  for(const bio of ['وما أحب التصوير.','ومااحب التصوير.']) {
    const person={interests:['التصوير'],bio};
    assert.equal(profilePreferenceScore(person,[photography]),0);
    assert.equal(profilePreferenceScore(person,[{...photography,kind:'must'}]),-1);
    assert.deepEqual(behaviorReasons(person,[photography]),[]);
  }
  for(const bio of ['ما أحب التصوير في الدوام.','ما أحب القراءة.','أختي ما تحب التصوير.']) {
    assert.equal(profilePreferenceScore({interests:['التصوير'],bio},[photography]),1);
  }
});

test('bio behavior and selected activities combine with structured preferences on the same eligible card',async()=>{
  const saud={bio:'مهندس مدني بالرياض. أحب أرتب أموري من بدري، والجمعة عادة غدا عند الوالدة.'};
  const cooking=activity('الطبخ');
  const smoking={field:'smoking',kind:'must',terms:['never']};
  const language={field:'language',kind:'prefer',terms:['العربية']};
  const rows=[
    {id:'bio-only',bio:saud.bio,age:27,lunaPreferenceScore:0},
    {id:'combined',bio:saud.bio,age:30,interests:['الطبخ'],lunaPreferenceScore:1},
    {id:'structured-only',age:25,lunaPreferenceScore:1},
    {id:'ineligible',eligible:false,bio:saud.bio,interests:['الطبخ'],lunaPreferenceScore:1},
  ];
  const options={mode:'all',luna:[smoking,planning,cooking,language]};
  const read=async received=>{
    assert.deepEqual(received.luna,[smoking,language]);
    return rows;
  };
  const page=await browseLunaPage(options,read);
  assert.deepEqual(page.people.map(person=>person.id),['combined','bio-only','structured-only']);
  assert.equal(profilePreferenceScore(page.people[0],options.luna),2);
  assert.match(behaviorReasons(page.people[0],options.luna).join(' '),/أرتب أموري من بدري.*من الاهتمامات: الطبخ/);
  const youngest=await browseLunaPage({...options,sort:'youngest'},read);
  assert.deepEqual(youngest.people.map(person=>person.id),['structured-only','bio-only','combined']);
});

test('strict behavior advances by raw offsets and keeps the original directory filters', async () => {
  const rows=Array.from({length:120},(_,i)=>({id:String(i),bio:[25,70,95,96].includes(i)?'يسعدني مسج بسيط':'أرسم في وقت الفراغ',eligible:i!==70}));
  const seen=[];
  const height={field:'heightCm',kind:'must',terms:['120..172']};
  const fetchPage=async opts=>{
    assert.deepEqual(opts.luna,[height]);
    assert.equal(opts.eligibleOnly,true);
    assert.equal(opts.city,'الرياض');
    seen.push(opts.offset);
    return rows.slice(opts.offset,opts.offset+24);
  };
  const options={mode:'all',city:'الرياض',luna:[required,height]};
  const first=await browseLunaPage(options,fetchPage);
  assert.deepEqual(first.people.map(row=>row.id),['25']);
  assert.deepEqual({next:first.nextOffset,start:first.offset},{next:48,start:0});
  const second=await browseLunaPage({...options,offset:first.nextOffset},fetchPage);
  assert.deepEqual(second.people.map(row=>row.id),['95']);
  assert.deepEqual({next:second.nextOffset,start:second.offset},{next:96,start:48});
  assert.deepEqual(seen,[0,24,48,72]);
});

test('an empty behavior window keeps a continuation when another raw page may exist', async () => {
  const options={mode:'all',luna:[required]};
  const seen=[];
  const rows=Array.from({length:110},(_,i)=>({id:String(i),bio:i===100?'يفرحني مسج بسيط':'أرسم'}));
  const fetchPage=async ({offset})=>{
    seen.push(offset);
    return rows.slice(offset,offset+24);
  };
  assert.deepEqual(await browseLunaPage(options,fetchPage),{people:[],nextOffset:96,offset:0});
  const later=await browseLunaPage({...options,offset:96},fetchPage);
  assert.deepEqual(later,{people:[rows[100]],nextOffset:null,offset:96});
  assert.deepEqual(seen,[0,24,48,72,96]);
});

test('optional behavior keeps eligible cards without evidence and ranks within the raw page', async () => {
  const cards=[{id:'miss',bio:'أرسم في وقت الفراغ'}, {id:'positive',bio:'تسعدني رسالة بسيطة'},
    {id:'hidden',bio:'تسعدني رسالة بسيطة',eligible:false}];
  assert.deepEqual((await browseWithBehavior({mode:'all',luna:[gestures]},async()=>cards)).map(card=>card.id),['positive','miss']);
});

test('an exact subject is checked directly inside the authorized directory', async () => {
  const target={id:'target',bio:'تفرحني رسالة بسيطة'};
  const find=async opts=>{
    assert.deepEqual(opts,{mode:'recommended',subjectId:'target',offset:0,afterId:undefined,luna:[],eligibleOnly:true});
    return [{id:'other',bio:target.bio},target];
  };
  const options={mode:'recommended',subjectId:'target',offset:96,afterId:'cursor',luna:[required]};
  assert.deepEqual(await browseLunaPage(options,find),{people:[target],nextOffset:null,offset:96});
  assert.deepEqual(await browseLunaPage({...options,luna:[excluded]},find),{people:[],nextOffset:null,offset:96});
});

test('ordinary and recommended pages preserve their existing scope and stop at SQL bounds', async () => {
  const rows=Array.from({length:24},(_,i)=>({id:String(i)}));
  const seen=[];
  const fetchPage=async opts=>{seen.push(opts);return rows;};
  assert.equal((await browseLunaPage({mode:'all',offset:72,luna:[]},fetchPage)).nextOffset,96);
  assert.equal((await browseLunaPage({mode:'all',offset:99_984,luna:[]},fetchPage)).nextOffset,null);
  assert.equal((await browseLunaPage({mode:'recommended',luna:[gestures]},fetchPage)).nextOffset,null);
  await assert.rejects(browseLunaPage({mode:'all',offset:100_001,luna:[]},fetchPage),RangeError);
  assert.deepEqual(seen.map(({offset,luna})=>({offset,luna})),[{offset:72,luna:[]},{offset:99_984,luna:[]},{offset:0,luna:[]}]);
});
