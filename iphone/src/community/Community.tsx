import { Sheet } from './Sheet';
import { Sculpture } from '../ui/Sculpture';
import {DemoDeepReading} from './DemoDeepReading';
import {RelocationCities} from './RelocationCities';
import {LunaSearch} from './LunaSearch';
import type {LunaResults} from './lunaSearchClient';
import {MemberBadge, MembershipMark} from '../membership/MemberBadge';
import {MembershipEntry} from '../membership/MembershipEntry';
import {shuffleWithVisibility} from './visibilityOrder';
import {useMembershipAccess} from '../membership/access';
import memberAr from '../member-copy.ts';
import { languageOptions } from "../compatibility/marriage";
import { ScoreTile } from '../compatibility/ScoreTile';
import { VerifiedBadge } from '../verification/VerifiedBadge';
import { ScenePaths } from '../ScenePaths';
import { useCapturePrivacy } from '../privacy/CapturePrivacy';
import { MotionPressButton, MotionReveal } from '../motion/Reanimated';
import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
  type RefObject,
  type TouchEvent,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { lockChatViewport } from "./chatViewport";
import { SwipeReply } from "./SwipeReply";
import { MessageReactions, ReactionPicker } from './MessageReactions';
import { MessageFocus } from './MessageFocus';
import { ChatLibrary } from './ChatLibrary';
import { useChatReading } from './useChatReading';
import { useTyping } from './useTyping';
import { journeyNext } from './journeyNext';
import { JourneyLadderSheet, JourneyMilestone, isLadder, readinessDue, stepCounts } from './JourneyLadder';
import { useDiscoveryAvailability } from './useDiscoveryAvailability';
import './next-step.css';
import { readBrowseMemory, saveBrowseMemory } from './discoveryMemory';
import { decisionContext } from '../profile/decisionContext';
import { canRetryRead } from './readRecovery';
import { useReadRecovery } from './useReadRecovery';
import { ThreadConnection } from './ThreadConnection';
import { DeepCompatibility } from './DeepCompatibility';
import { AskInChat } from './chatBridge';
import { deepTimelineIndex } from './deepCompatibilityModel';
import './everyday.css';
import {
  ArrowLeft,
  ArrowDown,
  ArrowRight,
  Ban,
  BriefcaseBusiness,
  BookOpen,
  Check,
  Route,
  CheckCheck,
  CircleMinus,
  Clock3,
  ChevronLeft,
  ChevronRight,
  Compass,
  Copy,
  Flag,
  EyeOff,
  Heart,
  Inbox as InboxIcon,
  LockKeyhole,
  LogOut,
  MapPin,
  MessageCircle,
  MoreHorizontal,
  Pause,
  Phone,
  RotateCcw,
  Reply,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UsersRound,
  Volume2,
  VolumeX,
  X,
} from "../BrandIcons";
import { BarTitle, Brand } from "../Brand";
import { MemberTabs } from "../Home";
import { interests } from "../compatibility/model";
import "./recommendationSpotlight.css";
import "./chatRoom.css";
import "./chat-bubbles.css";
import { spotlightReason } from "./spotlightReason";
import { readAlertProgress } from '../notifications/alertProgress';
import { useMemberIdentity } from '../ui/memberIdentity';
import { LogoCompatibilityMark } from "../compatibility/LogoCompatibilityMark";
import { marriageTimelineLabels } from "../compatibility/marriage";
import { cityOptions, nationalityChoices, canonicalCity, canonicalNationality, educationOptions, professionOptions, numericOptions } from '../profile/profileOptions';
import { SheetChoiceSelect } from '../ui/SheetChoiceSelect';
import { FitDetails, partialPreferenceCoverage, preferencePercentage } from "../compatibility/FitDetails";
import { AvatarPortrait } from "../avatars/AvatarPortrait";
import { PersonAvatar } from "../avatars/PersonAvatar";
import { MatchesOverview } from './MatchesOverview';
import { dressStyles, type PublicAvatar } from "../compatibility/appearance";
import type { JourneyLadder, StepProgress } from "./data";
import { declineReasons, type DeclineReason } from "./data";
import { journeyStages, type CompatibilityUpdate } from '../notifications/ActivityAlerts';
import { NativePushAction } from '../notifications/NativePushAction';
import type { PushOpen } from '../notifications/push';
import { NotificationFeed, markViewedRequest } from '../notifications/NotificationFeed';
import { pushThreadMute } from '../notifications/push';
import './chat-polish.css';
import './message-actions.css';
import './directory.css';
import { publicStarterExcerpt, type PublicStarterKey } from '../profile/profilePrompts';
import { MemberProfile as Profile } from '../profile/MemberProfile';
import { PortraitPhoto } from '../photos/PortraitPhoto';
import { DiscoveryPhoto } from '../privacy/DiscoveryPhoto';
import { nativePrivatePhoto } from './privatePhoto';
import { HelpButton, HelpCenter } from '../help/HelpCenter';
import { SupportContact } from '../help/SupportContact';
import { SuccessNotice } from './SuccessNotice';
import { CommunitySkeleton } from './CommunitySkeleton';
import { feedback } from '../feedback/haptics';
import { ChatInsights } from './ChatInsights';
import { FamilyBridgePanel } from '../family/FamilyBridge';
import { FamilyAccountNote, FamilyManagedIdentity } from '../family/FamilyManagedIdentity';
import { FamilyAccount } from '../family/managed';
import type {
  CommunitySource,
  Connection,
  Message,
  ReactionEmoji,
  PublicPerson,
} from "./data";
import { denied, discardClosedDrafts, type Outgoing } from "./chatOutbox";
import { useThread } from "./useThread";
import { ChatMediaComposer, MessageMedia, voiceTimeLabel } from "./ChatMedia";
import { CallPermissionButton } from "./CallPermission";
import { ChatScreenshotNotice } from "../privacy/ChatScreenshotNotice";
import { ConversationAgreement } from "./ConversationAgreement";
import { PactDecisionSheet, RematchChoice } from './FamilyContact';
import { ConversationPilotFeedback } from "./ConversationPilotFeedback";
import { useReadPosition } from "./useReadPosition";
import { useVoiceCalls } from "../voice/VoiceCalls";
import { chatHandoff } from "./chatMotion";
import { useWeeklyCardTransition } from "./useWeeklyCardTransition";
import "./community.css";
import "./weeklyCards.css";
import "./discovery.css";
import "./journey.css";
import './chat-continuity.css';
import './directory-cards.css';

function AddPersonMark({ compact = false }: { compact?: boolean }) {
  return <img className={compact?'dr-row-add-logo':'nf-add-person-mark'} src="/brand/wudayn-add-plus-v2.png" width={compact?14:24} height={compact?14:24} alt="" aria-hidden="true"/>;
}

type Tab = "discover" | "curated" | "inbox" | "chats";
type CommunityProps = {
  pushOwner?: string | null;
  viewerGender?: "man" | "woman";
  onMutual?: (connection: Connection) => void;
  compatibilityUpdates?: CompatibilityUpdate[];
  onCompatibilityRead?: (id:string,key:string)=>void;
  curatedUpdate?: {id:string;name:string;at:string};
  onCuratedUpdate?:()=>void;
  openConversation?: string;
  openMessage?: string;
  openRoom?:string;openAgreement?:boolean;openAnalysis?:boolean;openJourney?:boolean;openInterest?:string;
  foregroundActivity?: 'request' | 'visit';
  openRequest?: string;
  openUpdate?: (update:PushOpen)=>void|Promise<void>;
  onConversationOpened: () => void;
  profileSaved?: boolean;
  onBeena?: () => void;
  beenaAnswered?: number;
  tab: Tab;
  source: CommunitySource;
  onTab: (tab: Tab) => void;
  onHome: () => void;
  onAccount: () => void;
  onChats?: () => void;
  onCompletion?: () => void;
  chatUnread?: number;
  paused: boolean;
  profileReviewPending?: boolean;
  onResume: () => void;
};
type Filters = import('./data').Filters;
type SafetyAction = "block" | "report";
const ar = new Intl.NumberFormat("ar-SA");
const time = new Intl.DateTimeFormat("ar-SA", {
  hour: "2-digit",
  minute: "2-digit",
});
const callTime = new Intl.DateTimeFormat('ar-SA-u-nu-arab', { hour: 'numeric', minute: '2-digit' });
const dateLabel = new Intl.DateTimeFormat("ar-SA-u-ca-gregory", {
  day: "numeric",
  month: "long",
  year: "numeric",
});
const discoveryFilterLabels = [['language','اللغة'],['city','المدينة'],['nationality','الجنسية'],['tribalBackground','الخلفية القبلية'],['maritalStatus','الحالة الاجتماعية'],['smoking','التدخين'],['dressStyle','غطاء الرأس'],['work','عمل الزوجة'],['minFit','حد التوافق'],['eligibleOnly','المؤهلون للتعارف فقط'],['availableOnly','متاح للتعارف'],['onlineOnly','نشط الآن'],['excludeCities','إخفاء مدن'],['excludeNationalities','إخفاء جنسيات'],['excludeTribalBackgrounds','إخفاء خلفيات'],['excludeSmoking','إخفاء حسب التدخين'],['excludeMaritalStatuses','إخفاء حالات اجتماعية']] as const;

/* When filters leave nothing, say which single condition is hiding people and offer to drop it. Counts come from
   the same discovery call the list uses, one page each, so a full page reads as «أكثر من». */
function WidenSuggestions({ source, filters, order, apply }: { source: CommunitySource; filters: Filters; order: string; apply(key: keyof Filters): void }) {
  const [options, setOptions] = useState<{ key: keyof Filters; label: string; found: number }[]>([]);
  const signature = JSON.stringify(filters) + order;
  useEffect(() => {
    let live = true; setOptions([]);
    const active = discoveryFilterLabels.filter(([key]) => { if (key === 'eligibleOnly' && order !== 'all') return false; const value = filters[key]; return Array.isArray(value) ? value.length > 0 : Boolean(value); }).slice(0, 5);
    void (async () => {
      const found: { key: keyof Filters; label: string; found: number }[] = [];
      for (const [key, label] of active) {
        try { const rows = await source.discover({ ...filters, [key]: undefined, mode: order, offset: 0 } as Filters); if (rows.length) found.push({ key, label, found: rows.length }); }
        catch { /* a failed lookup just offers nothing for that condition */ }
        if (!live) return;
      }
      if (live) setOptions(found.sort((a, b) => b.found - a.found).slice(0, 3));
    })();
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, source]);
  if (!options.length) return null;
  return <div className="cm-widen" role="group" aria-label="اقتراحات لتوسيع البحث">
    <p>شرط واحد يخفي ملفات عنك:</p>
    {options.map(({ key, label, found }) => <button key={key} type="button" className="btn-secondary" onClick={() => apply(key)}>
      بدون «{label}» {found >= 24 ? `يظهر أكثر من ${ar.format(24)} ملفًا` : found === 1 ? 'يظهر ملف واحد' : found === 2 ? 'يظهر ملفان' : `${found <= 10 ? `تظهر ${ar.format(found)} ملفات` : `يظهر ${ar.format(found)} ملفًا`}`}
    </button>)}
  </div>;
}

/* An optional, fixed reason with a decline. The sender sees a short neutral form of it; no free text. */
function DeclineReasonChoice({ value, change, disabled }: { value?: DeclineReason; change(next?: DeclineReason): void; disabled?: boolean }) {
  return <fieldset className="cm-decline-reason" disabled={disabled}>
    <legend>سبب اختياري يصل للطرف الآخر بلطف</legend>
    {(Object.keys(declineReasons) as DeclineReason[]).map(key => <button key={key} type="button" aria-pressed={value === key} onClick={() => change(value === key ? undefined : key)}>{declineReasons[key][0]}</button>)}
  </fieldset>;
}

const emptyFilters: Filters = {};
const filterHeightOptions = numericOptions(120, 230, 'سم');
const filterWeightOptions = numericOptions(35, 250, 'كجم');
const smokingChoices = [
  {value:'never',label:'لا يدخّن'}, {value:'cigarettes',label:'سجائر'}, {value:'vape',label:'فيب'},
  {value:'shisha',label:'شيشة'}, {value:'sometimes',label:'أحيانًا · غير محدد'}, {value:'yes',label:'يدخّن · غير محدد'},
];
const maritalChoices = [
  {value:'never_married',label:'لم يسبق الزواج'}, {value:'divorced',label:'مطلق / مطلقة'},
  {value:'widowed',label:'أرمل / أرملة'}, {value:'married',label:'متزوج'},
];
const tribalChoices = [{value:'tribal',label:'قبلي'}, {value:'non_tribal',label:'غير قبلي'}];
const exclusionGroups = [
  {key:'excludeTribalBackgrounds',label:'إخفاء حسب الخلفية القبلية',options:tribalChoices},
  {key:'excludeSmoking',label:'إخفاء حسب التدخين',options:smokingChoices},
  {key:'excludeMaritalStatuses',label:'إخفاء حسب الحالة الاجتماعية',options:maritalChoices},
] as const;
const reportCategories = ['تهديد فوري للسلامة', 'يُشتبه أن العضو دون ١٨ عامًا', 'إساءة أو ضغط غير مرغوب', 'انتحال أو معلومات مضللة', 'طلب أموال أو احتيال', 'انتهاك الخصوصية', 'محتوى غير مناسب', 'سبب آخر'];
const practicalQuestions = [
  ['السكن والمدينة', 'أين تتصور أن نستقر، وهل سيكون السكن مستقلًا؟ وما حدود المرونة في الانتقال؟'],
  ['تكاليف الزواج والمال', 'كيف نناقش المهر وتكاليف الزواج والميزانية بما يناسب ظروفنا، دون ضغط على أي منا؟'],
  ['العمل ومسؤوليات البيت', 'كيف تتصور عمل كل منا وتقاسم مسؤوليات البيت، خصوصًا عند ضغط العمل؟'],
  ['الأهل والخصوصية', 'كيف نوازن بين صلة الأهل وخصوصية بيتنا، ومن نرغب بإشراكه في الخطوة القادمة؟'],
  ['الأطفال والمسؤوليات السابقة', 'ما تصورك للأطفال وتوقيتهم؟ وإن كانت لأحدنا مسؤوليات أسرية سابقة، كيف نحترمها معًا؟'],
  ['الوتيرة والحدود', 'ما وتيرة التواصل التي تريحك؟ وما الذي تحتاج أن تعرفه قبل الخطوة العائلية أو الالتزام الحصري؟'],
];

function ReportReceipt({ demo, close }: { demo: boolean; close: () => void }) {
  return <div className="cm-report-receipt"><SuccessNotice title={demo ? 'أُغلق التواصل مع هذا الملف' : 'أُرسل بلاغك للمراجعة'} detail={demo ? 'أُخفي الملف من تجربتك.' : 'اكتمل إرسال البلاغ. يمكنك مراسلة الفريق إذا احتجت متابعة.'} close={close}/>{!demo && <SupportContact subject="متابعة بلاغ في وُدَين" context="للمتابعة، اذكر اسم العرض والتاريخ التقريبي للبلاغ. تجنّب إرسال صور الهوية أو تفاصيل خاصة لا تحتاجها المتابعة."/>}</div>;
}

function RequestWaiting({ connection }: { connection: Connection }) {
  const sentDate = connection.createdAt && messageDay(connection.createdAt);
  const expiryDate = connection.expiresAt && messageDay(connection.expiresAt);
  return <div className="cm-request-waiting"><strong>{connection.direction === 'outgoing' ? 'الخطوة التالية لدى الطرف الآخر' : 'هذه دعوة للتعارف، والقرار لك'}</strong>{sentDate && <p>أُرسل الطلب في <time dateTime={connection.createdAt}>{sentDate}</time>.</p>}{expiryDate && <p>تنتهي مهلة الرد في <time dateTime={connection.expiresAt}>{expiryDate}، {time.format(new Date(connection.expiresAt!))}</time>. بعدها ينتقل الطلب إلى السجل المغلق.</p>}<p>{connection.direction === 'outgoing' ? 'سنخبرك عند وصول الرد. يمكنك سحب الطلب قبل قبوله.' : 'يمكنك قراءة الملف ثم القبول أو الاعتذار. بعد قبول الطلب، تبدأ المراسلة عند الموافقة على شروط التعارف ومدته.'}</p></div>;
}

function messageDay(createdAt: string) {
  const date = new Date(createdAt);
  return Number.isNaN(date.getTime()) ? "" : dateLabel.format(date);
}

function messageFor(error: unknown) {
  return error instanceof Error && /[\u0600-\u06ff]/.test(error.message)
    ? error.message
    : "تعذّر تحميل البيانات. حاول مجددًا.";
}
function safeInterest(interest: string) {
  return interests.find((item) => item.id === interest)?.label ?? interest;
}

