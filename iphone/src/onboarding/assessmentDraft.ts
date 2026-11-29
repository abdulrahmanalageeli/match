import { answersFromAssessmentContext, assessmentContextFromAnswers, type AssessmentSource } from '../interview/assessmentContext';
import type { InterviewSnapshot } from '../interview/types';
import { validateStep, type Answers } from './draft';

export function restoreAssessmentReceipt(saved: Answers, snapshot: InterviewSnapshot) {
  const doc = snapshot.document;
  if (!doc || doc.pendingAnalysis || !(doc.status === 'confirmed' || snapshot.structuredConfirmation)) return {answers:saved, complete:false};
  const selections = Object.fromEntries(doc.confirmed.map(({id, values}) => [id, values]));
  const receipt = answersFromAssessmentContext(selections, saved, 'interview');
  const local = answersFromAssessmentContext(Object.fromEntries(assessmentContextFromAnswers(saved).map(({id, values}) => [id, values])), saved, 'interview');
  const answers = {
    ...saved,
    surveyAnswers:{...saved.surveyAnswers,...receipt.surveyAnswers,...local.surveyAnswers},
    personalityAnswers:{...saved.personalityAnswers,...receipt.personalityAnswers,...local.personalityAnswers},
  };
  // A changed family context can require two new parenting answers. Keep every
  // reviewed selection while still requiring a complete, attested confirmation.
  const complete = doc.status === 'confirmed' && validateStep('compatibility', {...saved,...receipt}, true, true, true) === null;
  return {answers, complete};
}

/** Replace the session's selections while keeping answers outside its questionnaire. */
export function applyAssessmentDraftChoices(saved: Answers, choices: Record<string, string[]>, source: AssessmentSource = 'interview') {
  const removed = assessmentContextFromAnswers(saved, source).filter(({id}) => !choices[id]?.length);
  const cleared = answersFromAssessmentContext(Object.fromEntries(removed.map(({id, values}) => [id, values])), saved, source);
  const selected = answersFromAssessmentContext(choices, saved, source);
  const surveyAnswers = {...saved.surveyAnswers, ...selected.surveyAnswers};
  const personalityAnswers = {...saved.personalityAnswers, ...selected.personalityAnswers};
  for (const key of Object.keys(cleared.surveyAnswers)) delete surveyAnswers[key];
  for (const key of Object.keys(cleared.personalityAnswers)) delete personalityAnswers[key];
  return {surveyAnswers, personalityAnswers};
}
