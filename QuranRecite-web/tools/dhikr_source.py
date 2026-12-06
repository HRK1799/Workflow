"""The dhikr library's source list, curated by hand. tools/build_dhikr.py turns it into src/dhikr.json.

Rules (keep them when adding an entry):
- Only the Quran and authentic hadith collections; every entry names its reference.
- A count (`n`) only where the narration gives one; otherwise None and the reader sets a goal.
- A virtue (`virtue`) only as the narration states it, with its own reference.
- Quranic duas: `quran` = (surah, ayah) or (surah, ayah, first_word, last_word) to take a dua out of a longer
  ayah (1-based word numbers in the Uthmani text); the Arabic comes from api.alquran.cloud, never typed in.
- Hadith Arabic is typed here; build_dhikr.py checks it letter by letter against Hisn al-Muslim when the
  same words appear there, and lists any that differ.

Scenes: beads, garden, scale, treasure, forgive, mend, provision, relief, cool, lanterns, shield, stars, light, calm.
"""

CATEGORIES = [
    ('after-salah', 'After salah'),
    ('morning-evening', 'Morning & evening'),
    ('praise', 'Glorifying Allah'),
    ('forgiveness', 'Forgiveness'),
    ('salawat', 'Salawat on the Prophet ﷺ'),
    ('hardship', 'Hardship & grief'),
    ('provision', 'Provision & ease'),
    ('protection', 'Protection'),
    ('sleep', 'Night & sleep'),
    ('prophets', 'Duas of the Prophets'),
    ('quran-duas', 'Duas from the Quran'),
    ('guidance', 'Guidance & the heart'),
    ('healing', 'Illness & healing'),
    ('travel', 'Travel'),
]

D = []
def add(id, cat, scene, ar, tr, en, src, n=None, virtue=None, when=None, quran=None, steps=None):
    D.append(dict(id=id, cat=cat, scene=scene, ar=ar, tr=tr, en=en, src=src, n=n, virtue=virtue, when=when, quran=quran, steps=steps))

# ---------- After salah ----------
add('salah-istighfar', 'after-salah', 'light',
    'أَسْتَغْفِرُ اللَّهَ (ثَلَاثًا)، اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    "Astaghfirullah (3 times). Allahumma antas-salamu wa minkas-salam, tabarakta ya dhal-jalali wal-ikram",
    'I seek Allah’s forgiveness (3 times). O Allah, You are Peace and from You is peace. Blessed are You, O Owner of majesty and honour.',
    'Muslim 591', n=1, when='After each obligatory prayer')
add('salah-tasbih', 'after-salah', 'beads', '', '', 'The tasbih after salah: 33, 33, 33, then the words of tawhid to complete a hundred.',
    'Muslim 597', when='After each obligatory prayer',
    virtue='His sins are forgiven even if they are like the foam of the sea. (Muslim 597)',
    steps=[
        dict(ar='سُبْحَانَ اللَّهِ', tr='SubhanAllah', en='Glory be to Allah', n=33),
        dict(ar='الْحَمْدُ لِلَّهِ', tr='Alhamdulillah', en='All praise is for Allah', n=33),
        dict(ar='اللَّهُ أَكْبَرُ', tr='Allahu Akbar', en='Allah is the Greatest', n=33),
        dict(ar='لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
             tr="La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir",
             en='None has the right to be worshipped but Allah alone, without partner. His is the dominion and His is the praise, and He is over all things capable.', n=1),
    ])
add('salah-help', 'after-salah', 'light',
    'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ',
    "Allahumma a'inni 'ala dhikrika wa shukrika wa husni 'ibadatik",
    'O Allah, help me to remember You, to thank You, and to worship You well.',
    'Abu Dawud 1522; an-Nasa’i 1303', when='At the end of each prayer')

# ---------- Morning & evening ----------
add('me-sayyid-istighfar', 'morning-evening', 'forgive',
    'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    "Allahumma anta Rabbi la ilaha illa ant, khalaqtani wa ana 'abduk, wa ana 'ala 'ahdika wa wa'dika mastata't, a'udhu bika min sharri ma sana't, abu'u laka bini'matika 'alayy, wa abu'u bidhanbi faghfir li, fa innahu la yaghfirudh-dhunuba illa ant",
    'O Allah, You are my Lord; none has the right to be worshipped but You. You created me and I am Your servant, and I keep Your covenant and promise as much as I can. I seek refuge in You from the evil of what I have done. I acknowledge Your favour upon me and I acknowledge my sin, so forgive me, for none forgives sins but You.',
    'al-Bukhari 6306', n=1, when='Morning and evening',
    virtue='The best way of seeking forgiveness: whoever says it with certainty in the day and dies before evening, or at night and dies before morning, is among the people of Paradise. (al-Bukhari 6306)')
add('me-subhanallah-100', 'morning-evening', 'garden',
    'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ', 'SubhanAllahi wa bihamdih', 'Glory be to Allah and praise be to Him.',
    'Muslim 2692; al-Bukhari 6405', n=100, when='Morning and evening',
    virtue='No one brings on the Day of Resurrection anything better, except one who said the same or more. (Muslim 2692)')
add('me-hasbiyallah', 'morning-evening', 'cool',
    'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
    "Hasbiyallahu la ilaha illa huwa, 'alayhi tawakkaltu wa huwa Rabbul-'arshil-'azim",
    'Allah is sufficient for me; none has the right to be worshipped but Him. In Him I put my trust, and He is the Lord of the Mighty Throne.',
    'Abu Dawud 5081; Quran 9:129', n=7, when='Morning and evening')
add('me-raditu', 'morning-evening', 'light',
    'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
    "Raditu billahi Rabba, wa bil-Islami dina, wa bi-Muhammadin sallallahu 'alayhi wa sallama nabiyya",
    'I am pleased with Allah as my Lord, with Islam as my religion, and with Muhammad ﷺ as my Prophet.',
    'Abu Dawud 5072; at-Tirmidhi 3389', n=3, when='Morning and evening')
add('me-bismillah', 'morning-evening', 'shield',
    'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ',
    "Bismillahil-ladhi la yadurru ma'asmihi shay'un fil-ardi wa la fis-sama'i wa huwas-Sami'ul-'Alim",
    'In the name of Allah, with whose name nothing on earth or in the heavens can cause harm, and He is the All-Hearing, the All-Knowing.',
    'Abu Dawud 5088; at-Tirmidhi 3388', n=3, when='Morning and evening',
    virtue='Nothing will harm him. (at-Tirmidhi 3388)')
add('me-kalimat', 'morning-evening', 'shield',
    'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
    "A'udhu bikalimatillahit-tammati min sharri ma khalaq",
    'I seek refuge in the perfect words of Allah from the evil of what He has created.',
    'Muslim 2709; at-Tirmidhi 3604', n=3, when='Evening')
add('me-afiyah', 'morning-evening', 'shield',
    'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ',
    "Allahumma inni as'alukal-'afwa wal-'afiyata fid-dunya wal-akhirah",
    'O Allah, I ask You for pardon and well-being in this world and the Hereafter.',
    'Abu Dawud 5074; Ibn Majah 3871', when='Morning and evening')
add('me-afini', 'morning-evening', 'shield',
    'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ',
    "Allahumma 'afini fi badani, Allahumma 'afini fi sam'i, Allahumma 'afini fi basari, la ilaha illa ant",
    'O Allah, grant me well-being in my body. O Allah, grant me well-being in my hearing. O Allah, grant me well-being in my sight. None has the right to be worshipped but You.',
    'Abu Dawud 5090', n=3, when='Morning and evening')
add('me-asbahna', 'morning-evening', 'light',
    'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ',
    "Asbahna wa asbahal-mulku lillah, walhamdu lillah, la ilaha illallahu wahdahu la sharika lah",
    'We have reached the morning and the dominion belongs to Allah. Praise is for Allah. None has the right to be worshipped but Allah alone, without partner. (In the evening: Amsayna wa amsal-mulku lillah.)',
    'Muslim 2723', when='Morning (evening: amsayna)')
add('me-bika', 'morning-evening', 'light',
    'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ',
    "Allahumma bika asbahna, wa bika amsayna, wa bika nahya, wa bika namutu, wa ilaykan-nushur",
    'O Allah, by You we reach the morning and by You we reach the evening, by You we live and by You we die, and to You is the resurrection. (In the evening it ends: wa ilaykal-masir.)',
    'at-Tirmidhi 3391; Abu Dawud 5068', when='Morning (evening order reversed)')
