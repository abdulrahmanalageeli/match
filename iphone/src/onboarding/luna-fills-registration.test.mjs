import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import catalog from "../interview/profile-catalog.json" with { type: "json" };

// Every registration question that has a profile field can be filled from what the member tells Luna:
// a valid capture for each field, applied the way registration applies Luna's confirmed details, leaves
// no details question and no partner preference to ask. (Whether the live model hears each one is
// measured with `npm run luna:lab`.)
let loader, capture, draft;
before(async () => {
  loader = await createServer({ configFile: false, appType: "custom", logLevel: "error",
    optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, hmr: false, ws: false } });
  capture = await loader.ssrLoadModule("/src/interview/profileCapture.ts");
  draft = await loader.ssrLoadModule("/src/onboarding/draft.ts");
});
after(() => loader?.close());

const publicWriting = new Set(["bio", "lookingFor", "lifeTogether", "valuesStatement", "marriageIntent"]);
function sample(field, gender) {
  const option = field.options?.find(o => !(field.fieldId === "marriageBasics.maritalStatus" && o.value === "married")
    && !(field.fieldId.endsWith("dressFlexibility") && o.value === "prefer_not_to_say")
    && !(field.fieldId.endsWith("tribalBackground") && o.value === "prefer_not_to_say"))?.value;
  const mode = field.criterionShape ? "prefer" : null;
  if (field.criterionShape === "mode") return { values: [], mode };
  if (field.kind === "range") return { values: [String(field.min + 20), String(field.min + 40)], mode };
  if (field.kind === "number") return { values: [String(field.fieldId === "marriageBasics.childrenCount" ? 0 : field.fieldId.endsWith("currentWives") ? 1 : Math.max(field.min, Math.min(field.max, 70)))], mode };
  if (field.kind === "text") return { values: [field.fieldId === "displayName" ? "نورة" : "الطائف"], mode };
  if (field.kind === "set" && !field.options) return { values: ["الشطرنج", "الأفلام"], mode };
  if (field.fieldId === "partnerCriteria.dressStyle" && gender === "woman") return null;
  return { values: [option], mode };
}

for (const gender of ["man", "woman"]) test(`Luna can fill every ${gender === "man" ? "man's" : "woman's"} details question and partner preference`, () => {
  const proposals = catalog.filter(field => !publicWriting.has(field.fieldId)).flatMap(field => {
    const value = sample(field, gender);
    if (!value) return [];
    const proposal = { id: "profile:" + field.fieldId, fieldId: field.fieldId, exclude: false, summary: "من كلام العضو",
      evidence: [{ turnId: "turn-1", quote: "كلام العضو" }], needsClarification: false, ...value };
    assert.ok(capture.validProfileProposal(proposal), "Luna's capture for " + field.fieldId + " must be acceptable");
    return [proposal];
  });
  const blank = { ...draft.initialDraft("owner", null).answers, gender, marriageBasics: {}, partnerCriteria: {} };
  const answers = { ...blank, ...capture.applyProfileProposals(blank, proposals, true) };
  // Spoken languages and the preferred one go together; the catalog sample picked the first of each.
  answers.marriageBasics.preferredLanguage = answers.marriageBasics.spokenLanguages[0];
  assert.deepEqual(draft.remainingDetailFields(answers, true).map(item => item.field), [], "details left to ask");
  assert.equal(draft.validateStep("criteria", answers, true, false, true, true), null, "partner preferences left to ask");
  for (const fieldId of ["city", "profession", "education", "familyPreference", "preferredMinAge", "preferredMaxAge", "displayName"])
    assert.ok(String(answers[fieldId] ?? "").length, fieldId + " filled");
  assert.deepEqual(answers.marriageBasics.hobbies, ["الشطرنج", "الأفلام"]);
});

test("questions already answered are not asked twice", async () => {
  const marriage = await loader.ssrLoadModule("/src/compatibility/marriage.ts");
  for (const [said, expected] of [["أقابلها بمقهى قبل كل شي", "public_before_formal"], ["نتقابل في كوفي", "public_before_formal"],
    ["الشوفة عند أهلها", "family_before_formal"], ["أقابلها بحضور أهلها", "family_before_formal"], ["بعد الملكة إن شاء الله", "after_formal"],
    ["نتفق على اللي يريحها", "discuss_together"], ["أكلم أبوي", undefined], ["", undefined]])
    assert.equal(marriage.meetingFromNextStep(said), expected, said);
  assert.equal(marriage.sharedLanguageModeFor("shared_required"), "require");
  assert.equal(marriage.sharedLanguageModeFor("flexible"), "prefer");
  assert.equal(marriage.sharedLanguageModeFor("open_to_learning"), "any");
});
