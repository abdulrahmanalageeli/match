import { useId } from 'react';
import { Pencil } from '../BrandIcons';
import type { Answers } from './draft';

export function MemberNameFields({ answers, update, required, savedNames }: {
  answers: Answers; update: (patch: Partial<Answers>) => void; required: boolean; savedNames?: Pick<Answers, "firstName" | "lastName">;
}) {
  const privacyNote = useId();
  return <div className="nf-member-names" role="group" aria-label="الأسماء" aria-describedby={privacyNote}>
    <div className="nf-name-rows">
      {!savedNames?.firstName && <label>الاسم الأول
        <input data-field="firstName" autoComplete="given-name" dir="rtl" lang="ar" placeholder="مثل سارة"
          maxLength={60} required={required} value={answers.firstName ?? ''} onChange={e => update({ firstName: e.target.value })}/>
        <Pencil className="nf-name-row-edit" size={15} aria-hidden="true"/>
      </label>}
      {!savedNames?.lastName && <label>اسم العائلة
        <input data-field="lastName" autoComplete="family-name" dir="rtl" lang="ar" placeholder="مثل الناصر"
          maxLength={60} required={required} value={answers.lastName ?? ''} onChange={e => update({ lastName: e.target.value })}/>
        <Pencil className="nf-name-row-edit" size={15} aria-hidden="true"/>
      </label>}
      <label>الاسم المستعار
        <input data-field="displayName" autoComplete="nickname" dir="rtl" lang="ar" placeholder="مثل ورد"
          maxLength={60} required value={answers.displayName} onChange={e => update({ displayName: e.target.value })}/>
        <Pencil className="nf-name-row-edit" size={15} aria-hidden="true"/>
      </label>
    </div>
    <p id={privacyNote}>يظهر للأعضاء اسمك المستعار فقط.</p>
  </div>;
}
