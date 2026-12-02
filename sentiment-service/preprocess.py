"""
Text normalization for the ISP sentiment model (v4).

SINGLE SOURCE OF TRUTH: the v4 trainer imports normalize_text from this file, so training and
prediction always clean text in exactly the same way. Only the Python standard library is used.

v4 steps (in order):
  1. input -> str, HTML unescape / tag removal, invisible characters removed
  2. emoji and emoticons -> emo_pos / emo_neg / emo_neu / emo_laugh tokens (emoji-only input is no
     longer empty)
  3. Urdu / Arabic script -> Roman Urdu (word dictionary for common ISP + sentiment words, then a
     character map for everything else)
  4. masking of e-mails, URLs, CNIC, ticket ids, phone numbers (as in v2/v3)
  5. very low speeds -> speed_low ("10 kbps", "1 mb", "sirf 3 mbps"); high ping -> ping_high
  6. lowercase, elongation normalization (goooood -> good), misspelling / Roman Urdu spelling map
  7. negation marking: not_ prefix on the words a negator affects
       English  (not, no, never, dont, ...): the next up to 3 words
       Urdu     (nahi, mat): the content word before it and the content word after it
       (na: after only; bina: the next word). Stops at punctuation, contrast words, other negators.
  8. contrast weighting: the words after the LAST contrast word of a sentence (lekin, magar, but,
     however, balke, phir bhi, contrastive "par", "ab/now" after "pehle/before") are repeated at
     the end with an aft_ prefix, so the final clause gets extra weight.
Returns lowercase tokens separated by single spaces ("" if nothing usable is left).
"""
import html
import re
import unicodedata

MAX_RAW_CHARS = 5000
MAX_INPUT_CHARS = MAX_RAW_CHARS * 4

_ZERO_WIDTH_RE = re.compile(
    "[\u200b\u200c\u200d\u200e\u200f\u2060-\u2064\ufeff\u00ad\u180e"
    "\u202a-\u202e\u2066-\u2069\u061c\x00]"
)
_HTML_TAG_RE = re.compile(
    r"</?(?:a|b|i|u|s|p|br|hr|div|span|strong|em|img|ul|ol|li|table|tr|td|th|thead|tbody|"
    r"h[1-6]|script|style|font|html|body|head|title|meta|link|input|form|button|label|section|"
    r"article|header|footer|nav|small|sup|sub|pre|code|blockquote|iframe|center|mark)\b[^>]{0,500}>",
    re.I,
)
_EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b")
_URL_TAIL = r"[^\s<>\"'`,;()\[\]{}]*[^\s<>\"'`,;!?.:()\[\]{}]"
_URL_RE = re.compile(
    r"(?:https?://|ftp://|www\.)" + _URL_TAIL
    + r"|\b(?:[a-z0-9-]+\.)+(?:com|org|pk|io|info|biz|gov|edu)(?:\.[a-z]{2})?\b(?:/(?:" + _URL_TAIL + r")?)?"
    + r"|\b(?:[a-z0-9-]+\.)+(?:net|co|me)/(?:" + _URL_TAIL + r")?",
    re.I,
)
_CNIC_RE = re.compile(r"\b\d{5}-\d{7}-\d\b|\b\d{13}\b")
_TICKET_KW_RE = re.compile(
    r"\b(ticket|tkt|complaint|complain|cmp|ref|reference|case|sr|token)"
    r"(\s*(?:no\.?|number|num|id)?\s*[#:\-]?\s*)((?:[a-z]{1,4}-?\d{3,})|\d{5,})\b",
    re.I,
)
_TICKET_STANDALONE_RE = re.compile(r"\b(?:tkt|cmp|sr|inc|req)-?\d{3,}\b|#\d{3,}\b", re.I)
_PHONE_RE = re.compile(
    r"(?:\+|\b00)?\b92[\s-]?3\d{2}[\s-]?\d{7}\b"
    r"|\b0?3\d{2}[\s-]?\d{7}\b"
    r"|\b0\d{2,3}[\s-]\d{6,8}\b"
)
_CONTRACTIONS = (
    (re.compile(r"\bwon['\u2019]t\b", re.I), "will not"),
    (re.compile(r"\bcan['\u2019]t\b", re.I), "can not"),
    (re.compile(r"n['\u2019]t\b", re.I), " not"),
    (re.compile(r"(?<=[a-z])['\u2019](?=[a-z])", re.I), ""),
)
MASK_TOKENS = ("urltok", "emailtok", "phonetok", "cnictok", "tickettok")

