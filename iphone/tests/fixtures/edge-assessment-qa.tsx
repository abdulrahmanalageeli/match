import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HybridAssessment } from '../../src/interview/HybridAssessment';
import '../../src/design.css';
import '../../src/flows.css';
import '../../src/screens.css';
import '../../src/motion.css';
import '../../src/interview/interview.css';
import '../../src/onboarding/arrivalJourney.css';
import '../../src/onboarding/arrivalAssessments.css';
import '../../src/arrivalSurfaces.css';
import '../../src/typography.css';
import '../../src/onboarding/memberRegistrationTheme.css';
import '../../src/accessibility.css';

function Fixture() {
  const [choices, setChoices] = useState<Record<string, string[]>>({});
  return <main className="phone-app" dir="rtl">
    <div className="wi-dialog wi-onboarding" style={{width:'100%',maxWidth:'100%',minHeight:'100dvh'}}>
      <HybridAssessment direct initialField="personality:calm_before_acting:self" choices={choices}
        onChange={setChoices} onComplete={() => {}} actionRegion={null}/>
    </div>
  </main>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
