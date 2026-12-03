import {
  ArrowLeft,
  ArrowRight,
  Ban,
  BriefcaseBusiness,
  Check,
  ChevronLeft,
  CirclePause,
  Compass,
  Flag,
  Heart,
  LockKeyhole,
  Bell,
  MapPin,
  MessageCircle,
  ShieldCheck,
  BookOpen,
  Navigation2,
  Ring,
  InterlockedRings,
  Settings2,
  WalletCards,
} from "./BrandIcons";
import type { Proposal } from "./types";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Brand } from "./Brand";
import { FitDetails } from "./compatibility/FitDetails";
import { useDevicePreferences, useSystemReducedMotion } from "./settings/preferences";
import "./home.css";
import { fitTabSwitch, prepareTabFit } from "./mobile/tabFit";
import { useRelationshipCounts } from './community/useRelationshipCounts';
import { feedback } from './feedback/haptics';

/** iOS tab reselection: scroll the tab to its top, and from the top step back toward its first screen. */
function reselectTab(reduced: boolean) {
  if (window.scrollY > 2) { window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' }); return; }
  const back = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-nf-back]'))
    .find(button => !button.closest('dialog, [aria-modal="true"], [hidden], [inert]') && !button.disabled && button.getClientRects().length);
  back?.click();
}
import type { CommunitySource } from './community/data';

type HomeProps = {
  source?: CommunitySource | null;
  proposal: Proposal | null;
  onOpen: () => void;
  onAccount: () => void;
  onSubscription: () => void;
  paused: boolean;
  onResume: () => void;
  onDiscover?: () => void;
  onInbox?: () => void;
  onChats?: () => void;
  chatUnread?: number;
};

type DetailProps = {
  proposal: Proposal;
  onBack: () => void;
  onInterested: () => void;
  onPass: () => void;
  onReport: () => void;
  onBlock: () => void;
  busy?: boolean;
};

const statuses = {
  pending: "ترشيح جديد",
  interested: "تم إرسال اهتمامك",
  mutual: "اهتمام متبادل",
};

const arabicNumber = new Intl.NumberFormat("ar-SA");
let profileTransition: ViewTransition | undefined;

function navigateProfile(button: HTMLButtonElement, navigate: () => void, focusSelector: string) {
  const root = document.documentElement;
  const changeScreen = () => {
    if (!button.isConnected) return;
    flushSync(navigate);
    document.querySelector<HTMLElement>(focusSelector)?.focus({ preventScroll: true });
  };
  if (!document.startViewTransition || document.hidden || root.dataset.nfMotion === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    profileTransition?.skipTransition();
    changeScreen();
    return;
  }

  profileTransition?.skipTransition();
  root.dataset.nfProfileTransition = "";
  const transition = document.startViewTransition(() => {
    changeScreen();
    // Capture the destination at rest instead of layering its entrance over the moving hero.
    const page = document.querySelector(".mi-home, .mi-detail");
    for (const animation of page?.getAnimations({ subtree: true }) ?? []) {
      if (animation instanceof CSSAnimation && animation.effect?.getTiming().iterations === 1) animation.finish();
    }
  });
  profileTransition = transition;
  void transition.ready.catch(() => {}); // A rapid second tap can skip the first capture.
  const cleanUp = () => {
    if (profileTransition !== transition) return;
    delete root.dataset.nfProfileTransition;
    profileTransition = undefined;
  };
  void transition.finished.then(cleanUp, cleanUp);
}

function Metadata({ proposal }: { proposal: Proposal }) {
  return (
    <div className="mi-metadata">
      {proposal.city && (
        <span>
          <MapPin aria-hidden="true" />
          {proposal.city}
        </span>
      )}
      {proposal.occupation && (
        <span>
          <BriefcaseBusiness aria-hidden="true" />
          {proposal.occupation}
        </span>
      )}
    </div>
  );
}

function Status({ status }: { status: Proposal["status"] }) {
  return (
    <span className={`mi-status mi-status-${status}`}>
      <span className="mi-status-dot" />
      {statuses[status]}
    </span>
  );
}

