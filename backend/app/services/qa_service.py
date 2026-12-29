"""Built-in Rural, AP Governance & General Knowledge Q&A + Live Wikipedia Summary fallback (no API key required)."""

import re
from typing import Optional
import httpx

RURAL_FAQ_ENTRIES = [
    {
        "keywords": ["helpline", "emergency", "number", "call", "toll free", "spandana", "pgrs", "ambulance", "police", "హెల్ప్‌లైన్", "నంబర్", "అత్యవసర", "స్పందన"],
        "answer_en": "Important Andhra Pradesh & India helplines: 1902 for AP Grievance (PGRS/Spandana), 112 for Emergency Police/Fire, 108 for Ambulance, 104 for Health Advice, and 1800-180-1551 for Kisan Call Centre.",
        "answer_te": "ముఖ్యమైన హెల్ప్‌లైన్ నంబర్లు: ఏపీ ఫిర్యాదుల కోసం 1902, అత్యవసర సహాయం 112, అంబులెన్స్ 108, ఆరోగ్య సలహా 104, మరియు కిసాన్ కాల్ సెంటర్ 1800-180-1551.",
    },
    {
        "keywords": ["gram sabha", "sabha", "budget", "meeting", "priority", "గ్రామ సభ", "బడ్జెట్", "సమావేశం"],
        "answer_en": "A Gram Sabha is the village assembly of all registered voters. In GRAM SETU, monthly complaint clusters and farmer objections are summarized into a Gram Sabha Priority Report, while elected members and villagers make the final budget decisions.",
        "answer_te": "గ్రామ సభ అనేది గ్రామంలోని ఓటర్లందరి సమావేశం. గ్రామ సేతు నెలవారీ ఫిర్యాదుల ఆధారంగా ప్రాధాన్యత నివేదికను తయారు చేస్తుంది, కానీ తుది బడ్జెట్ నిర్ణయం గ్రామ సభే తీసుకుంటుంది.",
    },
    {
        "keywords": ["rfctlarr", "2013", "solatium", "land acquisition act", "fair compensation", "భూ సేకరణ చట్టం", "సోలేషియం"],
        "answer_en": "Under the RFCTLARR Act 2013, land acquisition requires public notification, a Social Impact Assessment or public hearing, transparent market-value assessment, and solatium. Final compensation is determined only by the authorized Land Acquisition Officer.",
        "answer_te": "RFCTLARR చట్టం 2013 ప్రకారం భూ సేకరణకు నోటిఫికేషన్, ప్రజా విచారణ, మరియు న్యాయమైన మార్కెట్ విలువతో పాటు సోలేషియం చెల్లించాలి. తుది నిర్ణయం భూ సేకరణ అధికారిదే.",
    },
    {
        "keywords": ["ration card", "rice card", "white card", "బియ్యం కార్డు", "రేషన్ కార్డు", "వైట్ కార్డు"],
        "answer_en": "In Andhra Pradesh, eligible BPL families receive a Rice Card through the Grama or Ward Sachivalayam. You need Aadhaar cards of family members, address proof, and family details to apply or update members.",
        "answer_te": "ఆంధ్రప్రదేశ్‌లో అర్హులైన కుటుంబాలకు గ్రామ లేదా వార్డు సచివాలయం ద్వారా బియ్యం కార్డు జారీ చేస్తారు. ఆధార్ కార్డులు మరియు చిరునామా పత్రాలతో దరఖాస్తు చేసుకోవచ్చు.",
    },
    {
        "keywords": ["ekyc", "e-kyc", "aadhaar", "meeseva", "sachivalayam", "సచివాలయం", "మీసేవ", "ఆధార్"],
        "answer_en": "You can complete Aadhaar e-KYC for PM-KISAN, Annadata Sukhibhava, or pensions at your nearest Grama Sachivalayam, Rythu Seva Kendram, or MeeSeva centre using biometric or OTP verification.",
        "answer_te": "పీఎం-కిసాన్, అన్నదాత సుఖీభవ లేదా పెన్షన్ల e-KYC ను మీ సమీప గ్రామ సచివాలయం, రైతు సేవా కేంద్రం లేదా మీ-సేవ కేంద్రంలో బయోమెట్రిక్ లేదా OTP ద్వారా పూర్తి చేయవచ్చు.",
    },
    {
        "keywords": ["soil", "fertilizer", "crop", "paddy", "farming", "drip", "irrigation", "pest", "పంట", "వ్యవసాయం", "వరి", "ఎరువులు", "డ్రిప్"],
        "answer_en": "For crop guidance, soil testing, or micro-irrigation subsidies in AP, visit your village Rythu Seva Kendram (RSK) or call the Kisan Call Centre at 1800-180-1551 for free expert advice in Telugu.",
        "answer_te": "పంటల సలహా, మట్టి పరీక్ష లేదా డ్రిప్ ఇరిగేషన్ సబ్సిడీ కోసం మీ గ్రామ రైతు సేవా కేంద్రాన్ని సంప్రదించండి లేదా 1800-180-1551 కిసాన్ కాల్ సెంటర్‌కు కాల్ చేయండి.",
    },
    {
        "keywords": ["verification", "verify", "disputed", "reopen", "ధృవీకరణ", "వివాదం"],
        "answer_en": "In GRAM SETU's Citizen Verification Loop, an officer marking a complaint resolved or a payment paid does not close it. It stays pending until you confirm 'Yes, resolved' or dispute it, which automatically flags it for review.",
        "answer_te": "గ్రామ సేతులో అధికారి సమస్య పరిష్కారమైనట్లు నమోదు చేసినా అది వెంటనే ముగియదు. మీరు 'అవును' అని ధృవీకరించే వరకు వేచి ఉంటుంది; కాదని చెబితే మళ్ళీ సమీక్షకు వెళుతుంది.",
    },
    {
        "keywords": ["who are you", "what can you do", "help", "gram setu", "మీరు ఎవరు", "ఏం చేయగలరు", "గ్రామ సేతు"],
        "answer_en": "I am GRAM SETU, your Telugu-English rural governance voice assistant. You can ask me about AP and Central government schemes, report street problems, check complaint or compensation status, hear village announcements, or ask any general question.",
        "answer_te": "నేను గ్రామ సేతు వాయిస్ అసిస్టెంట్. మీరు ప్రభుత్వ పథకాలు, వీధి సమస్యల ఫిర్యాదులు, పరిహార స్థితి, గ్రామ ప్రకటనలు లేదా ఏదైనా సాధారణ ప్రశ్నను అడగవచ్చు.",
    },
]