add('me-ma-asbaha', 'morning-evening', 'scale',
    'اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ',
    "Allahumma ma asbaha bi min ni'matin aw bi-ahadin min khalqika faminka wahdaka la sharika lak, falakal-hamdu wa lakash-shukr",
    'O Allah, whatever blessing I or any of Your creation have reached this morning is from You alone, without partner. To You is all praise and to You is all thanks.',
    'Abu Dawud 5073', when='Morning (evening: ma amsa)',
    virtue='Whoever says it in the morning has given thanks for that day. (Abu Dawud 5073)')
add('me-alim-ghayb', 'morning-evening', 'shield',
    'اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ',
    "Allahumma 'alimal-ghaybi wash-shahadah, fatiras-samawati wal-ard, Rabba kulli shay'in wa malikah, ash-hadu an la ilaha illa ant, a'udhu bika min sharri nafsi wa min sharrish-shaytani wa shirkih",
    'O Allah, Knower of the unseen and the seen, Creator of the heavens and the earth, Lord and Sovereign of all things, I bear witness that none has the right to be worshipped but You. I seek refuge in You from the evil of my soul and from the evil of Shaytan and his call to shirk.',
    'Abu Dawud 5067; at-Tirmidhi 3392', when='Morning, evening and before sleep')
add('me-qul', 'morning-evening', 'shield', '', 'Al-Ikhlas, Al-Falaq and An-Nas',
    'Say: He is Allah, the One… Say: I seek refuge in the Lord of daybreak… Say: I seek refuge in the Lord of mankind…',
    'Abu Dawud 5082; at-Tirmidhi 3575', n=3, when='Morning and evening', quran=[(112, 1), (112, 2), (112, 3), (112, 4), (113, 1), (113, 2), (113, 3), (113, 4), (113, 5), (114, 1), (114, 2), (114, 3), (114, 4), (114, 5), (114, 6)],
    virtue='They will suffice you against everything. (Abu Dawud 5082)')
add('me-tahlil-100', 'morning-evening', 'treasure',
    'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ',
    "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir",
    'None has the right to be worshipped but Allah alone, without partner. His is the dominion and His is the praise, and He is over all things capable.',
    'al-Bukhari 6403; Muslim 2691', n=100, when='In the day',
    virtue='Like freeing ten slaves; a hundred good deeds are written, a hundred sins are erased, and it is a protection from Shaytan that day until evening. (al-Bukhari 6403)')

# ---------- Glorifying Allah ----------
add('pr-subhanallah', 'praise', 'beads', 'سُبْحَانَ اللَّهِ', 'SubhanAllah', 'Glory be to Allah.',
    'Muslim 2698', n=100, virtue='A thousand good deeds are written for him, or a thousand sins are erased. (Muslim 2698)')
add('pr-alhamdulillah', 'praise', 'scale', 'الْحَمْدُ لِلَّهِ', 'Alhamdulillah', 'All praise is for Allah.',
    'Muslim 223', virtue='“Alhamdulillah” fills the scale. (Muslim 223)')
add('pr-allahuakbar', 'praise', 'beads', 'اللَّهُ أَكْبَرُ', 'Allahu Akbar', 'Allah is the Greatest.', 'al-Bukhari 6329; Muslim 597')
add('pr-tahlil', 'praise', 'light', 'لَا إِلَهَ إِلَّا اللَّهُ', 'La ilaha illallah', 'None has the right to be worshipped but Allah.',
    'at-Tirmidhi 3383', virtue='The best remembrance is “La ilaha illallah”. (at-Tirmidhi 3383)')
add('pr-azim', 'praise', 'garden', 'سُبْحَانَ اللَّهِ الْعَظِيمِ وَبِحَمْدِهِ', "SubhanAllahil-'Azimi wa bihamdih",
    'Glory be to Allah the Magnificent, and praise be to Him.', 'at-Tirmidhi 3464',
    virtue='A palm tree is planted for him in Paradise. (at-Tirmidhi 3464)')
add('pr-two-words', 'praise', 'scale', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، سُبْحَانَ اللَّهِ الْعَظِيمِ', "SubhanAllahi wa bihamdihi, SubhanAllahil-'Azim",
    'Glory be to Allah and praise be to Him; glory be to Allah the Magnificent.', 'al-Bukhari 6406; Muslim 2694',
    virtue='Two words light on the tongue, heavy on the scale, beloved to the Most Merciful. (al-Bukhari 6406)')
add('pr-four', 'praise', 'garden', 'سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ',
    'SubhanAllah, walhamdulillah, wa la ilaha illallah, wallahu akbar',
    'Glory be to Allah, praise be to Allah, none has the right to be worshipped but Allah, and Allah is the Greatest.', 'Muslim 2137; at-Tirmidhi 3462',
    virtue='The most beloved words to Allah (Muslim 2137); the plants of Paradise (at-Tirmidhi 3462).')
add('pr-hawqala', 'praise', 'stone', 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ', 'La hawla wa la quwwata illa billah',
    'There is no might nor power except with Allah.', 'al-Bukhari 4205; Muslim 2704',
    virtue='A treasure from the treasures of Paradise. (al-Bukhari 4205)')
add('pr-adada', 'praise', 'scale', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ',
    "SubhanAllahi wa bihamdihi, 'adada khalqihi, wa rida nafsihi, wa zinata 'arshihi, wa midada kalimatih",
    'Glory be to Allah and praise be to Him, as many as His creation, as much as pleases Him, as heavy as His Throne, and as much as the ink of His words.',
    'Muslim 2726', n=3, when='Morning')
add('pr-subhan-hamd', 'praise', 'stars', 'سُبْحَانَ اللَّهِ وَالْحَمْدُ لِلَّهِ', 'SubhanAllah walhamdulillah', 'Glory be to Allah and praise be to Allah.',
    'Muslim 223', virtue='They fill what is between the heavens and the earth. (Muslim 223)')
add('pr-jalal', 'praise', 'light', 'يَا ذَا الْجَلَالِ وَالْإِكْرَامِ', 'Ya Dhal-Jalali wal-Ikram', 'O Owner of majesty and honour.',
    'at-Tirmidhi 3525', virtue='“Hold fast to: Ya Dhal-Jalali wal-Ikram.” (at-Tirmidhi 3525)')
add('pr-hayy', 'praise', 'calm', 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ', 'Ya Hayyu ya Qayyum, birahmatika astaghith',
    'O Ever-Living, O Sustainer of all, by Your mercy I seek help.', 'at-Tirmidhi 3524', when='When something distressed the Prophet ﷺ')
add('pr-quddus', 'praise', 'stars', 'سُبْحَانَ الْمَلِكِ الْقُدُّوسِ', "Subhanal-Malikil-Quddus", 'Glory be to the King, the Most Holy.',
    'Abu Dawud 1430; an-Nasa’i 1699', n=3, when='After witr')

# ---------- Forgiveness ----------
add('fo-astaghfirullah', 'forgiveness', 'forgive', 'أَسْتَغْفِرُ اللَّهَ', 'Astaghfirullah', 'I seek Allah’s forgiveness.',
    'al-Bukhari 6307', virtue='The Prophet ﷺ sought forgiveness more than seventy times a day. (al-Bukhari 6307)')
add('fo-atubu', 'forgiveness', 'forgive', 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ', 'Astaghfirullaha wa atubu ilayh',
    'I seek Allah’s forgiveness and I repent to Him.', 'Muslim 2702; al-Bukhari 6307', n=100,
    virtue='“I repent to Allah a hundred times a day.” (Muslim 2702)')
add('fo-hayy', 'forgiveness', 'forgive', 'أَسْتَغْفِرُ اللَّهَ الْعَظِيمَ الَّذِي لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ وَأَتُوبُ إِلَيْهِ',
    "Astaghfirullahal-'Azimal-ladhi la ilaha illa huwal-Hayyul-Qayyumu wa atubu ilayh",
    'I seek forgiveness of Allah the Magnificent, besides whom none has the right to be worshipped, the Ever-Living, the Sustainer, and I repent to Him.',
    'Abu Dawud 1517; at-Tirmidhi 3577', n=3,
    virtue='He is forgiven, even if he fled from the battlefield. (Abu Dawud 1517)')