function Panel({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="cm-panel">
      <span className="cm-panel-icon">{icon}</span>
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}
function Back({ back, text }: { back: () => void; text: string }) {
  return (
    <header className="cm-detail-head">
      <button onClick={back} className="mi-back">
        <ArrowRight size={19} />
        {text}
      </button>
      <span>
        <LockKeyhole size={14} /> ملف خاص
      </span>
    </header>
  );
}
function Avatar({ name, large = false, avatar }: { name: string; large?: boolean; avatar?: PublicAvatar | null }) {
  const letter = Array.from(name.trim())[0];
  const variant = (letter?.codePointAt(0) ?? 0) % 3;
  return (
    <span
      aria-hidden="true"
      className={"cm-avatar" + (large ? " large" : "") + (avatar ? " cm-avatar-illustrated" : "")}
      data-tone={variant}
    >
      {avatar ? <AvatarPortrait avatar={avatar} decorative /> : <b>{letter}</b>}
    </span>
  );
}
function Banner({ text, alert = false }: { text: string; alert?: boolean }) {
  return (
    <p
      className={"cm-banner" + (alert ? " error" : "")}
      role={alert ? "alert" : "status"}
    >
      {text}
    </p>
  );
}
function FilterGroup({title, count, children}: {title:string; count:number; children:ReactNode}) {
  const initiallyOpen = useRef(count > 0);
  return <details className="dr-filter-section dr-filter-group" open={initiallyOpen.current}>
    <summary><span>{title}</span>{count > 0 && <small className="dr-filter-count" aria-label={`عدد الفلاتر المحددة ${ar.format(count)}`}>{ar.format(count)}</small>}<ChevronLeft size={17} aria-hidden="true"/></summary>
    <div className="dr-refined-fields">{children}</div>
  </details>;
}

function FilterSheet({
  source,onSaved,filters,allProfiles,
  apply,
  close,
}: {
  filters: Filters;
  allProfiles: boolean;
  source: CommunitySource; onSaved:()=>void;
  apply: (next: Filters) => void;
  close: () => void;
}) {
  const {premium,upgrade,connectionLimit}=useMembershipAccess();
  const [min, setMin] = useState(filters.minAge?.toString() ?? "");
  const [max, setMax] = useState(filters.maxAge?.toString() ?? "");
  const [interest, setInterest] = useState(filters.interest ?? "");
  const [extra, setExtra] = useState<Filters>(()=>({...filters,city:canonicalCity(filters.city??''),nationality:canonicalNationality(filters.nationality??'')}));
  const [excludedCities,setExcludedCities]=useState(()=>[...new Set((filters.excludeCities??[]).map(canonicalCity))]);
  const [excludedNationalities,setExcludedNationalities]=useState(()=>[...new Set((filters.excludeNationalities??[]).map(canonicalNationality))]);
  function toggleExcluded(key:'excludeTribalBackgrounds'|'excludeSmoking'|'excludeMaritalStatuses',value:string){
    setExtra(current=>({...current,[key]:(current[key]??[]).includes(value)?(current[key]??[]).filter(item=>item!==value):[...(current[key]??[]),value]}));
  }
  const [error, setError] = useState("");
  function clearFilters() {
    setMin("");
    setMax("");
    setInterest("");
    setExtra(emptyFilters);
    setExcludedCities([]);
    setExcludedNationalities([]);
    setError("");
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (min && max && Number(min) > Number(max)) {
      setError("يجب أن يكون الحد الأعلى مساويًا للحد الأدنى أو أكبر منه.");
      return;
    }
    if ([[extra.minHeight,extra.maxHeight],[extra.minWeight,extra.maxWeight]].some(([lower,upper])=>lower!==undefined&&upper!==undefined&&lower>upper)) {
      setError('راجع نطاق الطول والوزن: الحد الأعلى يجب أن يساوي الحد الأدنى أو يزيد عليه.');
      return;
    }
    apply({
      ...extra, minFit:premium?extra.minFit:undefined, offset: undefined, afterId: undefined,
      excludeCities:excludedCities,excludeNationalities:excludedNationalities,
      minAge: min ? Number(min) : undefined,
      maxAge: max ? Number(max) : undefined,
      interest: interest || undefined,
    });
  }
  return (
    <Sheet swipeToDismiss title="تصفية الملفات" onClose={close} className="dr-filter-sheet">
      <form className="cm-filter dr-filter-form" onSubmit={submit}>
        <div className="dr-filter-body">
          <h3 className="dr-filter-heading"><SlidersHorizontal size={15} aria-hidden="true"/>نطاق البحث</h3>
          <SheetChoiceSelect label="ترتيب النتائج" value={extra.sort ?? ''} placeholder="الترتيب الافتراضي" allowClear searchable={false}
            options={[{value:'compatibility',label:'حسب التوافق'},{value:'youngest',label:'الأصغر سنًا'},{value:'oldest',label:'الأكبر سنًا'}]}
            onChange={value => setExtra(current => ({...current,sort:(value || undefined) as Filters['sort']}))}/>
          <SheetChoiceSelect label="المدينة" value={extra.city ?? ""} options={cityOptions} placeholder="كل المدن" allowClear onChange={city => setExtra(current => ({ ...current, city: city || undefined }))} />
          <fieldset className="dr-filter-age" aria-label="العمر">
            <div className="dr-filter-age-row">
              <span>العمر</span>
              <div className="cm-age-fields">
                <label>
                  من
                  <input type="number" inputMode="numeric" min={18} max={110} placeholder="١٨" value={min} onChange={event => setMin(event.target.value)} />
                </label>
                <label>
                  إلى
                  <input type="number" inputMode="numeric" min={18} max={110} placeholder="١١٠" value={max} onChange={event => setMax(event.target.value)} />
                </label>
              </div>
            </div>
          </fieldset>
          <SheetChoiceSelect label="اهتمام مشترك" value={interest} options={interests.map(item => ({ value: item.id, label: item.label }))} placeholder="كل الاهتمامات" allowClear onChange={setInterest} />
          <h3 className="dr-filter-heading"><Search size={15} aria-hidden="true"/>ظهور الملفات</h3>
          {allProfiles && <label className="dr-filter-availability">
            <span>المؤهلون للتعارف فقط</span>
            <input type="checkbox" role="switch" checked={!!extra.eligibleOnly} onChange={event => setExtra(current => ({ ...current, eligibleOnly: event.target.checked }))} />
            <span className="dr-filter-switch" aria-hidden="true" />
          </label>}
          <label className="dr-filter-availability">
            <span>متاح للتعارف</span>
            <input type="checkbox" role="switch" checked={!!extra.availableOnly} onChange={event => setExtra(current => ({ ...current, availableOnly: event.target.checked }))} />
            <span className="dr-filter-switch" aria-hidden="true" />
          </label>
          <h3 className="dr-filter-heading"><SlidersHorizontal size={15} aria-hidden="true"/>تفضيلات أدق</h3>
          <SheetChoiceSelect label="يتحدث اللغة" value={extra.language ?? ''} options={languageOptions.map(value=>({value,label:value}))}
            placeholder="جميع اللغات" allowClear onChange={language=>setExtra({...extra,language:language || undefined})}/>
          <FilterGroup title="الدراسة والعمل والعائلة" count={[extra.education,extra.profession,extra.children,extra.maritalStatus,extra.work].filter(Boolean).length}>
            <SheetChoiceSelect label="المؤهل التعليمي" value={extra.education ?? ''} options={educationOptions} placeholder="كل المؤهلات"
              allowClear onChange={education=>setExtra({...extra,education:education || undefined})}/>
            <SheetChoiceSelect label="مجال العمل أو الوضع المهني" value={extra.profession ?? ''} options={professionOptions} placeholder="كل المجالات"
              allowClear onChange={profession=>setExtra({...extra,profession:profession || undefined})}/>
            <SheetChoiceSelect label="الحالة الاجتماعية" value={extra.maritalStatus ?? ''} options={maritalChoices} placeholder="الكل"
              searchable={false} allowClear onChange={maritalStatus=>setExtra({...extra,maritalStatus:maritalStatus || undefined})}/>
            <SheetChoiceSelect label="الأبناء" value={extra.children ?? ''} placeholder="بدون تحديد" searchable={false} allowClear
              options={[{value:'none',label:'ليس لديه / لديها أبناء'},{value:'has',label:'لديه / لديها أبناء'}]}
              onChange={value=>setExtra({...extra,children:(value || undefined) as Filters['children']})}/>
            <SheetChoiceSelect label="الموقف من عمل الزوجة" value={extra.work ?? ''} placeholder="بدون تحديد" searchable={false} allowClear
              options={[{value:'A',label:'تفضيل العمل'},{value:'B',label:'تفضيل عدم العمل'},{value:'C',label:'المرونة حسب الاتفاق'}]}
              onChange={work=>setExtra({...extra,work:work || undefined})}/>
          </FilterGroup>
          <FilterGroup title="الطول والوزن" count={[extra.minHeight,extra.maxHeight,extra.minWeight,extra.maxWeight].filter(value=>value!==undefined).length}>
            {([{label:'الطول',minKey:'minHeight',maxKey:'maxHeight',options:filterHeightOptions},{label:'الوزن',minKey:'minWeight',maxKey:'maxWeight',options:filterWeightOptions}] as const).map(({label,minKey,maxKey,options})=>
              <div className="dr-refined-range" key={label}>
                <SheetChoiceSelect label={label+' من'} value={extra[minKey]?.toString() ?? ''} placeholder="دون حد أدنى" allowClear
                  options={options.filter(option=>extra[maxKey]===undefined || Number(option.value)<=extra[maxKey]!)}
                  onChange={value=>setExtra({...extra,[minKey]:value ? Number(value) : undefined})}/>
                <SheetChoiceSelect label={label+' إلى'} value={extra[maxKey]?.toString() ?? ''} placeholder="دون حد أعلى" allowClear
                  options={options.filter(option=>extra[minKey]===undefined || Number(option.value)>=extra[minKey]!)}
                  onChange={value=>setExtra({...extra,[maxKey]:value ? Number(value) : undefined})}/>
              </div>)}
          </FilterGroup>
          <FilterGroup title="الجنسية والخلفية القبلية" count={[extra.nationality,extra.tribalBackground].filter(Boolean).length}>
            <SheetChoiceSelect label="الجنسية المطلوبة" value={extra.nationality ?? ''} options={nationalityChoices} placeholder="كل الجنسيات"
              allowClear onChange={nationality=>setExtra({...extra,nationality:nationality || undefined})}/>
            <SheetChoiceSelect label="الخلفية القبلية" value={extra.tribalBackground ?? ''} placeholder="الجميع" searchable={false} allowClear
              options={[...tribalChoices,{value:'prefer_not_to_say',label:'لم يذكر الخلفية'}]}
              onChange={tribalBackground=>setExtra({...extra,tribalBackground:tribalBackground || undefined})}/>
          </FilterGroup>
          <SheetChoiceSelect label="التدخين" value={extra.smoking ?? ''} options={smokingChoices} placeholder="الكل" searchable={false}
            allowClear onChange={smoking=>setExtra({...extra,smoking:smoking || undefined})}/>
          <SheetChoiceSelect label="غطاء الرأس" value={extra.dressStyle ?? ''} options={dressStyles} placeholder="بدون تحديد" searchable={false}
            allowClear onChange={dressStyle=>setExtra({...extra,dressStyle:dressStyle || undefined})}/>
          {premium ? <SheetChoiceSelect label="توافق التفضيلات" value={extra.minFit ? String(extra.minFit) : ''} placeholder="كل مستويات التوافق"
            options={[{value:'60',label:'٦٠ نقطة فأعلى'},{value:'75',label:'٧٥ نقطة فأعلى'},{value:'90',label:'٩٠ نقطة فأعلى'}]}
            searchable={false} allowClear onChange={value=>setExtra({...extra,minFit:Number(value)})}/>
            : <button type="button" className="dr-fit-upgrade" onClick={()=>upgrade('premium')}><span>التصفية بدرجة التوافق</span><small><LockKeyhole size={14}/>العضوية المميزة</small><ChevronLeft size={17} aria-hidden="true"/></button>}
          <label className="dr-filter-availability">
            <span>نشط الآن فقط</span><input type="checkbox" role="switch" checked={!!extra.onlineOnly} onChange={e=>setExtra({...extra,onlineOnly:e.target.checked})}/>
            <span className="dr-filter-switch" aria-hidden="true"/>
          </label>
          <FilterGroup title="ما لا أرغب برؤيته" count={excludedCities.length+excludedNationalities.length+exclusionGroups.reduce((count,group)=>count+(extra[group.key]?.length ?? 0),0)}>
            <div className="dr-exclusion-picker">
              <SheetChoiceSelect label="إخفاء مدن" value="" options={cityOptions.filter(option=>!excludedCities.includes(option.value))} placeholder="أضف مدينة" disabled={excludedCities.length>=20}
                onChange={city=>{if(city)setExcludedCities(current=>current.includes(city)?current:[...current,city].slice(0,20));}}/>
              <div className="dr-selected-filters" aria-label="المدن المستبعدة">{excludedCities.map(city=><button type="button" key={city} onClick={()=>setExcludedCities(current=>current.filter(value=>value!==city))} aria-label={`إزالة استبعاد ${city}`}>{city}<X size={13} aria-hidden="true"/></button>)}</div>
              {excludedCities.length>=20&&<small>يمكنك استبعاد ٢٠ مدينة. أزل اختيارًا لإضافة مدينة أخرى.</small>}
            </div>
            <div className="dr-exclusion-picker">
              <SheetChoiceSelect label="إخفاء جنسيات" value="" options={nationalityChoices.filter(option=>!excludedNationalities.includes(option.value))} placeholder="أضف جنسية" disabled={excludedNationalities.length>=20}
                onChange={nationality=>{if(nationality)setExcludedNationalities(current=>current.includes(nationality)?current:[...current,nationality].slice(0,20));}}/>
              <div className="dr-selected-filters" aria-label="الجنسيات المستبعدة">{excludedNationalities.map(nationality=><button type="button" key={nationality} onClick={()=>setExcludedNationalities(current=>current.filter(value=>value!==nationality))} aria-label={`إزالة استبعاد ${nationality}`}>{nationalityChoices.find(option=>option.value===nationality)?.label ?? nationality}<X size={13} aria-hidden="true"/></button>)}</div>
              {excludedNationalities.length>=20&&<small>يمكنك استبعاد ٢٠ جنسية. أزل اختيارًا لإضافة جنسية أخرى.</small>}
            </div>
            {exclusionGroups.map(group=><fieldset key={group.key} className="dr-refined-exclusions"><legend>{group.label}</legend>
              <div className="dr-exclusion-options">{group.options.map(option=><label key={option.value}>
                <input type="checkbox" checked={!!extra[group.key]?.includes(option.value)} onChange={()=>toggleExcluded(group.key,option.value)}/>
                <span>{option.label}</span><Check size={13} aria-hidden="true"/>
              </label>)}</div>
            </fieldset>)}
          </FilterGroup>
        <RelocationCities source={source} onSaved={onSaved}/>
        </div>
        <div className="dr-filter-footer">
          {error && <Banner alert text={error} />}
          <div className="dr-filter-actions">
            <button className="btn-primary" type="submit">عرض النتائج</button>
            <button className="btn-text" type="button" onClick={clearFilters}>مسح الكل</button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}

function WeeklyContours() {
  return <svg className="cm-weekly-contours" viewBox="0 0 160 75" preserveAspectRatio="none" aria-hidden="true" focusable="false">
    <path d="M-4 27 Q30 11 66 38 T166 19 M-4 38 Q32 20 66 45 T166 29" />
    <path opacity=".52" d="M-5 62 Q35 37 76 53 T165 43" />
  </svg>;
}

function DiscoveryPortrait({ person, source, priority = false, heading = false, fit }: { person: PublicPerson; source: CommunitySource; priority?: boolean; heading?: boolean; fit?: ReactNode }) {
  const [failedPhotoSrc, setFailedPhotoSrc] = useState<string | null>(null);
  const avatar = person.publicAvatar;
  const candidatePhoto = !avatar && person.demoPhoto?.startsWith("/demo/portraits/") ? person.demoPhoto : undefined;
  const photo = candidatePhoto && candidatePhoto !== failedPhotoSrc ? candidatePhoto : undefined;
  const protectedDiscovery = nativePrivatePhoto();
  const timeline = person.marriageBasics?.marriageTimeline;
  return <>
    <div className="df-portrait-media" data-protected={protectedDiscovery || undefined}>
    {person.portrait ? <PortraitPhoto portrait={person.portrait} source={source} className="df-portrait-image" captionClassName={person.isDemo||protectedDiscovery?undefined:'df-photo-label df-live-caption'} alt={`الصورة الشخصية لـ ${person.alias}`} discovery={protectedDiscovery ? {name:person.alias} : undefined} /> : avatar ? <AvatarPortrait avatar={avatar} className="df-selected-avatar" discovery={protectedDiscovery ? {name:person.alias} : undefined} /> : photo && protectedDiscovery ? <DiscoveryPhoto src={photo} name={person.alias}/> : photo ? <img className="df-portrait-image" src={photo} width="1122" height="1402"
      loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"} decoding="async"
      alt="" onError={() => setFailedPhotoSrc(photo)} /> :
      <div className="df-portrait-placeholder" aria-hidden="true"><WeeklyContours /><Avatar name={person.alias} large /></div>}
    </div>
    {fit && <div className="df-portrait-fit">{fit}</div>}
    <div className="df-portrait-identity">
      <div className="df-member-heading">
        <div className="df-identity-line">{heading ? <h1>{person.alias}</h1> : <h2>{person.alias}</h2>}
          {Number.isInteger(person.age)&&person.age>=18&&person.age<=110&&<span className="df-member-age">{ar.format(person.age)} عامًا</span>}
          <FamilyManagedIdentity manager={person.familyManager} variant="hero"/>
          {person.exclusive && <ExclusiveBadge/>}</div>
        <MemberBadge tier={person.membershipTier} active={person.premium} labeled/>
      </div>
      <div className="df-identity-meta">{person.city && <span><MapPin size={13} />{person.city}</span>}
        {person.occupation && <span><BriefcaseBusiness size={13} />{person.occupation}</span>}
        {timeline && marriageTimelineLabels[timeline] && <span><Clock3 size={13} />الزواج {marriageTimelineLabels[timeline]}</span>}</div>
      {person.interests.length>0&&<p className="df-identity-interests"><span>اهتمامات</span><span dir="auto">{person.interests.slice(0, 2).map(safeInterest).join(" · ")}</span></p>}
      {(!person.portrait||person.isDemo)&&!(person.isDemo&&(source.simulation||source.demoInteractions||source.familyTestMode))&&<small className="df-portrait-source">{person.isDemo ? photo ? 'شخصية توضيحية · صورة مولّدة' : 'حساب توضيحي' : avatar ? "صورة رمزية" : photo ? "شخصية توضيحية · صورة مولّدة" : <><LockKeyhole size={11} /> الصور تُشارك بخصوصية</>}</small>}
    </div>
  </>;
}

/** Luna's one line for a recommendation: only agreements both members recorded, never a score.
 * It is also the way into the reading (or into membership when that reading is locked). */
function LunaReason({ fit, locked, concern, name, open }: { fit?: PublicPerson["fit"]; locked: boolean; concern?: string; name: string; open: () => void }) {
  const reason = locked ? null : spotlightReason(fit);
  return <button type="button" className="df-luna-reason" onClick={open}
    aria-label={locked ? `لونا اختارت ${name} من حوارك. عرض العضوية لقراءة نقاط الاتفاق` : `لونا: ${reason!.line} ${reason!.shared.map(item => item.label).join('، ')}.${concern ? ' ' + concern : ''} عرض تفاصيل التوافق مع ${name}`}>
    <img src="/brand/wudayn-emblem-v2.png" width="22" height="24" alt="" decoding="async"/>
    <span className="df-luna-reason-copy">
      <span className="df-luna-reason-line"><b>لونا:</b> {locked ? 'اخترت هذا الترشيح من حوارك. نقاط اتفاقكما تظهر مع العضوية المميزة.' : reason!.line}</span>
      {reason && reason.shared.length > 0 && <span className="df-luna-reason-shared">{reason.shared.map(item => <span key={item.id}><Check size={12} strokeWidth={2.6} aria-hidden="true"/>{item.label}</span>)}</span>}
      {concern && <span className="df-luna-reason-note">{concern}</span>}
    </span>
  </button>;
}

const SWIPE_HINT_KEY = 'wudayn:spotlight-swipe-hint';

/** «٣ ترشيحات هذا الأسبوع», in the number's own Arabic form. */
function weekCount(count: number) {
  const n = ar.format(count);
  return count === 1 ? 'ترشيح واحد هذا الأسبوع' : count === 2 ? 'ترشيحان هذا الأسبوع' : count <= 10 ? `${n} ترشيحات هذا الأسبوع` : `${n} ترشيحًا هذا الأسبوع`;
}

/** Which recommendation is in view; observed, never polled on scroll. */
function SpotlightDots({ feed, count }: { feed: RefObject<HTMLDivElement | null>; count: number }) {
  const [active, setActive] = useState(0);
  useEffect(() => {
    const root = feed.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    const cards = [...root.querySelectorAll<HTMLElement>(':scope > .df-recommendation')];
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        const card = entry.target as HTMLElement;
        // A card at the edge shows only its photograph; its words arrive with it.
        card.toggleAttribute('data-away', !entry.isIntersecting);
        if (entry.isIntersecting) setActive(cards.indexOf(card));
      }
    }, { root, threshold: .6 });
    cards.forEach(card => observer.observe(card));
    return () => observer.disconnect();
  }, [feed, count]);
  return <div className="df-spotlight-dots" aria-hidden="true">{Array.from({ length: count }, (_, index) => <i key={index} data-active={index === active || undefined}/>)}</div>;
}

function PersonCard({
  person,
  hint,
  source,
  open,
  explain,
  priority = false,
  compact = false,
  index = 0,
}: {
  hint?: boolean;
  compact?: boolean; index?: number;
  person: PublicPerson;
  source: CommunitySource;
  open: (button: HTMLButtonElement) => void;
  explain: () => void;
  priority?: boolean;
}) {
  const {premium,upgrade}=useMembershipAccess();
  const {personalLine, context, practical} = decisionContext(person,premium);
  const descriptionId = useId();
  const canReadFit = premium && !person.compatibilityLocked && Boolean(person.fit);
  const score = canReadFit ? preferencePercentage(person.fit) : null;
  const fitSummary = canReadFit ? <div className="df-card-fit-summary">
        <button type="button" className="df-read-fit" onClick={explain}
          aria-label={`توافق التفضيلات مع ${person.alias}، ${score === null ? 'غير مكتمل' : ar.format(score) + '٪'}. عرض الشرح`}>
          {score === null ? <><span>التفضيلات قيد الاكتمال</span><ChevronLeft size={14} aria-hidden="true"/></> : <ScoreTile percentage={score} variant="logo" pauseOffscreen/>}
        </button>
      </div> : !premium && <div className="df-card-fit-summary">
        <button type="button" className="df-read-fit wd-weekly-upgrade" onClick={()=>upgrade('premium')}
          aria-label={person.recommendationPercentage == null ? 'عرض العضوية لفتح نسبة التوافق' : ar.format(person.recommendationPercentage)+'٪، عرض العضوية لقراءة تفاصيل التوافق'}>
          {person.recommendationPercentage != null ? <ScoreTile percentage={person.recommendationPercentage} variant="logo" pauseOffscreen/> : <LockKeyhole size={16} aria-hidden="true"/>}
          <span>{person.recommendationPercentage != null ? 'فتح تفاصيل التوافق' : 'فتح نسبة التوافق'}</span><ChevronLeft size={14} aria-hidden="true"/>
        </button>
      </div>;
  // On the photograph, the liquid emblem alone carries the score; words stay below it.
  const markOnPortrait = !compact && (score !== null || (!premium && person.recommendationPercentage != null));
  const portraitScore = score ?? person.recommendationPercentage ?? 0;
  const portraitMark = <button type="button" className={"df-portrait-mark"+(score === null ? " wd-weekly-upgrade" : "")} onClick={score !== null ? explain : ()=>upgrade('premium')}
    aria-label={score !== null ? `توافق التفضيلات مع ${person.alias}، ${ar.format(portraitScore)}٪. عرض الشرح` : `${ar.format(portraitScore)}٪، عرض العضوية لقراءة تفاصيل التوافق`}>
    <LogoCompatibilityMark percentage={portraitScore} prominent/>
  </button>;
  return <div className={"df-recommendation cm-person df-person"+(compact?" dr-compact":"")}
    data-membership={person.membershipTier} style={{animationDelay: `${Math.min(index,7)*45}ms`}}>
    <MotionPressButton className="df-profile-hitbox" type="button" onClick={event => open(event.currentTarget)}
      data-weekly-person={person.id} aria-label={`عرض ملف ${person.alias}${person.familyManager ? '، حساب عائلي بإدارة ' + person.familyManager : ''}`} aria-describedby={descriptionId}/>
    <div className="cm-person-top cm-weekly-identity df-card-portrait">
      <DiscoveryPortrait person={person} source={source} priority={priority} fit={markOnPortrait ? portraitMark : undefined}/>
      {hint && <span className="df-swipe-hint" aria-hidden="true"><i><ArrowLeft size={18} strokeWidth={2.2}/>اسحب للترشيح التالي</i></span>}
    </div>
    <div className="df-card-copy" id={descriptionId}>
      {compact && <span className="dr-card-state" data-full={person.atCapacity||undefined}><i/>{person.connectionStatus === "accepted" ? "تعارف متبادل" : person.connectionStatus === "pending" ? "طلب قيد الانتظار" : person.atCapacity ? "مكتمل التعارف حاليًا" : "متاح للتعارف"}</span>}
      {compact ? <>
        {person.recommendationKind==='close' && <span className="df-close-recommendation" title="أحد تفضيلاتكما غير متحقق">ترشيح قريب <small>· أحد التفضيلات غير متحقق</small></span>}
        {personalLine && <p className="cm-person-bio" dir="auto">{personalLine}</p>}
        {context && <p className="df-card-reason">{context}</p>}
        {!markOnPortrait && fitSummary}
      </> : <LunaReason fit={canReadFit ? person.fit : undefined} locked={!canReadFit} concern={practical ? context : undefined} name={person.alias} open={canReadFit ? explain : () => upgrade('premium')}/>}
      <span className="df-open-profile">الملف الكامل <ArrowLeft size={15} /></span>
    </div>
  </div>;
}

const glowVisibility = new WeakMap<Element,(visible:boolean)=>void>();
let glowObserver:IntersectionObserver|undefined;

/** وسام الجدية's light: a soft corner glow and a light that travels the card's edge, playing only while the card is on screen. */
function SeriousnessGlow() {
  const ref=useRef<HTMLSpanElement>(null);
  const [visible,setVisible]=useState(false);
  useEffect(()=>{
    const element=ref.current;
    if(!element||typeof IntersectionObserver==='undefined') return;
    const observer=glowObserver??=new IntersectionObserver(entries=>{
      for(const entry of entries)glowVisibility.get(entry.target)?.(entry.isIntersecting);
    },{threshold:.1});
    glowVisibility.set(element,setVisible);
    observer.observe(element);
    return ()=>{observer.unobserve(element);glowVisibility.delete(element);};
  },[]);
  return <span ref={ref} className="dr-card-glow" data-live={visible||undefined} aria-hidden="true"><i className="dr-card-edge"/><i className="dr-card-light"/></span>;
}

function DirectoryRow({person,source,open,explain,request,interest,busy}:{person:PublicPerson;source:CommunitySource;open:(button:HTMLButtonElement)=>void;explain:()=>void;request:()=>void;interest:()=>void;busy:boolean}) {
  const {premium,upgrade}=useMembershipAccess();
  const score = premium && !person.compatibilityLocked ? preferencePercentage(person.fit) : null;
  const coverage = partialPreferenceCoverage(person.fit);
  const sampleOnly=person.isDemo&&!source.simulation&&!source.demoInteractions;
  const ineligible=person.eligible===false;
  const timeline=person.marriageBasics?.marriageTimeline;
  const status=person.online===true?'نشط الآن':person.online===false?'غير نشط الآن':'حالة الاتصال غير متاحة';
  const requestPeer = person.familyManager ? `أسرة ${person.alias}` : person.alias;
  const addLabel = person.familyManager ? `إرسال طلب تعارف إلى ${requestPeer}` : `إضافة ${person.alias}، إرسال طلب تعارف`;
  const tier = person.membershipTier ? (person.membershipTier === 'free' ? null : person.membershipTier) : person.premium ? 'premium' : null;
  const reason = premium && !person.compatibilityLocked && person.fit ? spotlightReason(person.fit) : null;
  const luna = reason && reason.shared.length > 0 ? reason : null;
  return <article className="dr-person-row" data-membership={person.membershipTier} data-tier={tier ?? undefined} aria-label={`ملف ${person.alias}`}>
    {tier==='seriousness'&&<SeriousnessGlow/>}
    <div className="dr-row-overview">
      <div className="dr-row-profile-group" data-wd-press-surface="">
        <button type="button" className="dr-row-profile" data-weekly-person={person.id} onClick={event=>open(event.currentTarget)} aria-label={`عرض ملف ${person.alias}${person.familyManager ? '، حساب عائلي بإدارة ' + person.familyManager : ''} · ${status}`} />
        <span className="cm-weekly-identity dr-row-avatar" data-online={person.online===true||undefined}>
          <PersonAvatar person={person} source={source} className="dr-row-image" protectedDiscovery={nativePrivatePhoto()} showMembership={false}/>
          {person.online===true&&<span className="dr-avatar-online" role="img" aria-label="نشط الآن" title="نشط الآن"><i className="dr-online-dot"/></span>}
        </span>
        <span className="dr-row-identity">
          <span className="dr-row-name">
            <strong>{person.alias}</strong>
            {Number.isInteger(person.age)&&person.age>=18&&person.age<=110&&<span className="dr-row-age">{ar.format(person.age)}</span>}
            <FamilyManagedIdentity manager={person.familyManager}/>
            {tier&&<span className="dr-row-tier" data-tier={tier} role="img" aria-label={tier==='seriousness'?'وسام الجدية':'عضوية وُدَين المميزة'}><MembershipMark serious={tier==='seriousness'}/><span aria-hidden="true">{tier==='seriousness'?'وسام الجدية':'المميزة'}</span></span>}
          </span>
          <span className="dr-row-context">
            {person.familyManager && <span className="dr-row-manager">بإدارة <bdi>{person.familyManager}</bdi></span>}
            {person.city && <span className="dr-row-meta">{person.city}</span>}
            {!person.familyManager && timeline && marriageTimelineLabels[timeline] && <span className="dr-row-timeline" title={`الزواج ${marriageTimelineLabels[timeline]}`}>
              {timeline==='when_ready'?'عند التوافق':marriageTimelineLabels[timeline]}
            </span>}
          </span>
        </span>
      </div>
      {premium ? !person.compatibilityLocked && <button type="button" className="dr-fit-visual" onClick={explain} disabled={!person.fit}
        aria-label={`التوافق مع ${person.alias}، ${score === null ? (coverage ? coverage + ' مواضيع قابلة للمقارنة' : 'بيانات المقارنة غير مكتملة') : ar.format(score) + '٪'}. عرض الشرح`}>
        {score === null ? <span className="dr-fit-pending">{coverage ?? '—'}<small>{coverage ? 'مواضيع للمقارنة' : 'بيانات غير مكتملة'}</small></span> : <ScoreTile percentage={score} variant="logo" label="التوافق" pauseOffscreen/>}
      </button> : <button type="button" className="dr-fit-visual wd-fit-locked" onClick={()=>upgrade("premium")} aria-label="اشترك لعرض نسبة التوافق"><LockKeyhole size={16}/><span>فتح النسبة</span></button>}
    </div>

    {luna && <button type="button" className="dr-luna-line" onClick={explain}
      aria-label={`لونا: ${luna.line} ${luna.shared.map(item => item.label).join('، ')}. عرض نقاط الاتفاق مع ${person.alias}`}>
      <img src="/brand/wudayn-emblem-v2.png" width="15" height="17" alt="" decoding="async"/>
      <span><b>لونا:</b> {luna.line}</span>
    </button>}

    <div className="dr-row-detail">
      {luna ? <span className="dr-row-shared" aria-hidden="true">{luna.shared.map(item => <span key={item.id}><Check size={11} strokeWidth={2.6} aria-hidden="true"/>{item.label}</span>)}</span>
        : person.bio && <button type="button" className="dr-bio-peek" onClick={event=>open(event.currentTarget)}
        aria-label={`عرض النبذة الكاملة لـ ${person.alias}`}>{person.bio}</button>}
    {sampleOnly?<button className="dr-sample-preview" onClick={event=>open(event.currentTarget)} aria-label={`استعراض الملف الخيالي لـ ${person.alias}`}>استعراض فقط <ChevronLeft size={14}/></button>:ineligible&&!person.connectionId?<button className="dr-sample-preview" onClick={event=>open(event.currentTarget)}>غير مؤهل للتعارف <ChevronLeft size={14}/></button>:<div className="dr-row-actions">
      {!person.familyManager && !ineligible && source.setInterest && (
        <button type="button" className="dr-row-interest" aria-pressed={Boolean(person.interested)}
          aria-label={person.interested ? `إلغاء الاهتمام بـ ${person.alias}` : `إبداء الاهتمام بـ ${person.alias}`}
          title="يصل إشعار باهتمامك إلى الطرف الآخر" disabled={busy} onClick={interest}>
          <Heart size={17} strokeWidth={1.7} aria-hidden="true" fill={person.interested ? 'currentColor' : 'none'}/>
        </button>
      )}
      <button type="button" className="dr-row-request" data-add={!person.connectionId||undefined} data-connected={person.connectionStatus==='accepted'||undefined} data-pending={person.connectionStatus==='pending'||undefined} onClick={request} disabled={busy||(!person.connectionId&&(person.atCapacity||person.viewerAtCapacity))} aria-label={person.connectionId?person.connectionStatus==='accepted'?`فتح المحادثة مع ${requestPeer}`:`عرض طلب التعارف مع ${requestPeer}` : premium ? addLabel : `ترقية العضوية لطلب التعارف مع ${requestPeer}`} title={!person.connectionId&&(person.atCapacity||person.viewerAtCapacity)?'اكتمل عدد الارتباطات المتاح لأحد الطرفين':person.connectionId?person.connectionStatus==='accepted'?memberAr.openChat:'عرض الطلب':memberAr.request}>
        {person.connectionId ? person.connectionStatus === 'accepted' ? <MessageCircle size={20} aria-hidden="true"/> : <Clock3 size={20} aria-hidden="true"/> : <>
          <AddPersonMark compact/>
          <span>{premium?"إضافة":"ترقية العضوية"}</span>
        </>}
      </button>
    </div>}
    </div>
  </article>;
}

