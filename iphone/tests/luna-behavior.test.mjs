import assert from 'node:assert/strict';
import test from 'node:test';
import personas from '../src/community/demoPersonas.json' with {type:'json'};
import {behaviorReasons, browseWithBehavior, rankBehavior} from '../src/community/lunaBehavior.mjs';

const gestures = {field:'behavior',kind:'prefer',label:'تقدير اللفتات الصغيرة',terms:['تفرحني رسالة بسيطة']};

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
  for (const card of [{lookingFor:quote}, {internalNotes:quote}, {bio:'ما تفرحني رسالة بسيطة'},
    {bio:'أختي تقول تفرحني رسالة بسيطة'}, {bio:quote,familyManager:'والدتها'}, {bio:'أرسل رسالة بسيطة لموظف التوصيل'}]) {
    assert.equal(rankBehavior(card,[gestures]),-1);
  }
  const giving = {field:'behavior',kind:'must',label:'المبادرة بالدلع',terms:['أحب أدلع']};
  assert.equal(rankBehavior({bio:'أحب أحد يدلعني'},[giving]),-1);
  assert.ok(rankBehavior({bio:'أحب أدلع اللي معي'},[giving])>0);
  assert.ok(rankBehavior({bio: 'أنا دلوعة'},[{...giving,terms:['أنا دلوعه']}])>0);
});

test('late-page evidence is included within the stated window; hidden rows and wrong scope never appear', async () => {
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
  const results=await browseWithBehavior({mode:'all',city:'الرياض',luna:[gestures,height]},fetchPage);
  assert.deepEqual(results.map(row=>row.id),['25','95']);
  assert.deepEqual(seen,[0,24,48,72]);
});
