import test from 'node:test';
import assert from 'node:assert/strict';
import {lunaResultCard} from '../src/community/lunaResultCard.mjs';
import {parseSearch,validatePlan,createLunaSearch,searchRequest} from '../api/_lib/luna-search.mjs';
const plan={summary:'الرياض',minAge:25,maxAge:35,city:'الرياض',smoking:'never',maritalStatus:null,criteria:[{kind:'prefer',label:'القراءة',terms:['قراءة','reading']}]};
test('each result distinguishes selected interests, literal mentions, and unmatched preferences',()=>{
  const options={luna:[
    {field:'interest',kind:'prefer',terms:['التصوير']},
    {field:'profileText',kind:'prefer',terms:['الفلك'],label:'عالمة فلك'},
    {field:'heightCm',kind:'prefer',terms:['165..180']},
  ],lunaFields:{}};
  const card=fields=>lunaResultCard({id:'p',alias:'ريم',...fields},options);
  assert.deepEqual(card({interests:['التصوير'],bio:'أقرأ عن الفلك',marriageBasics:{heightCm:170}}).matchReasons,
    ['من الاهتمامات: التصوير','ورد في الملف «الفلك»']);
  assert.deepEqual(card({marriageBasics:{heightCm:170}}).matchReasons,['الطول ١٧٠ سم']);
  assert.deepEqual(card({internalNotes:'الفلك',marriageBasics:{heightCm:159}}).matchReasons,[]);
});
test('input and generated filters are bounded',()=>{
 assert.equal(parseSearch({query:'  أحب القراءة  '}),'أحب القراءة');
 assert.throws(()=>parseSearch({query:'x'.repeat(601)}));
 assert.throws(()=>parseSearch({query:'بحث',memberId:'spoof'}));
 assert.throws(()=>validatePlan({...plan,minAge:12}));
 assert.throws(()=>validatePlan({...plan,criteria:[{kind:'sql',terms:['drop']}] }));
});
test('entitlement checked before provider; search uses generated filters and user token',async()=>{
 let providerCalls=0;const calls=[];
 const serve=createLunaSearch({env:{OPENAI_API_KEY:'test'},clientFactory:()=>({chat:{completions:{create:async()=>{providerCalls++;return {choices:[{finish_reason:'stop',message:{content:JSON.stringify(plan)}}]};}}}}),fetcher:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>url.endsWith('reserve')?{reserved:true}:[]};}});
 const result=await serve({query:'شخص يحب القراءة',filters:{mode:'recommended',city:'جدة',excludeSmoking:['yes'],minFit:70}},{authorization:'Bearer test'});
 assert.equal(providerCalls,1);assert.equal(result.summary,'الرياض');assert.ok(calls[0].url.endsWith('reserve'));
 const options=JSON.parse(calls[1].options.body).options;
 assert.equal(options.lunaFields.smoking,'never');assert.equal(options.lunaFields.city,'الرياض');
 assert.equal(options.city,'جدة');assert.equal(options.mode,'recommended');assert.deepEqual(options.excludeSmoking,['yes']);assert.equal(options.minFit,70);
 assert.throws(()=>parseSearch({query:'بحث',filters:{luna:[]}}));assert.throws(()=>parseSearch({query:'بحث',filters:{minAge:12}}));assert.equal(calls[1].options.headers.Authorization,'Bearer test');
 const denied=createLunaSearch({env:{OPENAI_API_KEY:'test'},fetcher:async()=>({ok:false,status:403,json:async()=>({code:'42501'})}),clientFactory:()=>{throw Error('must not reach provider');}});
 await assert.rejects(denied({query:'ابحث لي'},{authorization:'Bearer test'}),/وسام/);
});