type RequestEntry = { id: string; featured: boolean };

function readDiscoveryPages(source: CommunitySource, filters: Filters, pageCount: number) {
  return source.discoverPages?.(filters, pageCount) ?? Promise.all(
    Array.from({ length: pageCount }, (_, page) => source.discover({ ...filters, offset: page * 24 })),
  );
}

function shuffleDirectory(people: PublicPerson[]) {
  return shuffleWithVisibility(people);
}

function updateDirectoryOrder(current: PublicPerson[], people: PublicPerson[], reshuffle: boolean) {
  if (reshuffle) {
    const shuffled = shuffleDirectory(people);
    if (shuffled.length > 1 && shuffled.length === current.length && shuffled.every((person, index) => person.id === current[index].id)) {
      shuffled.push(shuffled.shift()!);
    }
    return shuffled;
  }
  const latest = new Map(people.map(person => [person.id, person]));
  const retained = current.flatMap(person => {
    const updated = latest.get(person.id);
    latest.delete(person.id);
    return updated ? [updated] : [];
  });
  return [...retained, ...shuffleDirectory([...latest.values()])];
}

function DirectoryPullContent({ directory, refreshing, distanceRef, children }: {
  directory: boolean;
  refreshing: boolean;
  distanceRef: RefObject<((distance: number) => void) | null>;
  children: ReactNode;
}) {
  // Only this wrapper updates during a drag. The profile rows keep their element identity.
  const [distance, setDistance] = useState(0);
  useImperativeHandle(distanceRef, () => setDistance, []);
  return <div className="dr-pull-content" data-dragging={distance > 0 && !refreshing || undefined} style={{paddingTop:directory ? distance : 0}}>
    {directory && <div className="dr-pull-indicator" role="status" aria-live="polite" data-refreshing={refreshing || undefined} style={{height:distance,opacity:Math.min(1,distance/24)}}>
      <RotateCcw size={18} aria-hidden="true" style={!refreshing ? {transform:`rotate(${distance*3}deg)`} : undefined}/>
      <span>{refreshing?'جارٍ تحديث الملفات…':distance>=52?'أفلت للتحديث':distance>0?'اسحب للتحديث':''}</span>
    </div>}
    {children}
  </div>;
}

function Discovery({
  source,
  onInbox,
  onConversation,
  onAccount,
  profileSaved = false,
}: {
  source: CommunitySource;
  onAccount: () => void;
  profileSaved?: boolean;
  onBeena?: () => void;
  beenaAnswered?: number;
  onInbox: (entry: RequestEntry) => void;
  onConversation: (id: string, panel?: 'agreement'|'journey', starter?: PublicStarterKey) => void;
}) {
  const familyAccountLine = useContext(FamilyAccount)?.line;
  const {premium,upgrade,connectionLimit}=useMembershipAccess();
  const [remembered] = useState(() => readBrowseMemory(source));
  const restoreBrowse = useRef<typeof remembered | null>(remembered.scroll > 0 ? remembered : null);
  const [filters, setFilters] = useState<Filters>(()=>({...remembered.filters,minFit:premium?remembered.filters.minFit:undefined}));
  useEffect(()=>{if(!premium)setFilters(current=>current.minFit?{...current,minFit:undefined}:current);},[premium]);
  const [order, setOrder] = useState<"recommended" | "all">(remembered.order);
  const spotlightRef = useRef<HTMLDivElement>(null);
  // The first time recommendations appear, the photo says once that there are more to swipe to.
  const [swipeHint, setSwipeHint] = useState(() => { try { return !localStorage.getItem(SWIPE_HINT_KEY); } catch { return false; } });
  const [preferenceRevision,setPreferenceRevision]=useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState(remembered.query);
  const [searchOpen, setSearchOpen] = useState(Boolean(remembered.query.trim()));
  const searchId = useId();
  const searchToggle = useRef<HTMLButtonElement>(null);
  const [recoverable, setRecoverable] = useState(false);
  const [hiddenNotice, setHiddenNotice] = useState('');
  const [more, setMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setFilters(current =>
      (current.search ?? '') === query ? current : {...current, search: query}
    ), 250);
    return () => clearTimeout(timer);
  }, [query]);
  const [list, setList] = useState<PublicPerson[]>([]);
  useEffect(() => {
    if (!swipeHint || order === 'all') return;
    const feed = spotlightRef.current;
    const done = () => { setSwipeHint(false); try { localStorage.setItem(SWIPE_HINT_KEY, '1'); } catch { /* private mode */ } };
    feed?.addEventListener('scroll', done, { once: true, passive: true });
    window.addEventListener('pointerdown', done, { once: true, capture: true });
    return () => { feed?.removeEventListener('scroll', done); window.removeEventListener('pointerdown', done, true); };
  }, [swipeHint, order, list.length]);
  const listRef=useRef(list);listRef.current=list;
  const [showReceipt, setShowReceipt] = useState(profileSaved);
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedPerson, setSelectedPerson] = useState<PublicPerson | null>(null);
  const lunaProfile = useRef<{id:string;options:LunaResults['options']} | null>(null);
  const [fitPerson, setFitPerson] = useState<PublicPerson | null>(null);
  const openPeople = useRef<PublicPerson[]>([]);
  openPeople.current = [selectedPerson, fitPerson].filter((value): value is PublicPerson => value !== null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sent, setSent] = useState<RequestEntry | null>(null);
  const [rowBusy, setRowBusy] = useState<string|null>(null);
  const [reportTarget, setReportTarget] = useState<PublicPerson|null>(null);
  const [reportSent, setReportSent] = useState<'local'|'sent'|null>(null);
  const [rowError,setRowError]=useState("");
  const [interestNotice,setInterestNotice]=useState("");
  const identity = useRef<HTMLElement>(null);
  const listPosition = useRef<{ id: string; top: number; scroll: number; featured: boolean } | null>(null);
  const move = useWeeklyCardTransition();
  const sequence = useRef(0);
  const needsRefresh = useRef(false);
  const actionPending = useRef(false);
  const pullStart = useRef<{ x: number; y: number } | null>(null);
  const pageSwipe = useRef<{ id: number; x: number; y: number; claimed: boolean } | null>(null);
  const directorySurface = useRef<HTMLElement>(null);
  const pullAmount = useRef(0);
  const suppressPullClick = useRef(false);
  const updatePullDistance = useRef<((distance: number) => void) | null>(null);
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const refresh = useCallback(
    async (reshuffle = true, pageCount?: number) => {
      const seq = ++sequence.current;
      setLoading(true);
      setError("");
      try {
        const pages = order === 'all' ? pageCount ?? Math.max(1, Math.ceil(listRef.current.length / 24)) : 1;
        const results = await readDiscoveryPages(source, { ...filters, mode: order }, pages);
        const people = [...new Map(results.flat().map(person=>[person.id,person])).values()];
        if (seq !== sequence.current) return;
        setList(current => order === 'all' && !filters.sort ? updateDirectoryOrder(current, people, reshuffle) : people);
        setMore(order === "all" && results.at(-1)?.length === 24); setRecoverable(false);
        setSelected(id => id && people.some(p => p.id === id) ? id : null);
      } catch (e) {
        if (seq === sequence.current) {
          if (denied(e)) {setList([]);setSelected(null);setSelectedPerson(null);setFitPerson(null);}
          setRecoverable(canRetryRead(e));
          setError(messageFor(e));
        }
      } finally {
        if (seq === sequence.current) setLoading(false);
      }
    },
    // The server projects different score fields for free and paid viewers.
    [source, filters, order, premium],
  );
  useReadRecovery(recoverable, () => refresh(false), source);
  useEffect(() => {
    const surface = directorySurface.current;
    if (!surface || order !== 'all') return;
    let frame = 0;
    function move(event: globalThis.TouchEvent) {
      const start = pullStart.current;
      if (!start) return;
      const touch = event.touches[0];
      const down = touch ? touch.clientY - start.y : 0;
      if (event.touches.length !== 1 || (window.visualViewport?.scale ?? 1) !== 1 || window.scrollY > 2 || down < 0 || Math.abs(touch.clientX - start.x) > Math.max(12, down)) {
        pullStart.current = null; pullAmount.current = 0; updatePullDistance.current?.(0); return;
      }
      if (down < 6) return;
      if (event.cancelable) event.preventDefault();
      suppressPullClick.current = true;
      const previous = pullAmount.current;
      pullAmount.current = Math.min(88, down * .48);
      // The tick marks the moment releasing would refresh, as on iOS.
      if (previous < 52 && pullAmount.current >= 52) feedback('selection');
      if (!frame) frame = requestAnimationFrame(() => {
        frame = 0;
        if (pullStart.current) updatePullDistance.current?.(pullAmount.current);
      });
    }
    surface.addEventListener('touchmove', move, {passive:false});
    return () => {
      surface.removeEventListener('touchmove', move);
      cancelAnimationFrame(frame);
      pullStart.current = null; pullAmount.current = 0; updatePullDistance.current?.(0);
    };
  }, [order, selected]);
  useLayoutEffect(() => {
    const saved = restoreBrowse.current;
    if (!saved || loading || error || selected) return;
    const frame = requestAnimationFrame(() => {
      const target = saved.anchor && document.querySelector<HTMLElement>(`[data-weekly-person="${CSS.escape(saved.anchor.id)}"]`);
      window.scrollTo(0, target && saved.anchor ? window.scrollY + target.getBoundingClientRect().top - saved.anchor.top : saved.scroll);
      restoreBrowse.current = null;
      saveBrowseMemory(source,{...saved,scroll:window.scrollY});
    });
    return () => cancelAnimationFrame(frame);
  }, [loading, error, selected]);
  useEffect(() => {
    if (selected || loading || fitPerson || filterOpen || reportTarget) return;
    let leaving = false;
    let settleTimer: number | undefined;
    const position = () => ({filters, order, query, scroll:window.scrollY, pages:Math.max(1, Math.ceil(listRef.current.length / 24))});
    const remember = () => {
      if (restoreBrowse.current || leaving) return;
      const cards = (directorySurface.current ?? document).querySelectorAll<HTMLElement>('[data-weekly-person]');
      // Both directory modes render a vertical list in reading order.
      let low = 0, high = cards.length;
      while (low < high) {
        const mid = Math.floor((low + high) / 2);
        if (cards[mid].getBoundingClientRect().bottom <= 100) low = mid + 1;
        else high = mid;
      }
      const first = cards[low];
      saveBrowseMemory(source,{...position(),
        anchor:first?.dataset.weeklyPerson?{id:first.dataset.weeklyPerson,top:first.getBoundingClientRect().top}:undefined});
    };
    const onScroll = () => {
      if (restoreBrowse.current || leaving) return;
      saveBrowseMemory(source, position());
      clearTimeout(settleTimer);
      settleTimer = window.setTimeout(remember, 120);
    };
    const leave = () => { remember(); leaving = true; };
    remember(); window.addEventListener('scroll',onScroll,{passive:true});
    window.addEventListener('nisfayn:before-navigation',leave);
    return () => {
      clearTimeout(settleTimer);
      window.removeEventListener('scroll',onScroll);
      window.removeEventListener('nisfayn:before-navigation',leave);
    };
  }, [source,filters,order,query,selected,loading,fitPerson,filterOpen,reportTarget,list.length]);
  // A new mode or filter owns a different result set. Synchronize before the
  // browser paints the old cards under the newly selected tab.
  useLayoutEffect(() => {
    lunaProfile.current=null;
    setList([]);
    setMore(false);
    setSelected(null);
    setSelectedPerson(null);
    setFitPerson(null);
    void refresh(true, restoreBrowse.current?.pages ?? 1);
    return () => { sequence.current++; };
  }, [refresh]);
  useEffect(()=>{
    let active=true,fetching=false,dirty=false;
    async function updatePresence(){
      if(document.hidden||actionPending.current||loading||loadingMore)return;
      if(fetching){dirty=true;return;}
      fetching=true;
      try { do { dirty=false;needsRefresh.current=false;const seq=sequence.current;
       try{
        if(selected){
          needsRefresh.current=true; // Reconcile the directory when the member returns.
          const scope=lunaProfile.current?.id===selected?lunaProfile.current.options:{...filters,mode:order};
          const rows=await source.discover({...scope,subjectId:selected,offset:0});
          if(!active||seq!==sequence.current||actionPending.current)return;
          const person=rows.find(row=>row.id===selected);
          setSelectedPerson(person??null);
          if(!person){
            setList(current=>current.filter(row=>row.id!==selected));
            setSelected(null);
          }
          continue;
        }
        const pageCount=order==='all'?Math.max(1,Math.ceil(listRef.current.length/24)):1;
        const pages = await readDiscoveryPages(source, { ...filters, mode: order }, pageCount);
        if(!active||seq!==sequence.current||actionPending.current)return;
        const latest=new Map(pages.flat().map(person=>[person.id,person]));
        const details=new Map<string,PublicPerson|null>();
        // An open profile can move out of the first five while remaining eligible.
        // Re-query the authorized directory rather than freezing its old score.
        await Promise.all([...new Map(openPeople.current.map(person=>[person.id,person])).values()].map(async person=>{
          if(latest.has(person.id)){details.set(person.id,latest.get(person.id)!);return;}
          const lookupScope=lunaProfile.current?.id===person.id?lunaProfile.current.options:{...filters,mode:order};
          const eligible=await source.discover({...lookupScope,subjectId:person.id,offset:0});
          details.set(person.id,eligible.find(candidate=>candidate.id===person.id)??null);
        }));
        if(!active||seq!==sequence.current||actionPending.current)return;
        // Reapply active filters as availability changes, including an initially empty online view.
        setList(current => order === 'all' && !filters.sort ? updateDirectoryOrder(current, [...latest.values()], false) : [...latest.values()]);
        setError('');setRecoverable(false);
        setMore(order==='all'&&pages.at(-1)?.length===24);
        const fresh=(person:PublicPerson|null)=>person?(latest.get(person.id)??(details.has(person.id)?details.get(person.id)!:person)):null;
        setSelectedPerson(fresh);setFitPerson(fresh);
        setSelected(id=>id&&details.has(id)&&!details.get(id)?null:id);
       }catch(error){
        if(active&&seq===sequence.current&&denied(error)){setList([]);setSelected(null);setSelectedPerson(null);setFitPerson(null);}
        // A transient failure keeps the current view usable until the next update.
       }
      } while(active&&dirty&&!document.hidden);
      } finally {fetching=false;}
    }
    const unwatch=source.watch(()=>{needsRefresh.current=true;void updatePresence();}, 'nonChat');
    const timer=window.setInterval(()=>void updatePresence(),60000);
    const resumeDiscovery = () => {
      if (document.hidden) return;
      if (!selected && order === 'all' && !filters.sort) setList(current => updateDirectoryOrder(current, current, true));
      void updatePresence();
    };
    document.addEventListener('visibilitychange',resumeDiscovery);
    window.addEventListener('online',updatePresence);
    if(needsRefresh.current && !selected)void updatePresence();
    return()=>{active=false;unwatch();clearInterval(timer);document.removeEventListener('visibilitychange',resumeDiscovery);window.removeEventListener('online',updatePresence);};
  },[source,filters,order,loading,loadingMore,selected]);
  async function loadMore() {
    if(loadingMore)return;setLoadingMore(true);const seq=sequence.current;
    try{
      const next=await source.discover({...filters,mode:order,offset:list.length});
      if(seq===sequence.current){
        setList(current=>{
          const ids = new Set(current.map(person => person.id));
          const additions = next.filter(person => !ids.has(person.id));
          return [...current, ...(order === 'all' && !filters.sort ? shuffleDirectory(additions) : additions)];
        });
        setMore(next.length===24);
      }
    }
    catch(e){if(seq===sequence.current)setError(messageFor(e));}finally{setLoadingMore(false);}
  }
  const person = selectedPerson?.id === selected ? selectedPerson : list.find(p=>p.id===selected) ?? null;
  const availability = useDiscoveryAvailability(source, !person);
  useCapturePrivacy(person ? null : 'discovery');
  function openProfile(item: PublicPerson, button: HTMLButtonElement) {
    lunaProfile.current=null;
    const anchor = button.closest('.dr-person-row')?.querySelector<HTMLButtonElement>('.dr-row-profile') ?? button;
    listPosition.current = { id: item.id, top: anchor.getBoundingClientRect().top, scroll: window.scrollY, featured: order === "recommended" && anchor.closest(".df-recommendation")?.matches(":first-child") === true };
    const open = () => {
      flushSync(() => { setNotice(""); setError(""); setRowError(''); setInterestNotice(''); setSelected(item.id); setSelectedPerson(item); });
      window.scrollTo({top:0,behavior:"instant"});
      void source.noteProfileOpen?.(item.id).catch(() => {});
      return identity.current?.querySelector<HTMLElement>('.mp-portrait') ?? null;
    };
    // Only the large recommendation card needs a shared portrait on entry.
    // Directory rows open directly with the profile's existing entrance motion.
    const origin = order === 'recommended' && (item.isDemo || !source.profileVisible)
      ? anchor.closest('.df-recommendation')?.querySelector<HTMLElement>('.df-portrait-media') : null;
    if (origin) move(origin, open);
    else open();
  }
  function closeProfile() {
    lunaProfile.current=null;
    const origin = identity.current?.querySelector<HTMLElement>('.mp-portrait');
    const anchor = listPosition.current;
    const restore = () => {
      listPosition.current = null;
      flushSync(() => {setSelected(null);setSelectedPerson(null);});
      if (!anchor) return null;
      const button = directorySurface.current?.querySelector<HTMLButtonElement>(`[data-weekly-person="${CSS.escape(anchor.id)}"]`);
      const top = button ? window.scrollY + button.getBoundingClientRect().top - anchor.top : anchor.scroll;
      window.scrollTo({top,behavior:'instant'});
      if (!button) return null;
      button.focus({ preventScroll: true });
      const card=button.closest('.dr-row-profile-group, .df-recommendation');
      return card?.querySelector<HTMLElement>('.df-portrait-media, .dr-row-avatar') ?? null;
    };
    if (origin && anchor) move(origin, restore);
    else restore();
  }
  async function sendRequest(target=person) {
    if (!target || target.eligible===false || actionPending.current) return;
    if(!premium){upgrade();return;}
    const id = target.id;
    actionPending.current = true;
    setBusy(true);
    setError("");
    try {
      const requestId = await source.request(id);
      feedback('success');
      setSent({ id: requestId, featured: listPosition.current?.id === id && listPosition.current.featured });
      setSelected(current => current === id ? null : current);
      setList((current) => current.filter((p) => p.id !== id));
      setNotice("أُرسل طلب التعارف.");
      void refresh(false);
    } catch (e) {
      setError(messageFor(e));
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  async function rowAction(item:PublicPerson,action:'interest'|'dismiss'|'block'|'report',reason?:string) {
    if(actionPending.current)return;
    actionPending.current=true;setRowBusy(item.id);setRowError('');setInterestNotice('');
    try {
      if(action==='interest') {
        if(!source.setInterest)throw Error('الاهتمام غير متاح الآن.');
        await source.setInterest(item.id,!item.interested);
        setList(rows=>rows.map(row=>row.id===item.id?{...row,interested:!item.interested}:row));
        setSelectedPerson(current=>current?.id===item.id?{...current,interested:!item.interested}:current);
        setInterestNotice(item.interested?'أُلغي اهتمامك.':'أُرسل إشعار باهتمامك.');
      } else {
        if(action==='dismiss') {if(!source.dismissPerson)throw Error('الإخفاء غير متاح الآن.');await source.dismissPerson(item.id);setHiddenNotice(`أُخفي ملف ${item.alias} من الاستكشاف والترشيحات.`);}
        else if(action==='block' && source.blockPerson) {await source.blockPerson(item.id);setHiddenNotice('تم حظر العضو.');}
        else {if(!source.reportPerson)throw Error('الإبلاغ غير متاح الآن.');await source.reportPerson(item.id,reason||'');feedback('success');setReportTarget(null);setReportSent(item.isDemo?'local':'sent');}
        setList(rows=>rows.filter(row=>row.id!==item.id));
      }
    }catch(e){setRowError(messageFor(e));}
    finally{actionPending.current=false;setRowBusy(null);}
  }
  if (person)
    return (
      <Profile source={source} person={premium?person:{...person,fit:undefined,reasons:[],compatibilityLocked:true}} back={closeProfile} backText="استكشف" identity={identity}
        onAsk={person.connectionId && person.connectionStatus==='accepted' && (!person.isDemo || source.simulation || source.demoInteractions) ? key=>onConversation(person.connectionId!, undefined, key) : undefined} onBlock={source.blockPerson ? ()=>{closeProfile();void rowAction(person,"block");} : undefined} onReport={()=>{closeProfile();setRowError('');setReportTarget(person);}}
        interestAction={person.eligible!==false&&source.setInterest&&(!person.isDemo||source.simulation||source.demoInteractions)?{toggle:()=>void rowAction(person,'interest'),busy:busy||rowBusy!==null,notice:interestNotice,error:rowError}:undefined}
        featured={listPosition.current?.featured}
        primary={person.isDemo&&!source.simulation&&!source.demoInteractions?<p className="cm-help">طلبات التعارف غير متاحة لهذا الملف.</p>:person.eligible===false&&!person.connectionId?<p className="cm-help"><LockKeyhole size={14} />هذا الملف غير مؤهل لطلب تعارف وفق الشروط الحالية.</p>:<>
          <button onClick={()=>person.connectionId ? onInbox({id:person.connectionId,featured:false}) : void sendRequest()} disabled={busy || (!person.connectionId && (person.atCapacity || person.viewerAtCapacity))} aria-busy={busy||undefined} className="btn-primary mp-action-main" data-introduction-request={premium&&!person.connectionId||undefined}>
            <span className="mp-action-copy"><strong>{busy?'جارٍ إرسال الطلب…':person.connectionId ? person.connectionStatus === "accepted" ? (person.familyManager ? 'محادثة الأسرة' : memberAr.openChat) : "عرض طلب التعارف" : person.atCapacity || person.viewerAtCapacity ? "اكتمل عدد التعارفات حاليًا" : premium ? (person.familyManager ? 'إرسال طلب إلى الأسرة' : memberAr.request) : "اشترك وابدأ التعارف"}</strong></span>
            <span className="mp-action-symbol" aria-hidden="true">{person.connectionStatus==='accepted'?<MessageCircle size={18}/>:person.connectionStatus==='pending'?<Clock3 size={18}/>:<AddPersonMark/>}</span>
          </button>
          {!person.connectionId && (person.atCapacity || person.viewerAtCapacity) && <p className="cm-help"><LockKeyhole size={14} />اكتمل عدد الارتباطات المتاح لأحد الطرفين. يمكنك العودة لاحقًا.</p>}
          {error&&<Banner alert text={error}/>}
        </>}
      />
    );
  const count = Object.entries(filters).filter(([key,value])=>!["sort","offset","afterId","mode","search"].includes(key)&&(key!=="eligibleOnly"||order==="all")&&(Array.isArray(value)?value.length>0:Boolean(value))).length;
  const people = order === "recommended" ? list.slice(0,5) : list;
  const canRefreshDirectory = order === "all" && !loading && !pullRefreshing && !loadingMore && !rowBusy && !filterOpen && !fitPerson && !reportTarget;
  async function refreshDirectory() {
    if (!canRefreshDirectory) return;
    setPullRefreshing(true); updatePullDistance.current?.(48);
    try { await refresh(); }
    finally { setPullRefreshing(false); updatePullDistance.current?.(0); }
  }
  function startDirectoryPull(event: TouchEvent<HTMLElement>) {
    pullStart.current = null;
    pageSwipe.current = null;
    suppressPullClick.current = false;
    if (event.touches.length !== 1 || (window.visualViewport?.scale ?? 1) !== 1) {
      pullAmount.current = 0;
      if (!pullRefreshing) updatePullDistance.current?.(0);
      return;
    }
    const touch = event.touches[0];
    if (canRefreshDirectory && window.scrollY <= 2) pullStart.current = { x: touch.clientX, y: touch.clientY };
    const target = event.target;
    if (!(target instanceof Element) || !event.currentTarget.contains(target) || availability.exclusive ||
        document.documentElement.hasAttribute('data-nf-keyboard') || window.getSelection()?.isCollapsed === false ||
        filterOpen || fitPerson || reportTarget || rowBusy || pullRefreshing || document.querySelector('dialog[open], [aria-modal="true"]:not([hidden])') ||
        touch.clientX <= 26 || touch.clientX >= window.innerWidth - 26) return;
    const content = target.closest('.dr-pull-content, .df-discovery > .cm-panel');
    if (!content || target.closest('button:not([data-weekly-person]), a, input, select, textarea, [contenteditable="true"], [role="slider"], [data-nf-gesture-owner]')) return;
    for (let node: Element | null = target; node && node !== content; node = node.parentElement) {
      if (node.scrollWidth > node.clientWidth + 1 && /^(auto|scroll)$/.test(getComputedStyle(node).overflowX)) return;
    }
    pageSwipe.current = {id:touch.identifier,x:touch.clientX,y:touch.clientY,claimed:false};
  }
  function trackDiscoveryPage(event: TouchEvent<HTMLElement>) {
    const start = pageSwipe.current, touch = event.touches[0];
    if (!start || !touch) return;
    const dx = Math.abs(touch.clientX - start.x), dy = Math.abs(touch.clientY - start.y);
    if (event.touches.length !== 1 || (window.visualViewport?.scale ?? 1) !== 1 || touch.identifier !== start.id || (!start.claimed && dy > 9 && dy * 1.35 >= dx)) {
      pageSwipe.current = null;
      return;
    }
    if (dx >= 12 && dx > dy * 1.5) {
      start.claimed = true;
      pullStart.current = null;
      suppressPullClick.current = true;
    }
  }
  function endDirectoryPull(event: TouchEvent<HTMLElement>) {
    const swipe = pageSwipe.current;
    pageSwipe.current = null;
    const start = pullStart.current;
    pullStart.current = null;
    const settled = !event.touches.length && (window.visualViewport?.scale ?? 1) === 1;
    const ready = settled && start && event.changedTouches.length === 1 && pullAmount.current >= 52 && window.scrollY <= 2;
    pullAmount.current = 0;
    if (ready && canRefreshDirectory) void refreshDirectory();
    else if (!pullRefreshing) updatePullDistance.current?.(0);
    if (!settled || !swipe?.claimed || event.changedTouches.length !== 1) return;
    const touch = event.changedTouches[0], dx = touch.clientX - swipe.x;
    if (touch.identifier !== swipe.id) return;
    if (event.cancelable) event.preventDefault();
    if (Math.abs(dx) < Math.min(84,window.innerWidth * .18) || Math.abs(dx) < Math.abs(touch.clientY - swipe.y) * 1.5) return;
    // The next panel is on the left in Arabic; a rightward swipe reveals it.
    setOrder(dx > 0 ? 'all' : 'recommended');
  }
  return (
    <section
      className={"screen-content cm-view df-discovery"+(order==='all'?' dr-directory':'')}
      ref={directorySurface}
      onPointerDownCapture={() => { suppressPullClick.current = false; source.noteDiscoveryBrowse?.(); }}
      onKeyDownCapture={source.noteDiscoveryBrowse}
      onWheelCapture={source.noteDiscoveryBrowse}
      onTouchStart={startDirectoryPull}
      onTouchMove={trackDiscoveryPage}
      onTouchEnd={endDirectoryPull}
      onTouchCancel={() => { pageSwipe.current = null; pullStart.current = null; pullAmount.current = 0; if (!pullRefreshing) updatePullDistance.current?.(0); }}
      onClickCapture={event => { if (event.detail && suppressPullClick.current) { event.preventDefault(); event.stopPropagation(); suppressPullClick.current = false; } }}
    >
      <ScenePaths className="df-arrival-paths" parallax renderer="svg" />
      <header className="cm-header df-header">
        <Brand />
        {/* No bar title here: the membership badge needs the room, and «ترشيحات لك / جميع الملفات» name the screen. */}
        <div className="wd-discovery-membership">
          <MembershipEntry/>
        </div>
      </header>
      {familyAccountLine && <FamilyAccountNote line={familyAccountLine}/>}
      {showReceipt && <SuccessNotice title="حُفظ ملفك وتفضيلاتك" detail="ملفك جاهز للاستكشاف. ابدأ بأقرب الترشيحات، ويمكنك تعديل اختياراتك من الإعدادات." close={()=>setShowReceipt(false)}/>}
      {reportSent && <ReportReceipt demo={reportSent==='local'} close={()=>setReportSent(null)}/>}
      {availability.exclusive ? <Panel icon={<LockKeyhole/>} title="أنتما في تعارف حصري" description="توقّف ظهوركما في الاكتشاف، وأُغلقت طلبات التعارف والمحادثات الأخرى."/> : <>
      <div className="df-feed-controls">
        <div className="df-feed-tabs wd-paired-tabs" role="group" aria-label="ترتيب الملفات">
          <button type="button" aria-pressed={order === "recommended"} onClick={() => setOrder("recommended")}><Sparkles size={16}/> ترشيحات لك</button>
          <button type="button" aria-pressed={order === "all"} onClick={() => setOrder("all")}><Compass size={16} /> جميع الملفات</button>
        </div>
      </div>
      <LunaSearch key={preferenceRevision} tools={<div className="dr-tools" data-search-open={searchOpen||undefined}>
        <WhyWudayn label="كيف نختار من يناسبك؟" compact/>
        <button ref={searchToggle} type="button" className="dr-search-toggle" aria-label={searchOpen?'طي البحث':query.trim()?'فتح البحث، يوجد بحث نشط':'فتح البحث'} aria-expanded={searchOpen} aria-controls={searchId} data-active={Boolean(query.trim())||undefined} onClick={()=>setSearchOpen(value=>!value)}><Search size={18} aria-hidden="true"/></button>
        <button className="dr-filter-shortcut" aria-label="تصفية الملفات" onClick={()=>setFilterOpen(true)}><SlidersHorizontal size={18}/>{count>0&&<b>{ar.format(count)}</b>}</button></div>} filters={{...filters,search:undefined,mode:order}} source={source} open={(person,options)=>{
        lunaProfile.current={id:person.id,options};
        listPosition.current=null;
        setSelectedPerson(person);setSelected(person.id);
      }}/>
      {searchOpen&&<label className="dr-search dr-search-under" id={searchId}><Search size={16} aria-hidden="true"/><input autoFocus aria-label="البحث بالاسم أو المهنة أو النبذة" placeholder="ابحث في الملفات" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setSearchOpen(false);searchToggle.current?.focus();}}} maxLength={80}/>{query&&<button type="button" onClick={()=>setQuery('')} aria-label="مسح البحث"><X size={14}/></button>}</label>}
      {count > 0 && (
        <div className="cm-applied" aria-label="التصفية النشطة"><button onClick={()=>setFilters({search:query})}>مسح {ar.format(count)} فلاتر <X size={13}/></button>
          {(filters.minAge || filters.maxAge) && (
            <button onClick={() => setFilters((current) => ({ ...current, minAge: undefined, maxAge: undefined }))} aria-label="إزالة تصفية العمر">
              {ar.format(filters.minAge ?? 18)} – {ar.format(filters.maxAge ?? 110)} عامًا <X size={13} />
            </button>
          )}
          {filters.interest && (
            <button onClick={() => setFilters((current) => ({ ...current, interest: undefined }))} aria-label="إزالة تصفية الاهتمام">
              {safeInterest(filters.interest)} <X size={13} />
            </button>
          )}
          {discoveryFilterLabels.map(([key,label])=>{
            if(key==="eligibleOnly"&&order!=="all")return null;
            const value=filters[key];if(Array.isArray(value)?!value.length:!value)return null;
            return <button key={key} onClick={()=>setFilters(current=>({...current,[key]:undefined}))} aria-label={`إزالة ${label}`}>{label}{Array.isArray(value)?` · ${ar.format(value.length)}`:key==='city'||key==='nationality'?`: ${String(value)}`:''}<X size={13}/></button>;
          })}
        </div>
      )}
      {notice && (
        <div className="nf-request-result">
          <SuccessNotice title={notice} detail="الخطوة التالية لدى الطرف الآخر. تظهر الموافقة في الإشعارات، وتُفتح بعدها مساحة التعارف."/>
          <button onClick={() => { if (sent) onInbox(sent); }}>
            متابعة طلبي <ArrowLeft size={15} />
          </button>
        </div>
      )}
      {rowError&&!reportTarget&&<Banner alert text={rowError}/>}
      {interestNotice&&<p className="df-browse-memory" role="status"><Heart size={13}/>{interestNotice}<button className="btn-text" onClick={()=>setInterestNotice('')} aria-label="إخفاء تأكيد الاهتمام"><X size={13}/></button></p>}
      {hiddenNotice&&<p className="df-browse-memory" role="status"><EyeOff size={13}/>{hiddenNotice}<button className="btn-text" onClick={()=>setHiddenNotice('')} aria-label="إخفاء تأكيد الإخفاء"><X size={13}/></button></p>}
      {error && (
        <>
          <Banner alert text={error} />
          <button className="btn-secondary" onClick={() => void refresh()}>
            إعادة المحاولة
          </button>
        </>
      )}
      {!error && !loading && !list.length && (
        <Panel
          icon={<Compass />}
          title={count || query.trim() ? 'ما لقينا ملفات بهالبحث' : 'ما فيه ملفات جديدة حاليًا'}
          description={
            count > 0 || query.trim()
              ? "جرّب تغيّر كلمة البحث أو تخفّف شروط التصفية."
              : availability.acceptedCount >= (connectionLimit??(premium?2:1)) ? 'وصلت لحدّ التعارفات في عضويتك. تقدر تتصفّح الملفات وترسل طلبًا جديدًا إذا انتهى أحد تعارفاتك.' : order==='recommended' ? 'ما بقيت ترشيحات متاحة لك هالأسبوع. تقدر تتصفّح بقية الملفات من «جميع الملفات».' : 'تقدر ترجع لاحقًا وتشوف الجديد.'
          }
          action={
            <div className="cm-empty-actions">
              {count > 0 && !query.trim() && <WidenSuggestions source={source} filters={filters} order={order} apply={key => setFilters(current => ({ ...current, [key]: undefined }))}/>}
              {(count > 0 || Boolean(query.trim())) && <button className="btn-secondary" onClick={() => { setQuery(''); setFilters(emptyFilters); }}>مسح البحث والتصفية</button>}
              {availability.loaded && availability.acceptedCount >= (connectionLimit??(premium?2:1)) && availability.acceptedCount < 3 && <button className="btn-secondary" onClick={()=>upgrade(availability.acceptedCount===2?'seriousness':'premium')}>عرض عضوية تتيح تعارفًا إضافيًا</button>}
              {order === 'recommended' && <button className="btn-secondary" onClick={()=>setOrder('all')}>استكشف جميع الملفات</button>}
              {/* A search or filter with no matches only needs to be cleared; account and support help the genuinely empty case. */}
              {!(count > 0 || query.trim()) && <><button className="btn-text" onClick={onAccount}>مراجعة ملفي وتفضيلاتي</button>
              <SupportContact subject="المساعدة في الترشيحات"/></>}
            </div>
          }
        />
      )}
      <DirectoryPullContent directory={order === 'all'} refreshing={pullRefreshing} distanceRef={updatePullDistance}>
      <div key={order} ref={order === "all" ? undefined : spotlightRef} className={"cm-list df-feed"+(order === "all"?" dr-rows":"")} data-spotlight={order !== "all" || undefined} aria-label="ملفات للتعارف الجاد" aria-busy={loading}>
        {loading && !error && !list.length && <CommunitySkeleton variant={order === 'all' ? 'directory' : 'profile'} label={order === 'all' ? 'جارٍ تحميل الملفات…' : 'جارٍ تجهيز الترشيحات…'}/>}
        {people.map((item, index) => (
          order==='all'?<DirectoryRow key={item.id} person={item} source={source} busy={busy||rowBusy!==null} open={button=>openProfile(item,button)} request={()=>item.connectionId?onInbox({id:item.connectionId,featured:false}):void sendRequest(item)} interest={()=>void rowAction(item,'interest')} explain={()=>setFitPerson(item)}/>:<PersonCard
            key={item.id}
            person={item}
            source={source}
            priority={index < 2} index={index}
            hint={swipeHint && index === 0 && people.length > 1}
            open={button => openProfile(item, button)}
            explain={()=>setFitPerson(item)}
          />
        ))}
      </div>
      {order !== "all" && people.length > 1 && <SpotlightDots feed={spotlightRef} count={people.length}/>}
      {more && <button className="btn-secondary dr-more" disabled={loadingMore} onClick={()=>void loadMore()}>{loadingMore?"جارٍ التحميل…":"اكتشف المزيد"}<ArrowDown size={16}/></button>}
      {order !== "all" && people.length > 1 && !loading && <p className="df-week-line">{weekCount(people.length)} · <button type="button" aria-label="عرض جميع الملفات" onClick={() => setOrder("all")}>جميع الملفات</button></p>}
      {order === "all" && !!list.length && !loading && !more && <footer className="df-feed-end"><h2>{order === 'all' ? 'وصلت إلى نهاية الملفات المتاحة' : 'هذه ترشيحاتك لهذا الأسبوع'}</h2>
        <p>{order === "all" ? "يمكنك تعديل التصفية لرؤية ملفات أخرى تناسب تفضيلاتك." : "اختر «جميع الملفات» لرؤية المزيد، أو عدّل التصفية لتوسيع بحثك."}</p>
        </footer>}
      <div className="df-discovery-help"><HelpButton topic="discovery" label="كيف أبدأ؟ وما معنى التوافق؟"/></div>
      </DirectoryPullContent>
      </>}
      {reportTarget&&<SafetySheet action="report" busy={rowBusy!==null} error={rowError} apply={reason=>void rowAction(reportTarget,'report',reason)} close={()=>{if(!rowBusy)setReportTarget(null);}}/>}
      {!availability.exclusive&&premium&&!fitPerson?.compatibilityLocked&&fitPerson?.fit&&<Sheet swipeToDismiss title={`التوافق مع ${fitPerson.alias}`} onClose={()=>setFitPerson(null)}><FitDetails fit={fitPerson.fit}/></Sheet>}
      {!availability.exclusive && filterOpen && (
        <FilterSheet source={source} onSaved={()=>{setPreferenceRevision(n=>n+1);void refresh(false);}}
          filters={filters} allProfiles={order==='all'}
          close={() => setFilterOpen(false)}
          apply={(value) => {
            setFilterOpen(false);
            setNotice("");
            setFilters({...value,search:query});
          }}
        />
      )}
    </section>
  );
}