add('fo-tawwab', 'forgiveness', 'forgive', 'رَبِّ اغْفِرْ لِي وَتُبْ عَلَيَّ إِنَّكَ أَنْتَ التَّوَّابُ الرَّحِيمُ',
    "Rabbighfir li wa tub 'alayya innaka antat-Tawwabur-Rahim",
    'My Lord, forgive me and accept my repentance; You are the Accepter of repentance, the Most Merciful.',
    'Abu Dawud 1516; at-Tirmidhi 3434', n=100, virtue='Counted from the Prophet ﷺ a hundred times in one sitting. (Abu Dawud 1516)')
add('fo-afuw', 'forgiveness', 'forgive', 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي',
    "Allahumma innaka 'Afuwwun tuhibbul-'afwa fa'fu 'anni", 'O Allah, You are Pardoning and love to pardon, so pardon me.',
    'at-Tirmidhi 3513; Ibn Majah 3850', when='Especially in the last ten nights of Ramadan')
add('fo-zalamtu', 'forgiveness', 'forgive', 'اللَّهُمَّ إِنِّي ظَلَمْتُ نَفْسِي ظُلْمًا كَثِيرًا، وَلَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ، فَاغْفِرْ لِي مَغْفِرَةً مِنْ عِنْدِكَ، وَارْحَمْنِي، إِنَّكَ أَنْتَ الْغَفُورُ الرَّحِيمُ',
    "Allahumma inni zalamtu nafsi zulman kathira, wa la yaghfirudh-dhunuba illa ant, faghfir li maghfiratan min 'indik, warhamni, innaka antal-Ghafurur-Rahim",
    'O Allah, I have wronged myself greatly, and none forgives sins but You, so forgive me with forgiveness from You and have mercy on me; You are the Forgiving, the Merciful.',
    'al-Bukhari 834; Muslim 2705', when='At the end of the prayer')
add('fo-majlis', 'forgiveness', 'forgive', 'سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ',
    "Subhanaka Allahumma wa bihamdik, ash-hadu an la ilaha illa ant, astaghfiruka wa atubu ilayk",
    'Glory be to You, O Allah, and praise be to You. I bear witness that none has the right to be worshipped but You. I seek Your forgiveness and repent to You.',
    'at-Tirmidhi 3433; Abu Dawud 4859', when='Before leaving a gathering',
    virtue='He is forgiven what happened in that gathering. (at-Tirmidhi 3433)')
add('fo-bihamdihi', 'forgiveness', 'forgive', 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ، أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    'SubhanAllahi wa bihamdih, astaghfirullaha wa atubu ilayh', 'Glory be to Allah and praise be to Him; I seek Allah’s forgiveness and repent to Him.',
    'Muslim 484', virtue='The Prophet ﷺ said it often. (Muslim 484)')

# ---------- Salawat ----------
add('sa-salli', 'salawat', 'lanterns', 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ', "Allahumma salli 'ala Muhammad", 'O Allah, send blessings upon Muhammad.',
    'Muslim 408', virtue='Whoever sends blessings upon me once, Allah sends blessings upon him ten times. (Muslim 408)')
add('sa-ibrahimiyyah', 'salawat', 'lanterns',
    'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ، اللَّهُمَّ بَارِكْ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ، كَمَا بَارَكْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ، إِنَّكَ حَمِيدٌ مَجِيدٌ',
    "Allahumma salli 'ala Muhammadin wa 'ala ali Muhammad, kama sallayta 'ala Ibrahima wa 'ala ali Ibrahim, innaka Hamidun Majid. Allahumma barik 'ala Muhammadin wa 'ala ali Muhammad, kama barakta 'ala Ibrahima wa 'ala ali Ibrahim, innaka Hamidun Majid",
    'O Allah, send blessings upon Muhammad and the family of Muhammad, as You sent blessings upon Ibrahim and the family of Ibrahim; You are Praiseworthy, Glorious. O Allah, bless Muhammad and the family of Muhammad, as You blessed Ibrahim and the family of Ibrahim; You are Praiseworthy, Glorious.',
    'al-Bukhari 3370')
add('sa-sallallahu', 'salawat', 'lanterns', 'صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ', "Sallallahu 'alayhi wa sallam", 'May Allah send blessings and peace upon him.',
    'Quran 33:56', virtue='Allah and His angels send blessings upon the Prophet. O you who believe, send blessings upon him and greet him with peace. (Quran 33:56)')
add('sa-friday', 'salawat', 'lanterns', 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ', "Allahumma salli wa sallim 'ala nabiyyina Muhammad",
    'O Allah, send blessings and peace upon our Prophet Muhammad.', 'Abu Dawud 1047', when='Especially on Friday',
    virtue='“Send many blessings upon me on Friday, for your blessings are shown to me.” (Abu Dawud 1047)')

# ---------- Hardship & grief ----------
add('ha-hamm', 'hardship', 'calm',
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ',
    "Allahumma inni a'udhu bika minal-hammi wal-hazan, wal-'ajzi wal-kasal, wal-bukhli wal-jubn, wa dala'id-dayni wa ghalabatir-rijal",
    'O Allah, I seek refuge in You from worry and grief, from helplessness and laziness, from miserliness and cowardice, from the burden of debt and from being overpowered by men.',
    'al-Bukhari 6369')
add('ha-karb', 'hardship', 'relief',
    'لَا إِلَهَ إِلَّا اللَّهُ الْعَظِيمُ الْحَلِيمُ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ الْعَرْشِ الْعَظِيمِ، لَا إِلَهَ إِلَّا اللَّهُ رَبُّ السَّمَاوَاتِ وَرَبُّ الْأَرْضِ وَرَبُّ الْعَرْشِ الْكَرِيمِ',
    "La ilaha illallahul-'Azimul-Halim, la ilaha illallahu Rabbul-'arshil-'azim, la ilaha illallahu Rabbus-samawati wa Rabbul-ardi wa Rabbul-'arshil-karim",
    'None has the right to be worshipped but Allah, the Magnificent, the Forbearing. None but Allah, Lord of the Mighty Throne. None but Allah, Lord of the heavens, Lord of the earth and Lord of the Noble Throne.',
    'al-Bukhari 6346; Muslim 2730', when='In distress')
add('ha-rahmataka', 'hardship', 'calm', 'اللَّهُمَّ رَحْمَتَكَ أَرْجُو فَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ، وَأَصْلِحْ لِي شَأْنِي كُلَّهُ، لَا إِلَهَ إِلَّا أَنْتَ',
    "Allahumma rahmataka arju fala takilni ila nafsi tarfata 'ayn, wa aslih li sha'ni kullah, la ilaha illa ant",
    'O Allah, it is Your mercy I hope for, so do not leave me to myself even for the blink of an eye, and set right all my affairs. None has the right to be worshipped but You.',
    'Abu Dawud 5090', when='In distress')
add('ha-rabbi', 'hardship', 'calm', 'اللَّهُ اللَّهُ رَبِّي لَا أُشْرِكُ بِهِ شَيْئًا', "Allahu Allahu Rabbi la ushriku bihi shay'a",
    'Allah, Allah is my Lord; I associate nothing with Him.', 'Abu Dawud 1525; Ibn Majah 3882', when='In distress')
add('ha-sahl', 'hardship', 'stone', 'اللَّهُمَّ لَا سَهْلَ إِلَّا مَا جَعَلْتَهُ سَهْلًا، وَأَنْتَ تَجْعَلُ الْحَزْنَ إِذَا شِئْتَ سَهْلًا',
    "Allahumma la sahla illa ma ja'altahu sahla, wa anta taj'alul-hazna idha shi'ta sahla",
    'O Allah, nothing is easy except what You make easy, and You make the difficult easy if You will.', 'Ibn Hibban 974', when='When something is difficult')
add('ha-musibah', 'hardship', 'mend', 'إِنَّا لِلَّهِ وَإِنَّا إِلَيْهِ رَاجِعُونَ، اللَّهُمَّ أْجُرْنِي فِي مُصِيبَتِي وَأَخْلِفْ لِي خَيْرًا مِنْهَا',
    "Inna lillahi wa inna ilayhi raji'un, Allahumma'jurni fi musibati wakhluf li khayran minha",
    'To Allah we belong and to Him we return. O Allah, reward me in my affliction and replace it for me with something better.',
    'Muslim 918', when='When an affliction strikes', virtue='Allah replaces it with something better. (Muslim 918)')
add('ha-qadar', 'hardship', 'calm', 'قَدَرُ اللَّهِ وَمَا شَاءَ فَعَلَ', "Qadarullahi wa ma sha'a fa'al", 'It is Allah’s decree, and He does what He wills.',
    'Muslim 2664', when='When something you dislike happens')