function ProfileHero({ proposal }: { proposal: Proposal }) {
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photo = proposal.demoPhoto?.startsWith('/demo/portraits/') && failedPhoto !== proposal.demoPhoto ? proposal.demoPhoto : undefined;
  return (
    <div className="mi-profile-hero" data-has-photo={Boolean(photo)||undefined}>
      {photo && <img className="mi-demo-portrait" src={photo} width="900" height="1125" alt="" decoding="async" onError={()=>setFailedPhoto(photo)}/>}
      <svg className="mi-architecture" aria-hidden="true" viewBox="0 0 170 252" fill="none" preserveAspectRatio="xMidYMax meet">
        <path fill="currentColor" opacity=".21" d="M-31 252v-79c0-57 59-68 67-123 9 55 69 66 69 123v79z" />
        <path fill="currentColor" opacity=".13" d="M40 252v-65c0-51 49-66 58-112 9 46 58 61 58 112v65z" />
        <g stroke="currentColor" strokeWidth=".9">
          <path d="M-41 252v-95c0-65 65-78 77-142 12 64 77 77 77 142v95"/>
          <path d="M-31 252v-79c0-57 59-68 67-123 9 55 69 66 69 123v79"/>
          <path d="M-20 252v-72c0-45 46-62 56-99 12 39 57 54 57 99v72"/>
          <path opacity=".75" d="M40 252v-65c0-51 49-66 58-112 9 46 58 61 58 112v65"/>
          <path opacity=".6" d="M50 252v-61c0-41 37-55 48-85 10 30 48 44 48 85v61"/>
          <path opacity=".5" d="M0 229h151m-151 5h151"/>
        </g>
        <path fill="currentColor" d="m36 9 3 6-3 6-3-6zM98 71l2 4-2 4-2-4z"/>
      </svg>
      <Status status={proposal.status} />
      <div className="mi-profile-identity">
        <h2>{proposal.alias}</h2>
        <span>{arabicNumber.format(proposal.age)} عامًا</span>
      </div>
      <Metadata proposal={proposal} />
    </div>
  );
}

type TabsProps = {
  source?: CommunitySource | null;
  active: "home" | "discover" | "inbox" | "chats" | "settings";
  onHome?: () => void;
  onDiscover?: () => void;
  onInbox?: () => void;
  onChats?: () => void;
  chatUnread?: number;
  requestUnread?: number;
  onAccount: () => void;
};

// Each screen owns its tab bar. Hand off only the visible marker position on a tab tap.
let tabGlide: { target: string; center: number; started: number } | null = null;

// Each screen mounts its own tab bar; remember counts across them so a badge only
// announces a real change, never a tab switch.
const seenTabCounts = new Map<string, number>();

export function MemberTabs({
  active,
  onHome,
  onDiscover,
  onInbox,
  onChats,
  chatUnread = 0,
  requestUnread,
  source,
  onAccount,
}: TabsProps) {
  const relationships = useRelationshipCounts(source);
  const homeCount = requestUnread ?? relationships.incoming;
  useEffect(() => { seenTabCounts.set('chats', chatUnread); seenTabCounts.set('home', homeCount); }, [chatUnread, homeCount]);
  const marker = useRef<HTMLSpanElement>(null);
  const dock = useRef<HTMLElement>(null);
  const spacer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = dock.current, slot = spacer.current;
    if (!bar || !slot) return;
    const fit = () => {
      const width = slot.getBoundingClientRect().width + 'px';
      if (bar.style.width !== width) bar.style.width = width;
      const height = bar.getBoundingClientRect().height + 'px';
      if (slot.style.height !== height) slot.style.height = height;
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(slot);
    observer.observe(bar);
    return () => observer.disconnect();
  }, []);
  const device = useDevicePreferences();
  const systemReduced = useSystemReducedMotion();
  const reduced = systemReduced || device.value.reducedMotion;
  useEffect(() => { if (!reduced) prepareTabFit(); }, [reduced]);
  useLayoutEffect(() => {
    const origin = tabGlide;
    tabGlide = null;
    const element = marker.current;
    if (!origin || origin.target !== active || !element?.animate || reduced ||
        document.hidden || performance.now() - origin.started > 3000) return;
    const box = element.getBoundingClientRect();
    const distance = origin.center - (box.left + box.width / 2);
    if (Math.abs(distance) < 1) return;
    const icon = element.parentElement?.querySelector('svg');
    const timing = { duration: 390, easing: 'ease-in-out' };
    const animations = [
      element.animate([
        { transform: `translateX(${distance}px)` },
        { transform: `translateX(${distance * .96}px) scale(1,.13)`, offset: .23 },
        { transform: `translateX(${distance * .04}px) scale(1.16,.13)`, offset: .63 },
        { transform: 'none' },
      ], timing),
      icon?.animate([
        { color: 'var(--accent)' },
        { color: 'var(--accent)', offset: .68 },
        { color: 'var(--accent-ink)' },
      ], timing),
    ];
    // The icon's small dip-and-pop starts on the next frame: it begins at rest, so the
    // delay is invisible, and the tab's first frame stays as light as before.
    const pop = requestAnimationFrame(() => {
      animations.push(icon?.animate([
        { transform: 'scale(1)' },
        { transform: 'scale(.86)', offset: .42 },
        { transform: 'scale(1.08)', offset: .68 },
        { transform: 'scale(1)' },
      ], { duration: timing.duration - 16, easing: timing.easing }));
    });
    return () => { cancelAnimationFrame(pop); animations.forEach(animation => animation?.cancel()); };
  }, [active, reduced]);
  const items = [
    { id: "discover", text: "استكشف", icon: Compass, open: onDiscover },
    { id: "home", text: "التوافقات", icon: relationships.accepted >= 2 ? InterlockedRings : Ring, open: onHome },
    { id: "inbox", text: "الإشعارات", icon: Bell, open: onInbox },
    { id: "chats", text: "المحادثات", icon: MessageCircle, open: onChats },
    { id: "settings", text: "الإعدادات", icon: Settings2, open: onAccount },
  ];
  return (
    <><div ref={spacer} className="mi-tabbar-space" aria-hidden="true" />
    <nav ref={dock} className="mi-tabbar" aria-label="التنقل الرئيسي">
      {items.map(({ id, text, icon: Icon, open }) => {
        if (!open && active !== id) return null;
        const count = id === "chats" ? chatUnread : id === "home" ? requestUnread ?? relationships.incoming : 0;
        const unread = count > 0;
        const label = <>
          <span className="mi-tab-icon">
            {active === id && <span ref={marker} className="mi-tab-marker" aria-hidden="true"/>}
            <Icon aria-hidden="true" />{unread &&
            <b key={count} className={"mi-tab-count"+(seenTabCounts.has(id) && seenTabCounts.get(id) !== count ? " mi-tab-count-pop" : "")} aria-hidden="true">{count > 99 ? "٩٩+" : arabicNumber.format(count)}</b>}</span>
          <span>{text}</span>{unread && <span className="mi-sr-only">{arabicNumber.format(count)} {id === "home" ? "طلبات تعارف بانتظار ردك" : "غير مقروءة"}</span>}
        </>;
        return active === id
          ? <button className="mi-tab mi-tab-active" key={id} data-tab={id} type="button" aria-current="page"
              onClick={() => { feedback('selection'); reselectTab(reduced); }}>{label}</button>
          : <button className="mi-tab" key={id} data-tab={id} type="button" onClick={event => {
              feedback('selection');
              const box = marker.current?.getBoundingClientRect();
              tabGlide = box && !reduced ? {
                target: id, center: box.left + box.width / 2, started: performance.now(),
              } : null;
              if (open) fitTabSwitch(event.currentTarget, open, reduced);
            }}>{label}</button>;
      })}
    </nav></>
  );
}

