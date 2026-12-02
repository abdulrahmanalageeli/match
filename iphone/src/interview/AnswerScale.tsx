import type { KeyboardEvent } from 'react';
import { Pressable } from '../ui/Pressable';
import './answer-scale.css';

// The current catalog describes resemblance. Earlier assessments used frequency.
const shortLabels: Record<string, string> = {
  'لا يشبهني إطلاقًا': 'أبدًا',
  'لا يشبهني كثيرًا': 'قليلًا',
  // Each short word is the catalog label's own wording, so the scale, «لوحتك» and the review agree.
  'يشبهني إلى حد ما': 'إلى حد ما',
  'يشبهني': 'يشبهني',
  'يشبهني كثيرًا': 'كثيرًا',
  'يشبهني قليلًا': 'قليلًا',
  'يشبهني أحيانًا': 'أحيانًا',
  'يشبهني غالبًا': 'غالبًا',
};

function navigate(event: KeyboardEvent<HTMLDivElement>) {
  const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
  const index = buttons.indexOf(event.target as HTMLButtonElement);
  if (index === -1) return;
  let next;
  switch (event.key) {
    case 'ArrowLeft': next = (index + 1) % buttons.length; break;
    case 'ArrowRight': next = (index + buttons.length - 1) % buttons.length; break;
    case 'Home': next = 0; break;
    case 'End': next = buttons.length - 1; break;
    default: return;
  }
  event.preventDefault();
  buttons[next].focus();
}

export function AnswerScale({ label, value, options, onChange, disabled = false, haptic = false }: {
  label: string;
  value?: string;
  options: readonly { code: string; label: string }[];
  onChange: (code: string) => void;
  disabled?: boolean;
  haptic?: boolean;
}) {
  return <div className="wi-answer-scale" data-count={options.length} role="group" aria-label={label} dir="rtl" onKeyDown={navigate}>
    {options.map(option => {
      const short = shortLabels[option.label] ?? option.label;
      const selected = value === option.code;
      return <Pressable key={option.code} type="button" value={option.code} className="wi-answer-segment"
        aria-label={option.label.includes(short) ? option.label : `${short}، ${option.label}`}
        aria-pressed={selected} disabled={disabled} haptic={haptic && !selected ? 'selection' : undefined}
        onClick={() => onChange(option.code)}>
        <span className="wi-answer-dot" aria-hidden="true"/>
        <span className="wi-answer-short" aria-hidden="true">{short}</span>
        <span className="wi-answer-full" aria-hidden="true">{option.label}</span>
      </Pressable>;
    })}
  </div>;
}