add('ha-jabr', 'hardship', 'mend', 'اللَّهُمَّ اغْفِرْ لِي، وَارْحَمْنِي، وَاهْدِنِي، وَاجْبُرْنِي، وَعَافِنِي، وَارْزُقْنِي، وَارْفَعْنِي',
    "Allahummaghfir li, warhamni, wahdini, wajburni, wa 'afini, warzuqni, warfa'ni",
    'O Allah, forgive me, have mercy on me, guide me, mend me, grant me well-being, provide for me and raise me.',
    'Ibn Majah 898; at-Tirmidhi 284', when='Between the two prostrations')
add('ha-hasbuna', 'hardship', 'stone', 'حَسْبُنَا اللَّهُ وَنِعْمَ الْوَكِيلُ', "Hasbunallahu wa ni'mal-wakil", 'Allah is sufficient for us, and He is the best Disposer of affairs.',
    'al-Bukhari 4563; Quran 3:173', virtue='Ibrahim said it when he was thrown into the fire. (al-Bukhari 4563)')
add('ha-hasbi', 'hardship', 'cool', 'حَسْبِيَ اللَّهُ وَنِعْمَ الْوَكِيلُ', "Hasbiyallahu wa ni'mal-wakil", 'Allah is sufficient for me, and He is the best Disposer of affairs.',
    'al-Bukhari 4564', virtue='The last words of Ibrahim when he was thrown into the fire. (al-Bukhari 4564)')
add('ha-abduka', 'hardship', 'calm',
    'اللَّهُمَّ إِنِّي عَبْدُكَ، ابْنُ عَبْدِكَ، ابْنُ أَمَتِكَ، نَاصِيَتِي بِيَدِكَ، مَاضٍ فِيَّ حُكْمُكَ، عَدْلٌ فِيَّ قَضَاؤُكَ، أَسْأَلُكَ بِكُلِّ اسْمٍ هُوَ لَكَ سَمَّيْتَ بِهِ نَفْسَكَ، أَوْ أَنْزَلْتَهُ فِي كِتَابِكَ، أَوْ عَلَّمْتَهُ أَحَدًا مِنْ خَلْقِكَ، أَوِ اسْتَأْثَرْتَ بِهِ فِي عِلْمِ الْغَيْبِ عِنْدَكَ، أَنْ تَجْعَلَ الْقُرْآنَ رَبِيعَ قَلْبِي، وَنُورَ صَدْرِي، وَجَلَاءَ حُزْنِي، وَذَهَابَ هَمِّي',
    "Allahumma inni 'abduk, ibnu 'abdik, ibnu amatik, nasiyati biyadik, madin fiyya hukmuk, 'adlun fiyya qada'uk, as'aluka bikulli ismin huwa lak, sammayta bihi nafsak, aw anzaltahu fi kitabik, aw 'allamtahu ahadan min khalqik, awista'tharta bihi fi 'ilmil-ghaybi 'indak, an taj'alal-Qur'ana rabi'a qalbi, wa nura sadri, wa jala'a huzni, wa dhahaba hammi",
    'O Allah, I am Your servant, son of Your servant, son of Your maidservant. My forelock is in Your hand; Your command over me is done and Your decree over me is just. I ask You by every name that is Yours, by which You named Yourself, or revealed in Your Book, or taught to any of Your creation, or kept with You in the knowledge of the unseen, to make the Quran the spring of my heart, the light of my chest, the removal of my sadness and the end of my worry.',
    'Ahmad 3712', when='In worry and grief',
    virtue='Allah takes away his worry and grief and replaces it with joy. (Ahmad 3712)')
add('ha-yunus', 'hardship', 'relief', '', 'The dua of Yunus', 'There is no deity except You; glory be to You. Indeed, I have been of the wrongdoers.',
    'Quran 21:87; at-Tirmidhi 3505', quran=(21, 87, 15, 23),
    virtue='No Muslim calls upon Allah with it for anything except that He answers him. (at-Tirmidhi 3505)')

# ---------- Provision & ease ----------
add('pv-halal', 'provision', 'fish', 'اللَّهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ',
    "Allahummakfini bihalalika 'an haramik, wa aghnini bifadlika 'amman siwak",
    'O Allah, suffice me with what is lawful instead of what is unlawful, and make me independent by Your grace of all besides You.',
    'at-Tirmidhi 3563', when='For debt', virtue='Even if he had a debt like a mountain, Allah would settle it for him. (at-Tirmidhi 3563)')
add('pv-ilm', 'provision', 'provision', 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
    "Allahumma inni as'aluka 'ilman nafi'a, wa rizqan tayyiba, wa 'amalan mutaqabbala",
    'O Allah, I ask You for beneficial knowledge, good provision and accepted deeds.', 'Ibn Majah 925', when='After Fajr')
add('pv-hasanah', 'provision', 'provision', '', 'Rabbana atina fid-dunya hasanah',
    'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire.',
    'Quran 2:201; al-Bukhari 4522', quran=(2, 201, 4, 14), virtue='The dua the Prophet ﷺ made most often. (al-Bukhari 6389)')
add('pv-huda', 'provision', 'light', 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى',
    "Allahumma inni as'alukal-huda wat-tuqa wal-'afafa wal-ghina", 'O Allah, I ask You for guidance, piety, chastity and self-sufficiency.',
    'Muslim 2721')
add('pv-musa', 'provision', 'fish', '', 'The dua of Musa: Rabbi inni lima anzalta ilayya min khayrin faqir',
    'My Lord, I am in need of whatever good You send down to me.', 'Quran 28:24', quran=(28, 24, 8, 15))
add('pv-zidni', 'provision', 'light', '', "Rabbi zidni 'ilma", 'My Lord, increase me in knowledge.', 'Quran 20:114', quran=(20, 114, 15, 17))
add('pv-jannah', 'provision', 'garden', 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْجَنَّةَ وَأَعُوذُ بِكَ مِنَ النَّارِ',
    "Allahumma inni as'alukal-jannata wa a'udhu bika minan-nar", 'O Allah, I ask You for Paradise and seek refuge in You from the Fire.',
    'Abu Dawud 792; Ibn Majah 910')
add('pv-faqr', 'provision', 'shield', 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ',
    "Allahumma inni a'udhu bika minal-kufri wal-faqr, wa a'udhu bika min 'adhabil-qabr",
    'O Allah, I seek refuge in You from disbelief and poverty, and I seek refuge in You from the punishment of the grave.',
    'an-Nasa’i 1347; Abu Dawud 5090', n=3, when='Morning and evening')
add('pv-rahmah', 'provision', 'light', '', 'Rabbana atina min ladunka rahmah',
    'Our Lord, grant us mercy from Yourself and prepare for us right guidance in our affair.', 'Quran 18:10', quran=(18, 10, 7, 16))
add('pv-sabr', 'provision', 'calm', '', 'Rabbana afrigh ‘alayna sabra',
    'Our Lord, pour upon us patience, make our feet firm and give us victory over the disbelieving people.', 'Quran 2:250', quran=(2, 250, 6, 17))

# ---------- Protection ----------
add('pt-kursi', 'protection', 'shield', '', 'Ayat al-Kursi', 'Allah — there is no deity except Him, the Ever-Living, the Sustainer of all existence…',
    'al-Bukhari 2311; an-Nasa’i, al-Kubra 9928', quran=(2, 255), when='Before sleep, and after each obligatory prayer',
    virtue='A guardian from Allah stays with you and no devil comes near you until morning. (al-Bukhari 2311)')
add('pt-ta-awwudh', 'protection', 'shield', 'أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ', "A'udhu billahi minash-shaytanir-rajim",
    'I seek refuge in Allah from Shaytan, the accursed.', 'al-Bukhari 3282; Quran 16:98', when='When angry, and before reciting')
add('pt-fitan', 'protection', 'shield',
    'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، وَمِنْ عَذَابِ جَهَنَّمَ، وَمِنْ فِتْنَةِ الْمَحْيَا وَالْمَمَاتِ، وَمِنْ شَرِّ فِتْنَةِ الْمَسِيحِ الدَّجَّالِ',
    "Allahumma inni a'udhu bika min 'adhabil-qabr, wa min 'adhabi jahannam, wa min fitnatil-mahya wal-mamat, wa min sharri fitnatil-masihid-dajjal",
    'O Allah, I seek refuge in You from the punishment of the grave, from the punishment of Hell, from the trials of life and death, and from the evil of the trial of the False Messiah.',
    'Muslim 588', when='After the last tashahhud')