export function Home({
  source,
  proposal,
  onOpen,
  onAccount,
  onSubscription,
  paused,
  onResume,
  onDiscover,
  onInbox,
  onChats,
  chatUnread,
}: HomeProps) {
  return (
    <main className="app-screen mi-home" dir="rtl">
      <div className="screen-content mi-home-content">
        <header className="mi-header">
          <Brand />
          <button
            className="mi-membership-button"
            onClick={onSubscription}
            type="button"
            aria-label="العضوية"
          >
            <WalletCards size={17} aria-hidden="true" />
            <span>العضوية</span>
          </button>
        </header>
        <h1 className="mi-sr-only">ترشيحاتك</h1>
        {proposal ? (
          <>
            {paused && (
              <div className="mi-paused-note">
                <span>الترشيحات الجديدة متوقفة</span>
                <button type="button" onClick={onResume}>
                  استئناف
                </button>
              </div>
            )}
            <article className="mi-feature">
              <ProfileHero proposal={proposal} />
              {proposal.bio && <p className="mi-bio-preview">{proposal.bio}</p>}
              <button
                className="mi-feature-link"
                type="button"
                onClick={event => navigateProfile(event.currentTarget, onOpen, ".mi-detail .mi-back")}
              >
                <span>
                  {proposal.status === "mutual"
                    ? "عرض بيانات التواصل"
                    : "عرض الترشيح"}
                </span>
                <span className="mi-arrow-disc">
                  <ArrowLeft size={19} aria-hidden="true" />
                </span>
              </button>
            </article>
            {!!proposal.reasons.length && (
              <section className="mi-rationale">
                <span className="mi-rationale-icon">
                  <Navigation2 size={18} aria-hidden="true" />
                </span>
                <div>
                  <h2>سبب الترشيح</h2>
                  <p>{proposal.reasons[0]}</p>
                </div>
              </section>
            )}
          </>
        ) : (
          <section className="mi-empty">
            <div className="mi-empty-mark" aria-hidden="true">
              <img
                src="/brand/wudayn-emblem-v2.png"
                alt=""
                width="72"
                height="72"
              />
            </div>
            <div className="mi-empty-body">
              {paused ? (
                <CirclePause aria-hidden="true" />
              ) : (
                <BookOpen aria-hidden="true" />
              )}
              <h2>
                {paused ? "ترشيحاتك متوقفة مؤقتًا" : "لا يوجد ترشيح حاليًا"}
              </h2>
              <button
                className="btn-secondary"
                type="button"
                onClick={paused ? onResume : onAccount}
              >
                {paused ? "استئناف الترشيحات" : "مراجعة ملفي"}
                <ArrowLeft size={16} aria-hidden="true" />
              </button>
            </div>
          </section>
        )}
      </div>
      <MemberTabs
        source={source}
        active="home"
        onDiscover={onDiscover}
        onInbox={onInbox}
        onChats={onChats}
        chatUnread={chatUnread}
        onAccount={onAccount}
      />
    </main>
  );
}