# ----------------------------------------------------------------------------- emoji
_EMO_NEG = set("😡😠🤬👎😤😞😢😭😩😫😒🙄💔😣😖😔😟🙁☹😕😾🤮🤢😓😿👿💩🖕🤦😪😰😨😱❌⛔🚫🐌🥱😴😑🥵🤯😵💀")
_EMO_POS = set("😊😀😃😄😁😍🥰😘❤♥💕💖💗💙💚💛💜🧡🤍💓💞👍👌👏🙌🎉🥳🤩😎✨⭐🌟💯✅✔🔥😇🤗☺😌💪🚀⚡🏆🎊😋😻🌹💐")
_EMO_LAUGH = set("😂🤣😆😅😹")
_EMO_NEU = set("🙂🤔😐😶🙏👀📶📡💻📱🏠⏳⌛🕐🤷🙋👋📞☎💬📝🧾💸💰")
_EMOJI_RANGE_RE = re.compile(
    "[\U0001F000-\U0001FAFF\u2600-\u27BF\u2B00-\u2BFF\u2300-\u23FF\u2190-\u21FF\u3297\u3299\u00a9\u00ae]"
)
_EMOTICON_POS_RE = re.compile(r"(?<![\w:/])(?:[:;=]-?[)\]]+|:-?D\b|<3+|\^_*\^)")
_EMOTICON_NEG_RE = re.compile(r"(?<![\w:/])(?:[:;=]'?-?[(\[]+|>:-?\(|-_+-|\bT_T\b)")
_EMO_SKIP = set("\ufe0f\ufe0e\u200d\u2640\u2642")
_PH = {"zqemonegzq": "emo_neg", "zqemoposzq": "emo_pos", "zqemoneuzq": "emo_neu", "zqemolaughzq": "emo_laugh"}


def _emoji_to_tokens(text):
    if text.isascii():
        return text
    out = []
    for ch in text:
        if ch in _EMO_SKIP or "\U0001F3FB" <= ch <= "\U0001F3FF":
            continue  # variation selectors, skin tones, zero-width joiner, gender signs of ZWJ sequences
        if ch in _EMO_NEG:
            out.append(" zqemonegzq ")
        elif ch in _EMO_POS:
            out.append(" zqemoposzq ")
        elif ch in _EMO_LAUGH:
            out.append(" zqemolaughzq ")
        elif ch in _EMO_NEU or _EMOJI_RANGE_RE.match(ch):
            out.append(" zqemoneuzq ")
        else:
            out.append(ch)
    return "".join(out)