test('Arabic nationality-only requests use the declared nationality and preserve active filters',async()=>{
  const calls=[];
  const search=createLunaSearch({env:{},clientFactory:()=>assert.fail('simple nationality needs no model'),
    fetcher:async(url,request)=>{calls.push([url,JSON.parse(request.body)]);return {ok:true,json:async()=>[]};}});
  for (const [query,kind] of [['بنت مو سعودية','exclude'],['أبي بنت غير سعودية','exclude'],['بنت مصرية','must']]) {
    const result=await search({query,filters:{eligibleOnly:true,city:'الرياض'}},{authorization:'Bearer test'});
    const options=calls.at(-1)[1].options;
    assert.match(calls.at(-2)[0],/reserve$/);
    assert.equal(options.eligibleOnly,true);
    assert.equal(options.city,'الرياض');
    assert.deepEqual(options.luna,[{kind,field:'nationality',terms:[kind==='exclude'?'سعودي':'مصري'],label:result.criteria[0].label}]);
  }
});
test('planner can combine nationality, a numeric range and a published mention',()=>{
  const schema=searchRequest('بنت مو سعودية وطولها بين ١٦٠ و١٧٠ وتذكر الفلك').response_format.json_schema.schema;
  const fields=schema.properties.criteria.items.properties.field.enum;
  for (const field of ['nationality','heightCm','profileText','weddingStyle']) assert.ok(fields.includes(field));
  const criterion=(field,terms)=>({field,terms,kind:'must',label:field});
  const result=validatePlan({...plan,criteria:[criterion('nationality',['مصرية']),criterion('heightCm',['160..170']),criterion('profileText',['الفلك'])]});
  assert.deepEqual(result.criteria[0].terms,['مصري']);
  for (const [field,terms] of [['nationality',['invented']],['heightCm',['190..150']],['privateMessages',['كلمة']]]) {
    assert.throws(()=>validatePlan({...plan,criteria:[criterion(field,terms)]}));
  }
});

test('planner uses published directory choices for sectors, degrees and selected interests',()=>{
  const guide=searchRequest('أبحث عن شخص يعمل في قطاع التقنية').messages[0].content;
  const fields=JSON.parse(guide.split('دليل الحقول: ')[1].split('\n')[0]);
  const criterion=(field,term)=>({field,kind:'must',terms:[term],label:term});
  for (const [field,term] of [['profession','التقنية والبرمجة'],['education','بكالوريوس'],['interest','التصوير']]) {
    assert.ok(fields[field].includes(term));
    const criteria=[criterion(field,term)];
    assert.deepEqual(validatePlan({...plan,criteria}).criteria,criteria);
  }
  for (const [field,term] of [['profession','جرّاح قلب'],['education','درجة جامعية'],['interest','photography']]) {
    assert.throws(()=>validatePlan({...plan,criteria:[criterion(field,term)]}));
  }
  const exactTitle=criterion('profileText','جرّاح قلب');
  assert.deepEqual(validatePlan({...plan,criteria:[exactTitle]}).criteria,[exactTitle]);
});

test('an unrecognized description never turns into an unrestricted directory listing',async()=>{
  const empty={summary:'',minAge:null,maxAge:null,city:null,smoking:null,maritalStatus:null,criteria:[]};
  const search=createLunaSearch({env:{OPENAI_API_KEY:'test'},
    clientFactory:()=>({chat:{completions:{create:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(empty)}}]})}}}),
    fetcher:async url=>{assert.match(url,/reserve$/);return {ok:true,json:async()=>({})};}});
  await assert.rejects(search({query:'طلب غير واضح'},{authorization:'Bearer test'}),/ما قدرت أحدد/);
});

test('compact results include the published reason without returning biography or internal notes',async()=>{
  const row={id:'p',alias:'ريم',publicAvatar:null,portrait:null,bio:'public biography',internalNotes:'private sentinel',marriageBasics:{nationality:'مصري'}};
  const family={...row,id:'family',familyManager:'والدتها'};
  const search=createLunaSearch({env:{},fetcher:async url=>({ok:true,json:async()=>url.endsWith('reserve')?{}:[row,family]})});
  const response=await search({query:'بنت مصرية'},{authorization:'Bearer test',accept:'application/vnd.wudayn.search-cards+json'});
  const card={id:'p',alias:'ريم',publicAvatar:null,portrait:null,matchReasons:['الجنسية: مصري']};
  assert.deepEqual(response.people,[card,{...card,id:'family',familyManager:'والدتها'}]);
  assert.equal(response.summary,undefined);
  assert.equal(response.criteria,undefined);
});