function SafetySheet({
  evidence = false, contextRows = [],
  action,
  apply,
  close,
  busy,
  error,
}: {
  evidence?: boolean; contextRows?:Message[];
  action: SafetyAction;
  apply: (reason: string, allowSafetyScreen?: boolean, contextIds?:string[]) => void;
  close: () => void;
  busy: boolean;
  error: string;
}) {
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState("");
  const [allowSafetyScreen, setAllowSafetyScreen] = useState(false);
  const [contextIds,setContextIds]=useState<string[]>([]);
  const reportReason = [category, reason.trim()].filter(Boolean).join('\n');
  return (
    <Sheet
      title={action === "report" ? memberAr.reportBlock : memberAr.block}
      onClose={close}
    >
      {action === "block" ? (
        <p>سيُغلق الطلب والمحادثة، ولن يظهر هذا العضو لك مجددًا.</p>
      ) : (
        <div className="cm-report-form">
        {evidence && <p>يُحفظ نص الرسالة المحددة أو نوع المرفق لمدة ٣٠ يومًا. يمكن لمالك المنصة أو المشرف المكلّف بالبلاغ مراجعته.</p>}
        {evidence && <label><input type="checkbox" checked={allowSafetyScreen} disabled={busy} onChange={e=>setAllowSafetyScreen(e.target.checked)}/> أطلب فرز هذه الرسالة آليًا. بإذن المرسل يمكن إرسال مقتطف منها إلى OpenAI لترتيب أولوية البلاغ بعد حجب وسائل التواصل. رسائل السياق للفريق فقط.</label>}
        {!!contextRows.length && <details><summary>إرفاق سياق الرسالة</summary>{contextRows.map(m=><label key={m.id} className="cm-report-context"><input type="checkbox" checked={contextIds.includes(m.id)} onChange={e=>setContextIds(v=>e.target.checked?[...v,m.id]:v.filter(id=>id!==m.id))} disabled={busy}/><span><strong>{m.senderIsMe?'رسالتك':'الطرف الآخر'}</strong><br/>{m.body}</span></label>)}</details>}
        <p>اختر ما يصف المشكلة. يكفي اختيار السبب لإرسال البلاغ، ويمكنك إضافة تفاصيل تساعد على فهمه.</p>
        <label className="cm-report-label">سبب البلاغ
          <select value={category} onChange={event=>setCategory(event.target.value)} disabled={busy}>
            <option value="">اختر السبب</option>{reportCategories.map(value=><option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="cm-report-label">
          تفاصيل إضافية · اختياري
          <textarea
            rows={3}
            maxLength={440}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            disabled={busy}
            placeholder="ماذا حدث، ومتى تقريبًا؟ لا تضف أرقام الهوية أو بيانات لا تتعلق بالبلاغ."
          />
        </label>
        <p className="cm-step-note">بإرسال البلاغ، يُغلق أي طلب أو تعارف قائم ويتوقف التواصل بينكما. يراجع فريق وُدَين السبب والتفاصيل التي ترفقها.</p>
        <SupportContact subject="المساعدة بشأن بلاغ" context="إذا احتجت مساعدة في تقديم البلاغ أو متابعته."/>
        </div>
      )}
      {error && <Banner alert text={error} />}
      <button
        className="btn-primary"
        disabled={busy || (action === "report" && !category)}
        onClick={() => apply(action === 'report' ? reportReason : '', evidence && allowSafetyScreen,contextIds)}
      >
        {action === "report" ? memberAr.sendReportBlock : memberAr.block}
      </button>
    </Sheet>
  );
}

function ExclusiveBadge() {
  return <span className="cm-exclusive-badge"><LockKeyhole size={10} strokeWidth={1.7} aria-hidden="true"/>تعارف حصري</span>;
}

function useChatJourney(source: CommunitySource, id: string, enabled: boolean) {
  const [progress, setProgress] = useState<StepProgress | null>(null);
  useEffect(() => {
    setProgress(null);
    if (!enabled || !source.progress) return;
    let active = true, fetching = false, dirty = false;
    async function refresh() {
      if (!source.progress || document.hidden) return;
      if (fetching) { dirty = true; return; }
      fetching = true;
      try { const next = await (source.journey ? source.journey(id) : source.progress(id)); if (active) setProgress(next); }
      catch { /* The guide provides an explicit retry action. */ }
      finally { fetching = false; if (active && dirty) { dirty = false; void refresh(); } }
    }
    void refresh(); const stop = source.watch(() => void refresh());
    document.addEventListener('visibilitychange', refresh);
    return () => { active = false; stop(); document.removeEventListener('visibilitychange', refresh); };
  }, [source, id, enabled]);
  return [progress, setProgress] as const;
}

/** Remembers on this device which step the member has already seen open, so «كلاكما مستعدّ» appears once. */
function useJourneyMilestone(id: string, journey: StepProgress | null) {
  const key = 'wd-journey-seen:' + id;
  const [seen, setSeen] = useState<{ stage: number; exclusive: boolean } | null>(null);
  const stage = isLadder(journey) ? journey.stage : null, exclusive = Boolean(journey?.exclusive);
  useEffect(() => {
    if (stage === null) return;
    let stored: { stage: number; exclusive: boolean } | null = null;
    try { stored = JSON.parse(localStorage.getItem(key) || 'null'); } catch { /* Private browsing keeps the milestone in memory. */ }
    // The first visit records where a couple already is; a step back lowers the mark so a later step up shows again.
    const next = stored && Number.isInteger(stored.stage) ? { stage: Math.min(stored.stage, stage), exclusive: Boolean(stored.exclusive) && exclusive } : { stage, exclusive };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
    setSeen(next);
  }, [key, stage, exclusive]);
  const done = useCallback(() => {
    if (stage === null) return;
    const next = { stage, exclusive };
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
    setSeen(next);
  }, [key, stage, exclusive]);
  return { seen, done };
}

/** The top of a conversation: the two of you, since when, and what Luna knows you share. */
function ChatOpening({ person, source, since }: { person: PublicPerson; source: CommunitySource; since: string }) {
  const { premium } = useMembershipAccess();
  const me = useMemberIdentity();
  const shared = premium && !person.compatibilityLocked && person.fit ? spotlightReason(person.fit).shared.slice(0, 2).map(item => item.label) : [];
  const day = Number.isFinite(Date.parse(since)) ? dateLabel.format(new Date(since)) : null;
  const initial = me.name?.trim().charAt(0);
  return <section className="cm-chat-opening" aria-label="بداية تعارفكما">
    <span className="cm-chat-opening-faces" aria-hidden="true">
      <PersonAvatar person={person} source={source} className="cm-avatar"/>
      <span className="cm-chat-opening-me">{me.avatar ? <AvatarPortrait avatar={me.avatar} decorative/> : me.photo ? <img src={me.photo} alt="" decoding="async"/> : <b>{initial || 'أنت'}</b>}</span>
    </span>
    <h2>بداية تعارفكما</h2>
    {day && <p>أول رسالة {day}</p>}
    {shared.length > 0 && <p className="cm-chat-opening-luna"><img src="/brand/wudayn-emblem-v2.png" width="18" height="20" alt="" decoding="async"/><span><b>لونا:</b> تتفقان في {shared.join(' و')}.</span></p>}
  </section>;
}

function JourneySummary({ progress, name, detail, open }: { progress: StepProgress | null; name: string; detail?: string; open: () => void }) {
  if (isLadder(progress)) return <LadderSummary ladder={progress} detail={detail} open={open}/>;
  const next = journeyNext(progress, name);
  const rewind = progress?.rewindMine || progress?.rewindPeer;
  const exclusiveRequest = !progress?.exclusive && (progress?.consentMine || progress?.consentPeer);
  const pending = rewind || exclusiveRequest || progress?.mine || progress?.peer;
  let subject = 'مسار التعارف';
  if (rewind) subject = 'طلب الرجوع خطوة';
  else if (exclusiveRequest) subject = 'طلب التعارف الحصري';
  else if (pending) subject = 'طلب الانتقال للخطوة الجاية';
  const status = pending ? next.yours ? 'بانتظار ردّك' : `بانتظار ردّ ${name}` : detail;
  return <MotionPressButton className="cm-journey-summary nf-next-step" data-pending={next.yours || undefined} onClick={open} aria-haspopup="dialog" aria-label={`مسار التعارف: ${subject}${status ? '، '+status : ''}`}>
    <Compass size={16} aria-hidden="true"/><span>{subject}</span>
    {status && <small>{status}</small>}<ChevronLeft size={13} aria-hidden="true"/>
  </MotionPressButton>;
}

/** The journey line under the chat header: where the two of you are on the ladder, and whether a private question waits. */
function LadderSummary({ ladder, detail, open }: { ladder: JourneyLadder; detail?: string; open: () => void }) {
  const { both, total } = stepCounts(ladder);
  const due = readinessDue(ladder);
  const stage = ['التعارف الأول', 'أساسيات الزواج', 'الأهل'][Math.min(ladder.stage, 2)];
  const status = due ? 'سؤال الاستعداد' : ladder.rewindPeer ? 'طلب الرجوع خطوة' : `${ar.format(both)} من ${ar.format(total)} مواضيع`;
  const left = 100 - Math.round(both / total * 100);
  return <MotionPressButton className="cm-journey-summary nf-next-step" data-pending={due || ladder.rewindPeer || undefined} onClick={open} aria-haspopup="dialog"
    aria-label={`مسار التعارف: ${stage}، ${status}${detail && !due ? '، ' + detail : ''}`}>
    <span className="cm-journey-rungs" aria-hidden="true">{[0, 1, 2, 3].map(rung => {
      const current = ladder.pactSigned ? ladder.stage + 1 : 0;
      return <i key={rung} data-on={rung < current || undefined} data-part={rung === current || undefined} style={rung === current ? { ['--jl-left' as string]: left + '%' } : undefined}/>;
    })}</span>
    <span>{stage}</span>
    <small>{due || !detail ? status : detail}</small><ChevronLeft size={13} aria-hidden="true"/>
  </MotionPressButton>;
}

function groupedTexts(previous: Message | undefined, current: Message | undefined, unread: string | null | undefined, deleted: Set<string>) {
  if (!previous || !current || current.id === unread || previous.senderIsMe !== current.senderIsMe) return false;
  for (const row of [previous, current]) {
    if (row.missedCall || row.attachment || row.reply || row.deletedAt || deleted.has(row.id)) return false;
  }
  // A message being sent joins its group at once, so the earlier bubble does not shrink a beat later when the
  // save lands. The earlier one must be saved, so an unconfirmed send never hides its own sending clock.
  if ('status' in previous && previous.status !== 'saved') return false;
  if ('status' in current && current.status === 'failed') return false;
  const before = new Date(previous.createdAt), after = new Date(current.createdAt);
  const gap = after.getTime() - before.getTime();
  return gap >= 0 && gap <= 3 * 60_000 && before.toDateString() === after.toDateString();
}

/** مسار التعارف: the ladder when the server offers it, otherwise the earlier propose-and-accept guide. */
function GuideFor(props: Parameters<typeof ConversationGuide>[0]) {
  return props.source.journey ? <JourneyLadderSheet {...props}/> : <ConversationGuide {...props}/>;
}

function ConversationGuide({ source, connection, close, onEnd, reviewExclusive, choose, hasDraft, openInsights, openFamily, onCompletion, onProgress }: {
  source: CommunitySource; connection: Connection; close: () => void; onEnd: () => void; reviewExclusive?: boolean;
  onProgress: (value: StepProgress) => void; choose: (text: string) => void; hasDraft: boolean; openInsights: () => void; openFamily?: () => void; onCompletion?: () => void;
}) {
  const [progress, setProgress] = useState<StepProgress | null>(null);
  const [otherConnections, setOtherConnections] = useState<Connection[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [exclusiveConsent, setExclusiveConsent] = useState(false);
  const [reviewCommitment, setReviewCommitment] = useState(Boolean(reviewExclusive));
  const [rewindConfirm, setRewindConfirm] = useState(false);
  const [savedStep,setSavedStep]=useState<{title:string;detail:string;quiet?:boolean}|null>(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true, sequence = 0;
    async function read() {
      if (!source.progress || document.hidden) return;
      const current = ++sequence;
      try {
        const [value, inbox] = await Promise.all([source.progress(connection.id), source.inbox().catch(() => null)]);
        if (active && current === sequence) { setProgress(value); setOtherConnections(inbox?.filter(item=>item.id!==connection.id) ?? null); setError(""); }
      } catch (e) {
        if (active && current === sequence) { setProgress(null); setError(messageFor(e)); }
      }
    }
    void read();
    const stop = source.watch(read);
    return () => { active = false; stop(); };
  }, [source, connection.id, retry]);
  useEffect(()=>{setExclusiveConsent(false);},[progress?.exclusiveId]);
  async function advance() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      if (progress && source.nextStep) {
        const next=await source.nextStep(connection.id, !progress.exclusive ? 1 : progress.stage + 1, !(progress.exclusive ? progress.mine : progress.consentMine), exclusiveConsent);
        setProgress(next);onProgress(next);
        setSavedStep(next.stage>progress.stage||!progress.exclusive&&next.exclusive ? {title:'اتفقتما على المرحلة الجديدة',detail:journeyStages[next.stage]+' · حُفظ اختياركما معًا.'} : (next.exclusive ? next.mine : next.consentMine) ? {title:'وصل اقتراحك',detail:'بانتظار موافقة الطرف الآخر. تبقى المرحلة الحالية كما هي.',quiet:true} : {title:'سُحب الاقتراح',detail:'يمكنك اقتراح الخطوة مجددًا عندما تكون مستعدًا.',quiet:true});
        setExclusiveConsent(false);
        setRetry(n => n + 1);
      }
    } catch (e) { setError(messageFor(e)); }
    finally { setBusy(false); }
  }
  async function decide(topic:'exclusive'|'step', action:'propose'|'accept'|'clear',stage?:number) {
    if(!source.journeyChoice||busy||!progress)return;
    setBusy(true);setError('');
    try {
      const next=await source.journeyChoice(connection.id,topic,action,topic==='exclusive'?progress.exclusiveId:progress.stepId,stage);
      setProgress(next);onProgress(next);setReviewCommitment(false);setExclusiveConsent(false);
      setSavedStep({title:action==='clear'?'سُحب الاتفاق أو الطلب':action==='accept'?'سُجّلت موافقتكما':'أُرسل اقتراحك',detail:action==='propose'?'بانتظار موافقة الطرف الآخر.':'حُدّث مسار التعارف.',quiet:true});
    } catch(e){setError(messageFor(e));}finally{setBusy(false);setRetry(n=>n+1);}
  }
  async function rewind(agree: boolean) {
    if(busy||!progress||!source.rewindStep)return;setBusy(true);setError("");
    try{const next=await source.rewindStep(connection.id,progress.stage,agree);setProgress(next);onProgress(next);setSavedStep({title:next.stage<progress.stage?'اتفقتما على العودة خطوة':agree?'أُرسل اقتراح العودة':'بقيتما في المرحلة الحالية',detail:next.stage<progress.stage?'المحادثة والمدة المتفق عليها محفوظتان.':agree?'لا تتغيّر المرحلة أو الحصرية قبل موافقة الطرف الآخر.':'يمكنكما مراجعة المسار لاحقًا.',quiet:true});setRewindConfirm(false);setRetry(n=>n+1);}catch(e){setError(messageFor(e));}finally{setBusy(false);}
  }
  const stages = journeyStages;
  const guideBody = useRef<HTMLDivElement>(null);
  const positionedDecision = useRef(false);
  useLayoutEffect(() => {
    if (!progress || positionedDecision.current) return;
    const target = progress.rewindPeer || progress.rewindMine ? 'rewind'
      : progress.consentPeer || progress.consentMine || reviewExclusive ? 'exclusive'
      : progress.peer || progress.mine ? 'step' : null;
    const heading = target && guideBody.current?.querySelector<HTMLElement>(`[data-journey-decision="${target}"]`);
    if (heading) {
      positionedDecision.current = true;
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'nearest'});
    }
  }, [progress, reviewExclusive]);
  const commitmentOpen = reviewCommitment || Boolean(progress?.consentMine || progress?.consentPeer);
  return <Sheet swipeToDismiss={!commitmentOpen && !rewindConfirm && !busy} title="مسار التعارف" onClose={() => { if (!busy) close(); }}>
    <div className="nf-journey-guide" ref={guideBody}>
    <MotionReveal className="nf-journey-current" distance={6} duration={280}>
      <span className="nf-journey-eyebrow">خطوة بخطوة، باتفاقكما</span>
      <h3>{progress ? stages[progress.stage] : 'مسار واضح لكما'}</h3>
      <p>{progress?.exclusive ? 'اخترتما التركيز على بعضكما. الترشيحات الأخرى متوقفة ما دام التعارف حصريًا.' : 'للحديث وجهة: اتفقا على الوقت والخطوة التالية. كل انتقال يحدث بموافقتكما.'}</p>
      {progress && <ol className="nf-journey-track" aria-label="مراحل التعارف">{stages.map((label,index)=><li key={label} aria-current={index===progress.stage?'step':undefined} data-complete={index < progress.stage || undefined}><span aria-hidden="true">{index < progress.stage ? <Check size={12}/> : ar.format(index+1)}</span><small>{label}</small></li>)}</ol>}
    </MotionReveal>
    {savedStep&&<SuccessNotice {...savedStep} close={()=>setSavedStep(null)}/>}
    {progress && <section className="nf-journey-next" aria-label="الخطوة القادمة">
      {!progress.exclusive && <>
        <h3 tabIndex={-1} data-journey-decision="exclusive">{progress.consentPeer && !progress.consentMine ? 'لديك طلب التزام حصري' : progress.consentMine ? 'اقتراحك بانتظار الموافقة' : 'عندما تختاران التركيز على بعضكما'}</h3>
        <p className="nf-journey-next-note">{progress.consentMine ? 'تبقى المرحلة الحالية كما هي حتى يوافق الطرف الآخر.' : progress.consentPeer ? 'راجع ما سيتغيّر قبل اتخاذ قرارك.' : 'اختيار الحصرية خطوة مستقلة عن الحديث الجاد حول الزواج.'}</p>
        {!commitmentOpen ? <MotionPressButton className="btn-primary" disabled={busy} onClick={()=>setReviewCommitment(true)}>{memberAr.reviewExclusive}<ChevronLeft size={16}/></MotionPressButton> : <div className="nf-journey-consent">
        <p>{memberAr.exclusiveEffect}</p>
        <p>تبقى السجلات محفوظة. يمكنك إنهاء هذا التعارف في أي وقت؛ المحادثات المغلقة لا تُفتح تلقائيًا.</p>
        {otherConnections !== null && <details className="nf-journey-closure"><summary>ما سيُغلق في حسابك <span>{ar.format(otherConnections.length)}</span><ChevronLeft size={14}/></summary>{otherConnections.length ? <ul>{otherConnections.map(item=><li key={item.id}>{item.person.alias} · {item.status==='accepted'?'محادثة قائمة':'طلب قيد الانتظار'}</li>)}</ul> : <p>لا توجد طلبات أو محادثات أخرى ظاهرة في حسابك حاليًا.</p>}<small>هذه معاينة لحالتك الحالية. يُطبّق الإغلاق على التعارفات الأخرى لدى الطرفين عند موافقتكما، وقد تتغير القائمة قبل ذلك.</small></details>}
        {!progress.consentMine && <label className="nf-journey-consent-check"><input type="checkbox" checked={exclusiveConsent} onChange={e => setExclusiveConsent(e.target.checked)} disabled={busy}/> <span>{memberAr.exclusiveConsent}</span></label>}
        <p className="nf-journey-consent-state">{progress.consentMine ? 'سُجّلت موافقتك. بانتظار الطرف الآخر.' : progress.consentPeer ? 'موافقتك الآن ستخفي ملفيكما من الاكتشاف وتغلق التعارفات والطلبات الأخرى.' : 'بعد موافقتكما يختفي ملفاكما من الاكتشاف وتُغلق التعارفات الأخرى.'}</p>
        <MotionPressButton className={progress.consentMine ? 'btn-secondary' : 'btn-primary'} disabled={busy || (!progress.consentMine && !exclusiveConsent)} onClick={() => source.journeyChoice ? void decide('exclusive',progress.consentMine?'clear':progress.consentPeer?'accept':'propose') : void advance()}>{progress.consentMine ? memberAr.withdrawExclusive : progress.consentPeer ? memberAr.acceptExclusive : memberAr.proposeExclusive}</MotionPressButton>
         {source.journeyChoice&&progress.consentPeer&&!progress.consentMine&&<button type="button" className="btn-text" disabled={busy} onClick={()=>void decide('exclusive','clear')}>رفض طلب الحصرية</button>}
        {!progress.consentMine&&!progress.consentPeer&&<button type="button" className="btn-text" disabled={busy} onClick={()=>{setReviewCommitment(false);setExclusiveConsent(false);}}>ليس الآن</button>}
        </div>}
      </>}
       {progress.exclusive && source.journeyChoice && <><p>يمكن لأي منكما سحب الحصرية. تبقى هذه المحادثة متاحة، ولا تُفتح المحادثات السابقة تلقائيًا.</p><button className="btn-secondary" disabled={busy} onClick={()=>void decide('exclusive','clear')}>سحب موافقتي على الحصرية</button></>}
      {progress.stage===2 && source.journeyChoice && <button className="btn-secondary" disabled={busy} onClick={()=>void decide('step','clear',2)}>سحب الموافقة على المرحلة العائلية</button>}
      {progress.exclusive && progress.stage === 2 && <><h3>بداية الخطوة العائلية</h3><p className="nf-journey-next-note">اتفقا على التفاصيل بالوتيرة المناسبة لكما.</p>{onCompletion&&<MotionPressButton className="btn-primary" onClick={onCompletion}>نحو بداية جديدة<ChevronLeft size={16}/></MotionPressButton>}</>}
      {(source.journeyChoice || progress.exclusive) && progress.stage < 2 && <>
        <h3 tabIndex={-1} data-journey-decision="step">{progress.mine ? 'اقتراحك بانتظار الموافقة' : progress.peer ? 'لديك طلب للخطوة التالية' : 'خطوتكما القادمة'}</h3>
        <p className="nf-journey-next-note">{progress.mine ? "تنتقلان للخطوة التالية بعد موافقة الطرف الآخر." : progress.peer ? "راجع الخطوة ووافق عندما تكون مستعدًا." : "يصل اقتراحك للطرف الآخر؛ لا تتغيّر المرحلة إلا باتفاقكما."}</p>
        <MotionPressButton className={progress.mine?'btn-secondary':'btn-primary'} disabled={busy} onClick={() => source.journeyChoice ? void decide('step', progress.mine?'clear':progress.peer?'accept':'propose',progress.stage+1) : void advance()}>{(progress.mine ? memberAr.withdrawStage : progress.peer ? memberAr.acceptStage : memberAr.proposeStage)[progress.stage + 1]}</MotionPressButton>
        {source.journeyChoice && progress.peer && !progress.mine && <button className="btn-text" disabled={busy} onClick={()=>void decide('step','clear',progress.stage+1)}>ليس الآن</button>}
      </>}
    </section>}
    {progress?.stage===2&&!progress.exclusive&&onCompletion&&<MotionPressButton className="nf-journey-tool" disabled={busy} onClick={onCompletion}><Heart size={19}/><span><strong>نحو بداية جديدة</strong><small>خيارات الاستمرار خارج التطبيق وخصوصية الحساب</small></span><ChevronLeft size={15}/></MotionPressButton>}
    {openFamily&&<MotionPressButton className="nf-journey-tool" disabled={busy} onClick={openFamily}><UsersRound size={19}/><span><strong>جسر الأهل</strong><small>راجعا الموافقات أولًا؛ لا تُرسل دعوة تلقائيًا.</small></span><ChevronLeft size={15}/></MotionPressButton>}
    {progress && progress.stage > 0 && source.rewindStep && <details className="nf-journey-option" open={rewindConfirm || Boolean(progress.rewindPeer || progress.rewindMine)} data-pending={progress.rewindPeer || undefined}>
      <summary data-journey-decision="rewind"><RotateCcw size={18}/><span><strong>مساحة لخطوة أهدأ</strong><small>{progress.rewindPeer ? "اقتراح عودة · بانتظار موافقتك" : progress.rewindMine ? "اقتراحك بانتظار الطرف الآخر" : "العودة مرحلة واحدة باتفاقكما"}</small></span><ChevronLeft size={15}/></summary><div className="nf-journey-option-content">
      {(rewindConfirm || progress.rewindPeer) && <p className="dr-rewind-warning">{memberAr.rewindEffect[progress.stage - 1]}</p>}
      {progress.rewindMine ? <button className="btn-secondary" disabled={busy} onClick={()=>void rewind(false)}>{memberAr.withdrawRewind}</button> : rewindConfirm || progress.rewindPeer ? <><button className="btn-secondary" disabled={busy} onClick={()=>void rewind(true)}>{(progress.rewindPeer ? memberAr.acceptRewind : memberAr.proposeRewind)[progress.stage-1]}</button><button className="btn-text" disabled={busy} onClick={()=>progress.rewindPeer ? void rewind(false) : setRewindConfirm(false)}>{progress.rewindPeer?memberAr.keepStage:"تراجع"}</button></> : <button className="btn-secondary" onClick={()=>setRewindConfirm(true)}>{memberAr.rewind}</button>}
    </div></details>}
    {error && <><Banner alert text={error}/><button className="btn-text" onClick={() => setRetry(n => n+1)}>إعادة المحاولة</button></>}
    <details className="nf-journey-option"><summary><MessageCircle size={18}/><span><strong>أفكار تساعد الحوار</strong><small>من توافقكما ومن تفاصيل الحياة</small></span><ChevronLeft size={15}/></summary><div className="nf-journey-option-content">
      <button type="button" className="btn-secondary" disabled={busy} onClick={openInsights}><Sparkles size={16}/> حديث أقرب · أفكار من توافقكما</button>
      {hasDraft && <p className="cm-step-note">أكمل مسودتك أو امسحها لاختيار سؤال.</p>}
      <details className="cm-practical-questions"><summary>مواضيع عملية قبل الخطوة القادمة</summary><p>اختارا موضوعًا يناسب وقتكما. يُضاف السؤال كمسودة لتراجعه قبل الإرسال.</p><div className="cm-step-buttons">{practicalQuestions.map(([title,text])=><button key={title} className="btn-secondary" disabled={busy||hasDraft} onClick={()=>choose(text)}><strong>{title}</strong><span>{text}</span></button>)}</div></details>
    </div></details>
    <div className="nf-journey-footer"><HelpButton topic="journey" label="كيف يعمل المسار؟"/>
    <button className="btn-text nf-journey-end" disabled={busy} onClick={onEnd}>إنهاء التعارف</button>
    </div></div>
  </Sheet>;
}

