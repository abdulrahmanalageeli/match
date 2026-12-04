import type { CSSProperties } from 'react';
import { ChevronDown } from '../BrandIcons';
import { arabicNumber } from './draft';

export type RegistrationStep = { index: number; total: number; ready?: boolean; /** A named part of the stage, shown instead of «x من y». */ label?: string };

/**
 * Stage progress for registration. When `step` is given (the identity chapter),
 * the header shows one segment per stage: finished stages are full, the current
 * one fills step by step, and a caption names the stage. The list stays one tap away.
 */
export function RegistrationProgress({ stages, index, step }: {
  stages: readonly { key: string; label: string }[];
  index: number;
  step?: RegistrationStep;
}) {
  const position = `المرحلة ${arabicNumber(index + 1)} من ${arabicNumber(stages.length)}`;
  const stepText = step ? `، ${step.label ? step.label + '، ' : ''}الخطوة ${arabicNumber(step.index + 1)} من ${arabicNumber(step.total)}` : '';
  // Whole-registration progress: finished stages plus the share of this stage already reached.
  // Share of the current stage already reached; earlier stages show as complete.
  const stepShare = step ? Math.min(1, Math.max(0, (step.index + 1) / Math.max(1, step.total))) : 0;
  return <details className="wd-registration-progress" data-steps={step ? true : undefined}>
    <summary aria-label={`مراحل إعداد الملف، ${position}، ${stages[index].label}${stepText}`}>
      <span className="wd-stage-label">{stages[index].label}<ChevronDown size={15} aria-hidden="true"/></span>
      <span className="wd-stage-count">{position}</span>
      {step ? <span className="wd-step-track" aria-hidden="true">
          <span className="wd-step-line">{stages.map((stage, i) => <i key={stage.key}
            data-state={i < index ? 'done' : i === index ? 'current' : undefined}
            style={i === index ? { '--wd-fill': `${Math.round(stepShare * 100)}%` } as CSSProperties : undefined}/>)}</span>
          <span className="wd-step-caption"><b>{stages[index].label}</b>{step.label ? <span className="wd-step-name">{step.label}</span> : step.total > 1 && <span>خطوة {arabicNumber(step.index + 1)} من {arabicNumber(step.total)}</span>}</span>
        </span>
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