add('pt-shirk', 'protection', 'shield', 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ أَنْ أُشْرِكَ بِكَ وَأَنَا أَعْلَمُ، وَأَسْتَغْفِرُكَ لِمَا لَا أَعْلَمُ',
    "Allahumma inni a'udhu bika an ushrika bika wa ana a'lam, wa astaghfiruka lima la a'lam",
    'O Allah, I seek refuge in You from knowingly associating anything with You, and I seek Your forgiveness for what I do not know.',
    'al-Bukhari, al-Adab al-Mufrad 716')
add('pt-home', 'protection', 'shield', 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    "Bismillah, tawakkaltu 'alallah, wa la hawla wa la quwwata illa billah",
    'In the name of Allah, I put my trust in Allah, and there is no might nor power except with Allah.',
    'Abu Dawud 5095; at-Tirmidhi 3426', when='Leaving home', virtue='It is said to him: you are guided, sufficed and protected. (Abu Dawud 5095)')
add('pt-nuhur', 'protection', 'shield', 'اللَّهُمَّ إِنَّا نَجْعَلُكَ فِي نُحُورِهِمْ، وَنَعُوذُ بِكَ مِنْ شُرُورِهِمْ',
    "Allahumma inna naj'aluka fi nuhurihim, wa na'udhu bika min shururihim",
    'O Allah, we place You before them and seek refuge in You from their evil.', 'Abu Dawud 1537', when='When you fear people')
add('pt-ikfini', 'protection', 'shield', 'اللَّهُمَّ اكْفِنِيهِمْ بِمَا شِئْتَ', "Allahummakfinihim bima shi't", 'O Allah, suffice me against them however You will.',
    'Muslim 3005', when='When you fear people')
add('pt-ghadab', 'protection', 'stars', 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّةِ مِنْ غَضَبِهِ وَعِقَابِهِ، وَشَرِّ عِبَادِهِ، وَمِنْ هَمَزَاتِ الشَّيَاطِينِ وَأَنْ يَحْضُرُونِ',
    "A'udhu bikalimatillahit-tammati min ghadabihi wa 'iqabih, wa sharri 'ibadih, wa min hamazatish-shayatini wa an yahdurun",
    'I seek refuge in the perfect words of Allah from His anger and punishment, from the evil of His servants, and from the whispers of the devils and their presence.',
    'Abu Dawud 3893; at-Tirmidhi 3528', when='When frightened at night')
add('pt-ilm', 'protection', 'shield', 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ عِلْمٍ لَا يَنْفَعُ، وَمِنْ قَلْبٍ لَا يَخْشَعُ، وَمِنْ نَفْسٍ لَا تَشْبَعُ، وَمِنْ دَعْوَةٍ لَا يُسْتَجَابُ لَهَا',
    "Allahumma inni a'udhu bika min 'ilmin la yanfa', wa min qalbin la yakhsha', wa min nafsin la tashba', wa min da'watin la yustajabu laha",
    'O Allah, I seek refuge in You from knowledge that does not benefit, from a heart that is not humble, from a soul that is never satisfied, and from a supplication that is not answered.',
    'Muslim 2722')
add('pt-zawal', 'protection', 'shield', 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ زَوَالِ نِعْمَتِكَ، وَتَحَوُّلِ عَافِيَتِكَ، وَفُجَاءَةِ نِقْمَتِكَ، وَجَمِيعِ سَخَطِكَ',
    "Allahumma inni a'udhu bika min zawali ni'matik, wa tahawwuli 'afiyatik, wa fuja'ati niqmatik, wa jami'i sakhatik",
    'O Allah, I seek refuge in You from the loss of Your blessings, the change of Your gift of well-being, the suddenness of Your punishment, and all that displeases You.',
    'Muslim 2739')
add('pt-akhlaq', 'protection', 'shield', 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ مُنْكَرَاتِ الْأَخْلَاقِ، وَالْأَعْمَالِ، وَالْأَهْوَاءِ',
    "Allahumma inni a'udhu bika min munkaratil-akhlaqi wal-a'mali wal-ahwa'",
    'O Allah, I seek refuge in You from evil character, evil deeds and evil desires.', 'at-Tirmidhi 3591')
add('pt-hamazat', 'protection', 'shield', '', 'Rabbi a‘udhu bika min hamazatish-shayatin',
    'My Lord, I seek refuge in You from the incitements of the devils, and I seek refuge in You, my Lord, lest they be present with me.',
    'Quran 23:97–98', quran=[(23, 97, 2, 7), (23, 98)])

# ---------- Night & sleep ----------
add('sl-fatimah', 'sleep', 'stars', '', '', 'The tasbih of Fatimah before sleep: 33, 33, 34.',
    'al-Bukhari 3705; Muslim 2727', when='Before sleep',
    virtue='Better for you than a servant. (al-Bukhari 3705)',
    steps=[
        dict(ar='سُبْحَانَ اللَّهِ', tr='SubhanAllah', en='Glory be to Allah', n=33),
        dict(ar='الْحَمْدُ لِلَّهِ', tr='Alhamdulillah', en='All praise is for Allah', n=33),
        dict(ar='اللَّهُ أَكْبَرُ', tr='Allahu Akbar', en='Allah is the Greatest', n=34),
    ])
add('sl-bismika', 'sleep', 'stars', 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا', 'Bismika Allahumma amutu wa ahya', 'In Your name, O Allah, I die and I live.',
    'al-Bukhari 6324', when='Before sleep')
add('sl-qini', 'sleep', 'stars', 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ', "Allahumma qini 'adhabaka yawma tab'athu 'ibadak",
    'O Allah, protect me from Your punishment on the Day You resurrect Your servants.', 'Abu Dawud 5045; at-Tirmidhi 3398', n=3, when='Before sleep')
add('sl-janbi', 'sleep', 'stars', 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ',
    "Bismika Rabbi wada'tu janbi, wa bika arfa'uh, fa in amsakta nafsi farhamha, wa in arsaltaha fahfazha bima tahfazu bihi 'ibadakas-salihin",
    'In Your name, my Lord, I lay down my side and by You I raise it. If You take my soul, have mercy on it, and if You send it back, protect it as You protect Your righteous servants.',
    'al-Bukhari 6320', when='Before sleep')
add('sl-baqarah', 'sleep', 'stars', '', 'The last two ayat of Al-Baqarah', 'The Messenger has believed in what was revealed to him from his Lord…',
    'al-Bukhari 5009', quran=[(2, 285), (2, 286)], when='At night', virtue='They suffice him. (al-Bukhari 5009)')
add('sl-istaygaz', 'sleep', 'stars', 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، الْحَمْدُ لِلَّهِ، وَسُبْحَانَ اللَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    "La ilaha illallahu wahdahu la sharika lah, lahul-mulku wa lahul-hamd, wa huwa 'ala kulli shay'in qadir. Alhamdulillah, wa SubhanAllah, wa la ilaha illallah, wallahu akbar, wa la hawla wa la quwwata illa billah",
    'None has the right to be worshipped but Allah alone, without partner; His is the dominion and the praise, and He is over all things capable. Praise be to Allah, glory be to Allah, none but Allah, Allah is the Greatest, and there is no might nor power except with Allah.',
    'al-Bukhari 1154', when='On waking in the night', virtue='If he then asks forgiveness or makes dua, it is answered. (al-Bukhari 1154)')

# ---------- Duas of the Prophets (Quran) ----------
add('pq-adam', 'prophets', 'forgive', '', 'Adam and Hawwa: Rabbana zalamna anfusana',
    'Our Lord, we have wronged ourselves, and if You do not forgive us and have mercy on us, we will surely be among the losers.', 'Quran 7:23', quran=(7, 23, 2, 13))
add('pq-nuh', 'prophets', 'forgive', '', 'Nuh: Rabbighfir li wa liwalidayya',
    'My Lord, forgive me and my parents and whoever enters my house a believer, and the believing men and believing women.', 'Quran 71:28', quran=(71, 28, 1, 10))
add('pq-ibrahim-salah', 'prophets', 'light', '', 'Ibrahim: Rabbij‘alni muqimas-salah',
    'My Lord, make me an establisher of prayer, and from my descendants. Our Lord, accept my supplication.', 'Quran 14:40', quran=(14, 40))