function ChatComposer({ outbox, composer, canSend, conversationAllowed, typing, onSubmit, name, children }: {
  outbox: ReturnType<typeof useThread>['outbox'];
  composer: RefObject<HTMLTextAreaElement | null>;
  canSend: boolean;
  conversationAllowed: boolean;
  typing: ReturnType<typeof useTyping>;
  onSubmit: (event: FormEvent) => void;
  name: string;
  children: ReactNode;
}) {
  const { draft, reply } = useSyncExternalStore(outbox.subscribe, outbox.read);
  useLayoutEffect(() => {
    const element = composer.current;
    if (!element) return;
    element.style.height = "0px";
    element.style.height = Math.min(element.scrollHeight, 110) + "px";
  }, [composer, draft]);
  return <div className="cm-chat-compose" data-nf-back-block={Boolean(draft || reply) || undefined}>
    {reply && <div className="cm-reply-draft" role="status"><Reply size={18} aria-hidden="true"/><div>
      <strong>رد على {reply.senderIsMe ? 'رسالتك' : name}</strong><span dir="auto">{reply.body}{reply.atSeconds != null && <> · <bdi dir="ltr">{voiceTimeLabel(reply.atSeconds)}</bdi></>}</span>
    </div><button type="button" className="icon-btn" aria-label="إلغاء الرد" onClick={() => outbox.replyTo()}><X size={18}/></button></div>}
    <div className="cm-composer-surface">
      {children}
      <form onSubmit={onSubmit}>
        <textarea
          ref={composer} aria-label="رسالتك" rows={1} maxLength={1000} dir="rtl" autoCorrect="on" spellCheck
          value={draft} placeholder={!conversationAllowed ? "اكتب مسودة" : reply ? "اكتب ردّك" : "اكتب رسالة"}
          aria-description={!conversationAllowed ? "تقدر تكتب مسودة الآن وترسلها بعد تفعيل الميثاق." : undefined}
          onChange={(e) => { outbox.write(e.target.value); if (e.target.value.trim()) typing.touch(); else typing.stop(); }}
          onBlur={typing.stop}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (e.metaKey || e.ctrlKey || window.matchMedia("(pointer: fine)").matches)) {
              e.preventDefault(); e.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <MotionPressButton type="submit" aria-label="إرسال الرسالة" onPointerDown={event => { if (document.activeElement === composer.current) event.preventDefault(); }} disabled={!draft.trim() || !canSend}><Send size={19} /></MotionPressButton>
      </form>
    </div>
    {draft.length > 850 && <span className="cm-count">{ar.format(draft.length)} / ١٠٠٠</span>}
  </div>;
}