# ----------------------------------------------------------------------------- Urdu script
_AR_WORD_RE = re.compile("[\u0600-\u06FF\u0750-\u077F]+")
_AR_DIACRITICS_RE = re.compile("[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]")
_AR_NORMALIZE = str.maketrans({
    "\u064A": "\u06CC", "\u0649": "\u06CC", "\u0643": "\u06A9", "\u0647": "\u06C1", "\u0629": "\u06C1",
    "\u06C3": "\u06C1", "\u0623": "\u0627", "\u0625": "\u0627", "\u0671": "\u0627", "\u06C0": "\u06C1",
    "\u06D4": " . ", "\u060C": " , ", "\u061F": " ? ", "\u061B": " ; ", "\u066A": "%",
    **{chr(0x06F0 + i): str(i) for i in range(10)}, **{chr(0x0660 + i): str(i) for i in range(10)},
})
_UR_PHRASES = {
    "وائی فائی": "wifi", "انٹر نیٹ": "internet", "براہ کرم": "please", "ہیلپ لائن": "helpline",
    "لوڈ شیڈنگ": "load shedding", "کسٹمر سروس": "customer service", "کسٹمر کیئر": "customer care",
    "ایم بی پی ایس": "mbps", "کے بی پی ایس": "kbps", "ایم بی": "mb", "کے بی": "kb",
    "جزاک اللہ": "jazakallah", "ان شاء اللہ": "inshallah", "ماشاء اللہ": "mashallah",
}
_UR_WORDS = {
    # function words
    "ہے": "hai", "ہیں": "hain", "تھا": "tha", "تھی": "thi", "تھے": "the", "ہو": "ho", "ہوا": "hua",
    "ہوئی": "hui", "ہوئے": "hue", "ہوتا": "hota", "ہوتی": "hoti", "ہوتے": "hote", "ہوگا": "hoga",
    "ہوگی": "hogi", "ہوں": "hoon", "کا": "ka", "کی": "ki", "کے": "ke", "کو": "ko", "سے": "se",
    "میں": "mein", "نے": "ne", "پر": "par", "پہ": "pe", "اور": "aur", "یا": "ya", "لیکن": "lekin",
    "مگر": "magar", "پھر": "phir", "بھی": "bhi", "تو": "to", "ہی": "hi", "تک": "tak", "کہ": "ke",
    "جو": "jo", "یہ": "yeh", "وہ": "woh", "یہاں": "yahan", "وہاں": "wahan", "اب": "ab", "پہلے": "pehle",
    "ابھی": "abhi", "کب": "kab", "کیوں": "kyun", "کیا": "kya", "کیسے": "kaise", "کیسا": "kaisa",
    "کتنا": "kitna", "کتنی": "kitni", "کتنے": "kitne", "کون": "kon", "کہاں": "kahan", "کوئی": "koi",
    "کچھ": "kuch", "سب": "sab", "بہت": "bohat", "زیادہ": "zyada", "کم": "kam", "بالکل": "bilkul",
    "صرف": "sirf", "نہیں": "nahi", "نہ": "na", "مت": "mat", "بغیر": "baghair", "بنا": "bina",
    "ہاں": "haan", "جی": "ji", "بلکہ": "balke", "حالانکہ": "halanke", "کبھی": "kabhi", "ہمیشہ": "hamesha",
    "میرا": "mera", "میری": "meri", "میرے": "mere", "ہمارا": "hamara", "ہماری": "hamari", "ہمارے": "hamare",
    "آپ": "aap", "آپکا": "aapka", "آپکی": "aapki", "آپکے": "aapke", "تم": "tum", "تمہارا": "tumhara",
    "تمہاری": "tumhari", "مجھے": "mujhe", "ہمیں": "humein", "انہوں": "unhon", "اس": "is", "ان": "in",
    "اسے": "use", "ایک": "ek", "دو": "do", "تین": "teen", "چار": "char", "پانچ": "panch", "دس": "das",
    "دوسرے": "dosre", "دوبارہ": "dobara", "بار": "baar", "دفعہ": "dafa", "بعد": "baad", "ساتھ": "sath",
    "لیے": "liye", "لئے": "liye", "والا": "wala", "والی": "wali", "والے": "wale", "جب": "jab",
    "اگر": "agar", "ورنہ": "warna", "کیونکہ": "kyunke", "شکریہ": "shukriya", "مہربانی": "meherbani",
    # verbs
    "کر": "kar", "کریں": "karen", "کرو": "karo", "کرے": "kare", "کرتا": "karta", "کرتی": "karti",
    "کرتے": "karte", "کرنا": "karna", "کرنی": "karni", "کردیں": "kar dein", "کردیا": "kar diya",
    "کروں": "karun", "کرائیں": "karayen", "رہا": "raha", "رہی": "rahi", "رہے": "rahe", "گیا": "gaya",
    "گئی": "gayi", "گئے": "gaye", "دیا": "diya", "دی": "di", "دیں": "dein", "دیجئے": "dijiye",
    "لیا": "liya", "لی": "li", "آ": "aa", "آیا": "aaya", "آئی": "aayi", "آتا": "aata", "آتی": "aati",
    "آرہا": "aa raha", "آرہی": "aa rahi", "جا": "ja", "جاتا": "jata", "جاتی": "jati", "جاتے": "jate",
    "چل": "chal", "چلتا": "chalta", "چلتی": "chalti", "چلا": "chala", "چلی": "chali", "چلنا": "chalna",
    "ملا": "mila", "ملی": "mili", "ملتی": "milti", "ملتا": "milta", "ملے": "mile", "مل": "mil",
    "دیکھ": "dekh", "بتائیں": "batayen", "بتا": "bata", "بتاؤ": "batao", "بتادیں": "bata dein",
    "چاہیے": "chahiye", "چاہئے": "chahiye", "چاہتا": "chahta", "چاہتی": "chahti", "سکتا": "sakta",
    "سکتی": "sakti", "سکتے": "sakte", "لگا": "laga", "لگ": "lag", "لگتا": "lagta", "لگتی": "lagti",
    "لگوایا": "lagwaya", "لگوانا": "lagwana", "بدل": "badal", "بدلنا": "badalna", "چھوڑ": "chhor",
    "چھوڑدوں": "chhor dun", "دوں": "dun", "گا": "ga", "گی": "gi", "ہوجاتا": "ho jata", "ہوجاتی": "ho jati",
    "ٹوٹ": "toot", "کٹ": "cut", "رکتا": "rukta", "رکتی": "rukti", "رک": "ruk", "بھیجیں": "bhejen",
    "بھیج": "bhej", "بھیجا": "bheja", "آئے": "aaye", "جائے": "jaye", "جائیں": "jayen", "پتا": "pata",
    # sentiment words
    "خراب": "kharab", "اچھا": "acha", "اچھی": "achi", "اچھے": "ache", "بہترین": "behtareen",
    "بہتر": "behtar", "زبردست": "zabardast", "شاندار": "shandar", "کمال": "kamaal", "عمدہ": "umda",
    "برا": "bura", "بری": "buri", "برے": "bure", "بکواس": "bakwas", "بیکار": "bekar", "گھٹیا": "ghatiya",
    "فضول": "fazool", "ناکارہ": "nakara", "بدتمیز": "badtameez", "بدتمیزی": "badtameezi", "تنگ": "tang",
    "پریشان": "pareshan", "پریشانی": "pareshani", "مسئلہ": "masla", "مسلہ": "masla", "مسئلے": "masle",
    "مسائل": "masail", "شکایت": "shikayat", "شکایات": "shikayaat", "خوش": "khush", "مطمئن": "mutmain",
    "ناراض": "naraz", "غصہ": "gussa", "افسوس": "afsos", "شرم": "sharam", "شرمناک": "sharamnak",
    "لعنت": "lanat", "چور": "chor", "دھوکہ": "dhoka", "دھوکا": "dhoka", "فراڈ": "fraud", "جھوٹ": "jhoot",
    "جھوٹے": "jhootay", "نکمے": "nikamme", "نکما": "nikamma", "ذلیل": "zaleel", "واہ": "wah",
    "مزہ": "maza", "مزا": "maza", "سست": "sust", "آہستہ": "ahista", "تیز": "tez", "جلدی": "jaldi",
    "دیر": "der", "فورا": "foran", "ٹھیک": "theek", "درست": "durust", "صحیح": "sahi", "غلط": "ghalat",
    "بند": "band", "بحال": "bahal", "مسلسل": "musalsal", "روز": "roz", "روزانہ": "rozana", "ہر": "har",
    "دن": "din", "دنوں": "dino", "گھنٹے": "ghante", "گھنٹوں": "ghanton", "گھنٹہ": "ghanta",
    "منٹ": "minute", "ہفتہ": "hafta", "ہفتے": "hafte", "مہینہ": "mahina", "مہینے": "mahine",
    "سال": "saal", "صبح": "subah", "شام": "shaam", "رات": "raat", "کل": "kal", "آج": "aaj",
    "پیار": "pyar", "پسند": "pasand", "ناپسند": "napasand", "تعریف": "tareef", "شکر": "shukar",
    "الحمدللہ": "alhamdulillah", "ماشاءاللہ": "mashallah", "ماشااللہ": "mashallah", "اللہ": "allah",
    "مہربان": "meherban", "تعاون": "taawun", "مدد": "madad", "جواب": "jawab", "رابطہ": "rabta",
    "انتظار": "intezar", "ختم": "khatam", "منسوخ": "mansookh", "حل": "hal", "بے": "be", "ہمت": "himmat",
    "کمزور": "kamzor", "مشکل": "mushkil", "آسان": "aasan", "آرام": "aaram", "سکون": "sukoon",
    "مہنگا": "mehnga", "مہنگی": "mehngi", "سستا": "sasta", "سستی": "sasti", "ظلم": "zulm",
    "بدترین": "badtareen", "نالائق": "nalaiq", "جاہل": "jahil", "بےکار": "bekar", "بےوقوف": "bewaqoof",
    "ضرور": "zaroor", "سفارش": "sifarish", "ٹائم": "time", "وقت": "waqt",
    # ISP words
    "نیٹ": "net", "انٹرنیٹ": "internet", "سپیڈ": "speed", "اسپیڈ": "speed", "کنکشن": "connection",
    "کنیکشن": "connection", "بل": "bill", "بلنگ": "billing", "پیکج": "package", "پیکیج": "package",
    "راؤٹر": "router", "روٹر": "router", "راوٹر": "router", "سروس": "service", "کمپنی": "company",
    "ٹیکنیشن": "technician", "ٹیکنیشین": "technician", "فائبر": "fiber", "کیبل": "cable", "تار": "taar",
    "لائٹ": "light", "لال": "laal", "سرخ": "surkh", "بجلی": "bijli", "لوڈشیڈنگ": "load shedding",
    "لائن": "line", "کال": "call", "فون": "phone", "ٹکٹ": "ticket", "نمبر": "number", "ایجنٹ": "agent",
    "عملہ": "amla", "ادائیگی": "adaigi", "پیسے": "paise", "رقم": "raqam", "چارج": "charge",
    "چارجز": "charges", "ٹیکس": "tax", "ریفنڈ": "refund", "اپگریڈ": "upgrade", "اپ": "up", "گریڈ": "grade",
    "پنگ": "ping", "گیم": "game", "گیمنگ": "gaming", "ویڈیو": "video", "یوٹیوب": "youtube",
    "نیٹفلکس": "netflix", "کلاس": "class", "کلاسز": "classes", "آنلائن": "online", "آن": "on",
    "لائن": "line", "کام": "kaam", "گھر": "ghar", "علاقہ": "ilaqa", "علاقے": "ilaqe", "ایپ": "app",
    "پورٹل": "portal", "ویب": "web", "سائٹ": "site", "ماہانہ": "mahana", "سگنل": "signal",
    "سگنلز": "signals", "ڈاؤن": "down", "سلو": "slow", "فاسٹ": "fast", "تبدیل": "tabdeel",
    "شفٹ": "shift", "منتقل": "muntaqil", "نیا": "naya", "نئی": "nayi", "نئے": "naye", "پرانا": "purana",
    "انسٹالیشن": "installation", "کنکشنز": "connections", "ڈسکنیکٹ": "disconnect", "ڈسکنکٹ": "disconnect",
    "بفرنگ": "buffering", "لیگ": "lag", "وائرلیس": "wireless", "ڈیوائس": "device", "موڈیم": "modem",
    "ری": "re", "سٹارٹ": "start", "اسٹارٹ": "start", "ایڈوانس": "advance", "بینک": "bank",
    "ہیلپلائن": "helpline", "کسٹمر": "customer", "کیئر": "care", "شکایتیں": "shikayatein", "بار بار": "baar baar",
}
_AR_DIGRAPHS = {"بھ": "bh", "پھ": "ph", "تھ": "th", "ٹھ": "th", "جھ": "jh", "چھ": "chh", "دھ": "dh",
                "ڈھ": "dh", "کھ": "kh", "گھ": "gh", "رھ": "rh", "ڑھ": "rh", "لھ": "lh", "مھ": "mh", "نھ": "nh"}