add('pq-ibrahim-qabul', 'prophets', 'light', '', 'Ibrahim and Isma‘il: Rabbana taqabbal minna',
    'Our Lord, accept this from us; You are the All-Hearing, the All-Knowing.', 'Quran 2:127', quran=(2, 127, 8, 14))
add('pq-ibrahim-hukm', 'prophets', 'light', '', 'Ibrahim: Rabbi hab li hukman',
    'My Lord, grant me wisdom and join me with the righteous.', 'Quran 26:83', quran=(26, 83))
add('pq-musa-sadr', 'prophets', 'calm', '', 'Musa: Rabbishrah li sadri',
    'My Lord, expand my chest for me, ease my task for me, and untie the knot from my tongue so they may understand my speech.', 'Quran 20:25–28',
    quran=[(20, 25, 2, 4), (20, 26), (20, 27), (20, 28)])
add('pq-ayyub', 'prophets', 'mend', '', 'Ayyub: Anni massaniyad-durr',
    'Indeed, adversity has touched me, and You are the Most Merciful of the merciful.', 'Quran 21:83', quran=(21, 83, 5, 10))
add('pq-zakariyya', 'prophets', 'garden', '', 'Zakariyya: Rabbi la tadharni farda',
    'My Lord, do not leave me alone, and You are the best of inheritors.', 'Quran 21:89', quran=(21, 89, 5, 11))
add('pq-sulayman', 'prophets', 'scale', '', 'Sulayman: Rabbi awzi‘ni an ashkura ni‘matak',
    'My Lord, enable me to be grateful for Your favour which You have bestowed upon me and upon my parents, and to do righteousness that pleases You, and admit me by Your mercy among Your righteous servants.',
    'Quran 27:19', quran=(27, 19, 6, 24))
add('pq-yusuf', 'prophets', 'light', '', 'Yusuf: Tawaffani musliman wa alhiqni bis-salihin',
    'Creator of the heavens and the earth, You are my protector in this world and the Hereafter. Let me die a Muslim and join me with the righteous.',
    'Quran 12:101', quran=(12, 101, 10, 21))
add('pq-nuh-ilm', 'prophets', 'forgive', '', 'Nuh: Rabbi inni a‘udhu bika an as’alaka ma laysa li bihi ‘ilm',
    'My Lord, I seek refuge in You from asking You that of which I have no knowledge. Unless You forgive me and have mercy on me, I will be among the losers.',
    'Quran 11:47', quran=(11, 47, 2, 21))
add('pq-isa', 'prophets', 'provision', '', 'Isa: Warzuqna wa anta khayrur-raziqin',
    'O Allah, our Lord, send down to us a table from heaven to be a festival for us… and provide for us, and You are the best of providers.',
    'Quran 5:114', quran=(5, 114, 5, 22))
add('pq-lut', 'prophets', 'shield', '', 'Lut: Rabbi najjini wa ahli',
    'My Lord, save me and my family from what they do.', 'Quran 26:169', quran=(26, 169))
add('pq-shuayb', 'prophets', 'light', '', 'Shu‘ayb: Wa ma tawfiqi illa billah',
    'My success is only through Allah. Upon Him I rely, and to Him I turn.', 'Quran 11:88', quran=(11, 88, 28, 35))

# ---------- Duas from the Quran ----------
add('qd-walidayn', 'quran-duas', 'garden', '', 'Rabbirhamhuma kama rabbayani saghira',
    'My Lord, have mercy upon them as they brought me up when I was small.', 'Quran 17:24', quran=(17, 24, 8, 12))
add('qd-azwaj', 'quran-duas', 'garden', '', 'Rabbana hab lana min azwajina',
    'Our Lord, grant us from among our spouses and offspring comfort to our eyes, and make us leaders for the righteous.', 'Quran 25:74', quran=(25, 74, 3, 13))
add('qd-tuzigh', 'quran-duas', 'light', '', 'Rabbana la tuzigh qulubana',
    'Our Lord, do not let our hearts deviate after You have guided us, and grant us mercy from Yourself; You are the Bestower.', 'Quran 3:8', quran=(3, 8))
add('qd-baqarah-286', 'quran-duas', 'forgive', '', 'Rabbana la tu’akhidhna in nasina',
    'Our Lord, do not take us to task if we forget or err… pardon us, forgive us and have mercy on us. You are our Protector, so give us victory over the disbelieving people.',
    'Quran 2:286', quran=(2, 286, 13, 55))
add('qd-rahimin', 'quran-duas', 'forgive', '', 'Rabbighfir warham wa anta khayrur-rahimin',
    'My Lord, forgive and have mercy, and You are the best of the merciful.', 'Quran 23:118', quran=(23, 118, 2, 7))
add('qd-aal-imran', 'quran-duas', 'forgive', '', 'Rabbana innana amanna faghfir lana',
    'Our Lord, we have believed, so forgive us our sins and protect us from the punishment of the Fire.', 'Quran 3:16', quran=(3, 16, 3, 11))
add('qd-thabbit', 'quran-duas', 'calm', '', 'Rabbanaghfir lana dhunubana wa israfana fi amrina',
    'Our Lord, forgive us our sins and our excesses in our affairs, make our feet firm, and give us victory over the disbelieving people.',
    'Quran 3:147', quran=(3, 147, 7, 19))
add('qd-sabr-muslimin', 'quran-duas', 'calm', '', 'Rabbana afrigh ‘alayna sabran wa tawaffana muslimin',
    'Our Lord, pour upon us patience and let us die as Muslims.', 'Quran 7:126', quran=(7, 126, 11, 16))
add('qd-ikhwan', 'quran-duas', 'garden', '', 'Rabbanaghfir lana wa li-ikhwanina',
    'Our Lord, forgive us and our brothers who preceded us in faith, and put not in our hearts resentment toward those who believe. Our Lord, You are Kind and Merciful.',
    'Quran 59:10', quran=(59, 10, 6, 23))
add('qd-tawakkul', 'quran-duas', 'cool', '', '‘Alayka tawakkalna wa ilayka anabna',
    'Our Lord, upon You we have relied, to You we have returned, and to You is the destination.', 'Quran 60:4', quran=(60, 4, 46, 52))
add('qd-nur', 'quran-duas', 'light', '', 'Rabbana atmim lana nurana',
    'Our Lord, perfect for us our light and forgive us; You are over all things capable.', 'Quran 66:8', quran=(66, 8, 35, 45))
add('qd-mudkhal', 'quran-duas', 'light', '', 'Rabbi adkhilni mudkhala sidq',
    'My Lord, cause me to enter a sound entrance and to exit a sound exit, and grant me from Yourself a supporting authority.', 'Quran 17:80', quran=(17, 80, 2, 15))
add('qd-shukr', 'quran-duas', 'scale', '', 'Rabbi awzi‘ni an ashkura (Al-Ahqaf)',
    'My Lord, enable me to be grateful for Your favour… and make righteous for me my offspring. I have repented to You, and I am of the Muslims.',
    'Quran 46:15', quran=(46, 15, 22, 45))
add('qd-hasbunallah-tawbah', 'quran-duas', 'cool', '', 'Hasbiyallahu la ilaha illa huwa (At-Tawbah)',
    'Allah is sufficient for me; there is no deity except Him. Upon Him I have relied, and He is the Lord of the Great Throne.', 'Quran 9:129', quran=(9, 129, 4, 15))
add('qd-fatihah', 'quran-duas', 'light', '', 'Al-Fatihah: Ihdinas-siratal-mustaqim',
    'Guide us to the straight path — the path of those upon whom You have bestowed favour, not of those who have earned anger or of those who are astray.',
    'Quran 1:6–7', quran=[(1, 6), (1, 7)])

# ---------- Guidance & the heart ----------
add('gu-muqallib', 'guidance', 'light', 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ', "Ya Muqallibal-qulub, thabbit qalbi 'ala dinik",
    'O Turner of hearts, keep my heart firm upon Your religion.', 'at-Tirmidhi 2140', virtue='The dua the Prophet ﷺ made most often. (at-Tirmidhi 3522)')
add('gu-musarrif', 'guidance', 'light', 'اللَّهُمَّ مُصَرِّفَ الْقُلُوبِ صَرِّفْ قُلُوبَنَا عَلَى طَاعَتِكَ', "Allahumma musarrifal-qulub, sarrif qulubana 'ala ta'atik",
    'O Allah, Director of hearts, direct our hearts to Your obedience.', 'Muslim 2654')