export function Chat({
  source, connection, back, close, backLabel, pushOwner, viewerGender, onReported, onCompletion, onEnded, initialMessage, initialRoom, initialAgreement, initialAnalysis, initialJourney, initialStarter, openFeedback,
}: {
  initialStarter?:PublicStarterKey;
  initialMessage?:string;initialRoom?:string;initialAgreement?:boolean|number;initialAnalysis?:boolean|number;initialJourney?:boolean|number;openFeedback?:boolean; source: CommunitySource; connection: Connection; back: () => void; close: () => void; backLabel: string;
  pushOwner?:string|null;
  onReported?: () => void;
  onEnded?: (id:string) => void;
  viewerGender?: 'man'|'woman';
  onCompletion?: () => void;
}) {
  const voice = useVoiceCalls();
  const [safety, setSafety] = useState<SafetyAction | null>(null);
  const [safetyError, setSafetyError] = useState("");
  const [safetyBusy, setSafetyBusy] = useState(false);
  const [showLatest, setShowLatest] = useState(false);
  const [guide, setGuide] = useState<boolean|'exclusive'>(Boolean(initialJourney));
  useEffect(()=>{if(initialJourney)setGuide(true);},[initialJourney]);
  const [recording, setRecording] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pactRequest, setPactRequest] = useState(0);
  useEffect(() => { if (initialAgreement) setPactRequest(n => n + 1); }, [initialAgreement]);
  const [stampId, setStampId] = useState<string | null>(null);
  const [voiceSeek, setVoiceSeek] = useState<{ id: string; atSeconds: number } | null>(null);
  const [muted,setMuted]=useState<boolean|null>(null);
  const [muting,setMuting]=useState(false);
  const [muteError,setMuteError]=useState('');
  const [insightsOpen, setInsightsOpen] = useState(false);
  const thread = useThread(source, connection.id, Boolean(guide) || insightsOpen);
  const [deepOpen, setDeepOpen] = useState(Boolean(initialAnalysis));
  const [deepTimelineAt, setDeepTimelineAt] = useState<string | null>(null);
  const [deepTimelineSlot, setDeepTimelineSlot] = useState<HTMLSpanElement | null>(null);
  useEffect(() => { if(initialAnalysis) setDeepOpen(true); },[initialAnalysis]);
  const [chatHelp,setChatHelp]=useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [requestedStarter, setRequestedStarter] = useState(initialStarter);
  const [offeredStarter, setOfferedStarter] = useState<PublicStarterKey>();
  const starterKey = (['lifeTogether', 'valuesStatement', 'lookingFor', 'bio'] as const).find(key => connection.person[key]?.trim());
  const chatName = connection.person.familyManager ? `أسرة ${connection.person.alias}` : connection.person.alias;
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [familyOpen, setFamilyOpen] = useState(Boolean(initialRoom));
  useCapturePrivacy(profileOpen || (familyOpen && source.family) ? null : 'chat');
  useEffect(()=>{if(initialRoom)setFamilyOpen(true);},[initialRoom]);
  const [endMatch, setEndMatch] = useState<'general'|'pact'|'share'|null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<{id:string; submission:string} | null>(null);
  const [messageActionId, setMessageActionId] = useState<string | null>(null);
  const [messageActionAnchor, setMessageActionAnchor] = useState<HTMLElement | null>(null);
  const [copyFailedId, setCopyFailedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(0);
  useEffect(() => { if (!copied) return; const timer = window.setTimeout(() => setCopied(0), 1600); return () => clearTimeout(timer); }, [copied]);
  const [reactionError, setReactionError] = useState('');
  const messageActionHelp = useId();
  const [deleting, setDeleting] = useState(false), [deleteError, setDeleteError] = useState('');
  const [deletedIds, setDeletedIds] = useState<Set<string>>(() => new Set());
  const [pageHidden, setPageHidden] = useState(() => document.hidden);
  const privateHidden = pageHidden && nativePrivatePhoto();
  const [jumpToId, setJumpToId] = useState<string | null>(initialRoom?null:initialMessage??null);
  useEffect(()=>{if(initialMessage&&!initialRoom)setJumpToId(initialMessage);},[initialMessage,initialRoom]);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [replyNotice, setReplyNotice] = useState('');
  const [agreementSlot, setAgreementSlot] = useState<HTMLDivElement | null>(null);
  const [conversationAllowed, setConversationAllowed] = useState(!source.agreement);
  const [journey, setJourney] = useChatJourney(source, connection.id, !thread.accessDenied);
  const milestone = useJourneyMilestone(connection.id, journey);
  const exclusive = journey?.exclusive ?? connection.person.exclusive;
  const canDraft = thread.ready && !thread.accessDenied;
  const canSend = canDraft && conversationAllowed && thread.connectionState === 'online';
  const screen = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const composedId = useRef<string | undefined>(undefined);
  const atBottom = useRef(true);
  const anchor = useRef<{ id: string; offset: number } | null>(null);
  const viewAnchor = useRef<{ id: string; offset: number } | null>(null), viewFrame = useRef(0);
  useEffect(() => () => { if (viewFrame.current) cancelAnimationFrame(viewFrame.current); }, []);
  const lastRow = thread.rows.at(-1);
  const lastId = lastRow?.clientId || lastRow?.id;
  const lastReactions = lastRow?.reactions?.map(reaction => `${reaction.emoji}:${reaction.count}:${reaction.mine}`).join('|');
  const firstId = thread.rows[0]?.id;
  const replyDraft = thread.replyDraft;
  const reading = useChatReading(source, connection.id, log, atBottom, thread, canDraft && !profileOpen && !familyOpen);
  const typing = useTyping(source, connection.id, canSend && !profileOpen && !familyOpen && !recording && !libraryOpen && !deepOpen && !pageHidden);
  const profileIdentity = useRef<HTMLElement>(null);
  const profileFlight = useWeeklyCardTransition();
  const canMute=Boolean(pushOwner&&!pushOwner.startsWith('tester:')&&!connection.person.isDemo);
  useEffect(()=>{
    let active=true;
    if(!canMute||!pushOwner){setMuted(null);return;}
    void pushThreadMute(pushOwner,connection.id).then(value=>{if(active)setMuted(value.muted);},()=>{if(active)setMuted(null);});
    return()=>{active=false;};
  },[canMute,pushOwner,connection.id]);
  async function toggleThreadMute(){
    if(!canMute||!pushOwner||muting)return;
    setMuting(true);setMuteError('');
    try{setMuted((await pushThreadMute(pushOwner,connection.id,!muted)).muted);feedback('selection');}
    catch{setMuteError('لم يتغير كتم المحادثة. حاول مجددًا.');}
    finally{setMuting(false);}
  }
  useReadPosition(source, connection.id, log, thread.rows.filter(m => !m.missedCall && !m.senderIsMe).at(-1)?.id, reading.positioned && canDraft && !pageHidden && !safety && !guide && !profileOpen && !familyOpen && !endMatch && !toolsOpen && !insightsOpen && !deepOpen && !deleteTarget && !messageActionId && !libraryOpen, lastRow?.missedCall);
  function messagePermissions(msg: Message) {
    const status = 'status' in msg ? msg as Outgoing : undefined;
    const deleted = Boolean(msg.deletedAt) || deletedIds.has(msg.id);
    const saved = !status || status.status === 'saved';
    return { status, deleted,
      canCopy: canDraft && !deleted && !msg.attachment && !msg.missedCall && Boolean(msg.body.trim()),
      canReport: Boolean(source.reportIncident) && !msg.senderIsMe && saved,
      canReply: canDraft && !deleted && saved,
      canReact: Boolean(source.reactToMessage) && canSend && !deleted && saved,
      canDelete: Boolean(source.deleteMessage) && msg.senderIsMe && !deleted && saved && Date.now() - Date.parse(msg.createdAt) < 48 * 60 * 60 * 1000,
    };
  }
  const evidenceMessages = evidence ? thread.rows.filter(message => !message.missedCall) : [];
  const evidenceRow = evidence ? evidenceMessages.findIndex(m => m.id===evidence.id) : -1;
  const evidenceContext = evidenceRow<0 ? [] : [evidenceMessages[evidenceRow-1],evidenceMessages[evidenceRow+1]].filter((m):m is Message => !!m && !m.attachment && !m.deletedAt && !deletedIds.has(m.id) && (!('status' in m) || m.status==='saved'));
  const actionMessage = thread.rows.find(msg => msg.id === messageActionId);
  const actionPermissions = actionMessage ? messagePermissions(actionMessage) : null;
  const hasMessageActions = Boolean(actionPermissions?.canCopy || actionPermissions?.canReport || actionPermissions?.canReply || actionPermissions?.canDelete || actionPermissions?.canReact);
  useEffect(() => {
    if (messageActionId && (!hasMessageActions || privateHidden)) setMessageActionId(null);
  }, [messageActionId, hasMessageActions, privateHidden]);

  function openMessageActions(message: Message) {
    const permissions = messagePermissions(message);
    if (!permissions.canCopy && !permissions.canReport && !permissions.canReply && !permissions.canDelete && !permissions.canReact) return;
    const row = Array.from(log.current?.querySelectorAll<HTMLElement>('[data-server-id]') ?? [])
      .find(element => element.dataset.serverId === message.id);
    setMessageActionAnchor(row?.querySelector<HTMLElement>('.cm-bubble') ?? null);
    setCopyFailedId(null);
    feedback('selection'); setMessageActionId(message.id);
  }

  async function copyMessage(message: Message, button: HTMLButtonElement) {
    if (document.hidden || !messagePermissions(message).canCopy) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message.body);
      } else {
        // Keep the fallback inside the active modal so the composer and draft stay untouched.
        const field = document.createElement('textarea');
        field.value = message.body;
        field.readOnly = true;
        field.tabIndex = -1;
        field.style.cssText = 'position:fixed;inset:0 auto auto 0;opacity:0;pointer-events:none';
        (button.closest('dialog') ?? document.body).append(field);
        try {
          field.focus({ preventScroll: true });
          field.select();
          field.setSelectionRange(0, field.value.length);
          if (!document.execCommand('copy')) throw new Error('Copy unavailable');
        } finally {
          field.remove();
          button.focus({ preventScroll: true });
        }
      }
    } catch {
      setCopyFailedId(message.id);
      return;
    }
    setMessageActionId(current => current === message.id ? null : current);
    setCopied(Date.now());
    feedback('success');
  }

  async function chooseReaction(message: Message, reaction: ReactionEmoji | null) {
    if (!messagePermissions(message).canReact || thread.pendingReactionIds.has(message.id)) return;
    setReactionError(''); setMessageActionId(null); feedback('selection');
    try { await thread.reactToMessage(message.id, reaction); }
    catch { setReactionError('لم يُحفظ التفاعل. اضغط مطولًا على الرسالة للمحاولة مجددًا.'); }
  }

  useEffect(() => {
    const hide = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, []);
  useEffect(() => {
    if (replyDraft && (deletedIds.has(replyDraft.id) || thread.rows.some(message => message.id === replyDraft.id && message.deletedAt))) thread.outbox.replyTo();
  }, [thread.rows, replyDraft, thread.outbox, deletedIds]);
  async function deleteForEveryone() {
    if (!deleteTarget || deleting || !source.deleteMessage) return;
    setDeleting(true); setDeleteError('');
    try {
      await source.deleteMessage(connection.id, deleteTarget);
      setDeletedIds(previous => new Set([...previous, deleteTarget]));
      if (thread.outbox.read().reply?.id === deleteTarget) thread.outbox.replyTo();
      setDeleteTarget(null); thread.refresh();
    } catch (cause) { setDeleteError(messageFor(cause)); }
    finally { setDeleting(false); }
  }
  const onDeepNotice = useCallback(() => {
    if (atBottom.current && log.current) log.current.scrollTop = log.current.scrollHeight;
    else setShowLatest(true);
  }, []);
  const onDeepTimelineChange = useCallback((at: string | null) => {
    setDeepTimelineAt(current => current === at ? current : at);
  }, []);
  function scrollToLatest() {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
    atBottom.current = true;
    setShowLatest(false);
  }
  useLayoutEffect(() => {
    if (!screen.current) return;
    const keepLatestVisible = () => {
      if (reading.positioned && atBottom.current && log.current) log.current.scrollTop = log.current.scrollHeight;
    };
    const unlock = lockChatViewport(screen.current, keepLatestVisible);
    const observer = new ResizeObserver(keepLatestVisible);
    if (log.current) observer.observe(log.current);
    return () => { observer.disconnect(); unlock(); };
  }, [profileOpen, familyOpen, conversationAllowed, reading.positioned]);
  useLayoutEffect(() => {
    if (!reading.positioned) return;
    if (atBottom.current) scrollToLatest();
    else if (lastId) setShowLatest(true);
  }, [lastId, profileOpen, conversationAllowed]);
  useLayoutEffect(() => {
    if (reading.positioned && atBottom.current) scrollToLatest();
  }, [replyDraft?.id, lastReactions, reading.firstUnreadId]);
  // Until older history is opened the thread keeps the latest page, so a new message can drop the oldest
  // row off the top. Keep the first visible message where the reader left it when rows leave the top.
  useLayoutEffect(() => {
    const element = log.current, saved = viewAnchor.current;
    if (!element || !saved || atBottom.current || anchor.current || thread.loadingOlder) return;
    const row = Array.from(element.querySelectorAll<HTMLElement>("[data-row-id]")).find((el) => el.dataset.rowId === saved.id);
    if (!row) return;
    const delta = (row.querySelector('.cm-bubble') ?? row).getBoundingClientRect().top - element.getBoundingClientRect().top - saved.offset;
    if (Math.abs(delta) >= 1) element.scrollTop += delta;
  }, [firstId]);
  useLayoutEffect(() => {
    const saved = anchor.current;
    if (saved && !thread.loadingOlder && log.current) {
      const previous = Array.from(log.current.querySelectorAll<HTMLElement>("[data-row-id]")).find((el) => el.dataset.rowId === saved.id);
      // Anchor the bubble, not the row: the row's grouping margin and day label change once older messages join it.
      if (previous) log.current.scrollTop += (previous.querySelector('.cm-bubble') ?? previous).getBoundingClientRect().top - saved.offset;
      anchor.current = null;
    }
  }, [firstId, thread.loadingOlder]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const body = thread.outbox.read().draft.trim();
    if (!canSend || !body || body.length > 1000) return;
    typing.stop();
    atBottom.current = true;
    composedId.current = thread.outbox.enqueue(body);
    composer.current?.focus({ preventScroll: true });
  }
  const addProfileQuote = useCallback((key: PublicStarterKey, confirm = false) => {
    if (!canSend || recording) return;
    const excerpt = publicStarterExcerpt(connection.person, key);
    if (!excerpt) { setReplyNotice('تغيّر هذا الجزء من الملف. تقدر ترجع للملف وتختار غيره.'); return; }
    const {draft, reply} = thread.outbox.read();
    const quote = `«${excerpt}»\n`;
    if (!draft.startsWith(quote)) {
      if ((draft || reply) && !confirm) { setOfferedStarter(key); return; }
      if (quote.length + draft.length > 1000) { setReplyNotice('ما فيه مساحة للاقتباس. اختصر المسودة وجرّب مرة ثانية.'); return; }
      thread.outbox.write(quote + draft);
    }
    setOfferedStarter(undefined);
    setReplyNotice('');
    requestAnimationFrame(() => {
      const field = composer.current;
      field?.focus({preventScroll:true});
      field?.setSelectionRange(field.value.length, field.value.length);
    });
  }, [canSend, recording, connection.person, thread.outbox]);
  useEffect(() => {
    if (requestedStarter && canSend && !recording && !profileOpen) {
      setRequestedStarter(undefined);
      addProfileQuote(requestedStarter);
    }
  }, [requestedStarter, canSend, recording, profileOpen, addProfileQuote]);
  // A question chosen in the compatibility reading or the deep analysis lands in the composer, never sent on its own.
  const [pendingPrompt, setPendingPrompt] = useState<string>();
  useEffect(() => {
    if (!pendingPrompt || profileOpen || !canSend || recording) return;
    setPendingPrompt(undefined);
    const { draft } = thread.outbox.read();
    const text = pendingPrompt.trim();
    if (draft.includes(text)) return;
    const next = draft.trim() ? `${draft.trimEnd()}\n${text}` : text;
    if (next.length > 1000) { setReplyNotice('ما فيه مساحة للسؤال. اختصر المسودة وجرّب مرة ثانية.'); return; }
    thread.outbox.write(next);
    requestAnimationFrame(() => composer.current?.focus({ preventScroll: true }));
  }, [pendingPrompt, profileOpen, canSend, recording, thread.outbox]);

  function chooseConversationPrompt(text: string) {
    const current = thread.outbox.read();
    if (!canSend || recording || current.draft || current.reply || !text.trim() || text.length > 1000) return;
    thread.outbox.write(text);
    setInsightsOpen(false);
    setGuide(false);
    requestAnimationFrame(() => composer.current?.focus({ preventScroll: true }));
  }
  function chooseReply(msg: Message, atSeconds?: number) {
    if (!canDraft || msg.deletedAt || deletedIds.has(msg.id) || ('status' in msg && msg.status !== 'saved')) return;
    thread.outbox.replyTo({ id: msg.id, senderIsMe: msg.senderIsMe,
      ...(msg.attachment?.kind === 'audio' && atSeconds !== undefined ? {atSeconds} : {}),
      body: msg.attachment ? (msg.attachment.kind === 'photo' ? msg.attachment.viewOnce ? 'صورة لمرة واحدة' : 'صورة' : 'رسالة صوتية') : msg.body.slice(0,240) });
    setReplyNotice('');
    composer.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!jumpToId || !log.current || !thread.ready || thread.loading) return;
    const row = Array.from(log.current.querySelectorAll<HTMLElement>('[data-server-id]')).find(el => el.dataset.serverId === jumpToId);
    if (row) {
      atBottom.current = false;
      log.current.scrollTop += row.getBoundingClientRect().top - log.current.getBoundingClientRect().top - 20;
      row.focus({ preventScroll: true });
      setHighlightId(jumpToId); setJumpToId(null); setReplyNotice('');
    } else if (!thread.loadingOlder) {
      if (thread.hasOlder && !thread.error) void thread.older();
      else { setReplyNotice('الرسالة الأصلية غير متاحة في السجل الحالي.'); setJumpToId(null); }
    }
  }, [jumpToId, firstId, thread.ready, thread.loading, thread.loadingOlder, thread.hasOlder, thread.error, thread.older]);
  useEffect(() => {
    if (!highlightId) return;
    const timer = window.setTimeout(() => setHighlightId(null), 2200);
    return () => clearTimeout(timer);
  }, [highlightId]);
  function rememberView() {
    const element = log.current;
    if (!element) return;
    const box = element.getBoundingClientRect();
    const row = document.elementFromPoint(box.left + box.width / 2, box.top + 12)?.closest<HTMLElement>('[data-row-id]');
    const bubble = row && element.contains(row) ? row.querySelector('.cm-bubble') ?? row : null;
    viewAnchor.current = row?.dataset.rowId && bubble ? { id: row.dataset.rowId, offset: bubble.getBoundingClientRect().top - box.top } : null;
  }
  function earlier() {
    const element = log.current;
    if (thread.loadingOlder || !element) return;
    const top = element.getBoundingClientRect().top;
    const first = Array.from(element.querySelectorAll<HTMLElement>("[data-row-id]")).find(row => row.getBoundingClientRect().bottom > top);
    if (first?.dataset.rowId) {
      atBottom.current = false;
      anchor.current = { id: first.dataset.rowId, offset: (first.querySelector('.cm-bubble') ?? first).getBoundingClientRect().top };
    }
    void thread.older();
  }
  async function moderate(reason: string, allowSafetyScreen=false,contextIds?:string[]) {
    if (!safety || safetyBusy) return;
    setSafetyBusy(true);
    setSafetyError("");
    try {
      if (safety === 'report' && evidence && source.reportIncident) await source.reportIncident(connection.id,evidence.id,reason,evidence.submission,allowSafetyScreen,contextIds);
      else await source.act(connection.id, safety, reason || undefined);
      feedback('success');
      thread.outbox.clear();
      if (safety === 'report') onReported?.();
      close();
    } catch (e) {
      setSafetyError(messageFor(e));
    } finally {
      setSafetyBusy(false);
    }
  }
  const askInChat = canSend && !recording ? (text: string) => { typing.stop(); setDeepOpen(false); setPendingPrompt(text); if (profileOpen) returnToChat(); } : undefined;
  function returnToChat() {
    const origin = profileIdentity.current?.querySelector<HTMLElement>('.mp-portrait');
    const swap = () => {
      flushSync(() => setProfileOpen(false));
      const button = screen.current?.querySelector<HTMLButtonElement>('.cm-chat-person');
      button?.focus({ preventScroll: true });
      return button?.querySelector<HTMLElement>('.cm-avatar') ?? null;
    };
    if (origin) profileFlight(origin, swap); else swap();
  }
  function openPartnerProfile(origin: HTMLButtonElement) {
    reading.remember(); typing.stop();
    const swap = () => { flushSync(() => setProfileOpen(true)); return profileIdentity.current?.querySelector<HTMLElement>('.mp-portrait') ?? null; };
    const avatar = origin.querySelector<HTMLElement>('.cm-avatar');
    if (avatar && (connection.person.isDemo || !source.profileVisible)) profileFlight(avatar, swap); else swap();
    void source.noteProfileOpen?.(connection.person.id).catch(() => {});
  }
  function openFamily() { reading.remember(); typing.stop(); setFamilyOpen(true); }
  if (profileOpen) return <AskInChat.Provider value={askInChat}><MotionReveal distance={10} fromOpacity={1} axis="x" duration={280}><Profile source={source} person={connection.person} identity={profileIdentity} connectionId={connection.id} onAsk={canSend && !recording ? key => { setRequestedStarter(key); returnToChat(); } : undefined} back={returnToChat} backText="العودة للمحادثة"/></MotionReveal></AskInChat.Provider>;
  if (familyOpen && source.family) return <FamilyBridgePanel initialRoom={initialRoom} initialMessage={initialMessage} source={source} connectionId={connection.id} name={connection.person.alias} onBack={() => { setFamilyOpen(false); requestAnimationFrame(() => screen.current?.querySelector<HTMLButtonElement>('.cm-guide-button')?.focus()); }}/>;
  const deepEventIndex = deepTimelineIndex(thread.rows, deepTimelineAt);
  const deepTimelineMarker = <span key="deep-analysis-timeline" ref={setDeepTimelineSlot} style={{ display: 'contents' }}/>;
  const deepTimelineNode = conversationAllowed && !thread.accessDenied && !connection.person.isDemo
    ? <DeepCompatibility key={`deep:${connection.id}`} source={source.deepAnalysis} watch={source.watch} connectionId={connection.id} peerName={connection.person.alias} open={deepOpen} onNoticeChange={onDeepNotice} onTimelineChange={onDeepTimelineChange} timelineTarget={deepTimelineSlot}
      onOpenChange={value => { typing.stop(); setDeepOpen(value); }} sheet={content => <Sheet title="تحليل وُدَين المعمّق" className="wd-deep-sheet" onClose={() => setDeepOpen(false)}>{content}</Sheet>}/>
    : null;
  return (
    <section className="cm-chat" ref={screen} data-conversation-id={connection.id} data-private-hidden={privateHidden || undefined}>
      {privateHidden && <div className="cm-chat-privacy-cover" aria-label="المحادثة مخفية أثناء مغادرة التطبيق"><LockKeyhole size={32}/><span>خصوصيتكما أولًا</span></div>}
      <header className="cm-chat-head">
        <h1 className="mi-sr-only" tabIndex={-1}>محادثة مع {chatName}</h1>
        <button data-nf-back={!recording && !privateHidden && !thread.hasDraft && !replyDraft || undefined} className="icon-btn cm-chat-back" onClick={() => { reading.rememberConversation(); typing.stop(); back(); }} aria-label={backLabel}><ChevronRight size={22} /></button>
        <button type="button" className="cm-chat-person" aria-label={`عرض ملف ${connection.person.alias}${connection.person.familyManager ? '، التواصل مع ' + connection.person.familyManager : ''}`} onClick={event => openPartnerProfile(event.currentTarget)}>
          <PersonAvatar person={connection.person} source={source} className="cm-avatar" />
          <span className="cm-chat-person-copy"><strong>{connection.person.familyManager
            ? <><span className="wd-family-chat-name"><bdi>{connection.person.alias}</bdi></span><span className="wd-family-chat-compact"><bdi>{connection.person.alias}</bdi><span>بإدارة {connection.person.familyManager}</span></span></>
            : chatName} <VerifiedBadge claims={connection.person.manualVerifications} compact interactive={false}/> {exclusive && <ExclusiveBadge/>}</strong>
            <small>{connection.person.familyManager && <span className="wd-family-chat-contact"><UsersRound size={13} aria-hidden="true"/>مع {connection.person.familyManager}</span>}
              {typing.peerTyping ? <span className="cm-typing" role="status">{connection.person.familyManager ? 'جارٍ الكتابة' : 'يكتب الآن'}<span className="cm-typing-dots" aria-hidden="true"><i/><i/><i/></span></span> : !connection.person.familyManager && <>{journey && source.progress ? <span className="cm-chat-stage-name">{journeyStages[Math.min(2,Math.max(0,journey.stage))]}</span> : 'عرض الملف'}<ChevronLeft size={11} aria-hidden="true"/></>}</small>
          </span>
        </button>
        {voice && <CallPermissionButton source={source} connection={connection} disabled={voice.occupied || !canSend || recording} onCall={() => voice.start(connection)}/>}
        {source.progress && conversationAllowed && !thread.accessDenied && <button type="button" className="cm-journey-chip" aria-haspopup="dialog" data-yours={journeyNext(journey, connection.person.alias).yours || undefined}
          aria-label={`مسار التعارف${journeyNext(journey, connection.person.alias).yours ? '، بانتظار ردّك' : ''}`} onClick={() => setGuide(true)}><Route size={15} aria-hidden="true"/><span>المسار</span></button>}
        <button className="cm-guide-button" aria-label="خيارات المحادثة" aria-haspopup="dialog" onClick={() => setToolsOpen(true)}><MoreHorizontal size={21}/></button>
      </header>

      <div className="cm-chat-stage">
        {conversationAllowed && !thread.accessDenied && (exclusive || journey?.exclusiveId) && <button type="button" className="cm-chat-exclusive-status" aria-haspopup="dialog" onClick={() => setGuide(true)}>
          {exclusive ? <CheckCheck size={15} aria-hidden="true"/> : <Clock3 size={14} aria-hidden="true"/>}
          <span>{exclusive ? 'اتفقتما على التعارف الحصري' : journey?.consentMine ? 'طلب الحصرية بانتظار الموافقة' : 'لديك طلب تعارف حصري'}</span>
          <ChevronLeft size={13} aria-hidden="true"/>
        </button>}
        {!thread.accessDenied && <ThreadConnection state={thread.connectionState} retry={thread.refresh}/>}
        <div ref={setAgreementSlot} className="cm-agreement-slot"/>
        <div
          ref={log} className="cm-chat-log" data-wd-scroll="" data-has-messages={thread.rows.length > 0 || undefined} role="log" tabIndex={0} aria-label="رسائل المحادثة" aria-live="polite" aria-relevant="additions"
          onScroll={(e) => {
            const el = e.currentTarget;
            if (!viewFrame.current) viewFrame.current = requestAnimationFrame(() => { viewFrame.current = 0; rememberView(); });
            atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            if (atBottom.current) setShowLatest(false);
          }}
          onLoadCapture={()=>{if(atBottom.current && reading.positioned && log.current) log.current.scrollTop=log.current.scrollHeight;}}
        >
          {thread.loading && !thread.ready && !thread.error && <CommunitySkeleton variant="messages" label="جارٍ تحميل المحادثة…"/>}
          {thread.ready && !reading.positioned && <p className="cm-reading-restore mi-sr-only" role="status">جارٍ الوصول إلى موضع القراءة…</p>}
          {(replyNotice || jumpToId) && <p className="cm-reply-notice" role="status">{jumpToId ? 'جارٍ الوصول إلى الرسالة الأصلية…' : replyNotice}</p>}
          {reactionError && <div className="cm-reaction-error" role="alert"><span>{reactionError}</span><button type="button" aria-label="إغلاق تنبيه التفاعل" onClick={() => setReactionError('')}><X size={16}/></button></div>}
          {thread.error && (thread.accessDenied || thread.connectionState === 'online') && <div className="cm-chat-error" data-empty={!thread.rows.length || undefined}><Banner alert text={thread.error} />
            <button className="btn-text" onClick={thread.refresh}>إعادة تحميل المحادثة</button>
            {!thread.ready && <button className="btn-text" onClick={back}>{backLabel}</button>}</div>}
          {thread.hasOlder && <button className="cm-history" disabled={thread.loadingOlder} onClick={earlier}>
            {thread.loadingOlder ? "جارٍ تحميل الرسائل…" : "تحميل رسائل أقدم"}</button>}
          {conversationAllowed && thread.ready && !thread.rows.length && <div className="cm-first-message">
            {starterKey ? <div className="cm-profile-starter">
              <small>من ملف {connection.person.alias}</small>
              <blockquote dir="auto">«{publicStarterExcerpt(connection.person, starterKey)}»</blockquote>
              <button type="button" className="cm-first-starter" disabled={!canSend} onClick={() => addProfileQuote(starterKey)}><MessageCircle size={15}/> اسأل عن هالنقطة <ChevronLeft size={13}/></button>
            </div> : <><Sculpture scene="communication" className="cm-starter-sculpture"/>
            <h2>كل بداية، حديث</h2>
            <p>{connection.person.familyManager ? `ابدأ الحديث مع العائلة بسؤال عن ${connection.person.alias}.` : `مساحة لك ولـ${connection.person.alias}. ابدأ بتحية، أو بسؤال يفتح باب المعرفة.`}</p>
            <button type="button" className="cm-first-starter" disabled={!canSend} onClick={() => setInsightsOpen(true)}><Sparkles size={14}/> فكرة لبداية الحديث <ChevronLeft size={13}/></button></>}
          </div>}
          {thread.ready && !thread.hasOlder && thread.rows.length > 0 && <ChatOpening person={connection.person} source={source} since={thread.rows[0].createdAt}/>}
          {thread.rows.map((msg, i) => {
            const day = messageDay(msg.createdAt);
            const newDay = day && (i === 0 || day !== messageDay(thread.rows[i - 1].createdAt));
            if (msg.missedCall) {
              const when = new Date(msg.createdAt);
              const today = new Date();
              const yesterday = new Date(today);
              yesterday.setDate(today.getDate() - 1);
              const date = when.toDateString() === today.toDateString() ? 'اليوم' : when.toDateString() === yesterday.toDateString() ? 'أمس' : day;
              const eventNode = <div key={msg.id} data-row-id={msg.id} data-server-id={msg.id} className="cm-missed-call-row">
                {newDay && <div className="cm-chat-day"><span>{day}</span></div>}
                <div className="cm-missed-call">
                  <Phone size={17} aria-hidden="true"/>
                  <span>{msg.senderIsMe ? 'مكالمة صادرة بلا رد' : 'مكالمة فائتة'} <time dateTime={msg.createdAt}>{date}، {callTime.format(when)}</time></span>
                  <button type="button" disabled={!canDraft || recording} onClick={() => composer.current?.focus()}>إرسال رسالة</button>
                </div>
              </div>;
              return i === deepEventIndex ? [deepTimelineMarker, eventNode] : eventNode;
            }
            const { status, deleted, canReply, canDelete, canReact, canReport, canCopy } = messagePermissions(msg);
            const key = (msg.senderIsMe && msg.clientId) || msg.id;
            const read = msg.readByPeer || Boolean(msg.readAt);
            const joined = i !== deepEventIndex && groupedTexts(thread.rows[i-1], msg, reading.firstUnreadId, deletedIds);
            const continues = i+1 !== deepEventIndex && groupedTexts(msg, thread.rows[i+1], reading.firstUnreadId, deletedIds);
            const messageNode = <div className="cm-message-row" data-joined={joined || undefined} data-continues={continues || undefined} data-show-time={stampId === msg.id || undefined} data-row-id={key} data-server-id={msg.id} data-reply-highlight={highlightId === msg.id || undefined} data-actions-open={messageActionId === msg.id || undefined} tabIndex={-1} key={key}>
              {newDay && <div className="cm-chat-day"><span>{day}</span></div>}
              {msg.id === reading.firstUnreadId && <div className="cm-unread-divider" role="separator" aria-label="رسائل لم تقرأها"><span>رسائل لم تقرأها</span></div>}
              <SwipeReply disabled={!canReply} onReply={() => chooseReply(msg)} actionsDisabled={!canCopy && !canReport && !canReply && !canDelete && !canReact}
                actionLabel={(msg.senderIsMe ? 'رسالة منك' : 'رسالة من ' + chatName) + (day ? '، ' + time.format(new Date(msg.createdAt)) : '')} actionDescriptionId={messageActionHelp}
                onHold={() => openMessageActions(msg)} onTap={continues ? () => setStampId(id => id === msg.id ? null : msg.id) : undefined}>
              <div className="cm-bubble-stack" data-reacted={!deleted && !!msg.reactions?.length || undefined} data-self={msg.senderIsMe || undefined}>
              <div className={"cm-bubble" + (msg.senderIsMe ? " self" : "") + (status?.status === "failed" ? " failed" : "")}
                data-composed={msg.senderIsMe && msg.clientId === composedId.current && composedId.current ? "" : undefined}>
                {!deleted && msg.reply && <button type="button" className="cm-reply-quote" aria-label="الانتقال إلى الرسالة الأصلية" onClick={() => { setReplyNotice(''); atBottom.current = false; setJumpToId(msg.reply!.id); setVoiceSeek(msg.reply!.atSeconds != null && !msg.reply!.deletedAt && !deletedIds.has(msg.reply!.id) ? {id:msg.reply!.id,atSeconds:msg.reply!.atSeconds} : null); }}>
                  <strong>{msg.reply.senderIsMe ? 'أنت' : chatName}</strong><span dir="auto">{msg.reply.deletedAt || deletedIds.has(msg.reply.id) ? "تم حذف هذه الرسالة" : <>{msg.reply.body}{msg.reply.atSeconds != null && <> · <bdi dir="ltr">{voiceTimeLabel(msg.reply.atSeconds)}</bdi></>}</>}</span>
                </button>}
                {deleted ? <p className="cm-deleted-message"><Ban size={16}/>تم حذف هذه الرسالة</p> : msg.attachment ? <MessageMedia source={source} requestId={connection.id} attachment={msg.attachment} senderIsMe={msg.senderIsMe} localFile={status?.localFile} onReplyAt={canReply ? seconds => chooseReply(msg, seconds) : undefined} seekTo={voiceSeek?.id === msg.id ? voiceSeek : undefined}/> : <p dir="auto" data-wd-message-text={canCopy ? 'available' : 'restricted'}>{msg.body}</p>}
                <div className="cm-message-meta">
                  <time dateTime={msg.createdAt}>{day ? time.format(new Date(msg.createdAt)) : ""}</time>
                  {!deleted && msg.senderIsMe && (status?.status === "sending" ?
                    <span role="img" aria-label="جارٍ الإرسال"><Clock3 size={12} aria-hidden="true"/>{msg.attachment && <span className="cm-receipt-label"> جارٍ الإرسال</span>}</span> :
                    status?.status !== "failed" && <span role="img" data-receipt={read ? 'read' : msg.deliveredAt ? 'delivered' : 'sent'} aria-label={read ? 'قُرئت' : msg.deliveredAt ? 'تم التسليم' : 'أُرسلت'}>
                      {read || msg.deliveredAt ? <CheckCheck size={14} aria-hidden="true"/> : <Check size={13} aria-hidden="true"/>}
                      <span className="cm-receipt-label">{read ? 'قُرئت' : msg.deliveredAt ? 'تم التسليم' : 'أُرسلت'}</span></span>)}
                </div>
              </div>
              {!deleted && <MessageReactions reactions={msg.reactions} self={msg.senderIsMe} name={chatName}
                pending={thread.pendingReactionIds.has(msg.id)} disabled={!canReact}
                open={() => openMessageActions(msg)} />}
              </div>
              </SwipeReply>
              {status?.status === "failed" && <div className="cm-message-retry" role="status">
                <span>{status.error}</span><button disabled={!canSend} onClick={() => { composer.current?.focus({preventScroll:true}); thread.outbox.retry(status.clientId); }}><RotateCcw size={13} /> إعادة الإرسال</button>
                {status.localFile && <button onClick={() => thread.outbox.discardAttachment(status.clientId)}>إزالة المرفق</button>}
              </div>}
            </div>;
            return i === deepEventIndex ? [deepTimelineMarker, messageNode] : messageNode;
          })}
          {deepEventIndex === thread.rows.length && deepTimelineMarker}
          {source.reportChatScreenshot&&!connection.person.isDemo&&<ChatScreenshotNotice key={'screenshot-'+connection.id} source={source} requestId={connection.id}/>}
          <AskInChat.Provider value={askInChat}>{deepTimelineNode}</AskInChat.Provider>
      {conversationAllowed && !thread.accessDenied && connection.person.isDemo && source.profileReading
        ? <AskInChat.Provider value={askInChat}><DemoDeepReading key={connection.id} person={connection.person} read={source.profileReading} watch={source.watch} open={deepOpen && !privateHidden} onClose={()=>setDeepOpen(false)}/></AskInChat.Provider>
        : null}
        </div>
        <div className="cm-copy-toast" role="status" aria-live="polite">{copied ? <span key={copied}><Check size={15} aria-hidden="true"/>تم نسخ النص</span> : null}</div>
        {showLatest && <MotionPressButton className="cm-jump" onClick={scrollToLatest}><ArrowDown size={15} />{connection.unreadCount ? `${ar.format(connection.unreadCount)} رسالة جديدة` : 'أحدث الرسائل'}</MotionPressButton>}
      </div>
      {source.conversationPilot && <div className="cm-chat-feedback">
        <ConversationPilotFeedback requestId={connection.id} respond={source.conversationPilot}
          expanded={openFeedback} showUnavailable={openFeedback} resumeChat={()=>composer.current?.focus()}/>
      </div>}
      {offeredStarter && canSend && <div className="cm-starter-offer" role="group" aria-label="اقتباس من الملف">
        <button type="button" onClick={() => addProfileQuote(offeredStarter, true)}><MessageCircle size={15}/>أضف الاقتباس لمسودتي</button>
        <button type="button" aria-label="تجاهل الاقتباس" onClick={() => setOfferedStarter(undefined)}><X size={15}/></button>
      </div>}
      {canDraft && <ChatComposer outbox={thread.outbox} composer={composer} canSend={canSend} conversationAllowed={conversationAllowed}
        typing={typing} onSubmit={submit} name={chatName}>
        <ChatMediaComposer source={source} disabled={!canSend} callActive={Boolean(voice?.occupied)} onRecording={setRecording} onSend={draft => {
          atBottom.current = true;
          composedId.current = draft.clientId;
          thread.outbox.enqueueMedia(draft.blob, draft.kind, draft.clientId, draft.duration, draft.viewOnce);
        }}/>
      </ChatComposer>}
      <div className="cm-chat-plan" data-ready>
        {conversationAllowed && source.progress && !source.agreement && <JourneySummary progress={journey} name={connection.person.alias} open={() => setGuide(true)}/>}
        {agreementSlot && !thread.accessDenied && isLadder(journey) && milestone.seen && createPortal(<JourneyMilestone ladder={journey} seen={milestone.seen} onDone={milestone.done} onOpen={() => { milestone.done(); setGuide(true); }}/>, agreementSlot)}
        {agreementSlot && !thread.accessDenied && <ConversationAgreement peerAlias={connection.person.alias} noticeSlot={agreementSlot} hasHistory={thread.rows.length > 0} journeyStage={source.progress ? journey?.stage ?? null : undefined} openDetails={pactRequest} journeyLine={source.progress ? detail => <JourneySummary progress={journey} name={connection.person.alias} detail={detail} open={() => setGuide(!journey?.exclusive && (journey?.consentMine || journey?.consentPeer) ? 'exclusive' : true)}/> : undefined} onEnd={()=>setEndMatch('pact')} onJourney={()=>setGuide('exclusive')} onFamilyContact={source.shareFamilyContact && source.familyContactAvailable?.(connection.id)!==false?()=>setEndMatch('share'):undefined} source={source} requestId={connection.id} onAllowed={setConversationAllowed}/>}
        <button className="cm-end-visible" type="button" aria-label="إنهاء التعارف" onClick={()=>setEndMatch('general')}><LogOut size={14} aria-hidden="true"/><span>إنهاء<span className="cm-end-context"> التعارف</span></span></button>
      </div>
      <span id={messageActionHelp} className="cm-message-action-help">اضغط مطولًا على الرسالة لعرض خياراتها، ومنها نسخ النص، أو انقر بزر الفأرة الأيمن. من لوحة المفاتيح اضغط Enter أو Shift مع F10. يمكنك أيضًا سحب الرسالة للرد.</span>
      {actionMessage && hasMessageActions && !privateHidden && <MessageFocus anchor={messageActionAnchor} self={actionMessage.senderIsMe}
        selectableText={actionPermissions?.canCopy ? actionMessage.body : undefined}
        label={actionMessage.attachment ? actionMessage.attachment.kind === 'photo' ? actionMessage.attachment.viewOnce ? 'صورة لمرة واحدة' : 'صورة' : 'رسالة صوتية' : actionMessage.body}
        onClose={() => setMessageActionId(null)}
        reactions={actionPermissions?.canReact ? <ReactionPicker reactions={actionMessage.reactions} pending={thread.pendingReactionIds.has(actionMessage.id)} choose={reaction => void chooseReaction(actionMessage, reaction)}/> : undefined}>
          <div className="cm-message-action-list">
            {actionPermissions?.canCopy && <MotionPressButton aria-label="نسخ النص" onClick={event => void copyMessage(actionMessage, event.currentTarget)}><span>نسخ النص</span><Copy size={18} aria-hidden="true"/></MotionPressButton>}
            {actionPermissions?.canReply && <MotionPressButton aria-label="الرد على الرسالة" onClick={() => { flushSync(() => setMessageActionId(null)); chooseReply(actionMessage); }}><span>رد</span><Reply size={19} aria-hidden="true"/></MotionPressButton>}
            {!actionMessage.senderIsMe && source.reportIncident && <MotionPressButton className="cm-message-action-report" aria-label="الإبلاغ عن هذه الرسالة" onClick={()=>{setMessageActionId(null);setEvidence({id:actionMessage.id,submission:crypto.randomUUID()});setSafetyError('');setSafety('report');}}><span>إبلاغ</span><Flag size={18} aria-hidden="true"/></MotionPressButton>}
            {actionPermissions?.canDelete && <MotionPressButton className="cm-message-action-delete" aria-label="حذف لدى الجميع" onClick={() => { setMessageActionId(null); setDeleteError(''); setDeleteTarget(actionMessage.id); }}><span>حذف لدى الجميع</span><Trash2 size={18} aria-hidden="true"/></MotionPressButton>}
            {actionPermissions?.canCopy && copyFailedId === actionMessage.id && <p className="cm-copy-error" role="alert">تعذّر نسخ النص. حاول مرة أخرى.</p>}
          </div>
      </MessageFocus>}
      {insightsOpen && <Sheet swipeToDismiss title="حديث أقرب" onClose={() => setInsightsOpen(false)}><ChatInsights fit={connection.person.compatibilityLocked ? undefined : connection.person.fit} name={connection.person.alias} disabled={!canSend || recording} hasDraft={thread.hasDraft || Boolean(replyDraft)} usedMessages={thread.rows.filter(message => !message.deletedAt && !deletedIds.has(message.id) && !message.attachment && (!('status' in message) || message.status === 'saved')).map(message => message.body)} choose={chooseConversationPrompt}/></Sheet>}
      {libraryOpen && <ChatLibrary source={source} requestId={connection.id} name={connection.person.alias} onClose={() => setLibraryOpen(false)} onJump={id => { setLibraryOpen(false); atBottom.current = false; setJumpToId(id); }} />}
      {deleteTarget && <Sheet title="حذف الرسالة للجميع" onClose={() => { if (!deleting) setDeleteTarget(null); }}>
        <div className="cm-delete-confirm"><span className="cm-delete-emblem"><Trash2 size={25}/></span><p>تُحذف الرسالة ومرفقها من المحادثة لدى الطرفين، وتظهر مكانها عبارة «تم حذف هذه الرسالة».</p><small>متاح لرسائلك خلال ٤٨ ساعة من الإرسال. قد يكون الطرف الآخر شاهدها أو حفظ نسخة منها بالفعل.</small></div>
        {deleteError && <Banner alert text={deleteError}/>}
        <button type="button" className="btn-primary" disabled={deleting} onClick={() => void deleteForEveryone()}>{deleting ? 'جارٍ الحذف…' : 'حذف لدى الجميع'}</button>
        <button type="button" className="btn-text" disabled={deleting} onClick={() => setDeleteTarget(null)}>الاحتفاظ بالرسالة</button>
      </Sheet>}
      {toolsOpen && <Sheet swipeToDismiss className="cm-chat-options-sheet" title="خيارات المحادثة" onClose={() => setToolsOpen(false)}>
        <div className="cm-chat-tools">
          {canMute&&<button disabled={muting||muted===null} onClick={()=>void toggleThreadMute()}>{muted?<Volume2 size={20}/>:<VolumeX size={20}/>}<span><strong>{muted?'إلغاء كتم المحادثة':'كتم إشعارات المحادثة'}</strong><small>{muted?'ستصلك الرسائل الجديدة على جهازك.':'تبقى الرسائل داخل وُدَين من دون تنبيه على الجهاز.'}</small></span><ChevronLeft size={16}/></button>}
          {source.searchMessages && <button disabled={!canDraft} onClick={() => { setToolsOpen(false); setLibraryOpen(true); }}><Search size={20}/><span><strong>البحث والوسائط</strong><small>رسائلكما، الصور، والتسجيلات الصوتية</small></span><ChevronLeft size={16}/></button>}
          <button disabled={!conversationAllowed || thread.accessDenied} onClick={() => { setToolsOpen(false); typing.stop(); setDeepOpen(true); }}><img className="wd-deep-menu-mark" src="/brand/wudayn-emblem-v2.png" width="24" height="24" alt=""/><span><strong>تحليل وُدَين المعمّق</strong><small>طلب تحليل شخصيتكما أو متابعة تحليل سابق</small></span><ChevronLeft size={16}/></button>
          <button disabled={!conversationAllowed} onClick={() => { setToolsOpen(false); setInsightsOpen(true); }}><Sparkles size={20}/><span><strong>حديث أقرب</strong><small>ما يجمعكما وما يستحق الحديث، في سؤال</small></span><ChevronLeft size={16}/></button>
          <button onClick={()=>{setToolsOpen(false);setChatHelp(true);}}><MessageCircle size={20}/><span><strong>دليل المحادثة</strong><small>علامات الرسائل، الصور، والصوت والمكالمات</small></span><ChevronLeft size={16}/></button>
          <button onClick={() => { setToolsOpen(false); setGuide(true); }}><Sparkles size={20}/><span><strong>مسار التعارف</strong><small>مراجعة المراحل والالتزام بينكما</small></span><ChevronLeft size={16}/></button>
          {source.agreement && <button onClick={() => { setToolsOpen(false); setPactRequest(n => n + 1); }}><Clock3 size={20}/><span><strong>ميثاق التعارف</strong></span><ChevronLeft size={16}/></button>}
          {source.family&&<button onClick={() => { setToolsOpen(false); openFamily(); }}><UsersRound size={20}/><span><strong>جسر الأهل</strong><small>دعوة الأهل إلى محادثة منفصلة بموافقتكما</small></span><ChevronLeft size={16}/></button>}
          <button onClick={() => { setToolsOpen(false); setSafety('report'); }}><Flag size={20}/><span><strong>{memberAr.reportBlock}</strong><small>إرسال بلاغ للمراجعة</small></span><ChevronLeft size={16}/></button>
          <button onClick={() => { setToolsOpen(false); setSafety('block'); }}><Ban size={20}/><span><strong>{memberAr.block}</strong><small>إيقاف التواصل مع هذا العضو</small></span><ChevronLeft size={16}/></button>
        </div>
        {muteError&&<p className="form-error" role="alert">{muteError}</p>}
      </Sheet>}
      {endMatch && <PactDecisionSheet mode={endMatch==='share'?'share':'close'} initialContext={endMatch==='pact'?'pact':'general'} source={source} connection={connection} viewerGender={viewerGender} dismiss={()=>setEndMatch(null)}
        onClosed={()=>{thread.outbox.clear();onEnded?.(connection.id);close();}}/>}
      {chatHelp&&<HelpCenter initialTopic="chat" close={()=>setChatHelp(false)}/>}
      {safety && <SafetySheet evidence={!!evidence} contextRows={evidenceContext} action={safety} apply={moderate} busy={safetyBusy} error={safetyError}
        close={() => { if (!safetyBusy) { setSafety(null); setEvidence(null); setSafetyError(""); } }}/>}
      {guide && <GuideFor source={source} connection={connection} onProgress={setJourney} hasDraft={thread.hasDraft || Boolean(replyDraft) || !canSend || recording} onCompletion={onCompletion}
        openInsights={() => { setGuide(false); setInsightsOpen(true); }}
        openFamily={source.family?()=>{setGuide(false);openFamily();}:undefined}
        close={() => setGuide(false)} reviewExclusive={guide==='exclusive'} onEnd={()=>{setGuide(false);setEndMatch(guide==='exclusive'?'pact':'general');}}
        choose={chooseConversationPrompt}/>}
    </section>
  );
}