_AR_CHARS = {
    "ا": "a", "آ": "aa", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s", "ج": "j", "چ": "ch", "ح": "h",
    "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z", "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh",
    "ص": "s", "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q", "ک": "k", "گ": "g",
    "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "o", "ہ": "h", "ھ": "h", "ء": "", "ی": "i", "ے": "e",
    "ئ": "i", "ۓ": "e", "ؤ": "o", "ۂ": "h",
}


def _translit_word(w):
    hit = _UR_WORDS.get(w)
    if hit is not None:
        return hit
    out, i, n = [], 0, len(w)
    while i < n:
        two = w[i:i + 2]
        if two in _AR_DIGRAPHS:
            out.append(_AR_DIGRAPHS[two])
            i += 2
            continue
        ch = w[i]
        if ch == "و":
            out.append("w" if i == 0 else "o")
        elif ch == "ی":
            out.append("y" if i == 0 else ("i" if i == n - 1 else "ai" if i == n - 2 and w[-1] == "ں" else "i"))
        elif ch == "ہ" and i == n - 1 and n > 1:
            out.append("a")
        else:
            out.append(_AR_CHARS.get(ch, ""))
        i += 1
    return "".join(out)


def transliterate_urdu(text):
    """Urdu / Arabic script -> Roman Urdu (best effort). Latin text is returned unchanged."""
    if text.isascii() or not _AR_WORD_RE.search(text):
        return text
    text = unicodedata.normalize("NFKC", text).translate(_AR_NORMALIZE)
    text = _AR_DIACRITICS_RE.sub("", text)
    for ph, rep in _UR_PHRASES.items():
        if ph in text:
            text = text.replace(ph, " %s " % rep)
    return _AR_WORD_RE.sub(lambda m: " %s " % _translit_word(m.group(0)), text)