add('gu-aslih', 'guidance', 'mend',
    'اللَّهُمَّ أَصْلِحْ لِي دِينِيَ الَّذِي هُوَ عِصْمَةُ أَمْرِي، وَأَصْلِحْ لِي دُنْيَايَ الَّتِي فِيهَا مَعَاشِي، وَأَصْلِحْ لِي آخِرَتِيَ الَّتِي فِيهَا مَعَادِي، وَاجْعَلِ الْحَيَاةَ زِيَادَةً لِي فِي كُلِّ خَيْرٍ، وَاجْعَلِ الْمَوْتَ رَاحَةً لِي مِنْ كُلِّ شَرٍّ',
    "Allahumma aslih li diniyal-ladhi huwa 'ismatu amri, wa aslih li dunyayal-lati fiha ma'ashi, wa aslih li akhiratiyal-lati fiha ma'adi, waj'alil-hayata ziyadatan li fi kulli khayr, waj'alil-mawta rahatan li min kulli sharr",
    'O Allah, set right my religion which is the safeguard of my affairs, set right my worldly life in which is my living, set right my Hereafter to which is my return. Make life an increase for me in all good, and make death a relief for me from all evil.',
    'Muslim 2720')
add('gu-ahyini', 'guidance', 'light', 'اللَّهُمَّ أَحْيِنِي مَا كَانَتِ الْحَيَاةُ خَيْرًا لِي، وَتَوَفَّنِي إِذَا كَانَتِ الْوَفَاةُ خَيْرًا لِي',
    "Allahumma ahyini ma kanatil-hayatu khayran li, wa tawaffani idha kanatil-wafatu khayran li",
    'O Allah, keep me alive as long as life is better for me, and take me when death is better for me.', 'al-Bukhari 5671; Muslim 2680')
add('gu-nur', 'guidance', 'light', 'اللَّهُمَّ اجْعَلْ فِي قَلْبِي نُورًا، وَفِي بَصَرِي نُورًا، وَفِي سَمْعِي نُورًا، وَعَنْ يَمِينِي نُورًا، وَعَنْ يَسَارِي نُورًا، وَفَوْقِي نُورًا، وَتَحْتِي نُورًا، وَأَمَامِي نُورًا، وَخَلْفِي نُورًا، وَاجْعَلْ لِي نُورًا',
    "Allahummaj'al fi qalbi nura, wa fi basari nura, wa fi sam'i nura, wa 'an yamini nura, wa 'an yasari nura, wa fawqi nura, wa tahti nura, wa amami nura, wa khalfi nura, waj'al li nura",
    'O Allah, place light in my heart, light in my sight, light in my hearing, light on my right and on my left, above me and below me, in front of me and behind me, and make for me light.',
    'al-Bukhari 6316; Muslim 763')
add('gu-hubb', 'guidance', 'garden', 'اللَّهُمَّ إِنِّي أَسْأَلُكَ حُبَّكَ، وَحُبَّ مَنْ يُحِبُّكَ، وَالْعَمَلَ الَّذِي يُبَلِّغُنِي حُبَّكَ',
    "Allahumma inni as'aluka hubbak, wa hubba man yuhibbuk, wal-'amalal-ladhi yuballighuni hubbak",
    'O Allah, I ask You for Your love, the love of those who love You, and the deeds that bring me to Your love.', 'at-Tirmidhi 3490')
add('gu-rushd', 'guidance', 'light', 'اللَّهُمَّ أَلْهِمْنِي رُشْدِي، وَأَعِذْنِي مِنْ شَرِّ نَفْسِي', "Allahumma alhimni rushdi, wa a'idhni min sharri nafsi",
    'O Allah, inspire me with right guidance and protect me from the evil of my soul.', 'at-Tirmidhi 3483')
add('gu-taqwa', 'guidance', 'light', 'اللَّهُمَّ آتِ نَفْسِي تَقْوَاهَا، وَزَكِّهَا أَنْتَ خَيْرُ مَنْ زَكَّاهَا، أَنْتَ وَلِيُّهَا وَمَوْلَاهَا',
    "Allahumma ati nafsi taqwaha, wa zakkiha anta khayru man zakkaha, anta waliyyuha wa mawlaha",
    'O Allah, grant my soul its piety and purify it, for You are the best to purify it. You are its Guardian and its Master.', 'Muslim 2722')
add('gu-ahsin', 'guidance', 'mend', 'اللَّهُمَّ كَمَا أَحْسَنْتَ خَلْقِي فَأَحْسِنْ خُلُقِي', "Allahumma kama ahsanta khalqi fa-ahsin khuluqi",
    'O Allah, as You have made my form beautiful, make my character beautiful.', 'Ahmad 3823')

# ---------- Illness & healing ----------
add('hl-pain', 'healing', 'mend', '', 'Hand on the pain',
    'Put your hand where your body hurts and say “Bismillah” three times, then seven times: I seek refuge in Allah and His power from the evil of what I feel and what I fear.',
    'Muslim 2202', when='When part of your body is in pain',
    steps=[
        dict(ar='بِسْمِ اللَّهِ', tr='Bismillah', en='In the name of Allah', n=3),
        dict(ar='أَعُوذُ بِاللَّهِ وَقُدْرَتِهِ مِنْ شَرِّ مَا أَجِدُ وَأُحَاذِرُ', tr="A'udhu billahi wa qudratihi min sharri ma ajidu wa uhadhir",
             en='I seek refuge in Allah and His power from the evil of what I feel and what I fear.', n=7),
    ])
add('hl-rabban-nas', 'healing', 'mend', 'اللَّهُمَّ رَبَّ النَّاسِ، مُذْهِبَ الْبَاسِ، اشْفِ أَنْتَ الشَّافِي، لَا شَافِيَ إِلَّا أَنْتَ، شِفَاءً لَا يُغَادِرُ سَقَمًا',
    "Allahumma Rabban-nas, mudhhibal-ba's, ishfi antash-Shafi, la shafiya illa ant, shifa'an la yughadiru saqama",
    'O Allah, Lord of mankind, Remover of harm, cure, for You are the Healer. There is no healer but You: a cure that leaves no illness behind.',
    'al-Bukhari 5742', when='For yourself, or reciting over someone who is ill')
add('hl-jibril', 'healing', 'mend', 'بِاسْمِ اللَّهِ أَرْقِيكَ، مِنْ كُلِّ شَيْءٍ يُؤْذِيكَ، مِنْ شَرِّ كُلِّ نَفْسٍ أَوْ عَيْنِ حَاسِدٍ، اللَّهُ يَشْفِيكَ، بِاسْمِ اللَّهِ أَرْقِيكَ',
    "Bismillahi arqik, min kulli shay'in yu'dhik, min sharri kulli nafsin aw 'ayni hasid, Allahu yashfik, bismillahi arqik",
    'In the name of Allah I recite over you, from everything that harms you, from the evil of every soul or envious eye. May Allah cure you. In the name of Allah I recite over you.',
    'Muslim 2186', when='Reciting over someone who is ill; Jibril recited it over the Prophet ﷺ')
add('hl-fatihah', 'healing', 'light', '', 'Al-Fatihah as a ruqyah',
    'In the name of Allah, the Most Gracious, the Most Merciful. All praise is for Allah, Lord of the worlds…',
    'Quran 1; al-Bukhari 5736', quran=[(1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6), (1, 7)], when='Recited over someone who is ill',
    virtue='A companion recited it over a man who had been stung and he recovered; the Prophet ﷺ said: “How did you know that it is a ruqyah?” (al-Bukhari 5736)')
add('hl-muawwidhat', 'healing', 'shield', '', 'Al-Falaq and An-Nas when ill',
    'Say: I seek refuge in the Lord of daybreak… Say: I seek refuge in the Lord of mankind…',
    'al-Bukhari 5016; Muslim 2192', quran=[(113, 1), (113, 2), (113, 3), (113, 4), (113, 5), (114, 1), (114, 2), (114, 3), (114, 4), (114, 5), (114, 6)],
    when='When ill: the Prophet ﷺ recited them over himself and blew lightly into his hands, then wiped them over his body')
add('hl-la-bas', 'healing', 'mend', 'لَا بَأْسَ، طَهُورٌ إِنْ شَاءَ اللَّهُ', "La ba'sa, tahurun in sha' Allah",
    'No harm: may it be a purification, if Allah wills.', 'al-Bukhari 3616', when='Visiting someone who is ill')
