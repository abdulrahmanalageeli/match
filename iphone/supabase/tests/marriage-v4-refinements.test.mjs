import { describeFit, canonicalOption } from "../../src/compatibility/model.ts";
import { offeredOptions } from "../../src/compatibility/practical-catalog.ts";
import catalog from "../../src/compatibility/catalog.json" with { type: "json" };
import personality from "../../src/compatibility/personality-catalog.json" with { type: "json" };
import { createDatabase } from "./harness.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

const dim = id => catalog.dimensions.find(d => d.id === id);
const codes = id => dim(id).options.map(o => o.code);
const profile = gender => ({
  id: randomUUID(), gender, age: 29, preferredMinAge: 25, preferredMaxAge: 40, city: "الرياض",
  assessmentVersion: "marriage-v4", personalityVersion: personality.version ?? "personality-v2",
  surveyAnswers: Object.fromEntries(catalog.dimensions.flatMap(d => [[d.id, "A"], [d.partnerId, "A"]])),
  personalityAnswers: {}, marriageBasics: {}, partnerCriteria: {}, hardRequirements: [], interestIds: [],
});
const topicStatus = (wanted, observed, id) => {
  const a = profile("male"), b = profile("female");
  Object.assign(a.surveyAnswers, { ["partner_" + id]: wanted });
  Object.assign(b.surveyAnswers, { [id]: observed });
  return describeFit(a, b).fit.preferenceEvidence?.topics.find(t => t.id === id)?.status;
};

test("retired answers are hidden from new answers but kept when already chosen", () => {
  assert.deepEqual(offeredOptions("marriage_timeline", dim("marriage_timeline").options).map(o => o.code), ["A", "B", "C", "F"]);
  assert.deepEqual(offeredOptions("marriage_timeline", dim("marriage_timeline").options, "D").map(o => o.code), ["A", "B", "C", "D", "F"]);
  assert.deepEqual(offeredOptions("family_authority", dim("family_authority").options).map(o => o.code), codes("family_authority").filter(c => c !== "C"));
  assert.deepEqual(offeredOptions("money_management", dim("money_management").options).map(o => o.code), codes("money_management").filter(c => c !== "D"));
  assert.deepEqual(offeredOptions("repair_after_conflict", dim("repair_after_conflict").options).map(o => o.code), ["A", "C", "D"]);
});

test("merged answers score as the answer they merged into, identically on phone and server", async () => {
  const db = await createDatabase();
  try {
    const [asker, peer] = [randomUUID(), randomUUID()];
    const credit = async (id, w, o) => (await db.query("select marriage.expectation_credit($1,$2,$3,$4,$5) as c", [id, asker, peer, w, o])).rows[0].c;
    const fit = async (id, w, o) => (await db.query("select marriage.preference_answer_fit($1,$2,$3,$4,$5) as f", [id, asker, peer, w, o])).rows[0].f;
    assert.equal(canonicalOption("family_authority", "C"), "A");
    assert.equal(canonicalOption("money_management", "D"), "B");
    assert.equal(canonicalOption("repair_after_conflict", "B"), "B");
    for (const [id, merged, into] of [["family_authority", "C", "A"], ["money_management", "D", "B"]]) {
      assert.equal(await credit(id, merged, into), 1, id + " merged/into");
      assert.equal(await credit(id, into, merged), 1, id + " into/merged");
      assert.equal(await fit(id, merged, into), true, id);
      assert.equal(topicStatus(merged, into, id), "aligned", id + " phone");
      assert.equal(topicStatus(into, merged, id), "aligned", id + " phone reverse");
      for (const w of codes(id)) for (const o of codes(id)) {
        const canonical = await credit(id, canonicalOption(id, w), canonicalOption(id, o));
        assert.equal(await credit(id, w, o), canonical, `${id} ${w}/${o} server`);
        assert.equal(topicStatus(w, o, id), topicStatus(canonicalOption(id, w), canonicalOption(id, o), id), `${id} ${w}/${o} phone`);
      }
    }
    // New nominal repair answer: matches itself only, on both scorers.
    for (const o of codes("repair_after_conflict")) {
      const expected = o === "D" ? 1 : 0;
      assert.equal(await credit("repair_after_conflict", "D", o), expected, "repair D/" + o);
      assert.equal(topicStatus("D", o, "repair_after_conflict"), expected ? "aligned" : "one_sided", "repair phone D/" + o);
    }
    const fields = (await db.query("select marriage.assessment_fields_v4() as f")).rows[0].f;
    assert.deepEqual(fields["preference:repair_after_conflict:self"], ["A", "B", "C", "D"]);
    assert.deepEqual(fields["preference:repair_after_conflict:partner"], ["A", "B", "C", "D"]);
    const stored = (await db.query("select catalog from marriage.assessment_versions where id='marriage-v4'")).rows[0].catalog;
    assert.deepEqual(stored, catalog);
  } finally {
    await db.close();
  }
});