# ----------------------------------------------------------------------------- speed / ping
_KBPS_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(?:kbps|kb/s|kbs|kb|kilobits?|kilo\s?bytes?|k\s?b\s?p\s?s)\b", re.I)
_MBPS_RE = re.compile(r"(\d+(?:[.,]\d+)?)\s*(mbps|mb/s|mbs|mb|megabits?|mbits?|meg|mbp)\b", re.I)
_PING_RE = re.compile(r"(\d{2,5})\s*(?:ms|milli\s?seconds?)\b", re.I)
_SLOW_CONTEXT_RE = re.compile(
    r"\b(?:sirf|srf|only|just|barely|hardly|bas|mushkil|mushkail|even|bhi\s+(?:nahi|nhi|nai|ni)|tak\s+(?:nahi|nhi)|"
    r"slow|slw|kam|less|instead|jagah|bajaye|max)\b", re.I)
_PING_CONTEXT_RE = re.compile(r"\b(?:ping|latency|lag|lagg|jitter)\b", re.I)


def _speed_tokens(text):
    if not any(c.isdigit() for c in text):
        return text
    text = _KBPS_RE.sub(" speed_low kbps ", text)
    slow_ctx = bool(_SLOW_CONTEXT_RE.search(text))

    def mb(m):
        try:
            v = float(m.group(1).replace(",", "."))
        except ValueError:
            return m.group(0)
        if v < 2 or (v <= 5 and slow_ctx):
            return " speed_low %s " % m.group(2)
        return m.group(0)
    text = _MBPS_RE.sub(mb, text)
    if _PING_CONTEXT_RE.search(text):
        def ping(m):
            return " ping_high ms " if int(m.group(1)) >= 150 else m.group(0)
        text = _PING_RE.sub(ping, text)
    return text


