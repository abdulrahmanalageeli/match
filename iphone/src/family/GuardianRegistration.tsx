import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Copy, Download, Eye, EyeOff } from '../BrandIcons';
import { Capacitor } from '@capacitor/core';
import { MotionPressButton, MotionReveal } from '../motion/Reanimated';
import { LogoHero } from '../onboarding/LogoHero';
import { RegistrationProgress } from '../onboarding/RegistrationProgress';
import { arabicNumber } from '../onboarding/draft';
import { HelpButton } from '../help/HelpCenter';
import { KeyboardDismiss } from '../mobile/KeyboardDismiss';
import { feedback as haptic } from '../feedback/haptics';
import { familyConsentVersion } from './model';
import { guardianAccess, guardianError, signInGuardian } from './client';
import '../onboarding/registrationIntake.css';
import '../onboarding/signup-slides.css';
import '../onboarding/registration-fields.css';
import './guardian-registration.css';

/** The account calls behind the form; a fixture can stand in for the live service. */
export type GuardianSignupService = {
  register(input: { username: string; password: string; displayName: string }): Promise<string>;
  signIn(username: string, password: string): Promise<unknown>;
};
const liveService: GuardianSignupService = {
  register: ({ username, password, displayName }) => guardianAccess({ action: 'register', username, password, displayName, adult: true, consentVersion: familyConsentVersion }),
  signIn: signInGuardian,
};

const stages = [
  { key: 'name', label: 'اسمك' },
  { key: 'login', label: 'بيانات الدخول' },
  { key: 'consent', label: 'الموافقة' },
  { key: 'recovery', label: 'مفتاح الاسترداد' },
] as const;
const titles = ['وش اسمك؟', 'بيانات دخولك', 'قبل إنشاء الحساب', 'احفظ مفتاح الاسترداد'];
const subtitles = [
  'يظهر لقريبك، وللأسرة الأخرى في مساحة الأهل.',
  'تدخل بها إلى حساب الأهل في أي وقت.',
  'حساب الأهل مستقل، ومحادثة قريبك الخاصة تبقى له.',
  'يظهر مرة واحدة. احفظه مع اسم المستخدم خارج التطبيق.',
];
type Field = 'displayName' | 'username' | 'password' | 'confirmation' | 'adult' | 'consent' | 'saved';
const usernamePattern = /^[a-z][a-z0-9_]{2,23}$/;

/**
 * Guardian sign-up as part of member registration: the same screens and controls,
 * one question at a time. It creates the separate family account (name, username,
 * password, recovery key); it never creates or changes a member profile.
 */
