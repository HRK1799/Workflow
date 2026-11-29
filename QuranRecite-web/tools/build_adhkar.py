"""Builds src/adhkar.json: the morning and evening adhkar of Hisn al-Muslim (Sa'id ibn Wahf al-Qahtani), chapter
"Words of remembrance for morning and evening", from hisnmuslim.com's API, unchanged: Arabic text, transliteration,
English translation, repeat count and the URL of each dhikr's recitation.

Usage:
  curl -s -o ar.json https://www.hisnmuslim.com/api/ar/27.json
  curl -s -o en.json https://www.hisnmuslim.com/api/en/27.json
  python3 tools/build_adhkar.py ar.json en.json
"""
import json, pathlib, sys

CHAPTER = 27
SRC = 'https://www.hisnmuslim.com/api/{lang}/%d.json' % CHAPTER

def load(path):
    data = json.loads(pathlib.Path(path).read_text(encoding='utf-8-sig'))
    return list(data.values())[0]

ar, en = load(sys.argv[1]), load(sys.argv[2])
assert len(ar) == len(en) and all(a['ID'] == e['ID'] for a, e in zip(ar, en)), 'Arabic and English lists differ'
items = [{
    'id': a['ID'],
    'ar': a['ARABIC_TEXT'].strip(),
    'translit': e['LANGUAGE_ARABIC_TRANSLATED_TEXT'].strip(),
    'en': e['TRANSLATED_TEXT'].strip(),
    'repeat': int(a['REPEAT'] or 1),
    'audio': a['AUDIO'].replace('http://', 'https://', 1),
} for a, e in zip(ar, en)]
out = {
    'source': 'Hisn al-Muslim (Fortress of the Muslim), Sa\'id ibn Wahf al-Qahtani: Words of remembrance for morning and evening',
    'sourceUrl': 'https://hisnmuslim.com/i/en/%d' % CHAPTER,
    'fetched': SRC.format(lang='ar|en'),
    'items': items,
}
path = pathlib.Path(__file__).resolve().parent.parent / 'src' / 'adhkar.json'
path.write_text(json.dumps(out, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print(f'{len(items)} adhkar -> {path}')
