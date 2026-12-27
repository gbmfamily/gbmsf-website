/* Form definitions for the console. Each field: { k: key, t: type, l: label, h: help, ... } */
(function () {
  var DAYS = ['', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var social = { k: 'social', t: 'group', l: 'Social media', h: 'Paste a handle like @gbmsf or a full link. Leave empty to hide.', fields: [
    { k: 'instagram', t: 'text', l: 'Instagram' }, { k: 'facebook', t: 'text', l: 'Facebook' }, { k: 'x', t: 'text', l: 'X (Twitter)' }, { k: 'youtube', t: 'text', l: 'YouTube' }, { k: 'tiktok', t: 'text', l: 'TikTok' }] };

  /* One office on a team (1.35.0): the person is picked from the people on record, so their photo and
     details are entered once and shared by all their roles. */
  var person = function (withGroup, withChapter) {
    var f = [];
    if (withGroup) f.push({ k: 'group', t: 'text', l: 'Group', h: 'e.g. Cabinet, Administration & Records. People with the same group are shown together.' });
    f.push({ k: 'office', t: 'text', l: 'Office', req: true, h: 'One office per entry. Someone with two offices is picked for both: they still show once, with both roles.' },
      { k: 'person', t: 'who', l: 'Who holds this office?' },
      { k: 'level', t: 'select', l: 'Level this session (optional)', half: true, options: [['', '(not set)'], ['100L', '100L'], ['200L', '200L'], ['300L', '300L'], ['400L', '400L'], ['500L', '500L'], ['600L', '600L'], ['700L', '700L'], ['Postgraduate', 'Postgraduate'], ['Graduate', 'Graduate']] },
      { k: 'sessionPhoto', t: 'image', fold: true, l: 'A different photo for this session only (optional)', shot: 'executive', ratio: 0.8, h: 'Leave empty to use their main photo.' });
    if (withChapter) f.push({ k: 'message', t: 'textarea', l: 'Welcome message (National President only)', h: 'Shown on the home page as the welcome from the National President. Leave empty for the others.' });
    return f;
  };
  var session = function (withGroup, withChapter) {
    return [
      { k: 'session', t: 'text', l: 'Academic session', ph: '2025/2026', req: true },
      { k: 'startsOn', t: 'date', l: 'Takes office on (optional)', h: 'For a newly appointed team: they stay hidden on the website until this date, then replace the current team automatically. Leave empty for a team already in office.' },
      { k: 'current', t: 'bool', l: 'This is the current team', h: 'Tick to show this team as current right away. A team with a future "Takes office on" date stays hidden until then.' },
      { k: 'theme', t: 'text', l: 'Theme for the session (optional)' },
      { k: 'note', t: 'text', l: 'Short note (optional)' },
      withChapter ? { k: 'teamMessage', t: 'textarea', l: 'A word from the team (Leadership page)', h: 'Two or three sentences from this National Executive Council, e.g. their commitment to serve. Shown at the top of the Leadership page beside the National President\'s photo, signed by the team.' } : null,
      { k: 'groupPhoto', t: 'image', l: 'Group photo (optional)', shot: 'exec-group', ratio: 1.6 },
      { k: 'members', t: 'list', l: 'Executives', item: 'office', fields: person(withGroup, withChapter), compact: true }
    ].filter(Boolean);
  };

  /* Long forms are split into tabs. Any field not listed falls into a last "More" tab. */
  window.GBMSF_SECTIONS = {
    chapter: [
      ['Basics', ['shortName', 'name', 'university', 'campus', 'type', 'label', 'city', 'state', 'alsoKnownAs', 'featured']],
      ['Page text & photo', ['tagline', 'intro', 'about', 'heroPhoto']],
      ['Venue & map', ['venue', 'wayVideos']],
      ['Contact', ['contact']],
      ['Patrons, advisers & mentors', ['advisers']],
      ['Questions', ['faqs']]
    ],
    settings: [
      ['Name & motto', ['siteName', 'shortName', 'motto', 'tagline', 'annualTheme']],
      ['Home page', ['heroLead', 'homeHeroPhoto', 'homeStoryPhoto']],
      ['Contact & social', ['email', 'phone', 'whatsapp', 'evangelismWhatsapp', 'headquarters', 'social']],
      ['Footer links', ['parentLinks']],
      ['Hymns', ['hymns', 'hymnLanguage']],
      ['Search & statistics', ['description', 'siteUrl', 'goatcounter']]
    ],
    about: [
      ['Who we are', ['intro', 'vision', 'pillars', 'purposes', 'mottoText']],
      ['Articles of Faith', ['beliefs']],
      ['Structure & membership', ['affiliation', 'structure', 'membership', 'membershipNote']],
      ['Activities & alumni', ['activities', 'alumni']]
    ]
  };

  window.GBMSF_SCHEMAS = {
    university: [
      { k: 'short', t: 'text', l: 'Short name', ph: 'UNILAG', req: true, half: true, h: 'How students usually say it.' },
      { k: 'name', t: 'text', l: 'Full name', ph: 'University of Lagos', req: true, half: true },
      { k: 'state', t: 'text', l: 'State (optional)', ph: 'Lagos State', half: true }
    ],
    settings: [
      { k: 'siteName', t: 'text', l: 'Fellowship name' },
      { k: 'shortName', t: 'text', l: 'Short name' },
      { k: 'siteUrl', t: 'url', l: 'Website address', h: 'Change to https://gbmsf.org when the new domain is ready. The Publish step updates everything else automatically.' },
      { k: 'motto', t: 'text', l: 'Motto' },
      { k: 'tagline', t: 'text', l: 'Tagline' },
      { k: 'heroLead', t: 'textarea', l: 'Home page welcome line', h: 'One short sentence under the big headline on the home page. Keep it under 20 words so the first screen stays clean on phones.' },
      { k: 'description', t: 'textarea', l: 'Description for Google and AI search', h: 'One or two sentences. This is often what people see in search results.' },
      { k: 'annualTheme', t: 'text', l: 'Annual theme (optional)' },
      { k: 'email', t: 'text', l: 'National email' },
      { k: 'phone', t: 'text', l: 'National phone' },
      { k: 'whatsapp', t: 'text', l: 'National WhatsApp number', h: 'e.g. 0803 123 4567' },
      { k: 'evangelismWhatsapp', t: 'text', l: 'National evangelism WhatsApp (Scan & Discover)', h: 'For posters at universities without a GBMSF chapter. Empty = the national WhatsApp number.' },
      social,
      { k: 'parentLinks', t: 'list', l: 'Family links (footer)', item: 'label', add: '+ Add a link', fields: [{ k: 'show', t: 'bool', l: 'Show this link on the website', h: 'Switch off while a site is not live yet (e.g. the Youth Ministry site).' }, { k: 'label', t: 'text', l: 'Label' }, { k: 'url', t: 'url', l: 'Address' }] },
      { k: 'headquarters', t: 'text', l: 'Headquarters address' },
      { k: 'hymns', t: 'select', l: 'Hymns of Grace on the website', options: [['on', 'On: Hymns page, hymn of the day, hymns on calendar dates'], ['off', 'Off: hide everything about hymns']], h: 'The words come live from hymns.gbmfamily.org. This site keeps hymn numbers only.' },
      { k: 'hymnLanguage', t: 'select', l: 'Hymn language shown first', options: [['en', 'English'], ['yo', 'Yorùbá']], h: 'Visitors can switch, and their choice is remembered.' },
      { k: 'goatcounter', t: 'text', l: 'GoatCounter code (visitor statistics)', ph: 'gbmsf', h: 'Free, private visitor counts with no cookie banner. Sign up at goatcounter.com, choose a code (e.g. gbmsf), and type it here. Leave empty to turn statistics off. View the numbers at https://CODE.goatcounter.com' },
      { k: 'homeHeroPhoto', t: 'image', l: 'Home page main photo', shot: 'home-hero', ratio: 1 },
      { k: 'homeStoryPhoto', t: 'image', l: 'Home page vision photo', shot: 'home-story', ratio: 1.6 }
    ],
    about: [
      { k: 'intro', t: 'textarea', l: 'Who we are' },
      { k: 'vision', t: 'group', l: 'Vision', fields: [{ k: 'text', t: 'text', l: 'Vision' }, { k: 'reference', t: 'text', l: 'Bible reference' }, { k: 'verse', t: 'textarea', l: 'Verse text' }] },
      { k: 'pillars', t: 'list', l: 'Mission pillars', item: 'title', fields: [{ k: 'title', t: 'text', l: 'Pillar' }, { k: 'text', t: 'textarea', l: 'Short explanation' }] },
      { k: 'purposes', t: 'strings', l: 'What we are committed to' },
      { k: 'mottoText', t: 'textarea', l: 'About the motto' },
      { k: 'affiliation', t: 'textarea', l: 'Relationship with Grace Bible Mission' },
      { k: 'structure', t: 'group', l: 'How we are organised', fields: [{ k: 'national', t: 'textarea', l: 'National level' }, { k: 'campus', t: 'textarea', l: 'Campus fellowships' }, { k: 'cell', t: 'textarea', l: 'Cell fellowships' }] },
      { k: 'membership', t: 'strings', l: 'Membership requirements' },
      { k: 'membershipNote', t: 'textarea', l: 'Membership note' },
      { k: 'activities', t: 'strings', l: 'Activities' },
      { k: 'alumni', t: 'textarea', l: 'Alumni' },
      { k: 'beliefs', t: 'list', l: 'Articles of Faith', item: 'title', fields: [{ k: 'title', t: 'text', l: 'Title' }, { k: 'text', t: 'textarea', l: 'Statement' }, { k: 'refs', t: 'text', l: 'Bible references' }] }
    ],
    chapter: [
      { k: 'shortName', t: 'text', l: 'Short name', ph: 'OAU', req: true, half: true },
      { k: 'name', t: 'text', l: 'Full institution name', ph: 'Obafemi Awolowo University', req: true, half: true },
      { k: 'slug', t: 'text', l: 'Web address', ph: 'oau', half: true, h: 'gbmsf.org/<this>/. Change it and Publish: old links forward to the new address. Small letters, numbers and dashes. For a campus of a multi-campus university, the page address comes from Short name and Campus; this sets its QR poster and logo pages.' },
      { k: 'university', t: 'university', l: 'University', store: 'name', fill: true, half: true, h: 'Pick from the list of universities. Fellowships on different campuses of the same university use the same Short name.' },
      { k: 'campus', t: 'text', l: 'Campus (optional)', ph: 'Osogbo', half: true, h: 'Only if the university has more than one campus. The name becomes GBMSF UNIOSUN Osogbo, and /uniosun/ becomes the home for all its campuses.' },
      { k: 'featured', t: 'bool', l: 'Always feature on the home page', h: 'Once there are more than 6 chapters, the home page shows 6 at a time and changes them on every visit. Ticked chapters are always among them.' },
      { k: 'type', t: 'select', l: 'Type', options: [['campus', 'Campus fellowship (a full church home)'], ['cell', 'Cell fellowship (members also attend a church)']] },
      { k: 'label', t: 'lockup', l: 'Chapter logo', h: 'Set by itself from the fellowship type: LAUTECH CHAPTER, FUTA CELL, or UNIOSUN OSOGBO for a campus of a multi-campus university. Leave empty unless you need a different line.' },
      { k: 'city', t: 'text', l: 'City / town' },
      { k: 'state', t: 'text', l: 'State', ph: 'Osun State' },
      { k: 'alsoKnownAs', t: 'tags', l: 'Other names people search for', h: 'Comma separated, e.g. Great Ife, OAU Ife. Helps Google and AI search find this chapter.' },
      { k: 'tagline', t: 'text', l: 'One-line welcome' },
      { k: 'intro', t: 'textarea', l: 'Introduction' },
      { k: 'about', t: 'markdown', l: 'More about this chapter (optional)' },
      { k: 'heroPhoto', t: 'image', l: 'Main photo', shot: 'chapter-hero', ratio: 1 },
      { k: 'venue', t: 'group', l: 'Venue & map', fields: [
        { k: 'name', t: 'text', l: 'Venue name', ph: 'e.g. Lecture Theatre 2, Faculty of Science' },
        { k: 'address', t: 'text', l: 'Address / landmark' },
        { k: 'mapLink', t: 'maplink', l: 'Google Maps link', h: 'Open Google Maps on your phone, drop a pin on the venue, tap Share, copy the link and paste it here. The map pin updates automatically.' },
        { k: 'lat', t: 'number', l: 'Latitude', half: true }, { k: 'lng', t: 'number', l: 'Longitude', half: true },
        { k: 'approximate', t: 'bool', l: 'Pin is only approximate (shows a note to visitors)' },
        { k: 'directions', t: 'textarea', l: 'Directions for first-timers (optional)' },
        { k: 'photo', t: 'image', l: 'Photo of the venue entrance', shot: 'chapter-venue', ratio: 1.33 }] },
      { k: 'wayVideos', t: 'list', l: 'Videos: how to get here', add: '+ Add a video', item: 'from', h: 'Instagram reel link (or YouTube, TikTok, Facebook). Plays on the chapter page. Up to 3.', fields: [
        { k: 'from', t: 'text', l: 'Starts from', ph: 'e.g. the main gate', half: true },
        { k: 'url', t: 'url', l: 'Video link', ph: 'https://www.instagram.com/reel/…', half: true }] },
      { k: 'contact', t: 'group', l: 'Contact', fields: [{ k: 'whatsapp', t: 'text', l: 'WhatsApp number', half: true }, { k: 'evangelism', t: 'text', l: 'Evangelism WhatsApp (Scan & Discover)', half: true, h: 'Students who scan a poster here message this number. Empty = the WhatsApp number above.' }, { k: 'phone', t: 'text', l: 'Phone', half: true }, { k: 'email', t: 'text', l: 'Email' }, { k: 'instagram', t: 'text', l: 'Instagram', half: true }, { k: 'facebook', t: 'text', l: 'Facebook', half: true }, { k: 'x', t: 'text', l: 'X', half: true }, { k: 'tiktok', t: 'text', l: 'TikTok', half: true }, { k: 'youtube', t: 'text', l: 'YouTube', half: true, h: 'Social accounts: paste the link or the @name. They show on the chapter page and the letterhead.' }] },
      { k: 'advisers', t: 'list', l: 'Patrons, advisers & mentors', add: '+ Add a patron, adviser or mentor', item: 'name', h: 'Shown under the team on the chapter page and the executives page. They stay from session to session. When someone finishes, enter the year instead of removing them: they leave the chapter page, and the role stays on their own page.', fields: [
        { k: 'person', t: 'who', l: 'Who is it?', standing: 'adviser' },
        { k: 'role', t: 'select', l: 'Role', half: true, options: [['patron', 'Patron'], ['grand', 'Grand Patron (GBM pastor in the town)'], ['staff', 'Staff Adviser'], ['mentor', 'Executive Mentor']] },
        { k: 'detail', t: 'text', l: 'Where they serve (optional)', ph: 'e.g. Department of Nursing Science, or Pastor, GBM Osogbo', half: true },
        { k: 'from', t: 'text', l: 'Started serving (year, optional)', ph: '2027', half: true },
        { k: 'to', t: 'text', l: 'Finished serving (year)', ph: 'leave empty while they serve', half: true },
        { k: 'sessionPhoto', t: 'image', fold: true, l: 'A different photo for this role only (optional)', shot: 'executive', ratio: 0.8, h: 'Leave empty to use their main photo.' }] },
      { k: 'faqs', t: 'list', l: 'Extra questions & answers (optional)', item: 'q', fields: [{ k: 'q', t: 'text', l: 'Question' }, { k: 'a', t: 'textarea', l: 'Answer' }] }
    ],
    meeting: [{ k: 'title', t: 'text', l: 'Programme', ph: 'e.g. Sunday Worship Service' }, { k: 'day', t: 'select', l: 'Day', options: DAYS.map(function (d) { return [d, d || '(not fixed)']; }), half: true }, { k: 'time', t: 'time', l: 'Starts', half: true }, { k: 'endTime', t: 'time', l: 'Ends', half: true },
      { k: 'venue', t: 'text', l: 'Venue, if not the usual one', half: true, ph: 'e.g. Hall 3 common room' }, { k: 'address', t: 'text', l: 'Address / landmark (optional)', half: true }, { k: 'link', t: 'url', l: 'Online link (optional)', h: 'Only if people can join online.' },
      { k: 'paused', t: 'bool', l: 'Paused for now', h: 'No dates show until you untick this.', half: true }, { k: 'pauseNote', t: 'text', l: 'Note while paused (optional)', half: true, ph: 'e.g. Back after exams' }],
    calDate: [
      { k: 'topic', t: 'text', l: 'Topic / sermon title' },
      { k: 'preacher', t: 'text', l: 'Minister / preacher', half: true }, { k: 'bibleText', t: 'text', l: 'Bible text', half: true },
      { k: 'hymns', t: 'hymns', l: 'Hymns (numbers)', ph: 'e.g. 12, 245, 3' },
      { k: 'title', t: 'text', l: 'Different name for this date (optional)', ph: 'e.g. Joint Service, Thanksgiving Service' },
      { k: 'time', t: 'time', l: 'Different start time', half: true }, { k: 'endTime', t: 'time', l: 'Different end time', half: true },
      { k: 'venue', t: 'text', l: 'Different venue', half: true, ph: 'e.g. Main Auditorium' }, { k: 'address', t: 'text', l: 'Address / landmark', half: true },
      { k: 'notes', t: 'text', l: 'Note (optional)', ph: 'e.g. Holy Communion, Freshers welcome' }, { k: 'link', t: 'url', l: 'Online link for this date (optional)' }
    ],
    eventQuick: [
      { k: 'title', t: 'text', l: 'Programme', req: true },
      { k: 'date', t: 'date', l: 'Date (first day)', half: true }, { k: 'endDate', t: 'date', l: 'Last day (optional)', half: true },
      { k: 'time', t: 'time', l: 'Starts', half: true }, { k: 'endTime', t: 'time', l: 'Ends', half: true },
      { k: 'venue', t: 'text', l: 'Venue', half: true }, { k: 'address', t: 'text', l: 'Address', half: true }
    ],
    execSession: session(false, false),
    nationalSession: session(true, true),
    grandPatron: [
      { k: 'person', t: 'who', l: 'Who is the National Grand Patron?', standing: 'grandPatron' },
      { k: 'sessionPhoto', t: 'image', fold: true, l: 'A different photo for this role only (optional)', shot: 'patron', ratio: 0.8, h: 'Leave empty to use their main photo.' }],
    coordinator: [
      { k: 'person', t: 'who', l: 'Who is it?', standing: 'coordinator' },
      { k: 'current', t: 'bool', l: 'Current National Coordinator', h: 'Tick this for a new coordinator: the previous one moves to "Previous National Coordinators" automatically.' },
      { k: 'from', t: 'text', l: 'Started serving (year)', ph: '2019', half: true }, { k: 'to', t: 'text', l: 'Finished serving (year)', ph: 'leave empty if current', half: true },
      { k: 'sessionPhoto', t: 'image', fold: true, l: 'A different photo for this role only (optional)', shot: 'coordinator', ratio: 0.8, h: 'Leave empty to use their main photo.' },
      { k: 'message', t: 'textarea', l: 'Welcome message (shown on the home page for the current coordinator)' }
    ],
    event: [
      { k: 'title', t: 'text', l: 'Programme name', req: true },
      { k: 'cancelled', t: 'bool', l: 'Cancelled', h: 'It stays on the website and in people\'s calendars marked "Cancelled", so nobody turns up.' }, { k: 'cancelReason', t: 'text', l: 'Reason it is cancelled (optional)' },
      { k: 'chapter', t: 'chapter', l: 'Organised by', national: true },
      { k: 'date', t: 'date', l: 'Start date', half: true, h: 'Leave empty if not yet announced.' }, { k: 'endDate', t: 'date', l: 'End date (optional)', half: true },
      { k: 'time', t: 'time', l: 'Start time', half: true }, { k: 'endTime', t: 'time', l: 'End time (optional)', half: true }, { k: 'fee', t: 'text', l: 'Fee', ph: 'Free', half: true },
      { k: 'venue', t: 'text', l: 'Venue', h: 'Write "Online" if there is no physical venue.' }, { k: 'address', t: 'text', l: 'Address' },
      { k: 'onlineLink', t: 'url', l: 'Online link (optional)', h: 'Zoom, Google Meet, YouTube or WhatsApp link. It goes into people\'s calendars too.' },
      { k: 'summary', t: 'textarea', l: 'Short summary' },
      { k: 'hymns', t: 'hymns', l: 'Hymns (numbers, optional)', ph: 'e.g. 12, 245' },
      { k: 'body', t: 'markdown', l: 'Full details' },
      { k: 'poster', t: 'image', l: 'Flyer / poster', shot: 'event', ratio: 1.6 },
      { k: 'registrationUrl', t: 'url', l: 'Registration link', h: 'e.g. a Google Form link' }, { k: 'registrationDeadline', t: 'date', l: 'Registration closes', half: true },
      { k: 'contact', t: 'text', l: 'Enquiries (phone / WhatsApp)', half: true }
    ],
    scanQuestion: [
      { k: 'line', t: 'text', l: 'The question (poster line)', req: true, ph: 'Tired of being tired?', h: 'Short and bold. It is the poster and the first screen.' },
      { k: 'kind', t: 'select', l: 'Kind', half: true, options: [['general', 'General: no name or logo'], ['gospel', 'Gospel page: branded for a campus']] },
      { k: 'colour', t: 'select', l: 'Colour', half: true, options: [['red', 'Fire red'], ['navy', 'Army navy'], ['yellow', 'Glory yellow'], ['blue', 'Electric blue'], ['orange', 'Flame orange'], ['deep', 'Deep blue']], h: 'Poster and page use the same GBMSF brand colour.' },
      { k: 'sub', t: 'text', l: 'Subtext (optional)', ph: "You don't have to figure everything out alone.", h: 'Under the big line, on the poster and the first screen.' },
      { k: 'verses', t: 'list', l: 'Bible verses', item: 'ref', h: 'World English Bible (free to use). The first shows on Reveal, the others on the next screen.', fields: [{ k: 'ref', t: 'text', l: 'Reference', ph: 'Matthew 11:28' }, { k: 'text', t: 'textarea', l: 'Verse text' }] },
      { k: 'reveal', t: 'textarea', l: 'Reveal text', h: 'Short. A blank line starts a new paragraph.' },
      { k: 'need', t: 'text', l: 'Need it speaks to (your notes)', half: true, ph: 'Weariness' },
      { k: 'order', t: 'number', l: 'Order (optional)', half: true, h: 'Lower numbers first in lists.' },
      { k: 'bridgeLabel', t: 'text', l: 'Go-deeper button', half: true, ph: 'What kind of rest?' },
      { k: 'draft', t: 'bool', l: 'Draft (not on the website yet)', half: true },
      { k: 'bridgeText', t: 'textarea', l: 'Bridge screen', h: 'One or two sentences that name the deeper need.' }
    ],
    scanCampus: [
      { k: 'short', t: 'text', l: 'Short name', req: true, half: true, ph: 'FUADSI' },
      { k: 'chapter', t: 'chapter', l: 'GBMSF fellowship there', half: true, h: '(none) if there is no chapter or cell yet.' },
      { k: 'name', t: 'text', l: 'Full name of the university' },
      { k: 'city', t: 'text', l: 'Town', half: true }, { k: 'state', t: 'text', l: 'State', half: true, ph: 'Osun State', h: 'Used to suggest the nearest chapters.' },
      { k: 'logo', t: 'image', l: 'University logo (optional)', ratio: 1 },
      { k: 'note', t: 'text', l: 'Note (for the team)' }
    ],
    scanSettings: [
      { k: 'steps', t: 'list', l: 'Gospel path (four screens)', item: 'title', h: 'The same for every question.', fields: [{ k: 'title', t: 'text', l: 'Title', half: true }, { k: 'button', t: 'text', l: 'Button', half: true }, { k: 'text', t: 'textarea', l: 'Text' }, { k: 'verseRef', t: 'text', l: 'Verse reference', half: true }, { k: 'verseText', t: 'textarea', l: 'Verse text (WEB)' }] },
      { k: 'prayer', t: 'textarea', l: 'Prayer (Receive Jesus)' },
      { k: 'notYet', t: 'text', l: 'Not yet' },
      { k: 'footer', t: 'text', l: 'Footer name', ph: 'Scan & Discover', half: true }
    ],
    resource: [
      { k: 'title', t: 'text', l: 'Title', ph: 'Workers\' Training Manual', req: true },
      { k: 'category', t: 'text', l: 'Category', ph: 'Workers\' training', half: true, list: 'res-cats', h: 'Resources with the same category are shown together, e.g. Workers\' training, Discipleship, Bible study outlines.' },
      { k: 'chapter', t: 'chapter', l: 'From', national: true, half: true },
      { k: 'collection', t: 'text', l: 'Collection (optional)', half: true, ph: 'Foundations of faith', h: 'A themed set inside a category. Same name = grouped together, with its own page.' },
      { k: 'tags', t: 'tags', l: 'Topics', half: true, ph: 'Prayer, Holy Spirit', h: 'Comma between topics. Helps people find it with search.' },
      { k: 'featured', t: 'bool', l: 'Featured (top of Resources and on the home page)', half: true },
      { k: 'featuredOrder', t: 'number', l: 'Featured order (optional)', half: true, h: 'Lower numbers first.' },
      { k: 'summary', t: 'textarea', l: 'Short description (1–2 sentences, used on the card, the PDF cover and by Google)' },
      { k: 'edition', t: 'text', l: 'Edition (optional)', ph: '1st edition, 2026', half: true },
      { k: 'updated', t: 'date', l: 'Last updated', half: true, h: 'Set automatically when you publish a change to the text.' },
      { k: 'body', t: 'markdown', l: 'The text', tall: true, sections: true, h: 'Click "Open the editor" to write. Use a Section for each main part, such as each lesson: it starts a new page in the PDF and appears in the contents. Have it in Word already? Use "Import from Word" above, or paste it straight into the editor. Leave empty if you only want to offer an uploaded file.' },
      { k: 'file', t: 'file', l: 'Or upload a ready-made file (PDF or Word)', h: 'Only used when "The text" is empty. Good for documents you do not want to retype.' },
      { k: 'order', t: 'number', l: 'Order in its category (optional)', half: true, h: 'Lower numbers come first.' },
      { k: 'draft', t: 'bool', l: 'Draft (don\'t show on the website yet)' },
      { k: 'pastEditions', t: 'list', l: 'Earlier editions', item: 'edition', h: 'Filled in for you by "Start a new edition". Each stays downloadable.', fields: [{ k: 'edition', t: 'text', l: 'Edition', half: true }, { k: 'date', t: 'date', l: 'Date', half: true }, { k: 'file', t: 'file', l: 'File' }] }
    ],
    resourceGroups: [
      { k: 'resourceCategories', t: 'list', l: 'Categories (in the order shown on the website)', add: '+ Add a category', item: 'name', h: 'Categories not listed here come after these.', fields: [{ k: 'name', t: 'text', l: 'Name', half: true, ph: 'Discipleship' }, { k: 'blurb', t: 'text', l: 'One line under the heading (optional)', half: true }] },
      { k: 'resourceCollections', t: 'list', l: 'Collections (themed sets inside a category)', add: '+ Add a collection', item: 'name', h: 'Give a collection a short description here. Pick the collection on each resource.', fields: [{ k: 'name', t: 'text', l: 'Name', half: true, ph: 'Foundations of faith' }, { k: 'category', t: 'text', l: 'Category', half: true }, { k: 'blurb', t: 'text', l: 'Short description (optional)' }] }
    ],
    post: [
      { k: 'title', t: 'text', l: 'Title', req: true },
      { k: 'chapter', t: 'chapter', l: 'Posted by', national: true },
      { k: 'date', t: 'date', l: 'Publish date', half: true, h: 'Future dates stay hidden until that day.' }, { k: 'authors', t: 'list', l: 'Written by (optional)', item: 'name', add: '+ Add a writer', h: 'One or more writers. Each can have a name, a role or unit, or both. The chapter is added by itself, e.g. "Tolu Adebayo, Publicity Secretary, GBMSF UNILESA".', fields: [{ k: 'name', t: 'text', l: 'Name', half: true, ph: 'e.g. Tolu Adebayo' }, { k: 'role', t: 'text', l: 'Role or unit', half: true, ph: 'e.g. Publicity Secretary' }] },
      { k: 'summary', t: 'textarea', l: 'Summary (1–2 sentences, used by Google)' },
      { k: 'cover', t: 'image', l: 'Cover photo', shot: 'post', ratio: 1.78 },
      { k: 'tags', t: 'tags', l: 'Tags', ph: 'Testimony, Freshers' },
      { k: 'draft', t: 'bool', l: 'Draft (don\'t show on the website yet)' },
      { k: 'body', t: 'markdown', l: 'Article', tall: true }
    ]
  };
})();
