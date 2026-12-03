export function BrandWordmark({ className = "" }: { className?: string }) {
  return <span className={`wudayn-wordmark ${className}`} aria-label="وُدَين · Wudayn AI">
    <span className="wudayn-wordmark-ar" lang="ar" dir="rtl">وُدَين</span>
    <span className="wudayn-wordmark-en" lang="en" dir="ltr" aria-hidden="true">WUDAYN AI</span>
  </span>;
}
export function Brand({ compact = false }: { compact?: boolean }) {
  return <span className={compact ? "nisfayn-brand nisfayn-brand-compact" : "nisfayn-brand"}>
    {!compact && <img className="nisfayn-brand-symbol" src="/brand/wudayn-emblem-v2.png" alt="" width="34" height="40" />}
    <BrandWordmark />
  </span>;
}

/** The screen's name inside the top bar, beside the emblem, with an optional count chip.
 *  It is the page's only heading: tabs have one bar, not a bar and a second title. */
export function BarTitle({ title, chip }: { title: string; chip?: string | null }) {
  return <div className="cm-bar-heading">
    <h1 tabIndex={-1}>{title}</h1>
    {chip && <span className="cm-bar-chip">{chip}</span>}
  </div>;
}