def match_rural_faq(query: str) -> Optional[dict]:
    lower = query.lower()
    best = None
    best_hits = 0
    for entry in RURAL_FAQ_ENTRIES:
        hits = sum(1 for kw in entry["keywords"] if kw in lower)
        if hits > best_hits:
            best_hits = hits
            best = entry
    return best if best_hits > 0 else None


async def lookup_wikipedia_answer(query: str, lang: str = "en") -> Optional[str]:
    """Fetch a concise 2-sentence factual summary from Wikipedia (no API key required)."""
    cleaned = re.sub(
        r"^(what is|who is|tell me about|explain|define|how does|where is|when was|ఏమిటి|ఎవరు|గురించి చెప్పు)\s+",
        "",
        query.strip(),
        flags=re.IGNORECASE,
    ).strip(" ?!.")
    if len(cleaned) < 2:
        return None

    wiki_lang = "te" if lang == "te" else "en"
    headers = {"User-Agent": "GramSetuRuralAssistant/1.0 (https://github.com/gramsetu)"}

    async def _search_and_summarize(wlang: str) -> Optional[str]:
        search_url = f"https://{wlang}.wikipedia.org/w/api.php"
        async with httpx.AsyncClient(timeout=8.0, headers=headers) as client:
            sr = await client.get(
                search_url,
                params={"action": "opensearch", "search": cleaned, "limit": 1, "namespace": 0, "format": "json"},
            )
            sr.raise_for_status()
            data = sr.json()
            titles = data[1] if len(data) > 1 else []
            if not titles:
                return None
            title = titles[0].replace(" ", "_")
            sum_url = f"https://{wlang}.wikipedia.org/api/rest_v1/page/summary/{title}"
            sm = await client.get(sum_url)
            sm.raise_for_status()
            extract = (sm.json().get("extract") or "").strip()
            if not extract:
                return None
            # Keep first 2 sentences for crisp spoken voice output
            sentences = re.split(r"(?<=[.!?।])\s+", extract)
            return " ".join(sentences[:2])[:360]

    try:
        ans = await _search_and_summarize(wiki_lang)
        if ans:
            return ans
        if wiki_lang == "te":
            return await _search_and_summarize("en")
    except Exception:
        return None
    return None


async def ask_conversational_ai(
    query: str,
    lang: str = "en",
    history: Optional[list[dict]] = None,
    context_summary: str = "",
) -> Optional[str]:
    """Use free zero-key conversational AI for natural ChatGPT-like voice answers across any topic."""
    lang_instruction = (
        "Respond naturally in Telugu script (తెలుగు) in 2-3 short, clear sentences suitable for spoken voice."
        if lang == "te"
        else "Respond naturally in English in 2-3 short, clear sentences suitable for spoken voice."
    )
    system_prompt = (
        "You are GRAM SETU Voice Assistant, a friendly, intelligent rural governance & general-knowledge AI voice agent "
        "for Indian villagers and farmers. "
        f"{lang_instruction} "
        "Never invent official government land rates or guarantee scheme eligibility. "
        + (f"Village & database context: {context_summary}" if context_summary else "")
    )
    messages = [{"role": "system", "content": system_prompt}]
    for turn in (history or [])[-6:]:
        role = "assistant" if turn.get("role") == "assistant" else "user"
        content = str(turn.get("content") or "").strip()
        if content:
            messages.append({"role": role, "content": content[:400]})
    messages.append({"role": "user", "content": query})

    try:
        async with httpx.AsyncClient(timeout=14.0) as client:
            resp = await client.post(
                "https://text.pollinations.ai/",
                json={"messages": messages, "model": "openai"},
            )
            resp.raise_for_status()
            text = resp.text.strip()
            if text and len(text) > 5 and not text.startswith("<!DOCTYPE"):
                return text[:500]
    except Exception:
        return None
    return None