# ----------------------------------------------------------------------------- spelling
SPELLING_MAP = {
    # v2/v3 entries
    "nhi": "nahi", "nh": "nahi", "nae": "nahi", "nahin": "nahi", "nai": "nahi", "nahee": "nahi",
    "nahe": "nahi", "nhe": "nahi", "nahii": "nahi", "ni": "nahi", "nhn": "nahi", "nahein": "nahi",
    "kia": "kya", "kiya": "kya",
    "accha": "acha", "achha": "acha", "acha": "acha", "acchha": "acha", "achaa": "acha", "acah": "acha",
    "achi": "achi", "achhi": "achi", "acchi": "achi", "achii": "achi", "ache": "ache", "achhe": "ache", "acche": "ache",
    "krab": "kharab", "khrab": "kharab", "kharaab": "kharab", "khraab": "kharab", "khrb": "kharab", "kharb": "kharab",
    "bil": "bill", "sped": "speed", "spd": "speed", "speeed": "speed", "spped": "speed", "sepeed": "speed",
    "intnet": "internet", "internt": "internet", "intrnet": "internet", "inernet": "internet",
    "boht": "bohat", "bht": "bohat", "bohot": "bohat", "bahut": "bohat", "bohut": "bohat", "bhot": "bohat",
    "bhut": "bohat", "bahot": "bohat", "buhat": "bohat", "bhht": "bohat",
    "plz": "please", "pls": "please", "plzz": "please", "plx": "please", "plis": "please", "pleaz": "please",
    "thk": "theek", "thik": "theek", "theak": "theek", "theik": "theek", "thek": "theek", "tik": "theek", "theeq": "theek",
    "shukria": "shukriya", "shukriyah": "shukriya", "shukarya": "shukriya", "shukrya": "shukriya", "shkriya": "shukriya",
    # v4: English praise / complaint misspellings
    "exelent": "excellent", "exellent": "excellent", "excelent": "excellent", "excellant": "excellent",
    "exelant": "excellent", "exllent": "excellent", "xcellent": "excellent", "exlent": "excellent",
    "excelant": "excellent", "excellnt": "excellent", "excllent": "excellent", "exccellent": "excellent",
    "gud": "good", "gudd": "good", "goood": "good", "gooood": "good", "gd": "good",
    "nyc": "nice", "nicee": "nice", "nise": "nice",
    "awsome": "awesome", "awsum": "awesome", "osm": "awesome", "awesum": "awesome", "awesom": "awesome",
    "grt": "great", "gr8": "great", "grate": "great",
    "amazng": "amazing", "amzing": "amazing", "amazin": "amazing",
    "perfct": "perfect", "prfct": "perfect", "perfact": "perfect",
    "thnx": "thanks", "thx": "thanks", "thanx": "thanks", "tnx": "thanks", "thnks": "thanks", "thanks": "thanks",
    "thankx": "thanks", "thanku": "thank you", "thankyou": "thank you", "tysm": "thank you so much",
    "worest": "worst", "wrst": "worst", "wrost": "worst", "worsst": "worst",
    "terible": "terrible", "terrable": "terrible", "horible": "horrible", "horrable": "horrible",
    "pathetik": "pathetic", "patheic": "pathetic", "ridiculuos": "ridiculous", "rediculous": "ridiculous",
    "servise": "service", "servce": "service", "srvice": "service", "sarvice": "service", "servic": "service",
    "conection": "connection", "connecton": "connection", "conecsion": "connection", "cnnection": "connection",
    "problm": "problem", "prblm": "problem", "prob": "problem", "problam": "problem",
    "isue": "issue", "isssue": "issue", "rply": "reply", "rpl": "reply", "resolv": "resolve",
    "u": "you", "ur": "your", "r": "are", "coz": "because", "bcz": "because", "bcoz": "because", "cuz": "because",
    "wat": "what", "wht": "what", "y": "why", "hw": "how", "abt": "about", "bt": "but", "b4": "before",
    "dnt": "dont", "dont": "dont", "doesnt": "doesnt", "didnt": "didnt", "cant": "cant", "wont": "wont",
    "isnt": "isnt", "wasnt": "wasnt", "nt": "not", "nope": "no", "nah": "no", "nvr": "never",
    "wtf": "wtf", "fck": "fuck", "fking": "fucking", "fkin": "fucking",
    # v4: Roman Urdu spelling variants
    "bakwaas": "bakwas", "bkwas": "bakwas", "bakwass": "bakwas", "bkws": "bakwas", "bekaar": "bekar",
    "bkar": "bekar", "bekr": "bekar", "ghatia": "ghatiya", "ghateya": "ghatiya", "ghtiya": "ghatiya",
    "fazul": "fazool", "fuzool": "fazool", "fuzul": "fazool",
    "zbrdst": "zabardast", "zabrdast": "zabardast", "zbrdast": "zabardast", "zabardust": "zabardast",
    "zabrdst": "zabardast", "zbardast": "zabardast", "zbrsdt": "zabardast",
    "behtreen": "behtareen", "bhtreen": "behtareen", "behtarin": "behtareen", "behtareeen": "behtareen",
    "bhtareen": "behtareen", "behtrin": "behtareen", "bhtr": "behtar", "behter": "behtar", "behtr": "behtar",
    "kamal": "kamaal", "kmal": "kamaal", "kmaal": "kamaal", "shandaar": "shandar", "shndar": "shandar",
    "masla": "masla", "maslah": "masla", "mas'la": "masla", "msla": "masla", "maslaa": "masla", "masle": "masle",
    "mushkil": "mushkil", "mshkl": "mushkil",
    "mehrbani": "meherbani", "meharbani": "meherbani", "mehrbni": "meherbani", "meherbaani": "meherbani",
    "blkl": "bilkul", "bilkl": "bilkul", "bilkull": "bilkul", "srf": "sirf", "sirff": "sirf",
    "rha": "raha", "rhi": "rahi", "rhe": "rahe", "rahaa": "raha", "hy": "hai", "hae": "hai", "hain": "hain",
    "hn": "hain", "hen": "hain", "kr": "kar", "kro": "karo", "krdo": "kardo", "kren": "karen", "krein": "karen",
    "krain": "karen", "karein": "karen", "krna": "karna", "krta": "karta", "krti": "karti", "krte": "karte",
    "hua": "hua", "hwa": "hua", "hoa": "hua", "hui": "hui", "hwi": "hui", "gya": "gaya", "gyi": "gayi", "gae": "gaye",
    "gai": "gayi", "gye": "gaye", "ho": "ho", "hoga": "hoga", "hogi": "hogi",
    "lekn": "lekin", "lakin": "lekin", "lkin": "lekin", "lkn": "lekin", "laikin": "lekin", "leken": "lekin",
    "mgr": "magar", "phr": "phir", "fir": "phir", "phor": "phir", "bi": "bhi", "b": "bhi",
    "yr": "yaar", "yar": "yaar", "yarr": "yaar", "bhae": "bhai", "bhaii": "bhai",
    "kb": "kab", "kbhi": "kabhi", "kbi": "kabhi", "kyu": "kyun", "kiun": "kyun", "q": "kyun", "kiyun": "kyun",
    "kese": "kaise", "kaisay": "kaise", "ksy": "kaise", "kesay": "kaise", "kitny": "kitne", "ktne": "kitne",
    "shikayt": "shikayat", "shikyat": "shikayat", "shkayat": "shikayat", "compaint": "complaint", "complain": "complaint",
    "chor": "chor", "choor": "chor", "fraudy": "fraud", "frod": "fraud", "lanaat": "lanat", "lnt": "lanat",
    "nikamay": "nikamme", "nikammay": "nikamme", "nikamme": "nikamme", "nikmme": "nikamme",
    "zaleel": "zaleel", "zalil": "zaleel", "jaahil": "jahil", "jahel": "jahil",
    "tez": "tez", "taiz": "tez", "slo": "slow", "sloww": "slow", "slw": "slow",
    "jldi": "jaldi", "jaldii": "jaldi", "foran": "foran", "fauran": "foran",
    "wese": "waise", "vese": "waise", "waisay": "waise", "abi": "abhi", "abhe": "abhi", "phle": "pehle",
    "pehlay": "pehle", "pehley": "pehle", "pahle": "pehle", "pahlay": "pehle", "phele": "pehle",
    "roz": "roz", "rozz": "roz", "mahina": "mahina", "mahinay": "mahine", "mhina": "mahina",
    "khush": "khush", "khus": "khush", "khsh": "khush", "shukar": "shukar", "shkr": "shukar",
    "waah": "wah", "wahh": "wah", "wa": "wah", "maza": "maza", "mazaa": "maza", "mza": "maza",
}
_NAI_NEW_NEXT = {"connection", "line", "package", "sim", "router", "device", "id", "account", "setting"}
_KNOWN = set("""bad sad so no yes hai hain nahi acha achi ache bohat net slow please yaar bhai wah wow love nice fast
great bakwas bekar kharab theek shukriya thanks hi hello ok okay sir jaldi abhi kya what why bro lol fix worst best very
super excellent amazing awesome perfect maza uff oh ya yeah sab speed service down done band fraud chor now soon good cool
free too feel see baat zabardast kamaal behtareen bura buri bilkul sorry hate angry never ever need sweet week cheap keep
sleep all will still call bill full well off staff happy loot jee plz haan hmm ugh umm bas are you me mera kab tak kyun
hello helpline stop jao chalo dekho suno dear team""".split())
_REPEAT3_RE = re.compile(r"([a-z])\1{2,}")