export function ProposalDetail({
  proposal,
  onBack,
  onInterested,
  onPass,
  onReport,
  onBlock,
  busy = false,
}: DetailProps) {
  return (
    <main className="app-screen mi-detail" dir="rtl">
      <div className="screen-content mi-detail-content">
        <header className="mi-detail-header">
          <button data-nf-back={!busy || undefined} className="mi-back" type="button"
            onClick={event => navigateProfile(event.currentTarget, onBack, ".mi-home .mi-feature-link")}>
            <ArrowRight size={19} aria-hidden="true" />
            الترشيحات
          </button>
          <span className="mi-detail-private">
            <LockKeyhole size={14} aria-hidden="true" />
            ملف خاص
          </span>
        </header>
        <h1 className="mi-sr-only">ملف {proposal.alias}</h1>
        <div className="mi-detail-profile">
          <ProfileHero proposal={proposal} />
        </div>
        {proposal.bio && (
          <section className="mi-detail-section">
            <h2>نبذة</h2>
            <p>{proposal.bio}</p>
          </section>
        )}
        {!!proposal.interests.length && (
          <section className="mi-detail-section">
            <h2>الاهتمامات</h2>
            <div className="mi-chips">
              {proposal.interests.map((interest, i) => (
                <span key={i}>{interest}</span>
              ))}
            </div>
          </section>
        )}
        {proposal.fit && <FitDetails fit={proposal.fit} />}
        {!proposal.fit && !!proposal.reasons.length && (
          <section className="mi-detail-section">
            <h2>لماذا هذا الترشيح؟</h2>
            <ul className="mi-reasons">
              {proposal.reasons.map((reason, i) => (
                <li key={i}>
                  <Check size={16} aria-hidden="true" />
                  {reason}
                </li>
              ))}
            </ul>
          </section>
        )}
        {proposal.status === "pending" && (
          <section className="mi-decision-panel">
            <div className="mi-privacy mi-decision-note">
              <ShieldCheck size={18} aria-hidden="true" />
              <p>
                اهتمامك خاص حتى يوافق الطرف الآخر. عندها تُعرض وسيلة التواصل
                لكليكما.
              </p>
            </div>
            <button
              className="btn-primary"
              disabled={busy}
              type="button"
              onClick={onInterested}
            >
              <Heart size={18} aria-hidden="true" />
              أرغب في التعارف
            </button>
            <button
              className="mi-pass"
              disabled={busy}
              type="button"
              onClick={onPass}
            >
              تجاوز الترشيح
              <ChevronLeft size={16} aria-hidden="true" />
            </button>
          </section>
        )}
        {proposal.status === "interested" && (
          <section className="mi-outcome">
            <Heart size={20} aria-hidden="true" />
            <div>
              <h2>اهتمامك محفوظ</h2>
              <p>ستظهر وسيلة التواصل هنا إذا وافق الطرف الآخر.</p>
            </div>
          </section>
        )}
        {proposal.status === "mutual" && (
          <section className="mi-outcome">
            <MessageCircle size={21} aria-hidden="true" />
            <div>
              <h2>وافق كلاكما على التعارف</h2>
              <p>
                {proposal.contact
                  ? "وسيلة التواصل التي اختارها الطرف الآخر"
                  : "لم يشارك الطرف الآخر وسيلة تواصل بعد."}
              </p>
              {proposal.contact && (
                <bdi className="mi-contact" dir="auto">
                  {proposal.contact}
                </bdi>
              )}
            </div>
          </section>
        )}
        <div className="mi-safety-actions">
          <button disabled={busy} type="button" onClick={onReport}>
            <Flag size={15} aria-hidden="true" />
            إبلاغ
          </button>
          <button disabled={busy} type="button" onClick={onBlock}>
            <Ban size={15} aria-hidden="true" />
            حظر
          </button>
        </div>
      </div>
    </main>
  );
}