export function GuardianRegistration({ onBack, onLogin, onDone, onPrivacy, service = liveService }: {
  onBack: () => void; onLogin: () => void; onDone: () => void; onPrivacy: () => void; service?: GuardianSignupService;
}) {
  const [step, setStep] = useState(0), [direction, setDirection] = useState<'next' | 'back'>('next');
  const [displayName, setDisplayName] = useState(''), [username, setUsername] = useState('');
  const [password, setPassword] = useState(''), [confirmation, setConfirmation] = useState(''), [visible, setVisible] = useState(false);
  const [adult, setAdult] = useState(false), [consent, setConsent] = useState(false);
  const [recovery, setRecovery] = useState(''), [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false), [status, setStatus] = useState('');
  const [issue, setIssue] = useState<{ field?: Field; text: string } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null), form = useRef<HTMLFormElement>(null), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    form.current?.querySelector<HTMLElement>('[data-nf-intake-scroll]')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);

  const login = username.trim().toLowerCase();
  function check(): { field?: Field; text: string } | null {
    if (step === 0) {
      const name = displayName.trim();
      return name.length < 2 || name.length > 60 ? { field: 'displayName', text: 'اكتب اسمك كما يعرفك الأهل.' } : null;
    }
    if (step === 1) {
      if (!usernamePattern.test(login)) return { field: 'username', text: 'اسم المستخدم من ٣ إلى ٢٤ حرفًا إنجليزيًا أو رقمًا أو _، ويبدأ بحرف.' };
      if (password.length < 12 || password.length > 72) return { field: 'password', text: 'كلمة المرور ١٢ حرفًا على الأقل. استخدم عبارة طويلة يصعب تخمينها.' };
      return password !== confirmation ? { field: 'confirmation', text: 'كلمتا المرور غير متطابقتين.' } : null;
    }
    if (step === 2) {
      if (!adult) return { field: 'adult', text: 'حساب الأهل متاح لمن عمره ١٨ عامًا أو أكثر.' };
      return consent ? null : { field: 'consent', text: 'الموافقة مطلوبة لإنشاء حساب الأهل.' };
    }
    return saved ? null : { field: 'saved', text: 'أكّد أنك حفظت اسم المستخدم والمفتاح.' };
  }
  const ready = !check();
  function move(next: number) { setIssue(null); setStatus(''); setDirection(next > step ? 'next' : 'back'); setStep(next); }
  function back() {
    if (busy || step === 3) return;
    if (step === 0) onBack(); else move(step - 1);
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const problem = check();
    if (problem) {
      setIssue(problem); haptic('warning');
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>(`[data-field="${problem.field}"]`)?.focus({ preventScroll: true }));
      return;
    }
    setIssue(null);
    if (step < 2) { move(step + 1); return; }
    setBusy(true);
    try {
      if (step === 2) {
        const code = await service.register({ username: login, password, displayName: displayName.trim() });
        if (!mounted.current) return;
        haptic('success'); setRecovery(code); setConfirmation(''); move(3);
      } else {
        await service.signIn(login, password);
        if (!mounted.current) return;
        setPassword(''); onDone();
      }
    } catch (cause) { if (mounted.current) { setIssue({ text: guardianError(cause) }); haptic('warning'); } }
    finally { if (mounted.current) setBusy(false); }
  }
  const record = () => `وُدَين · حساب الأهل\nاسم المستخدم: ${login}\nمفتاح الاسترداد: ${recovery}\nهذا المفتاح سري، وليس رمز ربط العضو. احفظه مع اسم المستخدم. يتغير بعد استخدامه، ولا تشاركه مع الأسرة أو الدعم.\n`;
  function copy() {
    void navigator.clipboard.writeText(record()).then(() => { haptic('success'); setStatus('نُسخ اسم المستخدم والمفتاح.'); })
      .catch(() => setIssue({ text: 'تعذّر النسخ. حدّد المفتاح وانسخه يدويًا.' }));
  }
  function download() {
    const url = URL.createObjectURL(new Blob([record()], { type: 'text/plain;charset=utf-8' })), link = document.createElement('a');
    link.href = url; link.download = 'wudayn-family-recovery.txt'; link.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const invalid = (field: Field) => issue?.field === field || undefined;
  const described = (field: Field) => issue?.field === field ? 'wd-slide-error' : undefined;
  const feedback = issue && <p id="wd-slide-error" className="wd-slide-error" role="alert">{issue.text}</p>;
  const feedbackFor = (field: Field) => issue?.field === field && feedback;
  const pushes = typeof document.startViewTransition === 'function';

  return <main className="nf-intake nf-intake--new wd-guardian-signup" dir="rtl" data-basic-slides data-chapter="identity" data-step-ready={ready}>
    <header className="nf-intake-header">
      {step === 3 ? <span className="wd-guardian-back-space" aria-hidden="true"/> :
        <button className="f-icon" type="button" data-nf-back onClick={back} disabled={busy} aria-label="رجوع"><ArrowRight size={19} aria-hidden="true"/></button>}
      <RegistrationProgress stages={stages} index={step} step={{ index: 0, total: 1 }}/>
      <div className="nf-intake-header-actions"><HelpButton topic="journey" label="مساعدة" logo/></div>
    </header>
    <div className="nf-intake-main">
      <form className="nf-intake-form" ref={form} onSubmit={event => void submit(event)} noValidate>
        <div className="nf-intake-content" data-nf-intake-scroll>
          <div className="nf-intake-stage">
            <div className="flow-form nf-intake-fields">
              <section className="wd-signup-slides wd-name-screen" aria-label="خطوات إنشاء حساب الأهل" data-chapter="identity" data-official data-guardian-step={stages[step].key}>
                <MotionReveal key={step} className="wd-slide-content" axis="x"
                  distance={pushes ? 0 : (direction === 'next' ? -1 : 1) * 56} fromOpacity={pushes ? 1 : 0.7} duration={pushes ? 1 : 310}>
                  <div className="wd-slide-heading">
                    {step < 3 && <LogoHero size={step === 0 ? 'large' : 'medium'}/>}
                    <p className="wd-guardian-eyebrow">حساب الأهل</p>
                    <h1 ref={heading} tabIndex={-1}>{titles[step]}</h1>
                    <span className="wd-step-count" role="progressbar" aria-label="خطوات حساب الأهل" aria-valuemin={1} aria-valuemax={stages.length}
                      aria-valuenow={step + 1} aria-valuetext={`الخطوة ${arabicNumber(step + 1)} من ${arabicNumber(stages.length)}`}>خطوة {arabicNumber(step + 1)} من {arabicNumber(stages.length)}</span>
                    <p className="wd-name-sub">{subtitles[step]}</p>
                  </div>
                  <div className="wd-slide-body">
                    {step === 0 && <>
                      <div className="nf-member-names" role="group" aria-label="اسمك">
                        <div className="nf-name-rows">
                          <label data-icon="person"><span>اسمك كما يعرفك الأهل</span>
                            <input data-field="displayName" autoComplete="name" dir="rtl" lang="ar" placeholder=" " minLength={2} maxLength={60} required
                              value={displayName} aria-invalid={invalid('displayName')} aria-describedby={described('displayName')}
                              onChange={event => { setDisplayName(event.target.value); setIssue(null); }}/>
                          </label>
                          {feedbackFor('displayName')}
                        </div>
                        <p>حساب الأهل لا يظهر في الاستكشاف.</p>
                      </div>
                      <button type="button" className="wd-guardian-existing" onClick={onLogin}>عندي حساب أهل<span> · تسجيل الدخول</span></button>
                    </>}
                    {step === 1 && <div className="nf-member-names" role="group" aria-label="بيانات الدخول">
                      <div className="nf-name-rows">
                        <label data-icon="at"><span>اسم المستخدم · بالإنجليزية</span>
                          <input data-field="username" dir="ltr" lang="en" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
                            placeholder=" " minLength={3} maxLength={24} required value={username} disabled={busy}
                            aria-invalid={invalid('username')} aria-describedby={described('username')}
                            onChange={event => { setUsername(event.target.value); setIssue(null); }}/>
                        </label>
                        {feedbackFor('username')}
                        <label data-icon="lock" data-reveal><span>كلمة المرور</span>
                          <input data-field="password" type={visible ? 'text' : 'password'} dir="ltr" autoComplete="new-password" placeholder=" "
                            minLength={12} maxLength={72} required value={password} disabled={busy}
                            aria-invalid={invalid('password')} aria-describedby={described('password')}
                            onChange={event => { setPassword(event.target.value); setIssue(null); }}/>
                          <button type="button" className="wd-guardian-reveal" aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-pressed={visible}
                            onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={19} aria-hidden="true"/> : <Eye size={19} aria-hidden="true"/>}</button>
                        </label>
                        {feedbackFor('password')}
                        <label data-icon="lock"><span>تأكيد كلمة المرور</span>
                          <input data-field="confirmation" type={visible ? 'text' : 'password'} dir="ltr" autoComplete="new-password" placeholder=" "
                            minLength={12} maxLength={72} required value={confirmation} disabled={busy}
                            aria-invalid={invalid('confirmation')} aria-describedby={described('confirmation')}
                            onChange={event => { setConfirmation(event.target.value); setIssue(null); }}/>
                        </label>
                        {feedbackFor('confirmation')}
                      </div>
                      <p>كلمة المرور ١٢ حرفًا على الأقل.</p>
                    </div>}
                    {step === 2 && <>
                      <div className="wd-guardian-checks" role="group" aria-label="الموافقات">
                        <label data-checked={adult || undefined}>
                          <input data-field="adult" type="checkbox" checked={adult} disabled={busy} aria-invalid={invalid('adult')} aria-describedby={described('adult')}
                            onChange={event => { haptic('selection'); setAdult(event.target.checked); setIssue(null); }}/>
                          <span><strong>أقر أن عمري ١٨ عامًا أو أكثر.</strong></span>
                          <i aria-hidden="true"><Check size={14}/></i>
                        </label>
                        <label data-checked={consent || undefined}>
                          <input data-field="consent" type="checkbox" checked={consent} disabled={busy} aria-invalid={invalid('consent')} aria-describedby={described('consent')}
                            onChange={event => { haptic('selection'); setConsent(event.target.checked); setIssue(null); }}/>
                          <span><strong>أوافق على شروط الاستخدام</strong><small>وحفظ اسمي وروابط الأهل ورسائل الغرف التي أنضم إليها. أفهم أن المحادثة الخاصة لا تُتاح لي، ويمكنني إلغاء الربط أو حذف حسابي؛ وإغلاق الغرفة يوقف وصول جميع المشاركين إليها.</small></span>
                          <i aria-hidden="true"><Check size={14}/></i>
                        </label>
                      </div>
                      {(issue?.field === 'adult' || issue?.field === 'consent') && feedback}
                      <button type="button" className="wd-guardian-existing" onClick={onPrivacy}>الخصوصية وشروط الاستخدام</button>
                    </>}
                    {step === 3 && <>
                      <div className="wd-guardian-key">
                        <p>اسم المستخدم<bdi dir="ltr">{login}</bdi></p>
                        <div className="wd-guardian-key-code"><span id="wd-guardian-key-label">مفتاح الاسترداد السري</span>
                          {/* Two rows of four groups, so the whole key is visible on every phone. */}
                          <code dir="ltr" data-wd-selectable="" aria-labelledby="wd-guardian-key-label">{(recovery.match(/.{1,16}/g) ?? [recovery]).map(row =>
                            <span key={row}>{row.match(/.{1,4}/g)?.join('-')}</span>)}</code>
                        </div>
                        <div className="wd-guardian-key-actions">
                          <button type="button" onClick={copy}><Copy size={16} aria-hidden="true"/>نسخ البيانات</button>
                          {!Capacitor.isNativePlatform() && <button type="button" onClick={download}><Download size={16} aria-hidden="true"/>تنزيل نسخة</button>}
                        </div>
                        {status && <p className="wd-guardian-status" role="status"><Check size={15} aria-hidden="true"/>{status}</p>}
                      </div>
                      <p className="wd-guardian-key-note">مفتاح سري لاسترداد حسابك إذا نسيت كلمة المرور، وليس رمز الربط الذي يرسله قريبك. لا تشاركه مع الأسرة أو الدعم. إذا فقدت كلمة المرور والمفتاح معًا، لا تتوفر استعادة الدخول.</p>
                      <div className="wd-guardian-checks" role="group" aria-label="تأكيد الحفظ">
                        <label data-checked={saved || undefined}>
                          <input data-field="saved" type="checkbox" checked={saved} disabled={busy} aria-invalid={invalid('saved')} aria-describedby={described('saved')}
                            onChange={event => { haptic('selection'); setSaved(event.target.checked); setIssue(null); }}/>
                          <span><strong>حفظت اسم المستخدم والمفتاح في مكان آمن خارج التطبيق.</strong></span>
                          <i aria-hidden="true"><Check size={14}/></i>
                        </label>
                      </div>
                      {feedbackFor('saved')}
                    </>}
                    {issue && !issue.field && feedback}
                  </div>
                </MotionReveal>
              </section>
            </div>
          </div>
        </div>
        <footer className="nf-intake-actions">
          <MotionPressButton type="submit" className="f-primary" disabled={busy}>
            <span>{busy ? (step === 3 ? 'جارٍ الدخول…' : 'جارٍ إنشاء الحساب…') : step === 2 ? 'إنشاء حساب الأهل' : step === 3 ? 'متابعة إلى جسر الأهل' : 'متابعة'}</span>
            {step === 2 ? <Check size={18} aria-hidden="true"/> : <ArrowLeft size={18} aria-hidden="true"/>}
          </MotionPressButton>
          <KeyboardDismiss/>
        </footer>
      </form>
    </div>
  </main>;
}