def _fix_elongation(w):
    if not _REPEAT3_RE.search(w):
        return w
    two = _REPEAT3_RE.sub(r"\1\1", w)
    if two in _KNOWN or two in SPELLING_MAP:
        return two
    one = _REPEAT3_RE.sub(r"\1", w)
    if one in _KNOWN or one in SPELLING_MAP:
        return one
    return two


# ----------------------------------------------------------------------------- negation / contrast
EN_NEGATORS = {"not", "no", "never", "dont", "didnt", "doesnt", "isnt", "wasnt", "arent", "werent", "cant",
               "cannot", "couldnt", "wont", "wouldnt", "shouldnt", "havent", "hasnt", "hadnt", "aint", "nor",
               "without", "neither"}
UR_NEGATORS = {"nahi", "mat"}          # affect the content word before AND after
UR_FWD_ONLY = {"na": 1, "bina": 1, "baghair": 1}
_EN_SKIP = {"a", "an", "the", "very", "so", "too", "really", "that", "this", "my", "your", "is", "was", "be",
            "been", "are", "it", "its", "even", "any", "much", "single"}
_UR_SKIP = {"hai", "hain", "tha", "thi", "the", "ho", "hua", "hui", "hue", "raha", "rahi", "rahe", "hota", "hoti",
            "hote", "hoga", "hogi", "gaya", "gayi", "gaye", "to", "bhi", "hi", "tak", "koi", "kabhi", "abhi",
            "bilkul", "sahi", "ab", "tou", "se", "ki", "ka", "ke", "yeh", "woh", "kuch", "zara", "hoon"}
CONTRAST = {"lekin", "magar", "but", "however", "balke", "balkay", "halanke", "although", "though", "yet", "still"}
_CONTRAST_AFTER_VERB = {"hai", "hain", "tha", "thi", "the", "raha", "rahi", "rahe", "gaya", "gayi", "gaye", "hua",
                        "hui", "hota", "hoti", "karta", "karti", "diya", "kiya", "kya", "tak"}
_PAST_WORDS = {"pehle", "before", "earlier", "previously", "used", "shuru", "pichle", "pichhle", "last"}
_BOUNDARY = {".", "!", "?", ";", ","}
_SENT_END = {".", "!", "?", ";"}
_SPECIAL_PREFIX = ("emo_", "speed_low", "ping_high")
_TOKEN_RE = re.compile(r"[a-z]+(?:_[a-z]+)*|[.!?;,]")
# "although/though" introduce the LESS important clause; they are contrast markers only when
# nothing follows the comma... to keep it simple they are NOT used for aft_ weighting.
_AFT_CONTRAST = CONTRAST - {"although", "though", "yet", "still"}


def _is_special(t):
    return t.startswith(_SPECIAL_PREFIX) or t in MASK_TOKENS


