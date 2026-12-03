import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, LoaderCircle, Trash2 } from "../BrandIcons";
import type { CommunitySource, GalleryPhoto } from '../community/data';
import { preparePhoto } from './photoData';
import { PhotoViewer, type ViewerPhoto } from './PhotoViewer';
import './gallery.css';
import { SuccessNotice } from '../community/SuccessNotice';
import { feedback } from '../feedback/haptics';
import { HelpButton } from '../help/HelpCenter';
import { DiscoveryPhoto, ProtectedProfileName } from '../privacy/DiscoveryPhoto';

const digits = new Intl.NumberFormat('ar-SA-u-nu-arab');
type ImageItem = GalleryPhoto & { url: string };
/** Lets a profile show gallery photos in its own viewer, alongside the portrait. */
export type GalleryViewerLink = { photos(items: ViewerPhoto[]): void; open(id: string): void; tile(id: string, el: HTMLElement | null): void };
export function ProfileGallery({ source, subject, name, editable = false, protectProfile = false, onChanged, viewer }: { source: CommunitySource; subject?: string; name?: string; editable?: boolean; protectProfile?: boolean; onChanged?:()=>void; viewer?: GalleryViewerLink }) {
  const [album, setAlbum] = useState<{source: CommunitySource; subject?: string; items: ImageItem[]} | null>(null);
  const photos = album?.source === source && album.subject === subject ? album.items : [];
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved,setSaved]=useState<'added'|'removed'|null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const tiles = useRef(new Map<string, HTMLElement>());
  // Mark the section once it first scrolls into view, so its photos can rise in then and not off-screen.
  const seen = useRef<IntersectionObserver | null>(null);
  const reveal = useCallback((el: HTMLElement | null) => {
    seen.current?.disconnect(); seen.current = null;
    if (!el || el.dataset.inView !== undefined) return;
    if (typeof IntersectionObserver === 'undefined') { el.dataset.inView = ''; return; }
    seen.current = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { el.dataset.inView = ''; seen.current?.disconnect(); seen.current = null; }
    }, { rootMargin: '0px 0px -12% 0px' });
    seen.current.observe(el);
  }, []);
  const viewerPhotos: ViewerPhoto[] = photos.map((p, i) => ({ id: p.id, src: p.url, alt: 'صورة من الملف ' + digits.format(i + 1), caption: p.caption }));
  const shared = JSON.stringify(viewerPhotos);
  useEffect(() => { viewer?.photos(viewerPhotos); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shared, viewer]);
  const [remove, setRemove] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!source.gallery || !source.galleryUrl) return;
    const listGallery = source.gallery, download = source.galleryUrl;
    let live = true, generation = 0, pending = false, again = false;
    let current: ImageItem[] = [];
    const revoke = (item: ImageItem) => { if (item.url.startsWith('blob:')) URL.revokeObjectURL(item.url); };
    function clear() {
      current.forEach(revoke);
      current = [];
      if (live) { setAlbum(null); setSelectedId(null); }
    }
    async function check() {
      if (!live || document.hidden) return;
      if (pending) { again = true; return; }
      pending = true;
      const revision = generation;
      const valid = () => live && revision === generation && !document.hidden;
      const fresh: ImageItem[] = [];
      try {
        const list = (await listGallery(subject)).slice(0,3);
        if (!valid()) return;
        const retained = current.filter(item => list.some(p => p.id === item.id && p.path === item.path));
        if (retained.length !== current.length) {
          current.filter(item => !retained.includes(item)).forEach(revoke);
          current = retained;
          setAlbum({source, subject, items: retained});
          setSelectedId(id => retained.some(p => p.id === id) ? id : null);
        }
        // Only new or replaced photos require bytes. Recheck access even when the lightbox is open.
        const missing = list.filter(photo => !retained.some(item => item.id === photo.id));
        const downloads = await Promise.allSettled(missing.map(async photo => ({...photo, url: await download(photo)})));
        for (const result of downloads) {
          if (result.status === 'fulfilled') fresh.push(result.value);
        }
        if (!valid()) return;
        if (downloads.some(result => result.status === 'rejected')) throw new Error('Gallery unavailable');
        const available = [...retained, ...fresh];
        const ordered = list.map(photo => {
          const item = available.find(p => p.id === photo.id)!;
          return item.caption === photo.caption ? item : { ...item, caption: photo.caption };
        });
        if (ordered.some((p,i) => p !== current[i])) {
          current = ordered;
          setAlbum({source, subject, items: ordered});
        }
        fresh.length = 0;
        setError('');
      } catch {
        if (valid()) { clear(); setError('تعذّر تحميل المعرض. حاول مجددًا.'); }
      } finally {
        fresh.forEach(revoke); pending = false;
        if (valid()) setLoading(false);
        if (again) { again = false; void check(); }
      }
    }
    function visibility() {
      if (document.hidden) { generation++; clear(); }
      else void check();
    }
    setLoading(true); setError(''); setAlbum(null); setSelectedId(null);
    void check();
    const stop = source.watch(() => { generation++; void check(); });
    const timer = window.setInterval(check, 15000);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      live = false; generation++; clear(); stop(); window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [source, subject, refresh]);
  async function upload(file?: File) {
    if(!file||busy||!source.addGallery)return;setBusy(true);setError('');
    try {await source.addGallery(await preparePhoto(file));setRefresh(n=>n+1);setSaved('added');if(editable)onChanged?.();}catch(e){setError(e instanceof Error?e.message:'تعذّر رفع الصورة.');}finally{setBusy(false);if(input.current)input.current.value='';}
  }
  async function erase(photo: GalleryPhoto) {
    if(busy||!source.removeGallery)return;setBusy(true);setError('');
    try{await source.removeGallery(photo);setRemove(null);setRefresh(n=>n+1);setSaved('removed');if(editable)onChanged?.();}catch(e){setError(e instanceof Error?e.message:'تعذّر حذف الصورة.');}finally{setBusy(false);}
  }
  if(!source.gallery||!source.galleryUrl||(!editable&&!photos.length&&!loading&&!error))return null;
  return <section ref={reveal} className="pg-section" aria-label={editable?'معرض ملفي':'معرض الصور'} data-nf-back-block={busy || Boolean(remove) || undefined}>
    <header className="pg-heading"><div><span className="df-section-eyebrow">{editable ? 'لمحات تعبّر عنك' : <>من عالم {protectProfile && name ? <ProtectedProfileName name={name}/> : name || 'الشخص'}</>}</span><h2>{editable?'معرض ملفي':'حياة وراء الكلمات'}</h2></div>{(editable||photos.length>0)&&<span><Camera size={16}/>{editable?`${photos.length} / 3`:['','صورة واحدة','صورتان','٣ صور'][photos.length]}</span>}</header>
    {editable&&<p className="pg-caption">يمكنك عرض ثلاث صور إضافية لمن يحق له رؤية ملفك. بعد اعتماد الملف، تخضع الإضافة للمراجعة وتُحسب ضمن تعديله المتاح كل ٣٠ يومًا. يمكنك الحذف في أي وقت.</p>}
    {saved&&<SuccessNotice key={saved+refresh} title={saved==='added'?'لمحة جديدة في ملفك':'أُزيلت الصورة من المعرض'} detail={saved==='added'?'حُفظت صورتك، وتظهر للأعضاء المؤهلين بعد اعتماد مراجعة الملف.':'الصور المرسلة سابقًا داخل المحادثات لا تتأثر.'} quiet={saved==='removed'} close={()=>setSaved(null)}/>}
    {loading&&!photos.length?<div className="pg-loading" role="status"><LoaderCircle size={20}/> تحميل المعرض</div>:<div className="pg-strip">
      {photos.map((p,i)=><div className="pg-tile" key={p.id}>
        <button type="button" className="pg-open" ref={el=>{if(el)tiles.current.set(p.id,el);else tiles.current.delete(p.id);viewer?.tile(p.id,el);}}
          onClick={()=>{feedback('selection');if(viewer)viewer.open(p.id);else setSelectedId(p.id);}} aria-label={p.caption ? 'تكبير الصورة، '+p.caption : 'تكبير الصورة '+digits.format(i+1)}>
          {protectProfile ? <DiscoveryPhoto src={p.url} name={name || 'الملف'}/> : <img src={p.url} alt={'صورة من الملف '+(i+1)} loading="lazy"/>}
          <span className="pg-photo-number">0{i+1}</span>
        </button>
        {editable&&(remove===p.id?<div className="pg-delete-confirm"><span>حذف الصورة؟</span><button disabled={busy} onClick={()=>void erase(p)}>حذف</button><button onClick={()=>setRemove(null)}>تراجع</button></div>:<button className="pg-remove" disabled={busy} aria-label={'حذف الصورة '+(i+1)} onClick={()=>setRemove(p.id)}><Trash2 size={15}/></button>)}
      </div>)}
      {editable&&photos.length<3&&<button className="pg-add" disabled={busy} onClick={()=>input.current?.click()}><span>{busy?<LoaderCircle className="pg-spin"/>:<ImagePlus/>}</span><strong>{busy?'جارٍ الرفع…':'أضف صورة'}</strong></button>}
    </div>}
    {editable&&<input ref={input} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>void upload(e.target.files?.[0])}/>}
    {editable&&<><small className="pg-format-note">JPG، PNG، WebP · حتى ١٢ ميغابايت · يُزال موقع التصوير.</small><HelpButton topic="profile" label="من يستطيع رؤية صوري؟"/></>}
    {error&&<p className="pg-error" role="alert">{error}<button className="btn-text" onClick={()=>setRefresh(n=>n+1)}>إعادة المحاولة</button></p>}
    {!viewer&&selectedId&&viewerPhotos.some(p=>p.id===selectedId)&&<PhotoViewer photos={viewerPhotos} startId={selectedId} protect={protectProfile}
      title={editable?'معرض ملفي':name&&!protectProfile?name:undefined} origin={id=>tiles.current.get(id)??null} onClose={()=>setSelectedId(null)}/>}
  </section>;
}