test('only capable recommendation views request and receive marked close results',async()=>{
  const cardsType='application/vnd.wudayn.search-cards+json';
  const search=createLunaSearch({env:{},fetcher:async(url,request)=>{
    const {options}=JSON.parse(request.body);
    const rows=options?.includeCloseRecommendations?[{id:'near',alias:'ريم',recommendationKind:'close'}]:[];
    return {ok:true,json:async()=>url.endsWith('reserve')?{}:rows};
  }});
  for(const [mode,closeRecommendations,include] of [['recommended',true,true],['recommended',false,false],['all',true,false]]){
    const response=await search({query:'بنت مصرية',filters:{mode}},{authorization:'Bearer test',accept:cardsType,closeRecommendations});
    assert.equal(response.options.includeCloseRecommendations,include||undefined);
    assert.deepEqual(response.people.map(person=>person.recommendationKind),include?['close']:[]);
  }
});

test('existing and updated apps receive compact Luna cards through the same route',async t=>{
  const strict={id:'first',alias:'ريم',marriageBasics:{nationality:'مصري'}};
  const close={...strict,id:'near',recommendationKind:'close'};
  t.mock.method(globalThis,'fetch',async(url,request)=>{
    const options=JSON.parse(request.body).options;
    const value=url.endsWith('wudayn_luna_guard')?{status:'allowed'}:url.endsWith('reserve')?{}:options?.includeCloseRecommendations?[strict,close]:[strict];
    return {ok:true,json:async()=>value};
  });
  const {default:handler}=await import('../api/luna-search.mjs?compact-contract');
  for(const optIn of [false,true]){
    const req={method:'POST',url:'/api/luna-search'+(optIn?'?closeRecommendations=1':''),body:{query:'بنت مصرية',filters:{mode:'recommended'}},
      headers:{authorization:'Bearer test',accept:'application/vnd.wudayn.search-cards+json'}};
    const res={setHeader(){},status(code){assert.equal(code,200);return this;},json(body){return body;}};
    const result=await handler(req,res);
    assert.deepEqual(result.people[0].matchReasons,['الجنسية: مصري']);
    assert.equal(result.people.length,optIn?2:1);
    if(optIn)assert.equal(result.people[1].recommendationKind,'close');
  }
});

function plannedSearch(criteria, {height = null, age = null, city = '', rows = []} = {}) {
  const calls = [], prompts = [];
  const search = createLunaSearch({env:{OPENAI_API_KEY:'test'},
    clientFactory:()=>({chat:{completions:{create:async request=>{
      prompts.push(request.messages.filter(m=>m.role==='user').map(m=>m.content));
      const output={summary:'بحثك',minAge:null,maxAge:null,city:null,smoking:null,maritalStatus:null,criteria};
      return {choices:[{finish_reason:'stop',message:{content:JSON.stringify(output)}}]};
    }}}}),fetcher:async(url,request)=>{
      assert.equal(request.headers.Authorization,'Bearer test');
      const name=url.split('/').pop(), args=JSON.parse(request.body);
      calls.push({name,args});
      const result=name==='marriage_state' ? {profile:{age,city,marriageBasics:{heightCm:height},bio:'private profile marker'}}
        : name==='marriage_browse' ? rows : {};
      return {ok:true,json:async()=>result};
    }});
  return {run:(query,filters={})=>search({query,filters},{authorization:'Bearer test',accept:'application/vnd.wudayn.search-cards+json',behaviorSearch:true}),calls,prompts};
}

test('bare and relative height use the searcher’s own stated height only inside the authorized API', async()=>{
  const relative = relation => ({field:'relativeHeight',kind:'must',label:'بالنسبة لطولك',terms:[relation]});
  for (const [query,relation,expected] of [['أبي بنت قصيرة','shorter','120..172'],['أطول مني','taller','174..230'],['بطولي','equal','173']]) {
    const {run,calls,prompts}=plannedSearch([relative(relation)],{height:173});
    const {options}=await run(query,{city:'الرياض',maxHeight:180});
    assert.deepEqual(calls.map(c=>c.name),['marriage_luna_search_reserve','marriage_state','marriage_browse']);
    assert.deepEqual(prompts,[]);
    assert.deepEqual(options.luna[0].terms,[expected]);
    assert.equal(options.luna[0].field,'heightCm');
    assert.equal(options.city,'الرياض'); assert.equal(options.maxHeight,180);
  }
  const missing=plannedSearch([relative('shorter')]);
  await assert.rejects(missing.run('أقصر مني'),/الطول.*بالسنتيمتر/);
  assert.equal(missing.calls.some(c=>c.name==='marriage_browse'),false);
  const absolute=plannedSearch([{field:'heightCm',kind:'must',label:'١٦٥ أو أقل',terms:['120..165']}]);
  await absolute.run('أبي وحدة قصيرة، ١٦٥ أو أقل');
  assert.deepEqual(absolute.calls.map(c=>c.name),['marriage_luna_search_reserve','marriage_browse']);
});

