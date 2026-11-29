import test from 'node:test';
import assert from 'node:assert/strict';
import { assessmentContextFromAnswers, answersFromAssessmentContext } from '../src/interview/assessmentContext.ts';
import { matchingPublicPlans } from '../src/compatibility/marriagePlans.ts';

test('only equivalent self choices from the supported catalogs can be offered for a public profile', () => {
  for (const version of ['marriage-v3','marriage-v4']) {
    assert.deepEqual(matchingPublicPlans(version, {housing_arrangement:'A',financial_provision:'B'}), {housingPlan:'independent',expenseSharing:'equal'});
    assert.deepEqual(matchingPublicPlans(version, {housing_arrangement:'C',financial_provision:'C'}), {housingPlan:'with_family',expenseSharing:'proportional'});
    assert.deepEqual(matchingPublicPlans(version, {housing_arrangement:'B',financial_provision:'A'}), {expenseSharing:'husband_essentials'});
    assert.deepEqual(matchingPublicPlans(version, {housing_arrangement:'D',financial_provision:'D',partner_housing_arrangement:'A'}), {});
  }
  assert.deepEqual(matchingPublicPlans('marriage-v2', {housing_arrangement:'A',shared_budget:'B'}), {});
});
test('existing explicit answers keep self and partner independent and exclude unknown values', () => {
  const result = assessmentContextFromAnswers({ surveyAnswers: { marriage_timeline: 'A', partner_wife_work: 'B', children_plan: 'invalid', arbitrary: 'A' }, personalityAnswers: { start_conversation: 'D', depth: 'unknown' } });
  assert.deepEqual(JSON.parse(JSON.stringify(result)).sort((a,b)=>a.id.localeCompare(b.id)), [
    {id:'personality:start_conversation:self',values:['D']}, {id:'preference:marriage_timeline:self',values:['A']}, {id:'preference:wife_work:partner',values:['B']},
  ]);
});

test('older local catalogs round trip their own questions and option codes without expanding the interview payload', () => {
  for (const assessmentVersion of ['legacy-v0','marriage-v1','marriage-v2']) {
    const draft = {assessmentVersion, personalityVersion:'personality-v2', surveyAnswers:{
      shared_budget:'A', partner_shared_budget:'B', marriage_timeline:'E', partner_residence_plan:'A',
    }, personalityAnswers:{group_energy:'D',social_energy:'A'}};
    const local = assessmentContextFromAnswers(draft,'manual');
    assert.ok(local.some(item => item.id === 'preference:shared_budget:partner'));
    assert.ok(!assessmentContextFromAnswers(draft).some(item => item.id.includes('shared_budget')));
    const patch = answersFromAssessmentContext(Object.fromEntries(local.map(({id,values})=>[id,values])), draft, 'manual');
    assert.deepEqual(patch.personalityAnswers,{group_energy:'D'});
    assert.equal(patch.surveyAnswers.partner_shared_budget,'B');
    assert.equal(patch.surveyAnswers.partner_residence_plan,'A');
    assert.equal(patch.surveyAnswers.marriage_timeline,assessmentVersion === 'marriage-v2' ? 'E' : undefined);
  }
});
