import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";

// A relative registers and manages an adult family member's profile. Local modules only.
let loader, managed, draft, slides, persistence;
before(async () => {
  loader = await createServer({ configFile: false, appType: "custom", logLevel: "error",
    optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false } });
  managed = await loader.ssrLoadModule("/src/family/managed.ts");
  draft = await loader.ssrLoadModule("/src/onboarding/draft.ts");
});
after(() => loader?.close());

test("the relative is named with the profile owner's pronoun, matching the server's wording", () => {
  const { familyManagerLabel, familyRelations, familyRelationChoices } = managed;
  assert.deepEqual(familyRelations.map(r => familyManagerLabel(r, "man")), ["والده", "والدته", "أخيه", "أخته", "أحد أقاربه"]);
  assert.deepEqual(familyRelations.map(r => familyManagerLabel(r, "woman")), ["والدها", "والدتها", "أخيها", "أختها", "أحد أقاربها"]);
  assert.deepEqual(familyRelationChoices("woman").map(c => c.value), [...familyRelations]);
  assert.deepEqual(familyRelationChoices("man").map(c => c.label), ["والده", "والدته", "أخوه", "أخته", "قريب آخر"]);
  for (const bad of ["guardian", "", null, 3, undefined]) assert.equal(managed.validFamilyRelation(bad), false);
});

test("family wording speaks about the relative and never about the person filling the form", () => {
  const man = managed.familyVoice("man"), woman = managed.familyVoice("woman"), unknown = managed.familyVoice("");
  assert.equal(man.nameTitle, "وش اسمه؟"); assert.equal(woman.nameTitle, "وش اسمها؟");
  assert.equal(man.relationTitle, "وش صلتك به؟"); assert.equal(woman.relationTitle, "وش صلتك بها؟");
  assert.match(man.attestation, /بعلمه وموافقته/); assert.match(woman.attestation, /بعلمها وموافقتها/);
  assert.match(man.attestation, /١٨/); assert.equal(unknown.genderTitle, "تسجّل لمن؟");
  for (const voice of [man, woman]) for (const text of Object.values(voice.errors)) assert.doesNotMatch(text, /اسمك|ميلادك|مدينتك|جنسيتك/);
});

test("only a family registration carries a relation, and it needs the attestation to pass the first chapter", () => {
  const { initialDraft, validateStep, toProfile, isFamilyManaged } = draft;
  const base = { ...initialDraft(null).answers, firstName: "محمد", lastName: "الناصر", displayName: "أبو فهد", gender: "man", birthDate: "1997-05-12", age: "29", city: "الرياض",
    marriageBasics: { nationality: "سعودي", maritalStatus: "never_married" } };
  assert.equal(isFamilyManaged(base), false);
  assert.equal(toProfile(base).familyRelation, undefined);
  // A stray relation without family mode is still family: the server decides, the client never drops it silently.
  assert.equal(isFamilyManaged({ ...base, familyRelation: "mother" }), true);
  const started = { ...base, familyManaged: true };
  assert.equal(validateStep("identity", started, true, true)?.field, "familyRelation");
  assert.equal(validateStep("identity", { ...started, familyRelation: "mother" }, true, true)?.field, "familyRelation");
  const complete = { ...started, familyRelation: "mother", familyAttestation: managed.familyAttestationVersion };
  assert.notEqual(validateStep("identity", complete, true, true)?.field, "familyRelation");
  const profile = toProfile(complete);
  assert.equal(profile.familyRelation, "mother"); assert.equal(profile.familyAttestation, "family-managed-v1");
  assert.equal("familyManaged" in profile, false, "the draft-only marker is never submitted as profile data");
  const left = toProfile({ ...complete, familyManaged: false, familyRelation: undefined });
  assert.equal(left.familyRelation, undefined); assert.equal(left.familyAttestation, undefined);
});

test("inside a family account, the relative is told whose profile they run and in what role", () => {
  const { familyAccount } = managed;
  assert.equal(familyAccount({ gender: "woman", firstName: "نورة" }), null, "a personal account says nothing");
  assert.deepEqual(familyAccount({ familyRelation: "mother", gender: "woman", firstName: "نورة", displayName: "ورد" }), { name: "نورة", line: "تديرين ملف نورة بصفتك والدتها" });
  assert.equal(familyAccount({ familyRelation: "father", gender: "man", firstName: "محمد" }).line, "تدير ملف محمد بصفتك والده");
  assert.equal(familyAccount({ familyRelation: "sister", gender: "man", firstName: "محمد" }).line, "تديرين ملف محمد بصفتك أخته");
  assert.equal(familyAccount({ familyRelation: "brother", gender: "woman", displayName: "ورد" }).line, "تدير ملف ورد بصفتك أخوها");
  assert.equal(familyAccount({ familyRelation: "relative", gender: "woman", firstName: " " , displayName: "" }).line, "تدير ملف قريبتك بصفتك أحد أقاربها");
  assert.equal(familyAccount({ familyRelation: "guardian", gender: "man", firstName: "محمد" }), null);
});