add('hl-asal', 'healing', 'mend', 'أَسْأَلُ اللَّهَ الْعَظِيمَ رَبَّ الْعَرْشِ الْعَظِيمِ أَنْ يَشْفِيَكَ', "As'alullahal-'Azim, Rabbal-'arshil-'azim, an yashfiyak",
    'I ask Allah the Mighty, Lord of the Mighty Throne, to cure you.', 'Abu Dawud 3106; at-Tirmidhi 2083', n=7, when='Visiting someone who is ill',
    virtue='Unless the time of his death has come, Allah will cure him of that illness. (Abu Dawud 3106)')
add('hl-rafiq', 'healing', 'calm', 'اللَّهُمَّ اغْفِرْ لِي، وَارْحَمْنِي، وَأَلْحِقْنِي بِالرَّفِيقِ الْأَعْلَى', "Allahummaghfir li, warhamni, wa alhiqni bir-rafiqil-a'la",
    'O Allah, forgive me, have mercy on me, and join me with the highest companions.', 'al-Bukhari 5674; Muslim 2444',
    when='In a serious illness: among the last words of the Prophet ﷺ')

# ---------- Travel ----------
add('tr-riding', 'travel', 'cool',
    'بِسْمِ اللَّهِ، وَالْحَمْدُ لِلَّهِ، سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ، وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ، الْحَمْدُ لِلَّهِ، الْحَمْدُ لِلَّهِ، الْحَمْدُ لِلَّهِ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، سُبْحَانَكَ اللَّهُمَّ إِنِّي ظَلَمْتُ نَفْسِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ',
    "Bismillah, walhamdu lillah. Subhanal-ladhi sakhkhara lana hadha wa ma kunna lahu muqrinin, wa inna ila Rabbina lamunqalibun. Alhamdulillah, Alhamdulillah, Alhamdulillah. Allahu Akbar, Allahu Akbar, Allahu Akbar. Subhanakallahumma inni zalamtu nafsi faghfir li, fa innahu la yaghfirudh-dhunuba illa ant",
    'In the name of Allah, and all praise is for Allah. Glory be to Him who has placed this at our service; we could not have done it ourselves, and to our Lord we will return. All praise is for Allah (three times). Allah is the Greatest (three times). Glory be to You, O Allah: I have wronged myself, so forgive me, for none forgives sins but You.',
    'Abu Dawud 2602; at-Tirmidhi 3446', when='When you get on a car, train, plane or animal')
add('tr-safar', 'travel', 'cool',
    'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، سُبْحَانَ الَّذِي سَخَّرَ لَنَا هَذَا وَمَا كُنَّا لَهُ مُقْرِنِينَ، وَإِنَّا إِلَى رَبِّنَا لَمُنْقَلِبُونَ، اللَّهُمَّ إِنَّا نَسْأَلُكَ فِي سَفَرِنَا هَذَا الْبِرَّ وَالتَّقْوَى، وَمِنَ الْعَمَلِ مَا تَرْضَى، اللَّهُمَّ هَوِّنْ عَلَيْنَا سَفَرَنَا هَذَا وَاطْوِ عَنَّا بُعْدَهُ، اللَّهُمَّ أَنْتَ الصَّاحِبُ فِي السَّفَرِ، وَالْخَلِيفَةُ فِي الْأَهْلِ، اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنْ وَعْثَاءِ السَّفَرِ، وَكَآبَةِ الْمَنْظَرِ، وَسُوءِ الْمُنْقَلَبِ فِي الْمَالِ وَالْأَهْلِ',
    "Allahu Akbar, Allahu Akbar, Allahu Akbar. Subhanal-ladhi sakhkhara lana hadha wa ma kunna lahu muqrinin, wa inna ila Rabbina lamunqalibun. Allahumma inna nas'aluka fi safarina hadhal-birra wat-taqwa, wa minal-'amali ma tarda. Allahumma hawwin 'alayna safarana hadha watwi 'anna bu'dah. Allahumma antas-sahibu fis-safar, wal-khalifatu fil-ahl. Allahumma inni a'udhu bika min wa'tha'is-safar, wa ka'abatil-manzar, wa su'il-munqalabi fil-mali wal-ahl",
    'Allah is the Greatest (three times). Glory be to Him who has placed this at our service; we could not have done it ourselves, and to our Lord we will return. O Allah, we ask You on this journey for righteousness and piety, and for deeds that please You. O Allah, make this journey easy for us and fold up its distance for us. O Allah, You are the Companion on the journey and the One who looks after the family. O Allah, I seek refuge in You from the hardship of travel, from a saddening sight, and from an ill return to property and family.',
    'Muslim 1342', when='Setting out on a journey')
add('tr-return', 'travel', 'cool', 'آيِبُونَ، تَائِبُونَ، عَابِدُونَ، لِرَبِّنَا حَامِدُونَ', "Ayibuna, ta'ibuna, 'abiduna, li-Rabbina hamidun",
    'We return, repenting, worshipping, and praising our Lord.', 'Muslim 1342', when='Returning from a journey, added to the travel dua')

# ---------- More protection and guidance ----------
add('pt-children', 'protection', 'shield', 'أُعِيذُكُمَا بِكَلِمَاتِ اللَّهِ التَّامَّةِ، مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ، وَمِنْ كُلِّ عَيْنٍ لَامَّةٍ',
    "U'idhukuma bikalimatillahit-tammah, min kulli shaytanin wa hammah, wa min kulli 'aynin lammah",
    'I seek protection for you both in the perfect words of Allah, from every devil and every poisonous creature, and from every harmful eye.',
    'al-Bukhari 3371', when='Over your children: the Prophet ﷺ said it over al-Hasan and al-Husayn. For one child: u‘idhuka')
add('gu-amantu', 'guidance', 'light', 'آمَنْتُ بِاللَّهِ وَرُسُلِهِ', "Amantu billahi wa rusulih", 'I believe in Allah and His messengers.',
    'Muslim 134', when='When whispers of doubt about faith come; seek refuge in Allah and turn away from them')
add('gu-awwal', 'guidance', 'light', '', 'Huwal-Awwalu wal-Akhir',
    'He is the First and the Last, the Most High and the Most Near, and He knows all things.', 'Quran 57:3; Abu Dawud 5110',
    quran=(57, 3), when='When whispers of doubt come')

# ---------- Adhkar for a need: groups of the entries above, shown on the Adhkar page ----------
NEEDS = [
    ('illness', 'Illness & healing', 'heart', ['hl-rabban-nas', 'hl-jibril', 'hl-fatihah', 'hl-muawwidhat', 'pq-ayyub', 'me-afiyah']),
    ('pain', 'Pain in the body', 'drop', ['hl-pain', 'hl-rabban-nas']),
    ('visiting', 'Visiting the sick', 'user', ['hl-la-bas', 'hl-asal', 'hl-jibril']),
    ('serious', 'Serious illness', 'moon', ['hl-rafiq', 'ha-rahmataka']),
    ('worry', 'Worry & grief', 'sun', ['ha-abduka', 'ha-hamm', 'ha-yunus', 'ha-rahmataka']),
    ('distress', 'Distress & anguish', 'sun', ['ha-karb', 'ha-rabbi', 'pr-hayy', 'ha-yunus']),
    ('loss', 'Loss & calamity', 'heart', ['ha-musibah', 'ha-qadar', 'ha-hasbuna']),
    ('difficulty', 'Something is difficult', 'compass', ['ha-sahl', 'pq-musa-sadr', 'pr-hawqala']),
    ('debt', 'Debt & provision', 'gift', ['pv-halal', 'ha-hamm', 'pv-musa']),
    ('fear', 'Fear of people', 'lock', ['pt-nuhur', 'pt-ikfini', 'ha-hasbi']),
    ('night', 'Frightened at night', 'moon', ['pt-ghadab', 'pt-kursi', 'me-kalimat']),
    ('anger', 'Anger', 'drop', ['pt-ta-awwudh']),
    ('doubt', 'Doubts in faith', 'compass', ['gu-amantu', 'pt-ta-awwudh', 'gu-awwal', 'gu-muqallib']),
    ('children', 'Protecting children', 'lock', ['pt-children']),
    ('travel', 'Travel', 'pin', ['tr-riding', 'tr-safar', 'tr-return']),
]
