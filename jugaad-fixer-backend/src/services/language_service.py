"""Hindi / Marathi / English helpers: language codes, prompt instructions and fixed UI strings."""
from src import config

NAMES = {"en": "English", "hi": "Hindi (Devanagari script)", "mr": "Marathi (Devanagari script)"}

STRINGS = {
    "headline_allow": {
        "en": "Safe to fix yourself - follow these steps",
        "hi": "आप इसे खुद सुरक्षित रूप से ठीक कर सकते हैं - ये चरण अपनाएँ",
        "mr": "तुम्ही हे स्वतः सुरक्षितपणे दुरुस्त करू शकता - या पायऱ्या पाळा",
    },
    "headline_needs_info": {
        "en": "Not sure yet - I need a little more information",
        "hi": "अभी पक्का नहीं है - मुझे थोड़ी और जानकारी चाहिए",
        "mr": "अजून खात्री नाही - मला थोडी अधिक माहिती हवी आहे",
    },
    "headline_block": {
        "en": "Do not fix this yourself - call a technician",
        "hi": "इसे खुद ठीक न करें - तकनीशियन को बुलाएँ",
        "mr": "हे स्वतः दुरुस्त करू नका - तंत्रज्ञांना बोलवा",
    },
    "generic_block": {
        "en": "A home fix is too risky or too uncertain here. A technician can do this safely. A report is ready to share.",
        "hi": "यहाँ घर पर मरम्मत बहुत जोखिम भरी है। तकनीशियन इसे सुरक्षित रूप से कर सकता है। रिपोर्ट साझा करने के लिए तैयार है।",
        "mr": "येथे घरी दुरुस्ती खूप धोकादायक आहे. तंत्रज्ञ हे सुरक्षितपणे करू शकतात. अहवाल शेअर करण्यासाठी तयार आहे.",
    },
    "safety_unavailable": {
        "en": "I could not complete the safety check, so I will not give repair steps. Please try again or call a technician.",
        "hi": "मैं सुरक्षा जाँच पूरी नहीं कर सका, इसलिए मरम्मत के चरण नहीं दे रहा। कृपया दोबारा कोशिश करें या तकनीशियन को बुलाएँ।",
        "mr": "मी सुरक्षा तपासणी पूर्ण करू शकलो नाही, म्हणून दुरुस्तीच्या पायऱ्या देत नाही. कृपया पुन्हा प्रयत्न करा किंवा तंत्रज्ञांना बोलवा.",
    },
    "ask_clearer": {
        "en": "Please send a clearer, closer photo of the problem and describe exactly what is happening.",
        "hi": "कृपया समस्या की साफ़, नज़दीक से ली गई फोटो भेजें और बताएँ कि ठीक-ठीक क्या हो रहा है।",
        "mr": "कृपया समस्येचा स्पष्ट, जवळून काढलेला फोटो पाठवा आणि नेमके काय होत आहे ते सांगा.",
    },
    "not_found": {
        "en": "I could not match this appliance. Please type the model number or retake the sticker photo.",
        "hi": "मैं इस उपकरण को पहचान नहीं सका। कृपया मॉडल नंबर टाइप करें या स्टिकर की फोटो दोबारा लें।",
        "mr": "मी हे उपकरण ओळखू शकलो नाही. कृपया मॉडेल नंबर टाइप करा किंवा स्टिकरचा फोटो पुन्हा घ्या.",
    },
}


def normalize(language: str | None) -> str:
    code = (language or config.DEFAULT_LANGUAGE).strip().lower()[:2]
    return code if code in config.SUPPORTED_LANGUAGES else config.DEFAULT_LANGUAGE


def t(key: str, language: str) -> str:
    entry = STRINGS[key]
    return entry.get(normalize(language), entry["en"])


def instruction(language: str) -> str:
    lang = normalize(language)
    if lang == "en":
        return "Write all user-facing text in simple English."
    return (f"Write all user-facing text (fields marked 'user language') in {NAMES[lang]}, using simple everyday words "
            f"a non-technical person understands. Keep brand names and model numbers as they are. "
            f"Fields marked 'English' must stay in English.")
