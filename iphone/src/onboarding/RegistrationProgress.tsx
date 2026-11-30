import { ChevronDown } from '../BrandIcons';
import { arabicNumber } from './draft';

export type RegistrationStep = { index: number; total: number; ready?: boolean };

/**
 * Stage progress for registration. When `step` is given (the identity chapter),
 * the header shows one continuous line for the whole registration that advances
 * with each step, and the stage list stays one tap away.
 */
export function RegistrationProgress({ stages, index, step }: {
  stages: readonly { key: string; label: string }[];
  index: number;
  step?: RegistrationStep;
}) {
  const position = `المرحلة ${arabicNumber(index + 1)} من ${arabicNumber(stages.length)}`;
  const stepText = step ? `، الخطوة ${arabicNumber(step.index + 1)} من ${arabicNumber(step.total)}` : '';
  // Whole-registration progress: finished stages plus the share of this stage already reached.
  const fill = step ? Math.min(1, Math.max(0, (index + (step.index + 1) / Math.max(1, step.total)) / Math.max(1, stages.length))) : 0;
  return <details className="wd-registration-progress" data-steps={step ? true : undefined}>
    <summary aria-label={`مراحل إعداد الملف، ${position}، ${stages[index].label}${stepText}`}>
      <span className="wd-stage-label">{stages[index].label}<ChevronDown size={15} aria-hidden="true"/></span>
      <span className="wd-stage-count">{position}</span>
      {step ? <span className="wd-step-line" aria-hidden="true"><i style={{ inlineSize: `${fill * 100}%` }}/></span>
        : <span className="nf-intake-meter" aria-hidden="true">
          {stages.map((stage, i) => <i key={stage.key} data-state={i < index ? 'done' : i === index ? 'current' : undefined}/>)}
        </span>}
    </summary>
    <ol aria-label="ترتيب مراحل التسجيل">
      {stages.map((stage, i) => <li key={stage.key} aria-current={i === index ? 'step' : undefined}>
        <span aria-hidden="true">{arabicNumber(i + 1)}</span>
        {stage.label}
        {i === index && <small>أنت هنا</small>}
      </li>)}
    </ol>
  </details>;
}
