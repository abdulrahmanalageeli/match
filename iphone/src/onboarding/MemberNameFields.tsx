import { Fragment, useId, type ReactNode } from 'react';
import type { Answers } from './draft';

const names = [
  { field: 'firstName', label: 'الاسم الأول', placeholder: 'مثل سارة', autoComplete: 'given-name' },
  { field: 'lastName', label: 'اسم العائلة', placeholder: 'مثل الناصر', autoComplete: 'family-name' },
  { field: 'displayName', label: 'الاسم المستعار', placeholder: 'مثل ورد', autoComplete: 'nickname' },
] as const;

export function MemberNameFields({ answers, update, required, savedNames, invalidField, feedback, group, note }: {
  group?: 'official' | 'public';
  /** Replaces the privacy line when the names belong to someone the applicant is registering. */
  note?: string;
  answers: Answers; update: (patch: Partial<Answers>) => void; required: boolean; savedNames?: Pick<Answers, "firstName" | "lastName">;
  invalidField?: (typeof names)[number]['field'] | 'gender'; feedback?: ReactNode;
}) {
  const privacyNote = useId();
  return <div className="nf-member-names" role="group" aria-label="الأسماء" aria-describedby={privacyNote}>
    <div className="nf-name-rows">
      {names.map(({ field, label, placeholder, autoComplete }) => {
        if (group && (group === 'public') !== (field === 'displayName')) return null;
        if (field !== 'displayName' && savedNames?.[field]) return null;
        const invalid = invalidField === field;
        return <Fragment key={field}>
          <label><span>{label}</span>
            <input data-field={field} autoComplete={autoComplete} dir="rtl" lang="ar" placeholder={group ? ' ' : placeholder}
              maxLength={60} required={required || field === 'displayName'} value={answers[field] ?? ''}
              aria-invalid={invalid || undefined} aria-describedby={invalid ? 'wd-slide-error' : undefined}
              onChange={e => update({ [field]: e.target.value })}/>
          </label>
          {invalid && feedback}
        </Fragment>;
      })}
    </div>
    <p id={privacyNote}>{note ?? (group === 'official' ? 'اسمك واسم عائلتك ما يظهرون للأعضاء.' : 'يظهر للأعضاء اسمك المستعار فقط.')}</p>
  </div>;
}