def _mark_negation(toks):
    out = list(toks)
    n = len(toks)
    for i, t in enumerate(toks):
        if t in EN_NEGATORS:
            count, j = 0, i + 1
            while j < n and count < 3:
                u = toks[j]
                if u in _BOUNDARY or u in CONTRAST or u in EN_NEGATORS or u in UR_NEGATORS or _is_special(u):
                    break
                if u not in _EN_SKIP:
                    out[j] = "not_" + u
                    count += 1
                j += 1
        elif t in UR_NEGATORS or t in UR_FWD_ONLY:
            fwd = UR_FWD_ONLY.get(t, 1)
            count, j = 0, i + 1
            while j < n and count < fwd and j <= i + 3:
                u = toks[j]
                if u in _BOUNDARY or u in CONTRAST or u in EN_NEGATORS or u in UR_NEGATORS or _is_special(u):
                    break
                if u not in _UR_SKIP:
                    out[j] = "not_" + u
                    count += 1
                j += 1
            if t in UR_NEGATORS:
                j = i - 1
                while j >= 0 and j >= i - 4:
                    u = toks[j]
                    if u in _BOUNDARY or u in CONTRAST or u in EN_NEGATORS or u in UR_NEGATORS or _is_special(u):
                        break
                    if u not in _UR_SKIP:
                        if not out[j].startswith("not_"):
                            out[j] = "not_" + u
                        break
                    j -= 1
    return out


def _contrast_tail(toks):
    """aft_ copies of the words after the last contrast word of each sentence."""
    extra, start = [], None
    seen_past = False
    for i, t in enumerate(toks + ["."]):
        if t in _SENT_END:
            if start is not None:
                extra.extend("aft_" + u for u in toks[start:i] if u not in _BOUNDARY)
            start, seen_past = None, False
            continue
        if t in _PAST_WORDS:
            seen_past = True
        is_contrast = t in _AFT_CONTRAST
        if t == "phir" and i + 1 < len(toks) and toks[i + 1] == "bhi":
            is_contrast = True
        if t == "par" and (i == 0 or toks[i - 1] in _BOUNDARY or toks[i - 1] in _CONTRAST_AFTER_VERB):
            is_contrast = True
        if t in ("ab", "now", "aaj", "today") and seen_past:
            is_contrast = True
        if is_contrast:
            start = i + 1 + (1 if t == "phir" else 0)
    return extra


def _to_str(text):
    if text is None:
        return ""
    if isinstance(text, str):
        return text
    if isinstance(text, (bytes, bytearray, memoryview)):
        return bytes(text[: MAX_INPUT_CHARS * 4]).decode("utf-8", errors="ignore")
    return ""   # numbers (incl. NaN), bools, lists, dicts, objects carry no text


def _fold_unicode(text):
    text = unicodedata.normalize("NFKC", text)
    if text.isascii():
        return text
    decomposed = unicodedata.normalize("NFKD", text)
    return "".join(ch for ch in decomposed if not unicodedata.combining(ch))


DEFAULT_OPTIONS = dict(emoji=True, urdu=True, speed=True, spelling=True, negation=True, contrast=True)


def _normalize(text, emoji=True, urdu=True, speed=True, spelling=True, negation=True, contrast=True):
    text = _to_str(text)
    if not text:
        return ""
    text = text[:MAX_INPUT_CHARS]
    text = html.unescape(html.unescape(text))
    text = _HTML_TAG_RE.sub(" ", text)
    text = _ZERO_WIDTH_RE.sub("", text)
    text = text[:MAX_RAW_CHARS]
    text = text.replace("\r", "\n").replace("\n", " . ")
    if emoji:
        text = _emoji_to_tokens(text)
    if urdu:
        text = transliterate_urdu(text)
    text = _fold_unicode(text)
    text = _EMAIL_RE.sub(" emailtok ", text)
    text = _URL_RE.sub(" urltok ", text)
    if emoji:
        text = _EMOTICON_POS_RE.sub(" zqemoposzq ", text)
        text = _EMOTICON_NEG_RE.sub(" zqemonegzq ", text)
    text = _CNIC_RE.sub(" cnictok ", text)
    text = _TICKET_KW_RE.sub(lambda m: " " + m.group(1) + " tickettok ", text)
    text = _TICKET_STANDALONE_RE.sub(" tickettok ", text)
    text = _PHONE_RE.sub(" phonetok ", text)
    if speed:
        text = _speed_tokens(text)
    for pattern, repl in _CONTRACTIONS:
        text = pattern.sub(repl, text)
    text = text.lower()
    toks = _TOKEN_RE.findall(text)
    out = []
    for i, t in enumerate(toks):
        if t in _PH:
            out.append(_PH[t])
            continue
        if spelling:
            t = _fix_elongation(t)
            if t == "nai" and i + 1 < len(toks) and toks[i + 1] in _NAI_NEW_NEXT:
                t = "nayi"
            else:
                t = SPELLING_MAP.get(t, t)
            if " " in t:
                out.extend(t.split())
                continue
        else:
            t = _REPEAT3_RE.sub(r"\1\1", t)
        out.append(t)
    # collapse runs of punctuation
    toks = [t for k, t in enumerate(out) if not (t in _BOUNDARY and k > 0 and out[k - 1] in _BOUNDARY)]
    if negation:
        toks = _mark_negation(toks)
    words = [t for t in toks if t not in _BOUNDARY]
    if contrast:
        words += _contrast_tail(toks)
    return " ".join(words)


def normalize_text(text):
    """Clean one feedback string. Accepts anything (None, numbers, bytes); never raises."""
    try:
        return _normalize(text)
    except Exception:  # absolute safety net: never crash the caller
        return ""