const categories = [
  { id: "all", label: "الكل" },
  { id: "incoming", label: "واردة" },
  { id: "outgoing", label: "مرسلة" },
  { id: "accepted", label: "المحادثات" },
] as const;
type Category = (typeof categories)[number]["id"];
const requestScrollMemory = new WeakMap<CommunitySource, Map<string, number>>();
function Requests({
  source, pushOwner, viewerGender,
  onChatChange,
  onMutual, compatibilityUpdates, onCompatibilityRead, curatedUpdate, onCuratedUpdate,
  openConversation,
  openMessage,
  openRoom,openAgreement,openAnalysis,openJourney,openInterest,openUpdate,openStarter,
  openRequest, foregroundActivity,
  onConversationOpened,
  conversations = false,
  matches = false,
  initialRequest,
  onCompletion,
  discoveryUnavailable = false,
  onBrowse,
  onMatches,
}: {
  pushOwner?: string | null;
  viewerGender?: 'man'|'woman';
  source: CommunitySource;
  onChatChange: (chat: boolean) => void;
  onMutual?: (connection: Connection) => void;
  compatibilityUpdates?: CompatibilityUpdate[];
  onCompatibilityRead?: (id:string,key:string)=>void;
  curatedUpdate?: {id:string;name:string;at:string};
  onCuratedUpdate?:()=>void;
  openConversation?: string;
  openMessage?: string;
  openRoom?:string;openAgreement?:boolean;openAnalysis?:boolean;openJourney?:boolean;openInterest?:string;
  foregroundActivity?: 'request' | 'visit';
  openRequest?: string;
  openUpdate?: (update:PushOpen)=>void|Promise<void>;
  onConversationOpened: () => void;
  conversations?: boolean;
  matches?: boolean;
  openStarter?: PublicStarterKey;
  initialRequest?: RequestEntry;
  onCompletion?: () => void;
  discoveryUnavailable?: boolean;
  onBrowse: () => void;
  onMatches?: () => void;
}) {
  const {premium,upgrade}=useMembershipAccess();
  // Keep the entry while the inbox fetch resolves; its parent consumes the handoff on mount.
  const [messageTarget,setMessageTarget]=useState<{connection:string;message?:string;room?:string;agreement?:number;analysis?:number;journey?:number;starter?:PublicStarterKey}|null>(null);
  const [entry] = useState(initialRequest);
  const initialRequestId = entry?.id;
  const [list, setList] = useState<Connection[]>([]);
  const [selected, setSelected] = useState<string | null>(initialRequestId ?? null);
  const [declineTarget, setDeclineTarget] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState<DeclineReason>();
  const [chat, setChat] = useState(false);
  const [feedbackTarget, setFeedbackTarget] = useState<string | null>(null);
  const [filter, setFilter] = useState<Category>("all");
  const [query, setQuery] = useState("");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [visitPerson, setVisitPerson] = useState<PublicPerson | null>(null);
  const [endedFeedback, setEndedFeedback] = useState<string | null>(null);
  const exitFeedback = endedFeedback && source.conversationPilot && <ConversationPilotFeedback key={endedFeedback}
    requestId={endedFeedback} respond={source.conversationPilot} resumeChat={()=>{}}/>;
  const [reportSent, setReportSent] = useState<'local'|'sent'|null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recoverable, setRecoverable] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 6500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const [busy, setBusy] = useState(false);
  const [allowRematch, setAllowRematch] = useState(false);
  const [confirm, setConfirm] = useState<
    "decline" | "cancel" | SafetyAction | null
  >(null);
  const [actionError, setActionError] = useState("");
  const [removeTarget, setRemoveTarget] = useState<string | null>(null);
  const sequence = useRef(0);
  const acting = useRef(false);
  const navigation = useRef(0);
  const memoryKey = matches ? 'matches' : conversations ? 'chats' : 'notifications';
  const listScroll = useRef(requestScrollMemory.get(source)?.get(memoryKey) ?? 0);
  useLayoutEffect(() => {
    if (!loading && !selected && !visitPerson) window.scrollTo({ top:listScroll.current, behavior:'instant' });
  }, [loading, selected, visitPerson]);
  useEffect(() => {
    if (loading || selected || visitPerson) return;
    const remember = () => {
      listScroll.current = window.scrollY;
      let positions = requestScrollMemory.get(source);
      if (!positions) { positions = new Map(); requestScrollMemory.set(source, positions); }
      positions.set(memoryKey, listScroll.current);
    };
    window.addEventListener('scroll', remember, {passive:true});
    return () => window.removeEventListener('scroll', remember);
  }, [source, memoryKey, loading, selected, visitPerson]);
  const focusedInitial = useRef<string | null>(null);
  const pendingRead = useRef<Promise<void> | null>(null);
  const loadedRows = useRef<Connection[]>([]);
  const inboxReadSucceeded = useRef(false);
  const dirty = useRef(false);
  const refresh = useCallback(() => {
    if (pendingRead.current) { dirty.current = true; return pendingRead.current; }
    const seq = sequence.current;
    const read = async () => {
      do {
        dirty.current = false;
        try {
          const received = await source.inbox();
          const rows = discoveryUnavailable ? received.filter(row => row.status === 'accepted') : received;
          if (seq !== sequence.current) return;
          inboxReadSucceeded.current = true;
          loadedRows.current = rows;
          discardClosedDrafts(source, new Set(rows.filter((row) => row.status === "accepted").map((row) => row.id)));
          setList(rows);
          setError("");
          setRecoverable(false);
          setSelected((current) => current && rows.some((row) => row.id === current) ? current : null);
        } catch (e) {
          if (seq !== sequence.current) return;
          setError(messageFor(e));
          setRecoverable(canRetryRead(e));
          inboxReadSucceeded.current = false;
          if (denied(e)) {
            discardClosedDrafts(source, new Set());
            loadedRows.current = [];
            setList([]); setSelected(null); setConfirm(null); setChat(false);
          }
        } finally {
          if (seq === sequence.current) setLoading(false);
        }
      } while (dirty.current && seq === sequence.current);
    };
    pendingRead.current = read().finally(() => {
      if (seq === sequence.current) pendingRead.current = null;
    });
    return pendingRead.current;
  }, [source, discoveryUnavailable]);
  useReadRecovery(recoverable, refresh, source);
  useEffect(() => {
    void refresh();
    const unwatch = source.watch(refresh);
    return () => {
      navigation.current++;
      sequence.current++;
      pendingRead.current = null;
      unwatch();
    };
  }, [refresh]);
  const item = list.find((c) => c.id === selected);
  const inChat = !!item && item.status === "accepted" && chat;
  useCapturePrivacy(item || (visitPerson && !conversations) ? null : matches ? 'profile' : 'chat');
  useLayoutEffect(() => {
    if (!initialRequestId || item?.id !== initialRequestId || inChat || focusedInitial.current === initialRequestId) return;
    const heading = document.querySelector<HTMLElement>(".mp-profile h1");
    if (heading) {
      focusedInitial.current = initialRequestId;
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [initialRequestId, item?.id, inChat]);
  useEffect(() => {
    onChatChange(inChat);
    return () => onChatChange(false);
  }, [inChat, onChatChange]);
  useEffect(() => {
    const targetId = openConversation || openRequest;
    if (!targetId) return;
    let active = true;
    let retryTimer:number|undefined;
    const intent = ++navigation.current;
    async function resolveIntent(retries=2) {
      if (foregroundActivity==='visit') {
        try {
          const rows=await source.notifications?.();
          if(!active||intent!==navigation.current)return;
          const visit=rows?.find(row=>row.id===targetId&&row.kind==='profile_visit'&&!row.readAt);
          if(visit){
            setSelected(null);setChat(false);setActionError('');setNotice('');setVisitPerson(visit.person);
            void source.readNotifications?.([visit.id]).catch(()=>{});
            void source.noteProfileOpen?.(visit.person.id).catch(()=>{});
            window.scrollTo({top:0,behavior:'instant'});
          }else setNotice('لم تعد هذه الزيارة متاحة.');
        }catch{if(!active||intent!==navigation.current)return;setNotice('تعذّر فتح الزيارة. حاول مجددًا من الإشعارات.');}
        onConversationOpened();
        return;
      }
      await refresh();
      if (!active || intent!==navigation.current) return;
      if (!inboxReadSucceeded.current && retries>0) {
        retryTimer=window.setTimeout(()=>void resolveIntent(retries-1),400);
        return;
      }
      if (!inboxReadSucceeded.current) {
        setNotice('تعذّر فتح الإشعار. حاول مرة أخرى بعد استعادة الاتصال.');
        onConversationOpened();
        return;
      }
      const target = loadedRows.current.find(row => row.id === targetId && (openConversation ? row.status === "accepted" : foregroundActivity==='request'
        ? row.status==='pending' && row.direction==='incoming' && (!row.expiresAt || Date.parse(row.expiresAt)>Date.now())
        : ["pending", "accepted"].includes(row.status)));
      if (target) {
        if (foregroundActivity==='request') markViewedRequest(source,target);
        setVisitPerson(null);
        setMessageTarget({connection:target.id,message:openMessage,room:openRoom,starter:openStarter,agreement:openAgreement?intent:undefined,analysis:openAnalysis?intent:undefined,journey:openJourney?intent:undefined});
        setSelected(target.id);
        setChat(Boolean(openConversation));
        setActionError("");
        window.scrollTo(0, 0);
      } else {
        setNotice('لم يعد هذا النشاط متاحًا.');
      }
      onConversationOpened();
    }
    void resolveIntent();
    return () => { active = false; window.clearTimeout(retryTimer); };
  }, [openConversation, openRequest, foregroundActivity, openMessage, openRoom, openAgreement, openAnalysis, openJourney, openStarter, source, refresh, onConversationOpened]);
  useLayoutEffect(() => {
    if (inChat) document.querySelector<HTMLElement>(".cm-chat-head h1")?.focus({ preventScroll: true });
  }, [inChat]);
  const closeDetail = () => {
    navigation.current++;
    setSelected(null);
    setChat(false);
    setConfirm(null);
    setActionError("");
    void refresh();
  };
  function enterChat(id: string, origin: Element | null, justAccepted = false, openFeedback = false, starter?:PublicStarterKey) {
    const intent = ++navigation.current;
    chatHandoff(origin, () => {
      if (intent !== navigation.current) return;
      setMessageTarget(starter ? {connection:id, starter} : null);
      setFeedbackTarget(openFeedback ? id : null);
      if (justAccepted) setList(rows => rows.map(row => row.id === id ? { ...row, status: "accepted" } : row));
      setSelected(id);
      setChat(true);
      setActionError("");
      setNotice("");
      window.scrollTo(0, 0);
    }, () => ({
      marker: document.querySelector(origin?.matches("svg") ? ".cm-chat-head h1 + span svg" : ".cm-chat-head .cm-avatar"),
      focus: document.querySelector<HTMLElement>(".cm-chat-head h1"),
    }));
  }
  function fromProfile(id: string, justAccepted: boolean, starter?:PublicStarterKey) {
    const avatar = document.querySelector(".mp-profile .mp-portrait");
    const rect = avatar?.getBoundingClientRect();
    const mark = rect && rect.top >= 0 && rect.bottom <= innerHeight ? avatar :
      document.querySelector(".cm-detail-actions [data-chat-entry] svg");
    enterChat(id, mark, justAccepted, false, starter);
  }
  function leaveChat() {
    if (!item) { closeDetail(); return; }
    const id = item.id;
    chatHandoff(document.querySelector(".cm-chat-head .cm-avatar"), closeDetail, () => {
      window.scrollTo(0, listScroll.current);
      const row = document.querySelector<HTMLElement>('[data-request-row="' + CSS.escape(id) + '"]');
      row?.scrollIntoView({ block: "nearest" });
      // التوافقات rows carry the ringed portrait; older request rows the plain avatar.
      return { marker: row?.querySelector(".mo-portrait-link, .mo-request-avatar, .cm-avatar") ?? null,
        focus: row ?? document.querySelector<HTMLElement>(".cm-view .cm-title h1") };
    });
  }
  async function act(
    action: "accept" | "decline" | "cancel" | SafetyAction,
    reason?: string,
    target?: Connection,
  ) {
    const request = target ?? item;
    if (!request || acting.current || (discoveryUnavailable && request.status === 'pending')) return;
    acting.current = true;
    const intent = navigation.current;
    setBusy(true);
    setActionError("");
    try {
      await source.act(request.id, action, reason || undefined, allowRematch);
      if (intent !== navigation.current) return;
      feedback('success');
      setConfirm(null);
      setDeclineTarget(null);
      setRemoveTarget(null);
      if (action === "accept") {
        setList(rows => rows.map(row => row.id === request.id ? { ...row, status: "accepted" } : row));
        if(onMutual){
          const accepted=(await source.inbox()).find(row=>row.id===request.id&&row.status==='accepted');
          if(intent!==navigation.current)return;
          onMutual(accepted || {...request,status:'accepted'});
        }
        void refresh();
      } else {
        if (action === 'report') setReportSent(request.person.isDemo?'local':'sent');
        if (action === 'cancel' && request.status === 'accepted') setEndedFeedback(request.id);
        setSelected(null);
        setChat(false);
        setList((previous) => previous.filter((c) => c.id !== request.id));
        setNotice(
          action === "report"
            ? ""
            : action === "block"
              ? "تم حظر العضو."
              : "أُغلق الطلب.",
        );
        await refresh();
      }
    } catch (e) {
      if (intent === navigation.current) setActionError(messageFor(e));
      await refresh();
    } finally {
      acting.current = false;
      setBusy(false);
    }
  }
  // Chat list: the agreed stage of each open conversation, one batched read.
  const acceptedKey = conversations ? list.filter(row => row.status === "accepted").map(row => row.id).join(",") : "";
  const manyConversations = conversations && list.filter(row => row.status === "accepted").length > 2;
  const [feedSummary, setFeedSummary] = useState<string | null>(null);
  const [stages, setStages] = useState<Map<string, StepProgress>>(() => new Map());
  useEffect(() => {
    if (!acceptedKey) return;
    let live = true;
    readAlertProgress(source, list.filter(row => row.status === "accepted")).then(next => { if (live) setStages(next); }, () => {});
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, acceptedKey]);
  if (inChat && item)
    return (
      <Chat
        key={item.id}
        pushOwner={pushOwner}
        viewerGender={viewerGender}
        initialRoom={messageTarget?.connection===item.id?messageTarget.room:undefined}
        initialStarter={messageTarget?.connection===item.id?messageTarget.starter:undefined}
        initialAnalysis={messageTarget?.connection===item.id&&messageTarget.analysis}
        initialJourney={messageTarget?.connection===item.id&&messageTarget.journey}
        initialAgreement={messageTarget?.connection===item.id&&messageTarget.agreement}
        openFeedback={feedbackTarget===item.id}
        initialMessage={messageTarget?.connection===item.id?messageTarget.message:undefined}
        source={item.person.isDemo?source.demoInteractions??source:source}
        onCompletion={onCompletion}
        onReported={()=>setReportSent(item.person.isDemo?'local':'sent')}
        onEnded={setEndedFeedback}
        connection={item}
        back={leaveChat}
        close={closeDetail}
        backLabel={conversations ? "العودة للمحادثات" : matches ? "العودة للتوافقات" : "العودة للإشعارات"}
      />
    );
  if (item)
    return (
      <Profile source={item.person.isDemo?source.demoInteractions??source:source} person={item.person} connectionId={item.status==='accepted'?item.id:undefined} onAsk={item.status==='accepted'?key=>fromProfile(item.id,false,key):undefined} back={closeDetail} backText={matches?'التوافقات':'الإشعارات'} featured={entry?.id === item.id && entry.featured} primary={<>
        {actionError && <Banner alert text={actionError} />}
        {item.status === 'pending' && <RequestWaiting connection={item}/>}
        {item.status === "accepted" ? (
          <button className="btn-primary" data-chat-entry="" onClick={() => fromProfile(item.id, false)}>
            <MessageCircle size={19} /> {memberAr.openChat} <ArrowLeft className="mp-action-arrow" size={17}/>
          </button>
        ) : item.direction === "incoming" ? (
          <>
            <p className="cm-help">
              <LockKeyhole size={15} /> بعد قبول الطلب، تبدأ المراسلة عند الموافقة على شروط التعارف ومدته.
            </p>
            <button
              className="btn-primary"
              data-chat-entry=""
              disabled={busy}
              onClick={() => void act("accept")}
            >
              <Check size={19} /> {busy?'جارٍ قبول الطلب…':memberAr.acceptRequest}
            </button>
            <button
              className="btn-text"
              disabled={busy}
              onClick={() => setConfirm("decline")}
            >
              <CircleMinus size={16}/> {memberAr.declineRequest}
            </button>
          </>
        ) : (
          <>
            <p className="cm-help">طلبك بانتظار ردّ الطرف الآخر.</p>
            <button
              className="btn-secondary"
              disabled={busy}
              onClick={() => {setAllowRematch(false);setConfirm("cancel");}}
            >
              <RotateCcw size={16}/> {memberAr.cancelRequest}
            </button>
          </>
        )}
      </>}>
        <div className="cm-safety">
          <button disabled={busy} onClick={() => setConfirm("report")}>
            <Flag size={15} /> {memberAr.reportBlock}
          </button>
          <button disabled={busy} onClick={() => setConfirm("block")}>
            <Ban size={15} /> {memberAr.block}
          </button>
        </div>
        {(confirm === "report" || confirm === "block") && (
          <SafetySheet
            action={confirm}
            apply={(reason) => void act(confirm, reason)}
            busy={busy}
            error={actionError}
            close={() => {
              if (!busy) setConfirm(null);
            }}
          />
        )}
        {(confirm === "decline" || confirm === "cancel") && (
          <Sheet
            title={confirm === "decline" ? "الاعتذار عن الطلب؟" : "سحب الطلب؟"}
            onClose={() => {
              if (!busy) setConfirm(null);
            }}
          >
            <p>سيُغلق طلب التعارف.</p>
            {confirm==='decline'&&<DeclineReasonChoice value={declineReason} change={setDeclineReason} disabled={busy}/>}
            {confirm==='cancel'&&<RematchChoice checked={allowRematch} change={setAllowRematch} disabled={busy}/>}
            {actionError && <Banner alert text={actionError} />}
            <button
              className="btn-primary"
              disabled={busy}
              onClick={() => void act(confirm, confirm === 'decline' ? declineReason : undefined)}
            >
              تأكيد
            </button>
          </Sheet>
        )}
      </Profile>
    );
  if (visitPerson && !conversations) {
    const existing = list.find(row => row.person.id === visitPerson.id);
    const unavailable = discoveryUnavailable || (!existing && (visitPerson.eligible===false || visitPerson.atCapacity || visitPerson.viewerAtCapacity));
    const openOrRequest = async () => {
      if (acting.current || unavailable) return;
      acting.current = true;
      setBusy(true); setActionError('');
      const intent = navigation.current;
      const show = (connection: Connection) => {
        if (intent !== navigation.current) return;
        setVisitPerson(null); setSelected(connection.id); setChat(connection.status === 'accepted');
        setNotice(''); window.scrollTo(0, 0);
      };
      try {
        if (existing) { show(existing); return; }
        if (!premium) { upgrade(); return; }
        const id = await source.request(visitPerson.id);
        feedback('success');
        await refresh();
        const connection = loadedRows.current.find(row => row.id === id);
        if (connection) show(connection);
        else if (intent === navigation.current) setActionError('أُرسل الطلب. حدّث الإشعارات لعرض حالته.');
      } catch (error) {
        // A retry after a lost response opens the server's existing request.
        await refresh();
        const connection = loadedRows.current.find(row => row.person.id === visitPerson.id);
        if (connection) show(connection);
        else if (intent === navigation.current) setActionError(messageFor(error));
      } finally { acting.current = false; setBusy(false); }
    };
    return <Profile source={source} person={existing?.person ?? visitPerson} connectionId={existing?.status==='accepted'?existing.id:undefined} onAsk={existing?.status==='accepted'?key=>fromProfile(existing.id,false,key):undefined} back={() => { navigation.current++; setVisitPerson(null); setActionError(''); }} backText="العودة للإشعارات" primary={<>
      {actionError && <Banner alert text={actionError}/>}
      <button className="btn-primary" disabled={busy || unavailable} onClick={() => void openOrRequest()}>
        {!existing && <AddPersonMark/>}
        {busy ? 'جارٍ فتح الطلب…' : existing?.status === 'accepted' ? memberAr.openChat : existing ? 'عرض طلب التعارف' : unavailable ? 'طلب التعارف غير متاح حاليًا' : premium ? memberAr.request : 'اشترك وابدأ التعارف'}
      </button>
      {!existing && !unavailable && <p className="cm-help">يفتح قبول الطرف الآخر محادثة خاصة بينكما.</p>}
    </>}/>;
  }
  const closingConnection=removeTarget && list.find(row=>row.id===removeTarget && row.status==='accepted');
  if (matches) return <>
    {exitFeedback}
    {actionError && <Banner alert text={actionError}/>}
    {notice && <Banner text={notice}/>}
    <MatchesOverview source={source} connections={list} loading={loading} error={error}
    busy={busy || Boolean(discoveryUnavailable)}
    onAccept={id=>{const row=list.find(row=>row.id===id&&row.status==='pending'&&row.direction==='incoming');if(row)void act('accept',undefined,row);}}
    onDecline={id=>{setActionError('');setDeclineTarget(id);}}
    onRemove={id=>{if(!busy&&list.some(row=>row.id===id&&row.status==='accepted')){setActionError('');setAllowRematch(false);setRemoveTarget(id);}}}
    onRetry={()=>void refresh()} onBrowse={onBrowse}
    onProfile={id=>{listScroll.current=window.scrollY;navigation.current++;flushSync(()=>{setSelected(id);setChat(false);setActionError('');setNotice('');});window.scrollTo({top:0,behavior:'instant'});}}
    onConversation={(id,origin)=>{listScroll.current=window.scrollY;enterChat(id,origin);}}/>
    {closingConnection && <PactDecisionSheet key={closingConnection.id} mode="close" source={closingConnection.person.isDemo?source.demoInteractions??source:source}
      connection={closingConnection} viewerGender={viewerGender} dismiss={()=>setRemoveTarget(null)} onClosed={()=>{
        setRemoveTarget(null);setEndedFeedback(closingConnection.id);setList(rows=>rows.filter(row=>row.id!==closingConnection.id));
        setNotice('انتهى التعارف.');void refresh();
      }}/>}
    {declineTarget && list.some(row=>row.id===declineTarget&&row.status==='pending'&&row.direction==='incoming') && <Sheet title="رفض طلب التعارف؟" onClose={()=>{if(!busy)setDeclineTarget(null);}}>
      <p>سيُغلق طلب التعارف.</p>
      <DeclineReasonChoice value={declineReason} change={setDeclineReason} disabled={busy}/>
      {actionError && <Banner alert text={actionError}/>}
      <button className="btn-primary" disabled={busy || Boolean(discoveryUnavailable)} onClick={()=>{const row=list.find(row=>row.id===declineTarget&&row.status==='pending'&&row.direction==='incoming');if(row)void act('decline',declineReason,row);}}>{busy?'جارٍ إغلاق الطلب…':'تأكيد الرفض'}</button>
    </Sheet>}
  </>;
  if (!conversations) return <section className="screen-content cm-view cm-notifications-view">
    <header className="cm-header"><Brand /><BarTitle title="الإشعارات" chip={feedSummary}/></header>
    {exitFeedback}
    {reportSent && <ReportReceipt demo={reportSent==='local'} close={()=>setReportSent(null)}/>}
    {notice && <Banner text={notice}/>}
    <NotificationFeed onSummary={setFeedSummary} compatibilityUpdates={compatibilityUpdates} onCompatibilityRead={onCompatibilityRead} curatedUpdate={curatedUpdate} onCuratedUpdate={onCuratedUpdate} pushOwner={pushOwner} openUpdate={openUpdate} initialInterest={openInterest} onIntentOpened={onConversationOpened} source={source} connections={list} loading={loading} error={error} onBrowse={onBrowse} onRetry={()=>void refresh()}
      onProfile={person => { setVisitPerson(person); void source.noteProfileOpen?.(person.id).catch(() => {}); }}
      onConversation={(id, openFeedback) => { if (list.some(row => row.id === id && row.status === 'accepted')) enterChat(id, null, false, openFeedback); else setNotice('هذا التعارف لم يعد متاحًا.'); }}
      onRequest={id => { listScroll.current = window.scrollY; navigation.current++; setSelected(id); setChat(false); setActionError(''); setNotice(''); window.scrollTo(0,0); }} />
    {error && <button className="btn-text" onClick={() => void refresh()}>إعادة المحاولة</button>}
  </section>;
  const search = query.trim().normalize("NFKC");
  const rows = list.filter(c => {
    const included = conversations ? c.status === "accepted" && (!onlyUnread || !!c.unreadCount)
      : filter === "all" || (filter === "accepted" ? c.status === "accepted" : c.status === "pending" && c.direction === filter);
    return included && (!search || c.person.alias.normalize("NFKC").includes(search));
  });
  return (
    <section className="screen-content cm-view cm-conversations-view" data-conversations={conversations || undefined}>
      {exitFeedback}
      {!conversations && <ScenePaths className="df-arrival-paths" parallax renderer="svg" />}
      <header className="cm-header">
        <Brand />
        {conversations && <BarTitle title="المحادثات"/>}
      </header>
      {!conversations && <h1 className="mi-sr-only" tabIndex={-1}>الإشعارات</h1>}
      {pushOwner && <NativePushAction key={pushOwner} owner={pushOwner}/>}
      {reportSent && <ReportReceipt demo={reportSent==='local'} close={()=>setReportSent(null)}/>}

      {conversations ? manyConversations && <div className="cm-segments wd-paired-tabs" role="group" aria-label="عرض المحادثات">
        <button aria-pressed={!onlyUnread} onClick={() => setOnlyUnread(false)}>الكل</button>
        <button aria-pressed={onlyUnread} onClick={() => setOnlyUnread(true)}>غير المقروءة</button>
      </div> : <div className="cm-segments" role="group" aria-label="عرض الطلبات">
        {categories.map((c) => (
          <button
            key={c.id}
            aria-pressed={filter === c.id}
            onClick={() => setFilter(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>}
      {(conversations ? manyConversations || Boolean(query) : loading || list.length > 0 || query) && <label className="cm-inbox-search">
        <Search size={17} aria-hidden="true" />
        <input aria-label="البحث بالاسم" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="البحث بالاسم" />
      </label>}
      {notice && <Banner text={notice} />}
      {loading && !error && !list.length && <CommunitySkeleton variant="conversations" label={conversations ? 'جارٍ تحميل المحادثات…' : 'جارٍ تحميل الطلبات…'}/>}
      {error && (
        <>
          <Banner alert text={error} />
          <button className="btn-secondary" onClick={() => void refresh()}>
            إعادة المحاولة
          </button>
        </>
      )}
      {!loading && !error && !rows.length && (
        <Panel
          icon={<InboxIcon />}
          title={
              search ? "لا توجد نتائج" : conversations && onlyUnread ? "قرأت جميع الرسائل" : conversations || filter === "accepted" ? "لا توجد محادثات بعد" : "لا توجد طلبات هنا"
          }
          description={
            search ? "جرّب اسمًا آخر أو امسح البحث." : conversations && onlyUnread ? undefined : conversations || filter === "accepted"
              ? "إذا ناسبك ملف، أرسل طلب تعارف. تبدأ المراسلة بعد قبول الطلب وموافقتكم على الميثاق والمدة."
              : memberAr.requestsEmpty
          }
          action={search ? <button className="btn-secondary" onClick={() => setQuery('')}>مسح البحث</button> :
            conversations && onlyUnread ? <button className="btn-secondary" onClick={() => setOnlyUnread(false)}>عرض كل المحادثات</button> :
            conversations && list.some(row => row.status === 'pending') && onMatches ? <button className="btn-secondary" onClick={onMatches}>متابعة طلبات التعارف</button> :
            <button className="btn-secondary" onClick={onBrowse}>{discoveryUnavailable ? 'مراجعة حالة الترشيحات' : 'الذهاب إلى الاستكشاف'}</button>}
        />
      )}
      <div className="cm-list" aria-busy={loading} aria-label={conversations ? 'المحادثات المقبولة' : 'طلبات التعارف'}>
        {rows.map((row) => (
          <button
            className="cm-request"
            key={row.id}
            data-request-row={row.id}
            onClick={event => {
              listScroll.current = window.scrollY;
              if (row.status === "accepted") {
                enterChat(row.id, event.currentTarget.querySelector(".cm-avatar"));
                return;
              }
              navigation.current++;
              setSelected(row.id);
              setChat(false);
              setActionError("");
              setNotice("");
              window.scrollTo(0, 0);
            }}
            aria-label={`${row.status === "accepted" ? "فتح محادثة" : "عرض طلب"} ${row.person.alias}${conversations && stages.get(row.id) ? '، ' + journeyStages[Math.min(2, Math.max(0, stages.get(row.id)!.stage))] : ''}${row.person.familyManager ? '، حساب عائلي بإدارة ' + row.person.familyManager : ''}`}
            aria-describedby={row.unreadCount ? "unread-" + row.id : undefined}
          >
            {conversations && row.status === "accepted" ? <StageRing progress={stages.get(row.id)}><PersonAvatar person={row.person} source={source} className="cm-avatar" /></StageRing>
              : <PersonAvatar person={row.person} source={source} className="cm-avatar" />}
            <div className="cm-request-copy">
              <strong>{row.person.alias} <VerifiedBadge claims={row.person.manualVerifications} compact interactive={false}/> {row.person.exclusive && <ExclusiveBadge/>}</strong>
              <FamilyManagedIdentity manager={row.person.familyManager}/>
              <span className="cm-inbox-preview">
                {row.status === "accepted"
                  ? row.lastMessage ? (row.lastMessage.senderIsMe ? "أنت: " : "") + row.lastMessage.body : "ابدأ المحادثة"
                  : row.direction === "incoming"
                    ? "طلب تعارف وارد"
                    : "بانتظار الرد"}
              </span>
              {conversations && stages.get(row.id) && <span className="cm-inbox-stage"><Route size={13} aria-hidden="true"/>{journeyStages[Math.min(2, Math.max(0, stages.get(row.id)!.stage))]}{stages.get(row.id)!.exclusive ? ' · تعارف حصري' : ''}<StageSteps stage={stages.get(row.id)!.stage}/></span>}
            </div>
            {row.status === "accepted" ? (
              <div className="cm-inbox-meta">
                {row.lastMessage && messageDay(row.lastMessage.createdAt) && <time dateTime={row.lastMessage.createdAt}>{messageDay(row.lastMessage.createdAt) === messageDay(new Date().toISOString()) ? time.format(new Date(row.lastMessage.createdAt)) : dateLabel.format(new Date(row.lastMessage.createdAt))}</time>}
                {!!row.unreadCount ? <><span className="cm-unread" aria-hidden="true">{ar.format(row.unreadCount)}</span>
                  <span className="mi-sr-only" id={"unread-" + row.id}>رسائل غير مقروءة: {ar.format(row.unreadCount)}</span></> : <MessageCircle className="cm-request-icon" size={17} />}
              </div>
            ) : (
              <ChevronLeft className="cm-chevron" size={18} />
            )}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The same agreed stage as a small three-part bar beside its name. */
function StageSteps({ stage }: { stage: number }) {
  const reached = Math.min(2, Math.max(0, stage));
  return <span className="cm-stage-steps" aria-hidden="true">{[0, 1, 2].map(step => <i key={step} data-reached={step <= reached || undefined}/>)}</span>;
}

/** The stage two members agreed on, drawn as a ring around the face. Three stages, three thirds. */
function StageRing({ progress, children }: { progress?: StepProgress; children: ReactNode }) {
  const stage = progress ? Math.min(2, Math.max(0, progress.stage)) : -1;
  return <span className="cm-stage-ring" data-stage={stage < 0 ? undefined : stage} style={{ ['--stage' as string]: String((stage + 1) / 3) }}>
    {children}
    {stage >= 0 && <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="30" pathLength="1"/><circle className="cm-stage-ring-fill" cx="32" cy="32" r="30" pathLength="1"/></svg>}
  </span>;
}

export function Community(props: CommunityProps) {
  const [chat, setChat] = useState(false);
  const [requestToOpen, setRequestToOpen] = useState<RequestEntry>();
  const [conversationToOpen, setConversationToOpen] = useState<{id:string; starter?:PublicStarterKey}>();
  const { tab, source, onTab, onAccount, onHome, paused, onResume } = props;
  const discoveryUnavailable = paused || Boolean(props.profileReviewPending);
  const onConversationOpened=useCallback(()=>{
    setConversationToOpen(undefined);
    props.onConversationOpened();
  },[props.onConversationOpened]);
  useEffect(() => {
    if (tab === "inbox" && requestToOpen) setRequestToOpen(undefined);
  }, [tab, requestToOpen]);
  return (
    <main className="app-screen cm-shell" dir="rtl" data-community-tab={tab} data-viewer-gender={props.viewerGender}>
      {discoveryUnavailable && tab === 'discover' ? (
        <section className="screen-content cm-view">
          <header className="cm-header">
            <Brand />
          </header>
          <Panel
            title={props.profileReviewPending ? 'تحديث ملفك قيد المراجعة' : 'الترشيحات متوقفة مؤقتًا'}
            description={props.profileReviewPending ? 'تعود الترشيحات وطلبات التعارف الجديدة بعد اعتماد التحديث. محادثاتك المقبولة مستمرة.' : 'ملفك مخفي عن الترشيحات وطلبات التعارف الجديدة متوقفة. محادثاتك المقبولة مستمرة.'}
            icon={<Pause />}
            action={
              <><button className="btn-primary" onClick={() => onTab('chats')}>متابعة محادثاتي</button><button className="btn-text" onClick={props.profileReviewPending ? onAccount : onResume}>{props.profileReviewPending ? 'متابعة حالة الملف' : 'استئناف الترشيحات'}</button></>
            }
          />
        </section>
      ) : tab === "discover" ? (
        <Discovery source={source} onAccount={onAccount} profileSaved={props.profileSaved} onBeena={props.onBeena} beenaAnswered={props.beenaAnswered} onInbox={entry => { setRequestToOpen(entry); onTab("inbox"); }} onConversation={(id,panel,starter)=>{if(panel && props.openUpdate){void props.openUpdate({requestId:id,kind:'update',event:panel==='agreement'?'agreement:proposed':'journey:invited'});return;}setConversationToOpen({id,starter});onTab('chats');}} />
      ) : (
        <Requests key={tab} pushOwner={props.pushOwner} viewerGender={props.viewerGender} source={source} onChatChange={setChat} conversations={tab === "chats"} matches={tab === 'curated'}
          onBrowse={() => onTab('discover')}
          onMatches={() => onTab('curated')}
          discoveryUnavailable={discoveryUnavailable} onCompletion={props.onCompletion}
          onMutual={props.onMutual} compatibilityUpdates={props.compatibilityUpdates} onCompatibilityRead={props.onCompatibilityRead}
          curatedUpdate={props.curatedUpdate} onCuratedUpdate={props.onCuratedUpdate} openConversation={props.openConversation??conversationToOpen?.id} openStarter={props.openConversation ? undefined : conversationToOpen?.starter}
          openRoom={props.openRoom} openAgreement={props.openAgreement} openAnalysis={props.openAnalysis} openJourney={props.openJourney} openInterest={props.openInterest}
          openMessage={props.openMessage}
          openRequest={props.openRequest} foregroundActivity={props.foregroundActivity} openUpdate={props.openUpdate}
          onConversationOpened={onConversationOpened}
          initialRequest={tab === "inbox" ? requestToOpen : undefined} />
      )}
      {(!chat || tab === "discover") && (
        <MemberTabs
          active={tab === 'curated' ? 'home' : tab}
          onHome={onHome}
          onDiscover={() => onTab("discover")}
          onInbox={() => onTab("inbox")}
          onChats={props.onChats ?? (() => onTab("chats"))}
          source={source}
          chatUnread={props.chatUnread}
          onAccount={onAccount}
        />
      )}
    </main>
  );
}
import {WhyWudayn} from '../WhyWudayn';
