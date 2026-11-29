import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
const ast = ts.createSourceFile('App.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const functions = new Map();
function visit(node) {
  if (ts.isFunctionDeclaration(node) && node.name) functions.set(node.name.text, node.getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
function entry(name, mocks) {
  const code = [functions.get('nativeErrorCode'), functions.get(name)].filter(Boolean).join('\n');
  const compiled = ts.transpileModule(code, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
  let action;
  const context = vm.createContext({...mocks, run: work => {action = work();}});
  vm.runInContext(compiled, context);
  return (...args) => {context[name](...args); return action;};
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((done, fail) => { resolve = done; reject = fail; });
  return {promise, resolve, reject};
}
function checkout() {
  const sheet = deferred(), delivery = deferred(), sent = [], finished = [], routes = [], notices = [];
  const owner = {current:'first'}, navigation = {current:0}, membership = {user:{id:'first'}};
  const buy = entry('verifyPurchase', {live:membership, ios:true, token:'first', tokenRef:owner,
    price:null, navigationVersion:navigation, MembershipOfferChangedError:class extends Error {},
    restoreMembership:()=>sheet.promise, update:async (_path,_method,body) => {sent.push(body.signedTransaction); return delivery.promise;},
    completeMembership:async jws=>finished.push(jws), go:route=>routes.push(route), setNotice:text=>notices.push(text)});
  return {sheet,delivery,sent,finished,routes,owner,navigation,membership,notices,restore:()=>buy(true)};
}

test('a StoreKit sheet returning after an account change cannot submit or finish a receipt', async () => {
  const f = checkout(), action = f.restore();
  f.owner.current = 'second'; f.sheet.resolve('fixture-receipt'); f.delivery.resolve(undefined);
  await action;
  assert.deepEqual(f.sent, []); assert.deepEqual(f.finished, []); assert.deepEqual(f.routes, []);
});

test('stale verification leaves the transaction recoverable and keeps the current route', async () => {
  const f = checkout(), action = f.restore(); f.sheet.resolve('fixture-receipt');
  await new Promise(resolve=>setImmediate(resolve)); assert.deepEqual(f.sent,['fixture-receipt']);
  f.owner.current = null; f.delivery.resolve(undefined); await action;
  assert.deepEqual(f.finished, []); assert.deepEqual(f.routes, []);
});

test('a current member can finish an acknowledged restore and continue', async () => {
  const f=checkout(), action=f.restore(); f.sheet.resolve('fixture-receipt'); f.delivery.resolve(f.membership); await action;
  assert.deepEqual(f.finished,['fixture-receipt']); assert.deepEqual(f.routes,['main']);
});

test('a settled purchase preserves a newer destination and a pending purchase stays recoverable', async () => {
  const f = checkout(), action = f.restore(); f.navigation.current++; f.sheet.resolve('fixture-receipt');
  f.delivery.resolve(f.membership); await action;
  assert.deepEqual(f.finished,['fixture-receipt']); assert.deepEqual(f.routes,[]);
  for (const code of ['CANCELLED','PENDING','STORE_ERROR']) {
    const g=checkout(), pending=g.restore(); g.sheet.reject(Object.assign(new Error('fixture'),{code}));
    if (code === 'STORE_ERROR') await assert.rejects(pending,/fixture/); else await pending;
    assert.equal(g.notices.length,code==='PENDING'?1:0);
    assert.deepEqual(g.sent,[]); assert.deepEqual(g.finished,[]);
  }
});

test('a canceled provider returns to the form while genuine failures propagate',async()=>{
  for (const provider of ['apple','google']) {
    let code='CANCELLED', requests=0;
    const submitted=entry('signInSocial',{socialSignIn:async()=>{throw Object.assign(new Error('fixture'),{code});},
      callRpc:()=>{requests++;}});
    await submitted(provider); assert.equal(requests,0);
    code='PROVIDER_FAILURE'; await assert.rejects(submitted(provider),/fixture/);
  }
});