test('interpretation and explicit requirements travel separately; no candidate data enters the model', async()=>{
  const behavior={field:'behavior',kind:'must',label:'يهمها الكلام الحلو والدلع',terms:['يفرحني الكلام الحلو','أحب أحد يدلعني']};
  const height={field:'heightCm',kind:'must',label:'الطول',terms:['160..170']};
  const rows=[{id:'a',alias:'أ',bio:'يفرحني الكلام الحلو',marriageBasics:{heightCm:166}},
    {id:'b',alias:'ب',bio:'أقضي وقتي في المشي',marriageBasics:{heightCm:165}}];
  const {run,calls,prompts}=plannedSearch([height,behavior],{rows});
  const query='ودي بوحدة دلوعة بين ١٦٠ و١٧٠';
  const result=await run(query,{eligibleOnly:true});
  assert.deepEqual(prompts,[[query]]);
  assert.deepEqual(result.people.map(p=>p.id),['a']);
  assert.deepEqual(result.options.luna,[height,behavior]);
  const browse=calls.find(c=>c.name==='marriage_browse').args.options;
  assert.deepEqual(browse.luna,[height]);
  assert.ok(browse.eligibleOnly);
  assert.throws(()=>validatePlan({...plan,criteria:[behavior]}, false));
  assert.ok(!searchRequest(query,false).response_format.json_schema.schema.properties.criteria.items.properties.field.enum.includes('behavior'));
  assert.throws(()=>validatePlan({...plan,criteria:[{...behavior,kind:'exclude'}]}));
  assert.throws(()=>validatePlan({...plan,criteria:[{...behavior,terms:['دلع']}]}));
  assert.throws(()=>validatePlan({...plan,criteria:[{field:'relativeHeight',kind:'must',label:'الطول',terms:['guess']}]}));
});

test('age and same-city references resolve together from one account read', async()=>{
  const mock=plannedSearch([
    {field:'relativeAge',kind:'must',label:'أكبر مني',terms:['older']},
    {field:'relativeCity',kind:'must',label:'مدينتي',terms:['same']},
  ],{age:27,city:'الرياض'});
  const query='أبي شخص أكبر مني ومن نفس مدينتي';
  const result=await mock.run(query);
  assert.deepEqual(result.options.luna.map(c=>[c.field,c.terms]),[['age',['28..110']],['city',['الرياض']]]);
  assert.equal(mock.calls.filter(c=>c.name==='marriage_state').length,1);
  assert.deepEqual(mock.prompts,[[query]]);
});

test('ordinary standalone Arabic height searches need no AI provider or API key',async()=>{
  const options=[];
  const run=createLunaSearch({env:{},clientFactory:()=>assert.fail('standalone height does not require AI'),
    fetcher:async(url,request)=>{
      const body=JSON.parse(request.body);
      if (body.options) options.push(body.options);
      return {ok:true,json:async()=>url.endsWith('marriage_state') ? {profile:{marriageBasics:{heightCm:168}}} : []};
    }});
  for (const [query,kind,term] of [['قصيره','must','120..167'],['أبي وحدة قصيرة','must','120..167'],
    ['أطول مني؟','must','169..230'],['أفضل بنت طويلة','prefer','169..230'],['short','must','120..167']]) {
    await run({query},{authorization:'Bearer test'});
    assert.deepEqual(options.at(-1).luna.map(c=>[c.field,c.kind,c.terms]),[['heightCm',kind,[term]]]);
  }
});
