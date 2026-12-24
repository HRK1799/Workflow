// The words of the masjid page and the masjid desk, in English, Hindi and Urdu. {0}, {1} are filled in by t().
const KEY = 'masjidLang';
export const LANGS = [['en', 'English'], ['hi', 'हिन्दी'], ['ur', 'اردو']];

export const TEXT = {
  // Prayers
  fajr: ['Fajr', 'फ़ज्र', 'فجر'], dhuhr: ['Dhuhr', 'ज़ुहर', 'ظہر'], asr: ['Asr', 'अस्र', 'عصر'], maghrib: ['Maghrib', 'मग़रिब', 'مغرب'], isha: ['Isha', 'इशा', 'عشاء'], jumuah: ['Jumuah', 'जुमा', 'جمعہ'],
  // The masjid page
  language: ['Language', 'भाषा', 'زبان'], loading: ['Loading…', 'लोड हो रहा है…', 'لوڈ ہو رہا ہے…'],
  notFound: ['This masjid is not in the network. It may still be waiting to be checked.', 'यह मस्जिद नेटवर्क में नहीं है। हो सकता है इसकी जाँच अभी बाकी हो।', 'یہ مسجد نیٹ ورک میں نہیں ہے۔ ممکن ہے اس کی جانچ ابھی باقی ہو۔'],
  offline: ['This could not be loaded. Check your connection and try again.', 'लोड नहीं हो सका। इंटरनेट देखें और फिर कोशिश करें।', 'لوڈ نہیں ہو سکا۔ انٹرنیٹ دیکھیں اور دوبارہ کوشش کریں۔'],
  retry: ['Try again', 'फिर कोशिश करें', 'دوبارہ کوشش کریں'], verified: ['Verified {0}', 'सत्यापित {0}', 'تصدیق شدہ {0}'],
  follow: ['Follow', 'फ़ॉलो करें', 'فالو کریں'], following: ['Following', 'फ़ॉलो कर रहे हैं', 'فالو کر رہے ہیں'], directions: ['Directions', 'रास्ता', 'راستہ'], share: ['Share', 'शेयर करें', 'شیئر کریں'],
  copied: ['Link copied.', 'लिंक कॉपी हो गया।', 'لنک کاپی ہو گیا۔'],
  followOn: ['You will get a notification when the times change.', 'समय बदलने पर आपको सूचना मिलेगी।', 'اوقات بدلنے پر آپ کو اطلاع ملے گی۔'],
  followNoPush: ['Saved in your masjids on this phone. Notifications are not on: allow them for this site to hear about changed times.', 'इस फ़ोन पर आपकी मस्जिदों में सेव हो गई। सूचनाएँ बंद हैं: समय बदलने की ख़बर के लिए इस साइट को अनुमति दें।', 'اس فون پر آپ کی مساجد میں محفوظ ہو گئی۔ اطلاعات بند ہیں: اوقات کی تبدیلی جاننے کے لیے اس سائٹ کو اجازت دیں۔'],
  followIOS: ['Saved on this phone. On iPhone, add Read Quran to your Home Screen and open it there to get notifications.', 'इस फ़ोन पर सेव हो गई। iPhone पर सूचना के लिए Read Quran को होम स्क्रीन पर जोड़ें और वहीं से खोलें।', 'اس فون پر محفوظ ہو گئی۔ iPhone پر اطلاعات کے لیے Read Quran کو ہوم اسکرین پر شامل کریں اور وہیں سے کھولیں۔'],
  nextJamaat: ['Next jamaat', 'अगली जमाअत', 'اگلی جماعت'], tomorrow: ['Tomorrow', 'कल', 'کل'], inTime: ['in {0}', '{0} में', '{0} میں'], hm: ['{0} h {1} min', '{0} घंटे {1} मिनट', '{0} گھنٹے {1} منٹ'], mins: ['{0} min', '{0} मिनट', '{0} منٹ'], nowT: ['now', 'अभी', 'ابھی'],
  times: ['Jamaat times', 'जमाअत का समय', 'جماعت کے اوقات'], noJumuah: ['Not held here', 'यहाँ नहीं होता', 'یہاں نہیں ہوتا'], afterSunset: ['{0} min after sunset', 'सूर्यास्त के {0} मिनट बाद', 'غروب کے {0} منٹ بعد'],
  confirmedBy: ['Confirmed by the masjid on {0}', 'मस्जिद ने {0} को पुष्टि की', 'مسجد نے {0} کو تصدیق کی'],
  stale: ['Nobody at the masjid has confirmed these times since {0}. Please check with the masjid before you go.', '{0} के बाद मस्जिद से किसी ने इन समयों की पुष्टि नहीं की। जाने से पहले मस्जिद से पूछ लें।', '{0} کے بعد مسجد سے کسی نے ان اوقات کی تصدیق نہیں کی۔ جانے سے پہلے مسجد سے معلوم کر لیں۔'],
  changesFrom: ['New times from {0}', '{0} से नया समय', '{0} سے نئے اوقات'], ist: ['All times are India time.', 'सभी समय भारतीय समय में हैं।', 'تمام اوقات ہندوستانی وقت کے مطابق ہیں۔'],
  facilities: ['Facilities', 'सुविधाएँ', 'سہولیات'], women: ['Women’s prayer area', 'महिलाओं की नमाज़ की जगह', 'خواتین کی نماز کی جگہ'], wudu: ['Wudu area', 'वुज़ू की जगह', 'وضو کی جگہ'], toilets: ['Toilets', 'शौचालय', 'بیت الخلا'], parking: ['Parking', 'पार्किंग', 'پارکنگ'], wheelchair: ['Wheelchair access', 'व्हीलचेयर की सुविधा', 'وہیل چیئر کی سہولت'], classes: ['Quran classes', 'क़ुरआन की कक्षाएँ', 'قرآن کی کلاسیں'], funeral: ['Janazah services', 'जनाज़े की व्यवस्था', 'جنازے کا انتظام'],
  reportTitle: ['Report a mistake', 'ग़लती बताएँ', 'غلطی بتائیں'], rTimes: ['The times are wrong', 'समय ग़लत है', 'اوقات غلط ہیں'], rPlace: ['The place is wrong', 'जगह ग़लत है', 'جگہ غلط ہے'], rClosed: ['The masjid is closed', 'मस्जिद बंद है', 'مسجد بند ہے'], rOther: ['Something else', 'कुछ और', 'کچھ اور'],
  reportHint: ['What should it be? (optional)', 'सही क्या है? (वैकल्पिक)', 'درست کیا ہے؟ (اختیاری)'], send: ['Send', 'भेजें', 'بھیجیں'], reportSent: ['Thank you. The masjid’s team will see it.', 'शुक्रिया। मस्जिद की टीम इसे देखेगी।', 'شکریہ۔ مسجد کی ٹیم اسے دیکھے گی۔'], reportSignIn: ['Sign in to report', 'बताने के लिए साइन इन करें', 'بتانے کے لیے سائن ان کریں'],
  onTeam: ['On this masjid’s team? Open the masjid desk', 'इस मस्जिद की टीम में हैं? मस्जिद डेस्क खोलें', 'اس مسجد کی ٹیم میں ہیں؟ مسجد ڈیسک کھولیں'],
  // The desk
  desk: ['Masjid desk', 'मस्जिद डेस्क', 'مسجد ڈیسک'], signInTitle: ['Sign in first', 'पहले साइन इन करें', 'پہلے سائن ان کریں'], signInText: ['The masjid desk is for committees and muezzins. It uses your free Read Quran account; you come back here after signing in.', 'मस्जिद डेस्क कमेटी और मुअज़्ज़िन के लिए है। इसमें आपका मुफ़्त Read Quran खाता चलता है; साइन इन के बाद आप यहीं लौटेंगे।', 'مسجد ڈیسک کمیٹی اور مؤذن کے لیے ہے۔ اس میں آپ کا مفت Read Quran اکاؤنٹ چلتا ہے؛ سائن ان کے بعد آپ یہیں واپس آئیں گے۔'], signInBtn: ['Sign in or create an account', 'साइन इन करें या खाता बनाएँ', 'سائن ان کریں یا اکاؤنٹ بنائیں'],
  mine: ['My masjids', 'मेरी मस्जिदें', 'میری مساجد'], register: ['Register', 'रजिस्टर करें', 'رجسٹر کریں'], admin: ['Admin', 'Admin', 'Admin'],
  none: ['You are not in a masjid’s team yet. Register your masjid, or ask its lead for an invite link.', 'आप अभी किसी मस्जिद की टीम में नहीं हैं। अपनी मस्जिद रजिस्टर करें, या उसके ज़िम्मेदार से इनवाइट लिंक माँगें।', 'آپ ابھی کسی مسجد کی ٹیم میں نہیں ہیں۔ اپنی مسجد رجسٹر کریں، یا اس کے ذمہ دار سے دعوت کا لنک مانگیں۔'],
  sPending: ['Waiting to be checked', 'जाँच बाकी है', 'جانچ باقی ہے'], sVerified: ['Verified', 'सत्यापित', 'تصدیق شدہ'], sRejected: ['Declined', 'अस्वीकृत', 'نامنظور'], sSuspended: ['Paused', 'रोकी गई', 'روکی گئی'],
  pendingNote: ['We will call your committee to check the details. The page opens to everyone after that.', 'जानकारी जाँचने के लिए हम आपकी कमेटी को फ़ोन करेंगे। उसके बाद पेज सबके लिए खुलेगा।', 'تفصیلات کی جانچ کے لیے ہم آپ کی کمیٹی کو فون کریں گے۔ اس کے بعد صفحہ سب کے لیے کھلے گا۔'], reason: ['Reason: {0}', 'वजह: {0}', 'وجہ: {0}'],
  lead: ['Masjid lead', 'ज़िम्मेदार', 'ذمہ دار'], helper: ['Muezzin or helper', 'मुअज़्ज़िन या सहायक', 'مؤذن یا معاون'], back: ['Back', 'वापस', 'واپس'], openPage: ['Open the public page', 'सार्वजनिक पेज खोलें', 'عوامی صفحہ کھولیں'],
  editTimes: ['Today’s jamaat times', 'आज की जमाअत का समय', 'آج کی جماعت کے اوقات'], earlier: ['5 minutes earlier', '5 मिनट पहले', '5 منٹ پہلے'], later: ['5 minutes later', '5 मिनट बाद', '5 منٹ بعد'],
  maghribSet: ['Maghrib time', 'मग़रिब का समय', 'مغرب کا وقت'], fixed: ['At a set time', 'तय समय पर', 'مقررہ وقت پر'], bySunset: ['Minutes after sunset (changes by itself)', 'सूर्यास्त के इतने मिनट बाद (अपने आप बदलता है)', 'غروب کے اتنے منٹ بعد (خود بدلتا ہے)'], addJumuah: ['Add a Jumuah time', 'जुमा का समय जोड़ें', 'جمعہ کا وقت شامل کریں'], remove: ['Remove', 'हटाएँ', 'ہٹائیں'],
  confirmTimes: ['The times are right', 'समय सही है', 'اوقات درست ہیں'], saveTimes: ['Save the new times', 'नया समय सेव करें', 'نئے اوقات محفوظ کریں'], fromLater: ['Start from a later date', 'बाद की तारीख़ से लागू करें', 'بعد کی تاریخ سے لاگو کریں'], fromDate: ['Starts on', 'कब से', 'کب سے'],
  savedTold: ['Saved. Followers are being told.', 'सेव हो गया। फ़ॉलो करने वालों को बताया जा रहा है।', 'محفوظ ہو گیا۔ فالو کرنے والوں کو بتایا جا رہا ہے۔'], saved: ['Saved.', 'सेव हो गया।', 'محفوظ ہو گیا۔'], confirmed: ['Thank you. The times are confirmed for today.', 'शुक्रिया। आज के लिए समय की पुष्टि हो गई।', 'شکریہ۔ آج کے لیے اوقات کی تصدیق ہو گئی۔'], cancelNext: ['Cancel this change', 'यह बदलाव रद्द करें', 'یہ تبدیلی منسوخ کریں'], working: ['Working…', 'हो रहा है…', 'ہو رہا ہے…'],
  weekly: ['Please confirm at least once a week, even when nothing changes.', 'समय न बदले तब भी हफ़्ते में एक बार पुष्टि ज़रूर करें।', 'اوقات نہ بدلیں تب بھی ہفتے میں ایک بار تصدیق ضرور کریں۔'],
  poster: ['QR poster for the door', 'दरवाज़े के लिए QR पोस्टर', 'دروازے کے لیے QR پوسٹر'], posterText: ['People scan it to see the times. They need no app and no account.', 'लोग इसे स्कैन करके समय देख सकते हैं। ऐप या खाते की ज़रूरत नहीं।', 'لوگ اسے اسکین کر کے اوقات دیکھ سکتے ہیں۔ ایپ یا اکاؤنٹ کی ضرورت نہیں۔'], posterMake: ['Make the poster', 'पोस्टर बनाएँ', 'پوسٹر بنائیں'], download: ['Save the picture', 'तस्वीर सेव करें', 'تصویر محفوظ کریں'],
  pScan: ['Scan for jamaat times', 'जमाअत का समय देखने के लिए स्कैन करें', 'جماعت کے اوقات کے لیے اسکین کریں'], pHow: ['Open your phone’s camera and point it at the code', 'फ़ोन का कैमरा खोलें और कोड की ओर करें', 'فون کا کیمرہ کھولیں اور کوڈ کی طرف کریں'], pFollow: ['Tap Follow to hear when the times change', 'समय बदलने की सूचना के लिए फ़ॉलो करें', 'اوقات کی تبدیلی جاننے کے لیے فالو کریں'],
  details: ['Masjid details', 'मस्जिद की जानकारी', 'مسجد کی تفصیلات'], address: ['Street and landmark', 'गली और पहचान की जगह', 'گلی اور نشانی'], about: ['About the masjid (public, optional)', 'मस्जिद के बारे में (सार्वजनिक, वैकल्पिक)', 'مسجد کے بارے میں (عوامی، اختیاری)'], save: ['Save', 'सेव करें', 'محفوظ کریں'], nameFixed: ['The name and place were verified. To change them, contact the admin.', 'नाम और जगह सत्यापित हैं। बदलने के लिए admin से संपर्क करें।', 'نام اور جگہ تصدیق شدہ ہیں۔ بدلنے کے لیے admin سے رابطہ کریں۔'],
  team: ['Team', 'टीम', 'ٹیم'], you: ['You', 'आप', 'آپ'], twoLeads: ['Add a second lead, so the masjid does not depend on one person.', 'एक और ज़िम्मेदार जोड़ें, ताकि मस्जिद एक ही व्यक्ति पर निर्भर न रहे।', 'ایک اور ذمہ دار شامل کریں، تاکہ مسجد ایک ہی شخص پر منحصر نہ رہے۔'], leave: ['Leave', 'टीम छोड़ें', 'ٹیم چھوڑیں'], sureRemove: ['Remove {0} from the team?', '{0} को टीम से हटाएँ?', '{0} کو ٹیم سے ہٹائیں؟'],
  invite: ['Invite someone', 'किसी को बुलाएँ', 'کسی کو دعوت دیں'], theirName: ['Their name', 'उनका नाम', 'ان کا نام'], theirRole: ['What they will do', 'उनका काम', 'ان کا کام'], roleHelp: ['A muezzin or helper can change the times. A lead can also change details and the team.', 'मुअज़्ज़िन या सहायक समय बदल सकते हैं। ज़िम्मेदार जानकारी और टीम भी बदल सकते हैं।', 'مؤذن یا معاون اوقات بدل سکتے ہیں۔ ذمہ دار تفصیلات اور ٹیم بھی بدل سکتے ہیں۔'],
  makeInvite: ['Make an invite link', 'इनवाइट लिंक बनाएँ', 'دعوت کا لنک بنائیں'], inviteReady: ['Send this link only to {0}. It works once, for 7 days.', 'यह लिंक सिर्फ़ {0} को भेजें। यह एक बार, 7 दिन तक चलेगा।', 'یہ لنک صرف {0} کو بھیجیں۔ یہ ایک بار، 7 دن تک چلے گا۔'], inviteMsg: ['Assalamu alaikum. Please join the team of {0} on Read Quran: {1}', 'अस्सलामु अलैकुम। Read Quran पर {0} की टीम में शामिल हों: {1}', 'السلام علیکم۔ Read Quran پر {0} کی ٹیم میں شامل ہوں: {1}'], openInvites: ['Open invites', 'बाकी इनवाइट', 'باقی دعوتیں'], cancel: ['Cancel', 'रद्द करें', 'منسوخ کریں'],
  joinTitle: ['You are invited to a masjid’s team', 'आपको एक मस्जिद की टीम में बुलाया गया है', 'آپ کو ایک مسجد کی ٹیم میں دعوت دی گئی ہے'], joinText: ['Join only if you know who sent you this link. Your name will be shown to the masjid’s leads.', 'तभी जुड़ें जब लिंक भेजने वाले को जानते हों। आपका नाम मस्जिद के ज़िम्मेदारों को दिखेगा।', 'تبھی شامل ہوں جب لنک بھیجنے والے کو جانتے ہوں۔ آپ کا نام مسجد کے ذمہ داران کو نظر آئے گا۔'], join: ['Join the team', 'टीम में शामिल हों', 'ٹیم میں شامل ہوں'], notNow: ['Not now', 'अभी नहीं', 'ابھی نہیں'], joined: ['You are in the team.', 'आप टीम में शामिल हो गए।', 'آپ ٹیم میں شامل ہو گئے۔'],
  reports: ['Reported mistakes', 'बताई गई ग़लतियाँ', 'بتائی گئی غلطیاں'], done: ['Done', 'हो गया', 'ہو گیا'],
  // Registering
  regTitle: ['Register your masjid', 'अपनी मस्जिद रजिस्टर करें', 'اپنی مسجد رجسٹر کریں'], step: ['Step {0} of 4: {1}', 'चरण {0} / 4: {1}', 'مرحلہ {0} / 4: {1}'], st1: ['The masjid', 'मस्जिद', 'مسجد'], st2: ['The committee', 'कमेटी', 'کمیٹی'], st3: ['Jamaat times', 'जमाअत का समय', 'جماعت کے اوقات'], st4: ['Proof', 'सबूत', 'ثبوت'],
  name: ['Name of the masjid', 'मस्जिद का नाम', 'مسجد کا نام'], city: ['City, town or village', 'शहर, क़स्बा या गाँव', 'شہر، قصبہ یا گاؤں'], pin: ['PIN code', 'पिन कोड', 'پن کوڈ'], managed: ['Managed by', 'प्रबंधन', 'انتظام'], trust: ['A trust', 'ट्रस्ट', 'ٹرسٹ'], waqf: ['Waqf', 'वक़्फ़', 'وقف'], committee: ['A committee', 'कमेटी', 'کمیٹی'], other: ['Other', 'अन्य', 'دیگر'],
  place: ['Place on the map', 'नक़्शे पर जगह', 'نقشے پر جگہ'], placeHint: ['18.52043, 73.85674 or a Google Maps link', '18.52043, 73.85674 या Google Maps लिंक', '18.52043, 73.85674 یا Google Maps لنک'], here: ['I am at the masjid: use my position', 'मैं मस्जिद में हूँ: मेरी जगह लें', 'میں مسجد میں ہوں: میری جگہ لیں'], checkMap: ['Check it on the map', 'नक़्शे पर जाँचें', 'نقشے پر جانچیں'], noPosition: ['Your position could not be read. Type or paste the place instead.', 'आपकी जगह नहीं मिली। जगह लिखें या पेस्ट करें।', 'آپ کی جگہ نہیں مل سکی۔ جگہ لکھیں یا پیسٹ کریں۔'],
  peopleText: ['We will call both people to check the masjid. Their names and numbers are never shown to the public.', 'मस्जिद की जाँच के लिए हम दोनों को फ़ोन करेंगे। उनके नाम और नंबर सबको कभी नहीं दिखेंगे।', 'مسجد کی جانچ کے لیے ہم دونوں کو فون کریں گے۔ ان کے نام اور نمبر عوام کو کبھی نظر نہیں آئیں گے۔'], person: ['Person {0}', 'व्यक्ति {0}', 'شخص {0}'], pName: ['Name', 'नाम', 'نام'], post: ['Position (president, secretary, imam…)', 'पद (सदर, सेक्रेटरी, इमाम…)', 'عہدہ (صدر، سیکرٹری، امام…)'], phone: ['Phone number', 'फ़ोन नंबर', 'فون نمبر'],
  proofText: ['Add a photo of the masjid’s notice board, and a letter from the committee if you have one. Only the admin sees them.', 'मस्जिद के नोटिस बोर्ड की तस्वीर और हो सके तो कमेटी का पत्र जोड़ें। इन्हें सिर्फ़ admin देखेगा।', 'مسجد کے نوٹس بورڈ کی تصویر اور ہو سکے تو کمیٹی کا خط شامل کریں۔ انہیں صرف admin دیکھے گا۔'], proofLater: ['Photos cannot be added yet. We will ask for them when we call.', 'अभी तस्वीरें नहीं जोड़ी जा सकतीं। फ़ोन करते समय हम माँग लेंगे।', 'ابھی تصاویر شامل نہیں کی جا سکتیں۔ فون کرتے وقت ہم مانگ لیں گے۔'], addFile: ['Add a photo or PDF', 'तस्वीर या PDF जोड़ें', 'تصویر یا PDF شامل کریں'], agree: ['The committee knows about this and has agreed', 'कमेटी को इसकी जानकारी है और वह सहमत है', 'کمیٹی کو اس کا علم ہے اور وہ متفق ہے'],
  next: ['Save and continue', 'सेव करके आगे बढ़ें', 'محفوظ کر کے آگے بڑھیں'], sendReg: ['Send for checking', 'जाँच के लिए भेजें', 'جانچ کے لیے بھیجیں'], regSent: ['Sent. We will call your committee to check the details.', 'भेज दिया गया। जानकारी जाँचने के लिए हम आपकी कमेटी को फ़ोन करेंगे।', 'بھیج دیا گیا۔ تفصیلات کی جانچ کے لیے ہم آپ کی کمیٹی کو فون کریں گے۔'],
};
/** The server's messages, for the other two languages (English shows them as they come). */
const SERVER = {
  'enter the name of the masjid': ['मस्जिद का नाम लिखें', 'مسجد کا نام لکھیں'], 'add the place of the masjid': ['मस्जिद की जगह जोड़ें', 'مسجد کی جگہ شامل کریں'],
  'only masjids in India can be registered for now': ['अभी सिर्फ़ भारत की मस्जिदें रजिस्टर हो सकती हैं', 'ابھی صرف ہندوستان کی مساجد رجسٹر ہو سکتی ہیں'],
  'enter the city, town or village': ['शहर, क़स्बा या गाँव लिखें', 'شہر، قصبہ یا گاؤں لکھیں'], 'enter the 6-digit PIN code': ['6 अंकों का पिन कोड लिखें', '6 ہندسوں کا پن کوڈ لکھیں'],
  'enter a phone number for both committee members': ['दोनों सदस्यों का फ़ोन नंबर लिखें', 'دونوں ارکان کا فون نمبر لکھیں'], 'enter two committee members': ['कमेटी के दो सदस्यों की जानकारी लिखें', 'کمیٹی کے دو ارکان کی تفصیل لکھیں'],
  'the two committee members need different phone numbers': ['दोनों सदस्यों के फ़ोन नंबर अलग होने चाहिए', 'دونوں ارکان کے فون نمبر الگ ہونے چاہئیں'], 'confirm that the committee has agreed': ['पुष्टि करें कि कमेटी सहमत है', 'تصدیق کریں کہ کمیٹی متفق ہے'],
  'a masjid at this place is already registered; ask its committee for an invite': ['इस जगह की मस्जिद पहले से रजिस्टर है; उसकी कमेटी से इनवाइट माँगें', 'اس جگہ کی مسجد پہلے سے رجسٹر ہے؛ اس کی کمیٹی سے دعوت مانگیں'],
  'you have 3 masjids waiting to be checked; please wait for those first': ['आपकी 3 मस्जिदों की जाँच बाकी है; पहले उनका इंतज़ार करें', 'آپ کی 3 مساجد کی جانچ باقی ہے؛ پہلے ان کا انتظار کریں'],
  'Asr should be after Dhuhr': ['अस्र का समय ज़ुहर के बाद होना चाहिए', 'عصر کا وقت ظہر کے بعد ہونا چاہیے'], 'check the order of Asr, Maghrib and Isha': ['अस्र, मग़रिब और इशा का क्रम जाँचें', 'عصر، مغرب اور عشاء کی ترتیب جانچیں'], 'Maghrib can be 0 to 30 minutes after sunset': ['मग़रिब सूर्यास्त के 0 से 30 मिनट बाद हो सकती है', 'مغرب غروب کے 0 سے 30 منٹ بعد ہو سکتی ہے'],
  'the new times must start after today': ['नया समय आज के बाद से शुरू होना चाहिए', 'نئے اوقات آج کے بعد سے شروع ہونے چاہئیں'], 'choose a date in the next 4 months': ['अगले 4 महीनों की कोई तारीख़ चुनें', 'اگلے 4 مہینوں کی کوئی تاریخ چنیں'], 'choose the date the new times start': ['नया समय शुरू होने की तारीख़ चुनें', 'نئے اوقات شروع ہونے کی تاریخ چنیں'],
  'this invite has been used or has expired; ask for a new one': ['यह इनवाइट इस्तेमाल हो चुका है या इसकी मियाद ख़त्म है; नया माँगें', 'یہ دعوت استعمال ہو چکی ہے یا اس کی مدت ختم ہے؛ نئی مانگیں'], 'you are already in this masjid\'s team': ['आप पहले से इस मस्जिद की टीम में हैं', 'آپ پہلے سے اس مسجد کی ٹیم میں ہیں'],
  'a masjid needs at least one lead; add another lead first': ['मस्जिद में कम से कम एक ज़िम्मेदार ज़रूरी है; पहले दूसरा जोड़ें', 'مسجد میں کم از کم ایک ذمہ دار ضروری ہے؛ پہلے دوسرا شامل کریں'], 'only this masjid\'s team can do this': ['यह काम सिर्फ़ इस मस्जिद की टीम कर सकती है', 'یہ کام صرف اس مسجد کی ٹیم کر سکتی ہے'],
  'please sign in again': ['कृपया फिर से साइन इन करें', 'براہ کرم دوبارہ سائن ان کریں'],
};

