import { useEffect, useState, type ReactNode } from 'react';
import { Bell, BellOff, BellRing, CheckCircle2, ChevronLeft, Cpu, Flag, LifeBuoy, ShieldAlert, Sunrise } from 'lucide-react';
import type { AdminApi, StaffAlert, StaffAlertInbox } from './types';
import { since } from './time';

const icons: Record<StaffAlert['kind'], ReactNode> = {
  minor_report: <ShieldAlert />, urgent_report: <Flag />, support: <LifeBuoy />, safety_support: <LifeBuoy />, ai_spend: <Cpu />, digest: <Sunrise />,
};

async function subscribeThisDevice(api: AdminApi) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !window.isSecureContext) throw new Error('هذا المتصفح لا يدعم الإشعارات. على iPhone أضف لوحة الإدارة إلى الشاشة الرئيسية أولًا.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('لم يُسمح بالإشعارات. فعّلها من إعدادات المتصفح ثم حاول مجددًا.');
  const reply = await fetch('/api/staff-alerts?key', { cache: 'no-store' });
  const body = reply.ok ? await reply.json() as { key?: string } : {};
  if (!body.key) throw new Error('إشعارات الفريق غير مفعّلة على الخادم بعد.');
  const registration = await navigator.serviceWorker.register('/staff-sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const key = Uint8Array.from(atob(body.key.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(body.key.length / 4) * 4, '=')), c => c.charCodeAt(0));
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  return api.alerts!('subscribe', subscription.toJSON());
}

export function StaffAlerts({ api, demo, open, onSeen }: { api: AdminApi; demo: boolean; open: (page: StaffAlert['page']) => void; onSeen: () => void }) {
  const [inbox, setInbox] = useState<StaffAlertInbox | null>(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    void api.alerts!('list').then(value => { if (!live) return; setInbox(value); if (value.unread) void api.alerts!('seen').then(onSeen, () => {}); }, problem => { if (live) setError(problem instanceof Error ? problem.message : 'تعذّر تحميل التنبيهات.'); });
    return () => { live = false; };
  }, [api, onSeen]);
  async function toggle() {
    if (busy) return; setBusy(true); setError(''); setNotice('');
    try {
      if (demo) { setNotice('في التجربة لا تُرسل إشعارات. في لوحة الإدارة الفعلية تصلك على هذا الجهاز.'); return; }
      if (inbox?.subscribed) { const next = await api.alerts!('unsubscribe', {}); setInbox(old => old && { ...old, subscribed: next.subscribed }); setNotice('أُوقفت الإشعارات على أجهزتك.'); }
      else { await subscribeThisDevice(api); setInbox(old => old && { ...old, subscribed: true }); setNotice('ستصلك التنبيهات العاجلة والملخص اليومي على هذا الجهاز.'); }
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'تعذّر تفعيل الإشعارات.'); }
    finally { setBusy(false); }
  }
  return <div className="operations">
    <section className="panel push-card">
      <span className="panel-icon" aria-hidden="true">{inbox?.subscribed ? <BellRing /> : <Bell />}</span>
      <div><h2>{inbox?.subscribed ? 'الإشعارات مفعّلة' : 'فعّل الإشعارات على هذا الجهاز'}</h2><p className="muted">تصلك البلاغات العاجلة وطلبات المساعدة فور وصولها، وملخص يومي الساعة ٩ صباحًا. لا تتضمن الإشعارات أسماء الأعضاء أو نص الرسائل.</p></div>
      <button className={inbox?.subscribed ? 'secondary' : 'primary'} disabled={busy || !inbox} onClick={() => void toggle()}>{inbox?.subscribed ? <><BellOff size={16} />إيقاف</> : <><BellRing size={16} />تفعيل</>}</button>
    </section>
    {notice && <p className="notice" role="status">{notice}</p>}{error && <p className="notice error" role="alert">{error}</p>}
    {!inbox && !error ? <div className="list-loading" role="status" aria-label="جارٍ التحميل"><span className="skeleton" /><span className="skeleton" /></div>
      : inbox && (inbox.items.length ? <div className="list-card">{inbox.items.map(alert => <button key={alert.id} className={'list-row alert-row' + (alert.kind.endsWith('_report') ? ' hot' : '')} onClick={() => open(alert.page)}>
        <span className="row-icon" aria-hidden="true">{icons[alert.kind]}</span>
        <span><strong>{alert.unread && <i className="unread-dot" aria-label="جديد" />}{alert.title}</strong><small>{alert.body}</small></span>
        <time dateTime={alert.createdAt}>{since(alert.createdAt)}</time><ChevronLeft size={18} aria-hidden="true" /></button>)}</div>
        : <div className="empty"><span><CheckCircle2 size={26} /></span><h3>لا توجد تنبيهات</h3><p>تظهر هنا البلاغات العاجلة وطلبات المساعدة والملخص اليومي.</p></div>)}
  </div>;
}
