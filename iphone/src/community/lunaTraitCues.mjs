// These cues describe what the member says they enjoy or do. A broad trait is
// suggested by distinct facets, not by a name, hobby, occupation, or photo.
const cue = (...phrases) => new RegExp(`(?:^|\\s)(?:${phrases.join('|').replace(/ى/gu, 'ي')})(?=\\s|$)`, 'u');

export const traitCues = {
  introversion: {
    label: 'الميل للهدوء والجلسات الصغيرة',
    direct: /^(?:[وف]?انا |اني |بطبعي )?(?:(?:شخص|انسان|انسانه) )?(?:انطوائيه?|introverted|an introvert)(?=\s|$)|^i(?: am|['’]m) (?:an introvert|introverted)(?=\s|$)/u,
    facets: [
      // Chooses quiet time at home. Merely mentioning the house does not qualify.
      cue(
        '[وف]?(?:احب|افضل|اختار) (?:البيت|الجلسات الهاديه|القعده الهاديه|(?:القعده|الجلسه|الجلوس) (?:في البيت|بالبيت)|جلسات البيت|الاجواء الهاديه)',
        '[وف]?(?:ارتاح|انبسط) (?:اذا جلست|لما اقعد|وانا جالس) (?:في البيت|بالبيت)',
        '^(?:(?:انا|بطبعي) )?بيتوتيه?',
        '^(?:[يت]حب|[يت]فضل) (?:البيت|الجلسات الهاديه|القعده (?:في البيت|بالبيت))',
        'i (?:like|prefer|love) (?:quiet (?:nights|evenings)(?: at home)?|staying home|staying in)',
      ),
      // A preference for close company or an explicitly small social circle.
      cue(
        '[وف]?(?:دائرتي(?: الاجتماعيه)?|دائره (?:اصدقائي|معارفي)) (?:صغيره|ضيقه|محدوده)',
        '[وف]?(?:اصدقائي|ربعي|خوياني|صديقاتي) (?:المقربين? )?(?:قليلين|قليلات|قله|ينعدون على الاصابع)',
        '[وف]?عندي (?:كم (?:صديق|خوي)|صديقين|كم صديقه|صديقتين) (?:قريبين|قريب|قريبات|مقربين|مقربات)',
        '[وف]?(?:احب|افضل|اميل الى) (?:الجمعات الصغيره|الجمعه الصغيره|اللمه الصغيره|الجلسات الصغيره|القعده مع المقربين)',
        '[وف]?(?:الجمعه الصغيره|اللمه الصغيره) مع (?:اهلي|ربعي|اصحابي|صديقاتي)',
        'my (?:social circle|circle of friends) is small',
        'i (?:like|prefer) (?:small gatherings|a small circle of friends|one on one conversations)',
      ),
      // Solitude is described as a way to rest or enjoy free time.
      cue(
        '[وف]?(?:ارتاح|اروق|استرخي|اشحن طاقتي|استعيد طاقتي) (?:(?:اذا|لما|وانا) )?(?:(?:جلست|اقعد|اجلس|كنت|قعدت) )?(?:لحالي|لوحدي|مع نفسي|بروحي)',
        '[وف]?(?:احب|افضل) (?:اقضي وقت|اجلس|اقعد) (?:لحالي|لوحدي|مع نفسي|بروحي)',
        '[وف]?احتاج (?:شوي )?وقت (?:لنفسي|لحالي|لوحدي)',
        'i (?:recharge|unwind) (?:alone|on my own|by myself)',
        'i (?:need|enjoy|prefer) (?:some )?(?:time to myself|time alone|alone time)',
      ),
    ],
  },
  charisma: {
    label: 'الحضور والتفاعل مع الناس',
    direct: /^(?:[وف]?انا |اني |بطبعي )?(?:عندي كاريزما|لدي كاريزما|(?:(?:شخص|انسان|انسانه) )?(?:كاريزميه?|(?:ذو|ذات) حضور جذاب))(?=\s|$)|^i(?: am|['’]m) charismatic(?=\s|$)/u,
    facets: [
      // The member describes telling stories or keeping a conversation going.
      cue(
        '[وف]?(?:اطول|اكمل|امسك) (?:السالفه|السوالف)',
        '[وف]?(?:احكي|اسرد) (?:قصص|القصص|سوالف|السوالف|سالفه)',
        '[وف]?احب (?:اسرد|احكي|اروي) (?:قصص|القصص|سوالف|السوالف|سالفه)',
        '[وف]?(?:اعرف )?اشد انتباه (?:اللي يسمعني|اللي قدامي)(?: وانا اسولف)?',
        '[وف]?(?:اخلي السالفه تمشي|الف وادور بالقصه لين تكمل)',
        'i (?:tell stories|love telling stories|keep the conversation going)',
      ),
      // Makes a concrete effort to include people or start interactions.
      cue(
        '[وف]?(?:اكسر (?:الجليد|الحاجز)|افتح (?:السالفه|موضوع(?: للسوالف)?) مع (?:الناس|اللي قدامي|اللي تو اعرفهم))',
        '[وف]?(?:ابادر|انا اللي ابدا) (?:بالكلام|بالسوالف|بالحديث|بالسلام|السالفه|الكلام)',
        '[وف]?(?:اعرف الناس على بعض|اشرك اللي ساكت في السالفه|اعطي اللي ساكت فرصه يسولف)',
        'i (?:break the ice|start conversations|introduce people to each other|bring people into the conversation)',
      ),
      // An observable response tied to the interaction is a separate clue.
      cue(
        '[وف]?(?:ضحك|يضحك|تضحك) (?:اللي قدامي|اللي معي)',
        '[وف]?(?:اضحك|اضحكت) (?:الناس|اللي قدامي|اللي معي|اللي حولي)',
        '[وف]?(?:الناس|اللي حولي|اللي معي) (?:ينشدون لسوالفي|يتفاعلون (?:معي|مع سوالفي)|يرتاحون للكلام معي|يضحكون على سوالفي)',
        '[وف]?اخلي (?:الناس|اللي قدامي|اللي معي) (?:يضحكون|يضحك|يرتاحون|يرتاح|يتفاعلون|يتفاعل)',
        '(?:people|others) (?:laugh at my stories|engage with my stories|feel at ease talking with me)',
        'i make (?:people|others) (?:laugh|feel at ease|feel included)',
      ),
    ],
  },
};