let lang = null;
export function getLang() {
  if (lang) return lang;
  let v = null;
  try { v = localStorage.getItem(KEY); } catch { /* this visit only */ }
  const phone = String(globalThis.navigator?.language || 'en').slice(0, 2);
  lang = LANGS.some(([k]) => k === v) ? v : LANGS.some(([k]) => k === phone) ? phone : 'en';
  return lang;
}
export function setLang(l) { lang = l; try { localStorage.setItem(KEY, l); } catch { /* this visit only */ } }
const at = (l) => LANGS.findIndex(([k]) => k === l);
export const t = (key, ...args) => (TEXT[key]?.[at(getLang())] ?? key).replace(/\{(\d)\}/g, (_, i) => args[i] ?? '');
/** An error from the server or the phone, as a sentence in the chosen language where there is one. */
export function say(message) {
  const m = String(message || '');
  const i = at(getLang()) - 1;
  if (i >= 0) {
    if (SERVER[m]) return SERVER[m][i];
    const time = m.match(/^(enter the time for|check the time for) (\w+)/);
    const key = time?.[2].toLowerCase();
    if (TEXT[key]) return time[1][0] === 'e' ? [`${t(key)} का समय लिखें`, `${t(key)} کا وقت لکھیں`][i] : [`${t(key)} का समय जाँचें: AM या PM ग़लत हो सकता है`, `${t(key)} کا وقت جانچیں: AM یا PM غلط ہو سکتا ہے`][i];
  }
  return `${m.charAt(0).toUpperCase()}${m.slice(1)}${/[.!?]$/.test(m) ? '' : '.'}`;
}
/** A date (YYYY-MM-DD or a moment) in the chosen language, by India's calendar. */
export const dateText = (d, opts = { day: 'numeric', month: 'long' }) => new Date(typeof d === 'string' ? `${d}T00:00:00+05:30` : d).toLocaleDateString(`${getLang()}-IN-u-nu-latn`, { ...opts, timeZone: 'Asia/Kolkata' });
/** Sets the page's language and direction, and fills every [data-t] and the language picker. */
export function applyLang(root = document) {
  root.documentElement.lang = getLang();
  root.documentElement.dir = getLang() === 'ur' ? 'rtl' : 'ltr';
  for (const e of root.querySelectorAll('[data-t]')) e.textContent = t(e.dataset.t);
}
/** The language picker, a <select>. onChange runs after the page's words have changed. */
export function langPicker(select, onChange) {
  select.replaceChildren(...LANGS.map(([value, textContent]) => Object.assign(document.createElement('option'), { value, textContent })));
  select.value = getLang();
  select.setAttribute('aria-label', t('language'));
  select.onchange = () => { setLang(select.value); applyLang(); select.setAttribute('aria-label', t('language')); onChange?.(); };
  applyLang();
}
