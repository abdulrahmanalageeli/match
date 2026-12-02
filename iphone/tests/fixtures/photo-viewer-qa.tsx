import { createRoot } from 'react-dom/client';
import { MemberProfile } from '../../src/profile/MemberProfile';
import { publicProfile } from '../../src/profile/publicProfile';
import { demoCommunity } from '../../src/community/data';
import { testProfile } from '../../src/testing/pair';
import { initializeDevicePreferences } from '../../src/settings/preferences';
import '../../src/design.css'; import '../../src/flows.css'; import '../../src/screens.css'; import '../../src/motion.css';
import '../../src/arrivalSurfaces.css'; import '../../src/typography.css'; import '../../src/accessibility.css';

// Local fixture only: fictional portraits bundled with the demo. No live services.
const params = new URLSearchParams(location.search);
const profile = { ...testProfile('reham'), displayName: 'أمل', profession: 'مهندسة معمارية',
  bio: 'أحب المشي في الصباح والبيوت القديمة. أجد راحتي في وقت الأهل والحديث الذي يجمع الصراحة وخفة الروح.' };
const pictures = ['/demo/portraits/wp02-everyday.webp', '/demo/portraits/wp06-everyday.webp', '/demo/portraits/wp12-everyday.webp'];
const photos = params.has('noGallery') ? [] : pictures.slice(0, Number(params.get('photos') ?? 3)).map((path, i) => ({ id: 'g' + i, path }));
const base = demoCommunity(() => profile);
const source = { ...base, gallery: async () => photos, galleryUrl: async (photo: { path?: string }) => photo.path!,
  profileReading: async () => { throw Error('fixture: no report'); } };
const person = { ...publicProfile(profile, 'fixture-peer'), isDemo: true, alias: 'أمل', demoPhoto: params.has('noPortrait') ? undefined : '/demo/portraits/wp01-everyday.webp' };
initializeDevicePreferences();
createRoot(document.getElementById('root')!).render(<div className="phone-app"><MemberProfile person={person} source={source} back={() => {}} backText="رجوع"/></div>);
