#!/usr/bin/env python3
"""
Offline Vietnamese Voice Generation Pipeline for Làng Vũ Đại 3D.

Supports three TTS providers:
  1. Google Gemini 3.8 Flash TTS (`--provider gemini`, expressive studio voices)
     - Reads `GEMINI_API_KEY` from environment variables or local `.env`.
     - Uses `POST /v1beta/voices` (Voice Design `type="prompted"`) to create and
       cache 17 distinct persistent Northern Vietnamese character voice IDs in
       `Tools/Audio/gemini-voices.json`.
     - Uses `POST /v1beta/interactions` (`gemini-3.8-flash-tts`) with per-line
       `speech_metadata.style` acting directions and inline vocal tags
       (`<short pause>`, `<sigh>`, `<chuckle>`, `<gasp>`, `<whisper>`), outputting
       native MP3 audio (`audio/mp3`).
  2. Vbee AI Voice (`--provider vbee`, official Vietnamese TTS REST API)
     - Reads `VBEE_APP_ID` and `VBEE_TOKEN` from environment variables.
     - Uses authentic Northern Vietnamese (`hn_male_*` / `hn_female_*`) voices.
     - Injects natural SSML `<break time="...ms"/>` pauses at Vietnamese punctuation.
  3. Microsoft Edge Neural TTS (`--provider edge`, free fallback)
     - Uses `vi-VN-NamMinhNeural` / `vi-VN-HoaiMyNeural` with subtle human prosody
       (pitch within ±6Hz, rate within -14%..+8%) to avoid robotic/stretched artifacts.

Computes exact MP3 duration (`durationSec`) and records `pauseAfterMs` for every
voice line in `wwwroot/data/voice-manifest.json` so cutscenes and dialogues stay
synchronized with voice audio.

Usage:
    python Tools/Audio/generate-voices.py                  # auto (gemini -> vbee -> edge)
    python Tools/Audio/generate-voices.py --provider gemini --force
    python Tools/Audio/generate-voices.py --provider gemini --speakers narrator,chi-pheo --force
    python Tools/Audio/generate-voices.py --provider vbee --force
    python Tools/Audio/generate-voices.py --provider edge --force
    python Tools/Audio/generate-voices.py --list-vbee-voices
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parents[2]
VOICES_DIR = REPO_ROOT / "wwwroot" / "audio" / "voices"
MANIFEST_PATH = REPO_ROOT / "wwwroot" / "data" / "voice-manifest.json"
GEMINI_VOICES_CACHE_PATH = Path(__file__).resolve().parent / "gemini-voices.json"

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
DEFAULT_GEMINI_TTS_MODEL = "gemini-3.8-flash-tts"

VBEE_TTS_ENDPOINT = "https://vbee.vn/api/v1/tts"
VBEE_VOICES_ENDPOINT = "https://vbee.vn/api/public/v1/voices"


def load_local_dotenv() -> None:
    """Load simple KEY=VALUE entries from repo-root `.env` without overriding existing env vars."""
    dotenv_path = REPO_ROOT / ".env"
    if not dotenv_path.is_file():
        return
    try:
        for raw_line in dotenv_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError:
        pass


# Distinct Vietnamese voice profiles for all 17 speakers:
# - Gemini 3.8 Flash TTS Voice Design prompt + default acting style (17 unique voice IDs)
# - Vbee Northern Vietnamese (`hn_male_*` / `hn_female_*`) voice code + natural speed_rate
# - Edge TTS subtle human prosody (pitch within ±6Hz, rate within -14%..+8%)
# - Natural trailing pause (`pauseAfterMs`) for cutscene & dialogue synchronization
SPEAKER_CONFIGS: dict[str, dict[str, Any]] = {
    "narrator": {
        "gemini_voice_prompt": (
            "A deep, weathered Northern Vietnamese male narrator in his late 40s. "
            "Measured, somber, slightly raspy baritone with crisp Hanoi literary diction. "
            "Calm, cold noir storytelling timbre, controlled breathing, no theatrical exaggeration."
        ),
        "gemini_default_style": "cold, somber Northern Vietnamese literary noir narration, slow steady pacing",
        "vbee_voice": "hn_male_phuthang_news_48k-fhg",
        "vbee_label": "Phú Thăng (Hà Nội - Nam trầm)",
        "vbee_speed": 0.92,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-10%",
        "pitch": "-5Hz",
        "volume": "+0%",
        "pauseAfterMs": 650,
        "tone": "cold-noir-narrator",
    },
    "chi-pheo": {
        "gemini_voice_prompt": (
            "A gritty, coarse Northern Vietnamese man in his mid-30s. "
            "Rough, slightly hoarse baritone worn down by cheap rice wine and hard prison years. "
            "Raw, defiant rural edge, capable of shifting from bitter sarcasm to sharp intensity."
        ),
        "gemini_default_style": "raspy, bitter, rough Northern Vietnamese peasant intensity",
        "vbee_voice": "hn_male_manhdung_news_48k-fhg",
        "vbee_label": "Mạnh Dũng (Hà Nội - Nam gai góc)",
        "vbee_speed": 1.04,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "+3%",
        "pitch": "-4Hz",
        "volume": "+4%",
        "pauseAfterMs": 420,
        "tone": "raspy-drunk-defiant",
    },
    "npc-thi-no": {
        "gemini_voice_prompt": (
            "A plainspoken, warm rural Northern Vietnamese woman in her early 30s. "
            "Slightly low, unpolished, rustic countryside voice, gentle and earnest, "
            "slightly hesitant cadence, completely devoid of urban sophistication."
        ),
        "gemini_default_style": "warm, earnest, rustic Northern Vietnamese countryside sincerity",
        "vbee_voice": "hn_female_ngochuyen_full_48k-fhg",
        "vbee_label": "Ngọc Huyền (Hà Nội - Nữ ấm áp)",
        "vbee_speed": 0.94,
        "voice": "vi-VN-HoaiMyNeural",
        "rate": "-6%",
        "pitch": "-4Hz",
        "volume": "+0%",
        "pauseAfterMs": 450,
        "tone": "warm-earnest-rustic",
    },
    "npc-ba-kien": {
        "gemini_voice_prompt": (
            "An authoritative, elderly Northern Vietnamese patriarch in his mid-60s. "
            "Deep, resonant, commanding bass-baritone with slow, calculated aristocratic village cadence. "
            "Smooth and silky on the surface, laced with cold menace and sly condescension."
        ),
        "gemini_default_style": "cold, commanding, disdainful Northern Vietnamese patriarch authority",
        "vbee_voice": "hn_male_phuthang_news_48k-fhg",
        "vbee_label": "Phú Thăng (Hà Nội - Nam uy quyền)",
        "vbee_speed": 0.88,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-12%",
        "pitch": "-6Hz",
        "volume": "+2%",
        "pauseAfterMs": 500,
        "tone": "sly-authoritative-deep",
    },
    "npc-tu-lang": {
        "gemini_voice_prompt": (
            "A sleazy, eccentric Northern Vietnamese man in his mid-50s. "
            "Slightly nasal, slurred, sing-song raspy voice of an alcoholic village fortune-teller. "
            "Crafty, wheezing, slippery and cowardly when cornered."
        ),
        "gemini_default_style": "tipsy, drawling, slyly teasing Northern Vietnamese fortune-teller",
        "vbee_voice": "hn_male_thanhlong_talk_48k-fhg",
        "vbee_label": "Thanh Long (Hà Nội - Nam lém lỉnh)",
        "vbee_speed": 1.06,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "+5%",
        "pitch": "+4Hz",
        "volume": "+2%",
        "pauseAfterMs": 380,
        "tone": "tipsy-nasal-sly",
    },
    "npc-lao-hac": {
        "gemini_voice_prompt": (
            "A frail, elderly Northern Vietnamese peasant man in his early 70s. "
            "Thin, slightly quavering, breathy voice worn thin by poverty and grief. "
            "Slow, sorrowful, humble and tender."
        ),
        "gemini_default_style": "weary, sorrowful, compassionate elderly Northern Vietnamese peasant",
        "vbee_voice": "hn_male_xuankien_vdts_48k-fhg",
        "vbee_label": "Xuân Kiên (Hà Nội - Nam chậm buồn)",
        "vbee_speed": 0.86,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-14%",
        "pitch": "-2Hz",
        "volume": "-4%",
        "pauseAfterMs": 500,
        "tone": "weary-aged-sorrowful",
    },
    "npc-ong-giao": {
        "gemini_voice_prompt": (
            "A thoughtful, soft-spoken Northern Vietnamese intellectual man in his late 30s. "
            "Clear, articulate Hanoi scholarly tenor-baritone, gentle and measured, "
            "carrying quiet melancholy and steady moral gravity."
        ),
        "gemini_default_style": "calm, hushed, lucid Northern Vietnamese scholarly earnestness",
        "vbee_voice": "hn_male_minhquan_news_48k-fhg",
        "vbee_label": "Minh Quân (Hà Nội - Nam nho nhã)",
        "vbee_speed": 0.95,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-4%",
        "pitch": "+1Hz",
        "volume": "+0%",
        "pauseAfterMs": 460,
        "tone": "calm-scholarly-clear",
    },
    "npc-doi-tao": {
        "gemini_voice_prompt": (
            "A burly, gruff Northern Vietnamese village strongman in his early 50s. "
            "Heavy, blunt, gravelly baritone, loud and combative. "
            "Rough, short-tempered, proud and intimidating."
        ),
        "gemini_default_style": "gruff, irritated, blunt and confrontational Northern Vietnamese strongman",
        "vbee_voice": "hn_male_manhdung_news_48k-fhg",
        "vbee_label": "Mạnh Dũng (Hà Nội - Nam gằn giọng)",
        "vbee_speed": 1.06,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "+6%",
        "pitch": "-5Hz",
        "volume": "+5%",
        "pauseAfterMs": 400,
        "tone": "gruff-arrogant-harsh",
    },
    "npc-truong-tuan": {
        "gemini_voice_prompt": (
            "A loud, stern Northern Vietnamese man in his late 30s. "
            "Firm, resonant, brisk mid-high voice of a village night-watch captain. "
            "Sharp, authoritative, crisp commanding projection."
        ),
        "gemini_default_style": "loud, sharp, barking night-watchman alarm shout",
        "vbee_voice": "hn_male_thanhlong_talk_48k-fhg",
        "vbee_label": "Thanh Long (Hà Nội - Nam sắc gắt)",
        "vbee_speed": 1.08,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "+8%",
        "pitch": "+3Hz",
        "volume": "+6%",
        "pauseAfterMs": 360,
        "tone": "sharp-commanding-watchman",
    },
    "npc-ba-ba": {
        "gemini_voice_prompt": (
            "A sharp, poised young Northern Vietnamese woman in her mid-20s with a pampered, "
            "aristocratic rural-gentry tone. Clear, slightly bright soprano-mezzo, coquettish when "
            "feigning innocence, turning venomous, haughty, and razor-sharp when threatened."
        ),
        "gemini_default_style": "sharp, haughty, icy Northern Vietnamese gentry contempt",
        "vbee_voice": "hn_female_maiphuong_vdts_48k-fhg",
        "vbee_label": "Mai Phương (Hà Nội - Nữ sắc sảo)",
        "vbee_speed": 1.02,
        "voice": "vi-VN-HoaiMyNeural",
        "rate": "+4%",
        "pitch": "+5Hz",
        "volume": "+2%",
        "pauseAfterMs": 420,
        "tone": "sharp-aristocratic-icy",
    },
    "npc-lao-lai-do": {
        "gemini_voice_prompt": (
            "A weather-beaten Northern Vietnamese riverboatman in his early 60s. "
            "Low, gravelly, muted baritone shaped by night river wind. "
            "Laconic, wary, speaks low as if always watching the riverbank."
        ),
        "gemini_default_style": "low, cautious, hushed gravelly riverboatman warning",
        "vbee_voice": "hn_male_xuankien_vdts_48k-fhg",
        "vbee_label": "Xuân Kiên (Hà Nội - Nam trầm thấp)",
        "vbee_speed": 0.90,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-10%",
        "pitch": "-4Hz",
        "volume": "-2%",
        "pauseAfterMs": 450,
        "tone": "hushed-river-weathered",
    },
    "npc-ba-hang-nuoc": {
        "gemini_voice_prompt": (
            "A lively, gossipy Northern Vietnamese market woman in her mid-40s. "
            "Bright, expressive, slightly sharp mid-high voice, quick conversational rhythm, "
            "dramatic exclamations and animated rural market flair."
        ),
        "gemini_default_style": "animated, startled, fast-paced Northern Vietnamese market gossip",
        "vbee_voice": "hn_female_huonggiang_news_48k-fhg",
        "vbee_label": "Hương Giang (Hà Nội - Nữ liến thoắng)",
        "vbee_speed": 1.08,
        "voice": "vi-VN-HoaiMyNeural",
        "rate": "+7%",
        "pitch": "+3Hz",
        "volume": "+3%",
        "pauseAfterMs": 360,
        "tone": "chatty-market-gossip",
    },
    "npc-ba-ban-rong": {
        "gemini_voice_prompt": (
            "A modest, hardworking Northern Vietnamese street vendor woman in her early 40s. "
            "Soft, slightly breathy middle-register rural voice, watchful and hurried, "
            "gentle sympathetic tone."
        ),
        "gemini_default_style": "hushed, watchful, kindly hurried market vendor warning",
        "vbee_voice": "hn_female_thuylinh_full_48k-fhg",
        "vbee_label": "Thùy Linh (Hà Nội - Nữ nhỏ nhẹ)",
        "vbee_speed": 1.02,
        "voice": "vi-VN-HoaiMyNeural",
        "rate": "+2%",
        "pitch": "-2Hz",
        "volume": "+0%",
        "pauseAfterMs": 400,
        "tone": "hushed-street-vendor",
    },
    "npc-ong-tu-dinh": {
        "gemini_voice_prompt": (
            "A dignified, elderly Northern Vietnamese temple caretaker in his late 60s. "
            "Deep, calm, slightly hollow reverberant baritone with slow ceremonial rhythm "
            "and serene monastic composure."
        ),
        "gemini_default_style": "solemn, unhurried, serene elderly temple keeper",
        "vbee_voice": "hn_male_phuthang_news_48k-fhg",
        "vbee_label": "Phú Thăng (Hà Nội - Nam trang nghiêm)",
        "vbee_speed": 0.86,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-14%",
        "pitch": "-5Hz",
        "volume": "-2%",
        "pauseAfterMs": 500,
        "tone": "solemn-temple-elder",
    },
    "npc-lang-ky": {
        "gemini_voice_prompt": (
            "A cautious, dry-spoken Northern Vietnamese herbalist in his late 40s. "
            "Crisp, neat, understated mid-baritone, clipped clinical precision, "
            "slightly nervous and self-protective."
        ),
        "gemini_default_style": "measured, dry, clinical Northern Vietnamese herbalist caution",
        "vbee_voice": "hn_male_minhquan_news_48k-fhg",
        "vbee_label": "Minh Quân (Hà Nội - Nam từ tốn)",
        "vbee_speed": 0.96,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-2%",
        "pitch": "+2Hz",
        "volume": "-1%",
        "pauseAfterMs": 440,
        "tone": "measured-herbalist",
    },
    "npc-ong-an-xin": {
        "gemini_voice_prompt": (
            "A very old, frail Northern Vietnamese beggar man in his mid-70s. "
            "Weak, dry, raspy whisper-like voice with uneven breath, "
            "timid and huddled yet sharp-eyed and sly when sharing secrets."
        ),
        "gemini_default_style": "frail, hushed conspiratorial whisper of a timid old beggar",
        "vbee_voice": "hn_male_xuankien_vdts_48k-fhg",
        "vbee_label": "Xuân Kiên (Hà Nội - Nam thì thào)",
        "vbee_speed": 0.88,
        "voice": "vi-VN-NamMinhNeural",
        "rate": "-12%",
        "pitch": "+4Hz",
        "volume": "-4%",
        "pauseAfterMs": 450,
        "tone": "frail-whispering-beggar",
    },
    "npc-thang-co": {
        "gemini_voice_prompt": (
            "A bright, clear, high-pitched youthful Northern Vietnamese young adult voice actor "
            "in their early 20s performing a lively countryside youth role. Light, agile timbre, "
            "earnest, quick and slightly breathless rural village cadence."
        ),
        "gemini_default_style": "hushed, breathless, wide-eyed nervous excitement of a lively village youth",
        "vbee_voice": "hn_female_thuylinh_full_48k-fhg",
        "vbee_label": "Thùy Linh (Hà Nội - Giọng trong trẻo)",
        "vbee_speed": 1.08,
        "voice": "vi-VN-HoaiMyNeural",
        "rate": "+6%",
        "pitch": "+6Hz",
        "volume": "+2%",
        "pauseAfterMs": 360,
        "tone": "eager-young-boy",
    },
}


# Curated core Vietnamese voice lines (43 compact lines: Narrator intro/endings + all functional characters)
VOICE_LINES: list[dict[str, Any]] = [
    # === NARRATOR: INTRO PROLOGUE (6 beats synced with introCutsceneDirector.js) ===
    {
        "lineId": "narrator-intro-1",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 650,
        "text": "Bảy năm lao tù không giết nổi Chí Phèo, nhưng đã bào mòn sạch sẽ gã canh điền hiền lành năm xưa.",
        "geminiText": "Bảy năm lao tù không giết nổi Chí Phèo, <short pause> nhưng đã bào mòn sạch sẽ gã canh điền hiền lành năm xưa.",
        "geminiStyle": "cold, somber Northern Vietnamese literary narration, slow steady pacing, heavy brooding atmosphere",
    },
    {
        "lineId": "narrator-intro-2",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 650,
        "text": "Hắn bước về làng với cái đầu trọc lốc, mặt chằng chịt sẹo và mối hận ngùn ngụt nhắm thẳng vào nhà Bá Kiến.",
        "geminiStyle": "dark, gritty, brooding Northern Vietnamese literary narration, steady and ominous",
    },
    {
        "lineId": "narrator-intro-3",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 700,
        "text": "Giữa đêm mưa lạnh chốn hương thôn mục nát, thứ duy nhất hắn còn lại là hơi men rẻ tiền và lời chửi thề trước cổng nhà họ Bá.",
        "geminiStyle": "bleak, chilly rain-night noir narration, deliberate pacing with quiet bitterness",
    },
    {
        "lineId": "narrator-intro-4",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 700,
        "text": "Tự Lãng bảo cậu Cường có thưởng. Chí đến Nhà Ngang. Trên phản đã có một chén rượu. Sao rượu hôm nay đắng thế?",
        "geminiText": "Tự Lãng bảo cậu Cường có thưởng. <short pause> Chí đến Nhà Ngang. Trên phản đã có một chén rượu. <short pause> Sao rượu hôm nay đắng thế?",
        "geminiStyle": "quiet, tense, eerie hushed narration with deliberate suspenseful pauses, uneasy question at the end",
    },
    {
        "lineId": "narrator-intro-5",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 700,
        "text": "Nền gạch lạnh ngắt. Có tiếng lá chuối sột soạt. Chí cố mở mắt mà không sao nhấc nổi đầu.",
        "geminiText": "Nền gạch lạnh ngắt. <short pause> Có tiếng lá chuối sột soạt. <short pause> Chí cố mở mắt mà không sao nhấc nổi đầu.",
        "geminiStyle": "hushed, claustrophobic, eerie suspenseful narration, slow heavy dread",
    },
    {
        "lineId": "narrator-intro-6",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 800,
        "text": "Chí tỉnh dậy bên xác Lý Cường. Tiếng cụ Bá ngoài hiên vọng vào: Ba ngày. Tìm ra hung thủ, hay để tao giải lên phủ?",
        "geminiText": "Chí tỉnh dậy bên xác Lý Cường. <short pause> Tiếng cụ Bá ngoài hiên vọng vào: <short pause> Ba ngày. Tìm ra hung thủ, hay để tao giải lên phủ?",
        "geminiStyle": "stark, ominous narration building dread, delivering the final ultimatum with cold menacing gravity",
    },
    # === NARRATOR: 7 ENDINGS (synced with endingScenes.js & endingDirector.js) ===
    {
        "lineId": "narrator-ending-1",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Gió trở chiều giữa sân dinh họ Bá. Tàn giấy cuốn sổ nợ bay ngược về phía cụ Bá Kiến.",
        "geminiStyle": "bittersweet, dignified, quietly resolute literary epilogue with lingering poetic weight",
    },
    {
        "lineId": "narrator-ending-2",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Rạng đông trên sông Châu Giang. Dưới lớp vải điều, những đồng bạc chạm nhau theo nhịp sóng.",
        "geminiStyle": "melancholic, hushed, quiet dawn-river stillness with subtle dark irony",
    },
    {
        "lineId": "narrator-ending-3",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Gông gỗ lim khóa chặt ngang cổ trên đường lên phủ. Sau lũy tre, ngọn đèn của Thị Nở vẫn chưa tắt.",
        "geminiText": "Gông gỗ lim khóa chặt ngang cổ trên đường lên phủ. <short pause> Sau lũy tre, ngọn đèn của Thị Nở vẫn chưa tắt.",
        "geminiStyle": "bleak, heartbreaking, deeply tragic and tender quiet literary narration",
    },
    {
        "lineId": "narrator-ending-4",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Cụ Bá đóng triện đỏ lên bản án Đội Tảo. Sau bức mành tả vu, Bà Ba khẽ thở phào.",
        "geminiStyle": "chilling, cold, sinister literary epilogue with quiet dread",
    },
    {
        "lineId": "narrator-ending-5",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Bát cơm nguội dần nơi xóm nghèo. Ngoài ngõ, tiếng mõ tuần đinh mỗi lúc một gần.",
        "geminiStyle": "bleak, sorrowful, heavy resigned tragedy",
    },
    {
        "lineId": "narrator-ending-6",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Mọi con mắt sân đình dồn về phía kẻ thế mạng. Bà Ba lặng lẽ lùi vào bóng tối.",
        "geminiStyle": "chilling, ominous, cold noir injustice",
    },
    {
        "lineId": "narrator-ending-7",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Tiếng mõ đã tắt từ lâu bên bờ sông. Chí Phèo vẫn nghe tiếng người gọi mình là kẻ giết người.",
        "geminiStyle": "hollow, haunting, quiet melancholic desolation",
    },
    # === CHÍ PHÈO ===
    {
        "lineId": "chi-pheo-wake",
        "speakerId": "chi-pheo",
        "category": "monologue",
        "text": "Đầu nhức như búa bổ... Ai đổ máu lên áo ông thế này?!",
        "geminiText": "<sigh> Đầu nhức như búa bổ... <short pause> Ai đổ máu lên áo ông thế này?!",
        "geminiStyle": "groggy, pained, disoriented awakening shifting abruptly into alarmed angry shock",
    },
    {
        "lineId": "chi-pheo-extort",
        "speakerId": "chi-pheo",
        "category": "challenge",
        "pauseAfterMs": 500,
        "text": "Ối làng nước Vũ Đại ôi! Cả cái làng này hùa nhau gài bẫy giết thằng Chí Phèo này rồi!",
        "geminiStyle": "loud, reckless, raspy street-brawl shouting, half-drunk furious defiance",
    },
    {
        "lineId": "chi-pheo-confront",
        "speakerId": "chi-pheo",
        "category": "reaction",
        "text": "Tao muốn làm người lương thiện, nhưng ai cho tao lương thiện?",
        "geminiText": "Tao muốn làm người lương thiện, <short pause> nhưng ai cho tao lương thiện?",
        "geminiStyle": "raw, aching vulnerability beneath a rough hoarse voice, quiet bitter heartbreak and despair",
    },
    # === THỊ NỞ ===
    {
        "lineId": "npc-thi-no-greet",
        "speakerId": "npc-thi-no",
        "category": "greeting",
        "text": "Anh Chí ơi... anh trốn khỏi cái Nhà Ngang đẫm máu ấy được rồi ư?",
        "geminiText": "<gasp> Anh Chí ơi... anh trốn khỏi cái Nhà Ngang đẫm máu ấy được rồi ư?",
        "geminiStyle": "anxious, relieved, caring hushed urgency, heartfelt rustic sincerity",
    },
    {
        "lineId": "npc-thi-no-care",
        "speakerId": "npc-thi-no",
        "category": "reaction",
        "text": "Về Lò Gạch húp bát cháo hành nóng của tôi đi, người tỉnh táo đầm tay ngay!",
        "geminiStyle": "warm, earnest, gently coaxing and caring rustic countryside woman",
    },
    # === CỤ BÁ KIẾN ===
    {
        "lineId": "npc-ba-kien-greet",
        "speakerId": "npc-ba-kien",
        "category": "greeting",
        "text": "Hừ... Thằng Chí Phèo đấy ư? Tao cho mày đúng bảy mươi hai giờ tìm ra kẻ giết con tao và cuốn Sổ Nợ Gốc!",
        "geminiText": "Hừ... <short pause> Thằng Chí Phèo đấy ư? Tao cho mày đúng bảy mươi hai giờ tìm ra kẻ giết con tao và cuốn Sổ Nợ Gốc!",
        "geminiStyle": "cold, commanding, disdainful yet measured aristocratic patriarch delivering a deadly ultimatum",
    },
    {
        "lineId": "npc-ba-kien-warn",
        "speakerId": "npc-ba-kien",
        "category": "warning",
        "text": "Đừng có nhìn láo vào buồng trong! Hết ba ngày thì gông gỗ lim chờ sẵn!",
        "geminiStyle": "sharp, icy warning, restrained predatory anger and authority",
    },
    # === THẦY CÚNG TỰ LÃNG ===
    {
        "lineId": "npc-tu-lang-greet",
        "speakerId": "npc-tu-lang",
        "category": "greeting",
        "text": "Khà khà... Chú Chí đấy à! Không có chén rượu cay thì còn lâu lão mới nhớ ra ai nhắn chú!",
        "geminiText": "<chuckle> Khà khà... Chú Chí đấy à! Không có chén rượu cay thì còn lâu lão mới nhớ ra ai nhắn chú!",
        "geminiStyle": "tipsy, drawling, slyly teasing alcoholic fortune-teller with wheezing amusement",
    },
    {
        "lineId": "npc-tu-lang-confess",
        "speakerId": "npc-tu-lang",
        "category": "reaction",
        "text": "Con lạy anh Chí! Là người đàn bà trùm khăn lụa thơm mùi phấn sáp trong dinh cụ Bá thuê lão!",
        "geminiText": "<gasp> Con lạy anh Chí! Là người đàn bà trùm khăn lụa thơm mùi phấn sáp trong dinh cụ Bá thuê lão!",
        "geminiStyle": "panicked, groveling, fast trembling plea for mercy in sheer terror",
    },
    # === LÃO HẠC ===
    {
        "lineId": "npc-lao-hac-greet",
        "speakerId": "npc-lao-hac",
        "category": "greeting",
        "text": "Anh Chí... người cùng khổ ở cái đất Vũ Đại này hễ sẩy chân là bị đẩy xuống vực ngay.",
        "geminiText": "<sigh> Anh Chí... người cùng khổ ở cái đất Vũ Đại này hễ sẩy chân là bị đẩy xuống vực ngay.",
        "geminiStyle": "weary, sorrowful, compassionate elderly peasant speaking slowly with quiet grief",
    },
    {
        "lineId": "npc-lao-hac-warn",
        "speakerId": "npc-lao-hac",
        "category": "warning",
        "text": "Đàn chó săn vườn cụ Bá thính mũi lắm, phải có nắm cơm nguội ném ra dụ chúng mới êm được.",
        "geminiStyle": "quiet, earnest, careful elderly warning spoken with gentle concern",
    },
    # === ÔNG GIÁO ===
    {
        "lineId": "npc-ong-giao-greet",
        "speakerId": "npc-ong-giao",
        "category": "greeting",
        "text": "Anh Chí, nép vào bóng hiên đi! Vết dao không bắn máu mà môi tím ngắt là chết vì thuốc độc từ nhiều giờ trước.",
        "geminiStyle": "hushed, urgent yet lucid and methodical scholarly explanation in the dark",
    },
    {
        "lineId": "npc-ong-giao-clue",
        "speakerId": "npc-ong-giao",
        "category": "reaction",
        "text": "Hãy ghim đủ đầu mối lên bức tường Lò Gạch, căng dây nối bốn mắt xích sẽ chỉ thẳng mặt hung thủ.",
        "geminiStyle": "calm, clear, steady, encouraging intellectual guidance",
    },
    # === ĐỘI TẢO ===
    {
        "lineId": "npc-doi-tao-greet",
        "speakerId": "npc-doi-tao",
        "category": "greeting",
        "text": "Hừ! Thằng Chí Phèo tưởng tao sợ cái thói chửi đổng của mày chắc? Lý Cường chết ở nhà lão Bá chứ đâu phải đất tao!",
        "geminiStyle": "gruff, irritated, loud defensive bluster with rough village-strongman contempt",
    },
    {
        "lineId": "npc-doi-tao-deny",
        "speakerId": "npc-doi-tao",
        "category": "challenge",
        "text": "Đàn em tao chỉ đứng ngoài tường hóng mua Sổ Nợ Gốc, chưa bước nửa chân vào Nhà Ngang!",
        "geminiStyle": "blunt, combative, lowered growling denial trying to hold his pride",
    },
    # === TRƯƠNG TUẦN (TUẦN ĐINH) ===
    {
        "lineId": "npc-truong-tuan-alert",
        "speakerId": "npc-truong-tuan",
        "category": "alert",
        "text": "Ai lấp ló ngoài bờ rào kia?! Khua mõ lên, thằng Chí Phèo đang trốn quanh đây!",
        "geminiStyle": "loud, urgent, barking alarm shout across a dark village courtyard",
    },
    {
        "lineId": "npc-truong-tuan-pursuit",
        "speakerId": "npc-truong-tuan",
        "category": "pursuit",
        "text": "Đứng lại! Khóa gông gỗ lim nó ngay, đừng để nó chạy thoát!",
        "geminiStyle": "fierce, aggressive, breathless barking pursuit command",
    },
    # === BÀ BA BÁ KIẾN ===
    {
        "lineId": "npc-ba-ba-greet",
        "speakerId": "npc-ba-ba",
        "category": "greeting",
        "text": "Ấy chết... thằng Chí Phèo mất dạy! Ai cho mày bén mảng lại gần buồng khuê Tả Vu của tao?",
        "geminiText": "Ấy chết... <short pause> thằng Chí Phèo mất dạy! Ai cho mày bén mảng lại gần buồng khuê Tả Vu của tao?",
        "geminiStyle": "feigned startled innocence shifting instantly into venomous haughty aristocratic contempt",
    },
    {
        "lineId": "npc-ba-ba-warn",
        "speakerId": "npc-ba-ba",
        "category": "warning",
        "text": "Biến ngay ra khỏi sân trong trước khi tao hô tuần đinh vào quật gậy bây giờ!",
        "geminiStyle": "shrill, icy, razor-sharp commanding threat",
    },
    # === LÃO LÁI ĐÒ ===
    {
        "lineId": "npc-lao-lai-do-greet",
        "speakerId": "npc-lao-lai-do",
        "category": "greeting",
        "text": "Khẽ cái mồm thôi anh Chí! Lính tuần chốt chặt bốn bến đò sông Châu Giang rồi!",
        "geminiStyle": "low, urgent, gruffly cautious riverbank whisper",
    },
    {
        "lineId": "npc-lao-lai-do-warn",
        "speakerId": "npc-lao-lai-do",
        "category": "warning",
        "text": "Ngoài đường gạch còn giả say qua mắt được, chứ chui vào dinh cụ Bá thì không cứu nổi đâu.",
        "geminiStyle": "muted, gravelly, pragmatic warning spoken low in the night",
    },
    # === BÀ HÀNG NƯỚC ===
    {
        "lineId": "npc-ba-hang-nuoc-greet",
        "speakerId": "npc-ba-hang-nuoc",
        "category": "greeting",
        "text": "Ối giời ơi, bác Chí đấy ư?! Cả làng đang khua mõ ầm ĩ bảo bác đâm chết cậu Lý Cường đấy!",
        "geminiText": "<gasp> Ối giời ơi, bác Chí đấy ư?! Cả làng đang khua mõ ầm ĩ bảo bác đâm chết cậu Lý Cường đấy!",
        "geminiStyle": "startled, animated, rapid-fire gossipy market-woman alarm",
    },
    {
        "lineId": "npc-ba-hang-nuoc-gossip",
        "speakerId": "npc-ba-hang-nuoc",
        "category": "reaction",
        "text": "Chiều qua tôi thấy con ở buồng Bà Ba lén ra đầu chợ hỏi tìm lão Tự Lãng với bầu rượu nếp.",
        "geminiStyle": "lowered voice, eager, conspiratorial market gossip leaning in",
    },
    # === BÀ BÁN RONG ===
    {
        "lineId": "npc-ba-ban-rong-greet",
        "speakerId": "npc-ba-ban-rong",
        "category": "greeting",
        "text": "Này anh Chí, mua chén trà nóng hay hỏi chuyện chợ thì khẽ thôi, tuần đinh vừa lượn qua đầu đình!",
        "geminiStyle": "hushed, watchful, kindly hurried market vendor warning",
    },
    {
        "lineId": "npc-ba-ban-rong-warn",
        "speakerId": "npc-ba-ban-rong",
        "category": "warning",
        "text": "Hễ nhặt được tang vật gì nhà cụ Bá thì mang về Lò Gạch cất ngay kẻo bị lục thu!",
        "geminiStyle": "soft, earnest, hurried sympathetic advice spoken low",
    },
    # === ÔNG TỪ ĐÌNH ===
    {
        "lineId": "npc-ong-tu-dinh-greet",
        "speakerId": "npc-ong-tu-dinh",
        "category": "greeting",
        "text": "Nam mô A Di Đà Phật... Ba ngày bảy mươi hai tiếng ngắn chẳng tày gang, chớ để tuần đinh quật gậy.",
        "geminiText": "Nam mô A Di Đà Phật... <short pause> Ba ngày bảy mươi hai tiếng ngắn chẳng tày gang, chớ để tuần đinh quật gậy.",
        "geminiStyle": "solemn, unhurried, serene elderly temple keeper offering grave counsel",
    },
    {
        "lineId": "npc-ong-tu-dinh-clue",
        "speakerId": "npc-ong-tu-dinh",
        "category": "reaction",
        "text": "Canh Một, Canh Hai trời khô ráo, mãi cuối Canh Ba mưa phùn mới đổ. Cứ lấy mốc mưa ấy mà vạch mặt!",
        "geminiStyle": "calm, clear, firm ceremonial authority emphasizing a vital truth",
    },
    # === EXTRA FUNCTIONAL VILLAGE WITNESSES ===
    {
        "lineId": "npc-lang-ky-greet",
        "speakerId": "npc-lang-ky",
        "category": "greeting",
        "text": "Chiều qua cậu Lý Cường chỉ bốc thang lục vị bổ thận lành tính; môi tím ngắt không nôn chắc chắn trúng độc Lá ngón!",
        "geminiStyle": "measured, dry, clinical herbalist precision with hushed caution",
    },
    {
        "lineId": "npc-ong-an-xin-greet",
        "speakerId": "npc-ong-an-xin",
        "category": "greeting",
        "text": "Cậu Chí đi khẽ thôi! Lão Tự Lãng mọi ngày rách mướp mà đêm qua tự dưng xóc leng keng hai đồng hào bạc trắng!",
        "geminiText": "<whisper> Cậu Chí đi khẽ thôi! </whisper> Lão Tự Lãng mọi ngày rách mướp mà đêm qua tự dưng xóc leng keng hai đồng hào bạc trắng!",
        "geminiStyle": "frail, hushed conspiratorial whisper, timid yet slyly eager to share a secret",
    },
    {
        "lineId": "npc-thang-co-greet",
        "speakerId": "npc-thang-co",
        "category": "greeting",
        "text": "Chú Chí ơi! Tối qua cháu nấp bờ tre thấy Nhà Ngang sáng đèn mà đàn chó dữ nằm im re không sủa tiếng nào!",
        "geminiStyle": "hushed, breathless, wide-eyed nervous excitement of a lively village youth telling a big secret",
    },
    # === CUTSCENE: PUBLIC TRIAL OPENING (3 beats — endingScenes.js 'public-trial') ===
    {
        "lineId": "trial-open-0",
        "speakerId": "npc-ba-kien",
        "category": "cutscene",
        "pauseAfterMs": 420,
        "text": "Ai đánh trống giữa đêm thế hả?",
        "geminiStyle": "sharp, annoyed aristocratic authority demanding an answer across a courtyard at night",
    },
    {
        "lineId": "trial-open-1",
        "speakerId": "chi-pheo",
        "category": "cutscene",
        "pauseAfterMs": 420,
        "text": "Tôi, Chí Phèo đây. Xin cụ đọc cho cả làng nghe!",
        "geminiStyle": "firm, fearless, gritty Northern Vietnamese defiance standing his ground in front of the whole village",
    },
    {
        "lineId": "trial-open-2",
        "speakerId": "narrator",
        "category": "cutscene",
        "pauseAfterMs": 600,
        "text": "Tiếng xì xào lắng xuống. Trên bàn là tờ cáo trạng.",
        "geminiText": "Tiếng xì xào lắng xuống. <short pause> Trên bàn là tờ cáo trạng.",
        "geminiStyle": "tense, hushed, ominous literary noir narration before a courtroom confrontation",
    },
    # === CUTSCENE: 7 CINEMATIC ENDINGS (Beat 0 & Beat 1 + E1 rescue Beat 2 — endingScenes.js) ===
    {
        "lineId": "ending-1-keep-0",
        "speakerId": "npc-ba-kien",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Đưa sổ đây. Từ nay mày đứng bên tay phải ông.",
        "geminiText": "Đưa sổ đây. <short pause> Từ nay mày đứng bên tay phải ông.",
        "geminiStyle": "sly, low-voiced predatory patriarch making a seductive corrupt offer",
    },
    {
        "lineId": "ending-1-keep-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Tên người ta kín từng trang. Ông định viết thêm tên tôi vào đâu?",
        "geminiStyle": "bitter, cold, dignified quiet scorn rejecting corruption",
    },
    {
        "lineId": "ending-1-rescue-0",
        "speakerId": "npc-ba-kien",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Cầm lấy. Chuyện đêm nay, để nó chết ở sân này.",
        "geminiText": "Cầm lấy. <short pause> Chuyện đêm nay, để nó chết ở sân này.",
        "geminiStyle": "cold, hushed, calculating bribe delivered with heavy finality",
    },
    {
        "lineId": "ending-1-rescue-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Tôi đã giao sổ để cứu Thị. Còn miệng tôi thì ông không mua được.",
        "geminiStyle": "steady, resolute, quiet unyielding dignity in a weathered hoarse voice",
    },
    {
        "lineId": "ending-1-rescue-2",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 700,
        "text": "Thôi. Tôi về ăn cháo.",
        "geminiText": "<sigh> Thôi. <short pause> Tôi về ăn cháo.",
        "geminiStyle": "soft, weary, deeply peaceful quiet closure walking away free",
    },
    {
        "lineId": "ending-2-thi-0",
        "speakerId": "npc-thi-no",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Họ trả anh bao nhiêu mà anh im từ nãy đến giờ?",
        "geminiStyle": "quiet, hesitant, faintly sad and searching rustic sincerity on a dark riverboat",
    },
    {
        "lineId": "ending-2-thi-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Đủ để mình đi. Đừng hỏi nữa.",
        "geminiText": "Đủ để mình đi. <short pause> Đừng hỏi nữa.",
        "geminiStyle": "low, guarded, tired resolve hiding guilt in the dawn mist",
    },
    {
        "lineId": "ending-2-solo-0",
        "speakerId": "npc-lao-lai-do",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Còn đợi ai nữa không, anh Chí?",
        "geminiStyle": "low, quiet, weathered riverboatman speaking softly over dark water",
    },
    {
        "lineId": "ending-2-solo-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Không. Bạc đủ rồi, chèo đi.",
        "geminiText": "Không. <short pause> Bạc đủ rồi, chèo đi.",
        "geminiStyle": "cold, hollow, detached bitterness staring into the river fog",
    },
    {
        "lineId": "ending-3-0",
        "speakerId": "npc-truong-tuan",
        "category": "ending",
        "pauseAfterMs": 400,
        "text": "Khóa gông! Đừng để nó ngoái lại.",
        "geminiStyle": "harsh, barking, ruthless night-watch captain snapping an order",
    },
    {
        "lineId": "ending-3-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 550,
        "text": "Cho tôi nhìn về cái lò một lần thôi.",
        "geminiStyle": "broken, quiet, aching last plea in a hoarse defeated voice",
    },
    {
        "lineId": "ending-4-0",
        "speakerId": "npc-ba-kien",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Chính thằng Chí đã chỉ đích danh ông. Còn chối gì nữa?",
        "geminiStyle": "cold, triumphant, mocking aristocratic cruelty savoring his trap",
    },
    {
        "lineId": "ending-4-1",
        "speakerId": "npc-doi-tao",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Dấu chân ở ngoài tường. Có dấu nào bước qua cửa không?",
        "geminiStyle": "furious, incredulous, rough loud outrage protesting a frame-up",
    },
    {
        "lineId": "ending-5-teacher-0",
        "speakerId": "npc-lao-hac",
        "category": "ending",
        "pauseAfterMs": 500,
        "text": "Ông giáo đi rồi, ai dạy chữ cho lũ trẻ?",
        "geminiText": "<sigh> Ông giáo đi rồi, <short pause> ai dạy chữ cho lũ trẻ?",
        "geminiStyle": "trembling, heartbroken, frail elderly grief barely holding back tears",
    },
    {
        "lineId": "ending-5-teacher-1",
        "speakerId": "npc-ong-giao",
        "category": "ending",
        "pauseAfterMs": 500,
        "text": "Nhờ lão cất hộ chồng vở. Chiều nay chúng nó còn đến.",
        "geminiStyle": "quiet, dignified heartbreak, calm gentle resignation of an honest scholar",
    },
    {
        "lineId": "ending-5-hac-0",
        "speakerId": "npc-ong-giao",
        "category": "ending",
        "pauseAfterMs": 500,
        "text": "Lão cứ để tôi giữ hộ mảnh vườn.",
        "geminiStyle": "gentle, sorrowful, steady compassionate promise to a dying friend",
    },
    {
        "lineId": "ending-5-hac-1",
        "speakerId": "npc-lao-hac",
        "category": "ending",
        "pauseAfterMs": 550,
        "text": "Nó có về, ông đừng bảo nó người ta bắt tôi vì tội gì.",
        "geminiText": "Nó có về, <short pause> ông đừng bảo nó người ta bắt tôi vì tội gì.",
        "geminiStyle": "choked, trembling, devastated frail elderly plea in bitter shame and sorrow",
    },
    {
        "lineId": "ending-6-0",
        "speakerId": "npc-ba-ba",
        "category": "ending",
        "pauseAfterMs": 420,
        "text": "Một tờ cáo trạng như thế, ai dám tin?",
        "geminiText": "<chuckle> Một tờ cáo trạng như thế, <short pause> ai dám tin?",
        "geminiStyle": "cool, venomous, mocking aristocratic superiority",
    },
    {
        "lineId": "ending-6-chi-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 500,
        "text": "Tôi đã thấy… Chỉ là tôi chưa chứng minh được.",
        "geminiText": "Tôi đã thấy... <short pause> Chỉ là tôi chưa chứng minh được.",
        "geminiStyle": "hollow, bitter, defeated frustration in a low raspy murmur",
    },
    {
        "lineId": "ending-6-patsy-1",
        "speakerId": "npc-tu-lang",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Tôi giấu một chuyện. Tôi có giết người đâu!",
        "geminiText": "<gasp> Tôi giấu một chuyện. Tôi có giết người đâu!",
        "geminiStyle": "frantic, panicked, desperate high-strung protest of a framed scapegoat",
    },
    {
        "lineId": "ending-7-0",
        "speakerId": "npc-lao-lai-do",
        "category": "ending",
        "pauseAfterMs": 450,
        "text": "Qua khúc quanh kia là không thấy làng nữa đâu.",
        "geminiStyle": "quiet, stoic, weathered riverboatman voice drifting in predawn mist",
    },
    {
        "lineId": "ending-7-1",
        "speakerId": "chi-pheo",
        "category": "ending",
        "pauseAfterMs": 500,
        "text": "Lão cứ chèo. Đừng gọi tên tôi.",
        "geminiText": "Lão cứ chèo. <short pause> Đừng gọi tên tôi.",
        "geminiStyle": "haunted, low, hollow weary voice fleeing into the dark",
    },
    # === CUTSCENE: EXTORTION (RẠCH MẶT ĂN VẠ — introCutsceneDirector.js) ===
    {
        "lineId": "extort-tulang-0",
        "speakerId": "chi-pheo",
        "category": "cutscene",
        "pauseAfterMs": 320,
        "text": "Ối làng nước Vũ Đại ôi! Lão Tự Lãng nhận bạc đâm thuê, lừa ông xuống Nhà Ngang uống rượu độc để gài án chém đầu cho ông đây này!",
        "geminiStyle": "loud, reckless, raspy furious street-brawl shouting outside a village shrine",
    },
    {
        "lineId": "extort-tulang-1",
        "speakerId": "chi-pheo",
        "category": "cutscene",
        "pauseAfterMs": 320,
        "text": "Ông nằm chết vạ ngay trước miếu — mày không khai đứa nào thuê thì cả lò nhà mày mọt gông!",
        "geminiStyle": "ferocious, pained, wild defiant growl while slashing his own cheek in fury",
    },
    {
        "lineId": "extort-doitao-0",
        "speakerId": "chi-pheo",
        "category": "cutscene",
        "pauseAfterMs": 320,
        "text": "Ối làng nước ôi! Thằng Đội Tảo cho đàn em rình bờ tường vườn chuối định đổ vấy án giết thằng Lý Cường lên cổ bố mày đây này!",
        "geminiStyle": "loud, brazen, raspy furious street-brawl shouting outside a rival estate gate",
    },
    {
        "lineId": "extort-doitao-1",
        "speakerId": "chi-pheo",
        "category": "cutscene",
        "pauseAfterMs": 320,
        "text": "Hôm nay ông đổ máu nằm vạ ngay giữa cổng nhà mày cho tuần đinh cả tổng kéo tới khám nhà!",
        "geminiStyle": "wild, furious, raspy fearless threat roaring through gritted teeth",
    },
    # === CUTSCENE: CAPTURE & SOFT-FAIL (SA LƯỚI TUẦN ĐINH — introCutsceneDirector.js) ===
    {
        "lineId": "narrator-capture-1",
        "speakerId": "narrator",
        "category": "cutscene",
        "pauseAfterMs": 420,
        "text": "Ánh đèn tre rọi chói lòa — gậy tuần đinh vung xuống quật Chí Phèo ngã sấp xuống nền đất lạnh!",
        "geminiStyle": "urgent, grim, dramatic dark noir narration of a sudden nighttime ambush",
    },
    {
        "lineId": "narrator-capture-2",
        "speakerId": "narrator",
        "category": "cutscene",
        "pauseAfterMs": 600,
        "text": "Quỹ bảy mươi hai giờ đã cạn hoặc nghi ngờ chạm đỉnh! Gông gỗ lim sập khóa chặt ngang cổ — giải thẳng lên phủ đường xử trảm!",
        "geminiStyle": "bleak, chilling, heavy fatalistic literary narration",
    },
    {
        "lineId": "narrator-soft-fail-1",
        "speakerId": "narrator",
        "category": "cutscene",
        "pauseAfterMs": 450,
        "text": "Tuần đinh lục soát tịch thu tang vật trong vạt áo, quẳng xác Chí về Lò Gạch Cũ — mất trắng sáu giờ trong quỹ bảy mươi hai giờ!",
        "geminiStyle": "grim, brisk, tense dark noir narration of a brutal setback",
    },
]


# ---------------------------------------------------------------------------
# Natural Punctuation-Aware Pausing
# ---------------------------------------------------------------------------

_SSML_PUNCT_RE = re.compile(r"(\.\.\.|—|\?!|[.;:,?!])(\s+)")


def format_vbee_ssml(text: str, is_narrator: bool = False) -> str:
    """Insert Vbee SSML <break time="...ms"/> tags at Vietnamese punctuation boundaries."""
    boost = 60 if is_narrator else 0
    pause_map = {
        "...": 440 + boost,
        "—": 360 + boost,
        "?!": 380 + boost,
        ".": 340 + boost,
        "?": 340 + boost,
        "!": 340 + boost,
        ";": 280 + (boost // 2),
        ":": 260 + (boost // 2),
        ",": 180 + (boost // 3),
    }

    def _replace(match: re.Match[str]) -> str:
        punct = match.group(1)
        ms = pause_map.get(punct, 200)
        return f'{punct} <break time="{ms}ms"/> '

    formatted = _SSML_PUNCT_RE.sub(_replace, text.strip())
    return re.sub(r"\s{2,}", " ", formatted).strip()


def format_edge_text(text: str) -> str:
    """Refine plain text punctuation for Edge TTS so phrasing pauses sound natural."""
    cleaned = text.strip()
    cleaned = cleaned.replace("—", ", ")
    # Normalize spaces around ellipsis and punctuation so Edge TTS breathes cleanly
    cleaned = re.sub(r"\.\.\.\s*", "... ", cleaned)
    cleaned = re.sub(r"\s+([,.;:?!])", r"\1", cleaned)
    cleaned = re.sub(r"([,;:])(?=\S)", r"\1 ", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned)
    return cleaned.strip()


# ---------------------------------------------------------------------------
# Pure-Python Exact MP3 Duration Reader (with optional mutagen fast-path)
# ---------------------------------------------------------------------------

_MPEG_SAMPLE_RATES: dict[int, tuple[int, int, int]] = {
    # version_bits: (idx0, idx1, idx2)
    3: (44100, 48000, 32000),  # MPEG 1
    2: (22050, 24000, 16000),  # MPEG 2
    0: (11025, 12000, 8000),   # MPEG 2.5
}

_BITRATES_V1_L1 = (0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448)
_BITRATES_V1_L2 = (0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384)
_BITRATES_V1_L3 = (0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320)
_BITRATES_V2_L1 = (0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256)
_BITRATES_V2_L23 = (0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160)


def _bitrate_kbps(version_bits: int, layer_bits: int, idx: int) -> int:
    if idx <= 0 or idx >= 15:
        return 0
    if version_bits == 3:  # MPEG 1
        if layer_bits == 3:
            return _BITRATES_V1_L1[idx]
        if layer_bits == 2:
            return _BITRATES_V1_L2[idx]
        if layer_bits == 1:
            return _BITRATES_V1_L3[idx]
    else:  # MPEG 2 / 2.5
        if layer_bits == 3:
            return _BITRATES_V2_L1[idx]
        if layer_bits in (1, 2):
            return _BITRATES_V2_L23[idx]
    return 0


def _samples_per_frame(version_bits: int, layer_bits: int) -> int:
    if layer_bits == 3:  # Layer I
        return 384
    if layer_bits == 2:  # Layer II
        return 1152
    # Layer III
    return 1152 if version_bits == 3 else 576


def measure_mp3_duration_sec(path: Path) -> float:
    """Return exact MP3 playback duration in seconds (rounded to 2 decimals)."""
    try:
        from mutagen.mp3 import MP3  # type: ignore[import-not-found]

        audio = MP3(str(path))
        if audio.info and audio.info.length > 0:
            return round(float(audio.info.length), 2)
    except Exception:
        pass

    data = path.read_bytes()
    n = len(data)
    if n < 4:
        raise RuntimeError(f"MP3 file too small to parse duration: {path}")

    pos = 0
    # Skip ID3v2 tag(s) at start of file
    while pos + 10 <= n and data[pos : pos + 3] == b"ID3":
        flags = data[pos + 5]
        size = (
            ((data[pos + 6] & 0x7F) << 21)
            | ((data[pos + 7] & 0x7F) << 14)
            | ((data[pos + 8] & 0x7F) << 7)
            | (data[pos + 9] & 0x7F)
        )
        pos += 10 + size + (10 if (flags & 0x10) else 0)

    # Trim trailing ID3v1 tag if present
    end = n - 128 if n >= 128 and data[n - 128 : n - 125] == b"TAG" else n

    total_sec = 0.0
    frames = 0

    while pos + 4 <= end:
        b0 = data[pos]
        b1 = data[pos + 1]
        if b0 != 0xFF or (b1 & 0xE0) != 0xE0:
            pos += 1
            continue

        version_bits = (b1 >> 3) & 0x03
        layer_bits = (b1 >> 1) & 0x03
        if version_bits == 1 or layer_bits == 0:
            pos += 1
            continue

        b2 = data[pos + 2]
        bitrate_idx = (b2 >> 4) & 0x0F
        sr_idx = (b2 >> 2) & 0x03
        padding = (b2 >> 1) & 0x01

        if sr_idx == 3:
            pos += 1
            continue

        bitrate = _bitrate_kbps(version_bits, layer_bits, bitrate_idx)
        if bitrate == 0:
            pos += 1
            continue

        sample_rate = _MPEG_SAMPLE_RATES[version_bits][sr_idx]
        spf = _samples_per_frame(version_bits, layer_bits)

        if layer_bits == 3:  # Layer I
            frame_len = ((12 * bitrate * 1000) // sample_rate + padding) * 4
        else:
            coeff = 144 if (version_bits == 3 or layer_bits == 2) else 72
            frame_len = (coeff * bitrate * 1000) // sample_rate + padding

        if frame_len < 4 or pos + frame_len > end + 1:
            pos += 1
            continue

        # Skip non-audio Xing/Info header frame if present on frame 0
        is_xing = False
        if frames == 0:
            frame_slice = data[pos : min(end, pos + frame_len)]
            if b"Xing" in frame_slice[:48] or b"Info" in frame_slice[:48]:
                is_xing = True

        if not is_xing:
            total_sec += spf / sample_rate
        frames += 1
        pos += frame_len

    if total_sec <= 0:
        raise RuntimeError(f"Could not decode any valid MPEG audio frames in {path}")
    return round(total_sec, 2)


# ---------------------------------------------------------------------------
# Vbee AI Voice REST Client
# ---------------------------------------------------------------------------

def _http_json(
    url: str,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    payload: dict[str, Any] | None = None,
    timeout: float = 30.0,
) -> dict[str, Any]:
    body = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(url, data=body, headers=headers or {}, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw)


def _download_bytes(url: str, timeout: float = 45.0) -> bytes:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def list_vbee_voices(token: str) -> None:
    """Query Vbee's official voice list endpoint and print Northern Vietnamese voices."""
    params = urllib.parse.urlencode(
        {"language_code": "vi-VN", "voice_ownership": "VBEE", "limit": 100}
    )
    url = f"{VBEE_VOICES_ENDPOINT}?{params}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    }
    data = _http_json(url, method="GET", headers=headers)
    voices = data.get("result", {}).get("voices", [])
    print(f"Found {len(voices)} Vbee vi-VN voices:")
    for v in voices:
        code = str(v.get("code", ""))
        name = str(v.get("name", ""))
        gender = str(v.get("gender", ""))
        if code.startswith("hn_"):
            print(f"  {code:<42} | {gender:<6} | {name}")


def synthesize_vbee_sync(
    ssml_text: str,
    voice_code: str,
    speed_rate: float,
    out_file: Path,
    app_id: str,
    token: str,
    callback_url: str = "",
    poll_timeout_sec: float = 90.0,
) -> None:
    """Call Vbee official REST API (POST /api/v1/tts -> poll GET /api/v1/tts/{id} -> download MP3)."""
    headers = {
        "Authorization": f"Bearer {token}",
        "App-Id": app_id,
        "Content-Type": "application/json",
    }
    payload: dict[str, Any] = {
        "app_id": app_id,
        "response_type": "indirect",
        "input_text": ssml_text,
        "voice_code": voice_code,
        "audio_type": "mp3",
        "bitrate": 128,
        "speed_rate": str(round(speed_rate, 2)),
    }
    if callback_url:
        payload["callback_url"] = callback_url

    resp = _http_json(VBEE_TTS_ENDPOINT, method="POST", headers=headers, payload=payload)
    if resp.get("status") != 1:
        raise RuntimeError(f"Vbee TTS create failed: {resp}")

    result = resp.get("result") or {}
    audio_link = result.get("audio_link")
    request_id = result.get("request_id")

    if not audio_link:
        if not request_id:
            raise RuntimeError(f"Vbee response missing both audio_link and request_id: {resp}")
        deadline = time.monotonic() + poll_timeout_sec
        poll_url = f"{VBEE_TTS_ENDPOINT}/{urllib.parse.quote(str(request_id), safe='')}"
        while time.monotonic() < deadline:
            time.sleep(0.8)
            poll = _http_json(poll_url, method="GET", headers=headers)
            poll_result = poll.get("result") or {}
            status = str(poll_result.get("status", "")).upper()
            if status == "SUCCESS" and poll_result.get("audio_link"):
                audio_link = poll_result["audio_link"]
                break
            if status in ("FAILURE", "FAILED", "ERROR"):
                raise RuntimeError(f"Vbee synthesis failed for {request_id}: {poll}")
        if not audio_link:
            raise RuntimeError(f"Vbee synthesis timed out after {poll_timeout_sec}s for {request_id}")

    audio_bytes = _download_bytes(str(audio_link))
    if not audio_bytes:
        raise RuntimeError(f"Downloaded empty MP3 from Vbee audio_link: {audio_link}")
    out_file.write_bytes(audio_bytes)


# ---------------------------------------------------------------------------
# Gemini 3.8 Flash TTS REST Client (Voice Design + Interactions API)
# ---------------------------------------------------------------------------

def load_gemini_voice_cache() -> dict[str, dict[str, Any]]:
    if not GEMINI_VOICES_CACHE_PATH.is_file():
        return {}
    try:
        data = json.loads(GEMINI_VOICES_CACHE_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def save_gemini_voice_cache(cache: dict[str, dict[str, Any]]) -> None:
    GEMINI_VOICES_CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    GEMINI_VOICES_CACHE_PATH.write_text(
        json.dumps(cache, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def create_gemini_prompted_voice_sync(
    api_key: str,
    model: str,
    prompt: str,
    timeout: float = 45.0,
) -> dict[str, Any]:
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }
    payload = {
        "store": True,
        "voice": {
            "model": model,
            "type": "prompted",
            "prompted": {
                "input": prompt,
            },
        },
    }
    resp = _http_json(
        f"{GEMINI_API_BASE}/voices",
        method="POST",
        headers=headers,
        payload=payload,
        timeout=timeout,
    )
    voice_id = str(resp.get("id") or "").strip()
    if not voice_id:
        raise RuntimeError(f"Gemini Voice Design returned no voice id: {resp}")
    return {
        "voice_id": voice_id,
        "model": model,
        "expire_time": str(resp.get("expire_time") or ""),
        "prompt": prompt,
    }


def _api_key_tag(api_key: str) -> str:
    return hashlib.sha256(api_key.encode("utf-8")).hexdigest()[:10]


def _is_compatible_gemini_voice_model(cached_model: str, target_model: str) -> bool:
    if cached_model == target_model:
        return True
    return cached_model.startswith("gemini-3.8-") and target_model.startswith("gemini-3.8-")


def ensure_gemini_voices(
    speaker_ids: list[str],
    api_key: str,
    model: str,
    recreate: bool = False,
) -> dict[str, str]:
    """Ensure every target speaker has a persistent designed voice_id cached locally for the active API key."""
    cache = load_gemini_voice_cache()
    key_tag = _api_key_tag(api_key)
    resolved: dict[str, str] = {}
    dirty = False

    for idx, speaker_id in enumerate(speaker_ids, start=1):
        cfg = SPEAKER_CONFIGS[speaker_id]
        prompt = str(cfg["gemini_voice_prompt"])
        cached = cache.get(speaker_id)
        cached_tag = str(cached.get("key_tag") or "") if isinstance(cached, dict) else ""
        if (
            not recreate
            and isinstance(cached, dict)
            and cached.get("voice_id")
            and cached_tag == key_tag
            and _is_compatible_gemini_voice_model(str(cached.get("model") or ""), model)
            and cached.get("prompt") == prompt
        ):
            resolved[speaker_id] = str(cached["voice_id"])
            print(f"[VOICE {idx:02d}/{len(speaker_ids):02d}] cached {speaker_id} -> {resolved[speaker_id]}", flush=True)
            continue

        last_err: Exception | None = None
        for attempt in range(1, 9):
            try:
                created = create_gemini_prompted_voice_sync(api_key, model, prompt)
                created["key_tag"] = key_tag
                cache[speaker_id] = created
                resolved[speaker_id] = created["voice_id"]
                dirty = True
                save_gemini_voice_cache(cache)
                print(
                    f"[VOICE {idx:02d}/{len(speaker_ids):02d}] created {speaker_id} -> {resolved[speaker_id]}",
                    flush=True,
                )
                last_err = None
                break
            except urllib.error.HTTPError as err:
                body = err.read().decode("utf-8", errors="replace")[:400]
                last_err = RuntimeError(f"HTTP {err.code}: {body}")
                if err.code == 400 and "Generated voice prompt" not in body:
                    break
                time.sleep(min(25.0, 3.0 * attempt))
            except Exception as err:
                last_err = err
                time.sleep(min(20.0, 2.0 * attempt))
        if last_err is not None:
            raise RuntimeError(f"Failed to create Gemini voice for {speaker_id}: {last_err}") from last_err

    if dirty:
        save_gemini_voice_cache(cache)
    return resolved


def synthesize_gemini_sync(
    text: str,
    style: str,
    voice_id: str,
    model: str,
    api_key: str,
    out_file: Path,
    timeout: float = 60.0,
) -> None:
    """Call Gemini Interactions API (`POST /v1beta/interactions`) and save native MP3 audio."""
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }
    text_block: dict[str, Any] = {
        "type": "text",
        "text": text,
    }
    if style:
        text_block["annotations"] = [
            {
                "type": "speech_metadata",
                "style": style,
            }
        ]
    payload: dict[str, Any] = {
        "model": model,
        "input": [
            {
                "type": "user_input",
                "content": [text_block],
            }
        ],
        "response_format": {
            "type": "audio",
            "mime_type": "audio/mp3",
        },
        "generation_config": {
            "speech_config": [
                {
                    "voice": voice_id,
                }
            ]
        },
    }
    try:
        resp = _http_json(
            f"{GEMINI_API_BASE}/interactions",
            method="POST",
            headers=headers,
            payload=payload,
            timeout=timeout,
        )
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")[:500]
        raise RuntimeError(f"Gemini TTS HTTP {err.code}: {body}") from err

    audio_b64 = ""
    for step in resp.get("steps") or []:
        for item in step.get("content") or []:
            if item.get("type") == "audio" and item.get("data"):
                audio_b64 = str(item["data"])
                break
        if audio_b64:
            break

    if not audio_b64:
        raise RuntimeError(f"Gemini TTS response contained no audio payload: {list(resp.keys())}")

    audio_bytes = base64.b64decode(audio_b64)
    if not audio_bytes:
        raise RuntimeError("Gemini TTS returned empty decoded audio bytes")
    out_file.write_bytes(audio_bytes)


# ---------------------------------------------------------------------------
# Edge TTS Fallback Client
# ---------------------------------------------------------------------------

async def synthesize_edge_async(
    text: str,
    cfg: dict[str, Any],
    out_file: Path,
) -> None:
    try:
        import edge_tts  # type: ignore[import-not-found]
    except ImportError as exc:  # pragma: no cover
        raise RuntimeError(
            "`edge-tts` is not installed. Install it via `pip install --user edge-tts`."
        ) from exc

    communicate = edge_tts.Communicate(
        text=text,
        voice=cfg["voice"],
        rate=cfg["rate"],
        pitch=cfg["pitch"],
        volume=cfg["volume"],
    )
    await communicate.save(str(out_file))


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------

def _write_ordered_manifest(manifest: dict[str, dict[str, Any]]) -> dict[str, dict[str, Any]]:
    ordered_manifest: dict[str, dict[str, Any]] = {}
    for entry in VOICE_LINES:
        lid = str(entry["lineId"])
        if lid in manifest:
            ordered_manifest[lid] = manifest[lid]
    for lid, val in manifest.items():
        if lid not in ordered_manifest:
            ordered_manifest[lid] = val

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(
        json.dumps(ordered_manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return ordered_manifest


async def synthesize_line(
    entry: dict[str, Any],
    semaphore: asyncio.Semaphore,
    index: int,
    total: int,
    provider: str,
    gemini_api_key: str,
    gemini_model: str,
    gemini_voices: dict[str, str],
    vbee_app_id: str,
    vbee_token: str,
    vbee_callback_url: str,
    manifest_store: dict[str, dict[str, Any]] | None = None,
    manifest_lock: asyncio.Lock | None = None,
    resume_gemini: bool = False,
    force: bool = False,
    dry_run: bool = False,
) -> tuple[str, dict[str, Any], int]:
    line_id = str(entry["lineId"])
    speaker_id = str(entry["speakerId"])
    cfg = SPEAKER_CONFIGS[speaker_id]
    pause_after_ms = int(entry.get("pauseAfterMs", cfg["pauseAfterMs"]))
    is_narrator = speaker_id == "narrator"

    out_dir = VOICES_DIR / speaker_id
    out_dir.mkdir(parents=True, exist_ok=True)
    out_file = out_dir / f"{line_id}.mp3"

    if (
        resume_gemini
        and provider == "gemini"
        and manifest_store is not None
        and isinstance(manifest_store.get(line_id), dict)
        and manifest_store[line_id].get("provider") == "gemini"
        and out_file.exists()
        and out_file.stat().st_size > 0
    ):
        existing = dict(manifest_store[line_id])
        size_bytes = out_file.stat().st_size
        existing["durationSec"] = measure_mp3_duration_sec(out_file)
        print(
            f"[{index:02d}/{total:02d}] (gemini-skip) {speaker_id}/{line_id}.mp3 "
            f"({size_bytes / 1024:.1f} KB, {existing['durationSec']:.2f}s, model={existing.get('model','')})",
            flush=True,
        )
        return line_id, existing, size_bytes

    if provider == "gemini":
        voice_used = gemini_voices.get(speaker_id, f"prompted:{speaker_id}")
        synth_text = str(entry.get("geminiText") or entry["text"])
        gemini_style = str(entry.get("geminiStyle") or cfg["gemini_default_style"])
    elif provider == "vbee":
        voice_used = cfg["vbee_voice"]
        synth_text = format_vbee_ssml(entry["text"], is_narrator=is_narrator)
        gemini_style = ""
    else:
        voice_used = cfg["voice"]
        synth_text = format_edge_text(entry["text"])
        gemini_style = ""

    if dry_run:
        style_note = f" style={gemini_style!r}" if gemini_style else ""
        print(
            f"[DRY {index:02d}/{total:02d}] ({provider}) {speaker_id}/{line_id} "
            f"voice={voice_used} pauseAfterMs={pause_after_ms}{style_note}\n"
            f"    {synth_text}",
            flush=True,
        )
        duration_sec = measure_mp3_duration_sec(out_file) if out_file.exists() else 0.0
        size_bytes = out_file.stat().st_size if out_file.exists() else 0
        manifest_entry = {
            "speakerId": speaker_id,
            "category": entry["category"],
            "text": entry["text"],
            "url": f"/audio/voices/{speaker_id}/{line_id}.mp3",
            "tone": cfg["tone"],
            "provider": provider,
            "voice": voice_used,
            "durationSec": duration_sec,
            "pauseAfterMs": pause_after_ms,
        }
        return line_id, manifest_entry, size_bytes

    if force or not out_file.exists() or out_file.stat().st_size == 0:
        async with semaphore:
            last_err: Exception | None = None
            max_attempts = 10 if provider == "gemini" else (5 if provider == "vbee" else 20)
            tmp_file = out_file.with_suffix(".mp3.tmp")
            for attempt in range(1, max_attempts + 1):
                try:
                    tmp_file.unlink(missing_ok=True)
                    if provider == "gemini":
                        await asyncio.to_thread(
                            synthesize_gemini_sync,
                            synth_text,
                            gemini_style,
                            voice_used,
                            gemini_model,
                            gemini_api_key,
                            tmp_file,
                        )
                    elif provider == "vbee":
                        await asyncio.to_thread(
                            synthesize_vbee_sync,
                            synth_text,
                            cfg["vbee_voice"],
                            float(cfg["vbee_speed"]),
                            tmp_file,
                            vbee_app_id,
                            vbee_token,
                            vbee_callback_url,
                        )
                    else:
                        await synthesize_edge_async(synth_text, cfg, tmp_file)

                    if tmp_file.exists() and tmp_file.stat().st_size > 0:
                        tmp_file.replace(out_file)
                        last_err = None
                        break
                except Exception as err:  # pragma: no cover
                    last_err = err
                    tmp_file.unlink(missing_ok=True)
                    err_str = str(err)
                    if "requests per day" in err_str.lower() or "HTTP 400" in err_str:
                        break
                    backoff = min(15.0, (2.0 if provider == "gemini" else 0.75) * attempt)
                    await asyncio.sleep(backoff)
            if last_err is not None:
                raise RuntimeError(f"Failed to synthesize {line_id} via {provider}: {last_err}") from last_err
            if provider in ("edge", "gemini"):
                await asyncio.sleep(0.35 if provider == "gemini" else 0.25)

    size_bytes = out_file.stat().st_size
    if size_bytes <= 0:
        raise RuntimeError(f"Generated audio file is empty: {out_file}")

    duration_sec = measure_mp3_duration_sec(out_file)
    print(
        f"[{index:02d}/{total:02d}] ({provider}) {speaker_id}/{line_id}.mp3 "
        f"({size_bytes / 1024:.1f} KB, {duration_sec:.2f}s, +{pause_after_ms}ms)",
        flush=True,
    )

    manifest_entry: dict[str, Any] = {
        "speakerId": speaker_id,
        "category": entry["category"],
        "text": entry["text"],
        "url": f"/audio/voices/{speaker_id}/{line_id}.mp3",
        "tone": cfg["tone"],
        "provider": provider,
        "voice": voice_used,
        "durationSec": duration_sec,
        "pauseAfterMs": pause_after_ms,
    }
    if provider == "gemini":
        manifest_entry["model"] = gemini_model

    if manifest_store is not None and manifest_lock is not None:
        async with manifest_lock:
            manifest_store[line_id] = manifest_entry
            _write_ordered_manifest(manifest_store)

    return line_id, manifest_entry, size_bytes


async def generate_all(
    provider: str,
    gemini_api_key: str,
    gemini_model: str,
    vbee_app_id: str,
    vbee_token: str,
    vbee_callback_url: str,
    speaker_filter: set[str] | None = None,
    recreate_voices: bool = False,
    resume_gemini: bool = False,
    force: bool = False,
    concurrency: int = 4,
    dry_run: bool = False,
) -> None:
    target_lines = [
        entry for entry in VOICE_LINES
        if not speaker_filter or str(entry["speakerId"]) in speaker_filter
    ]
    if not target_lines:
        raise RuntimeError(f"No voice lines matched speaker filter: {sorted(speaker_filter or [])}")

    existing_manifest: dict[str, dict[str, Any]] = {}
    if MANIFEST_PATH.is_file():
        try:
            loaded = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                existing_manifest = loaded
        except Exception:
            existing_manifest = {}

    gemini_voices: dict[str, str] = {}
    if provider == "gemini":
        pending_lines = [
            e for e in target_lines
            if not (
                resume_gemini
                and isinstance(existing_manifest.get(str(e["lineId"])), dict)
                and existing_manifest[str(e["lineId"])].get("provider") == "gemini"
                and (VOICES_DIR / str(e["speakerId"]) / f"{e['lineId']}.mp3").exists()
            )
        ]
        needed_speakers = list(dict.fromkeys(str(e["speakerId"]) for e in pending_lines))
        if dry_run:
            cache = load_gemini_voice_cache()
            gemini_voices = {
                sid: str(cache.get(sid, {}).get("voice_id") or f"prompted:{sid}")
                for sid in needed_speakers
            }
        elif needed_speakers:
            gemini_voices = await asyncio.to_thread(
                ensure_gemini_voices,
                needed_speakers,
                gemini_api_key,
                gemini_model,
                recreate_voices,
            )

    manifest_store: dict[str, dict[str, Any]] = dict(existing_manifest)
    manifest_lock = asyncio.Lock()

    semaphore = asyncio.Semaphore(concurrency)
    total = len(target_lines)
    tasks = [
        synthesize_line(
            entry,
            semaphore,
            i + 1,
            total,
            provider=provider,
            gemini_api_key=gemini_api_key,
            gemini_model=gemini_model,
            gemini_voices=gemini_voices,
            vbee_app_id=vbee_app_id,
            vbee_token=vbee_token,
            vbee_callback_url=vbee_callback_url,
            manifest_store=None if dry_run else manifest_store,
            manifest_lock=None if dry_run else manifest_lock,
            resume_gemini=resume_gemini,
            force=force,
            dry_run=dry_run,
        )
        for i, entry in enumerate(target_lines)
    ]
    results = await asyncio.gather(*tasks)

    if dry_run:
        print(f"Dry run complete for {len(results)} voice lines (provider={provider}).")
        return

    total_bytes = 0
    total_duration = 0.0
    for line_id, manifest_entry, size_bytes in results:
        manifest_store[line_id] = manifest_entry
        total_bytes += size_bytes
        total_duration += float(manifest_entry["durationSec"])

    ordered_manifest = _write_ordered_manifest(manifest_store)

    print(
        f"Generated {len(results)} Vietnamese voice lines via `{provider}` "
        f"({total_bytes / 1024:.1f} KB generated, {total_duration:.2f}s audio, "
        f"{len(ordered_manifest)} total in manifest) -> {MANIFEST_PATH}"
    )


def resolve_provider(requested: str, gemini_api_key: str, app_id: str, token: str) -> str:
    if requested == "gemini":
        if not gemini_api_key:
            print(
                "ERROR: `--provider gemini` requires GEMINI_API_KEY in environment or `.env`.\n"
                "PowerShell example:\n"
                '  $env:GEMINI_API_KEY = "<your-api-key>"\n'
                "  python Tools/Audio/generate-voices.py --provider gemini --force",
                file=sys.stderr,
            )
            raise SystemExit(2)
        return "gemini"
    if requested == "vbee":
        if not app_id or not token:
            print(
                "ERROR: `--provider vbee` requires VBEE_APP_ID and VBEE_TOKEN environment variables.\n"
                "PowerShell example:\n"
                '  $env:VBEE_APP_ID = "<your-app-id>"; $env:VBEE_TOKEN = "<your-bearer-token>"\n'
                "  python Tools/Audio/generate-voices.py --provider vbee --force",
                file=sys.stderr,
            )
            raise SystemExit(2)
        return "vbee"
    if requested == "edge":
        return "edge"
    # auto
    if gemini_api_key:
        return "gemini"
    return "vbee" if (app_id and token) else "edge"


def main() -> None:
    load_local_dotenv()
    parser = argparse.ArgumentParser(
        description="Generate Vietnamese neural voice lines (Gemini 3.8 Flash TTS / Vbee / Edge TTS) for Làng Vũ Đại 3D."
    )
    parser.add_argument(
        "--provider",
        choices=("auto", "gemini", "vbee", "edge"),
        default="auto",
        help="TTS provider: 'gemini' (Gemini 3.8 Flash TTS), 'vbee', 'edge', or 'auto' (default).",
    )
    parser.add_argument(
        "--gemini-model",
        default=DEFAULT_GEMINI_TTS_MODEL,
        help=f"Gemini TTS model name (default: {DEFAULT_GEMINI_TTS_MODEL}).",
    )
    parser.add_argument(
        "--speakers",
        default="",
        help="Optional comma-separated list of speakerIds to synthesize (e.g. narrator,chi-pheo).",
    )
    parser.add_argument(
        "--recreate-voices",
        action="store_true",
        help="Force recreating Gemini Voice Design IDs even if cached in Tools/Audio/gemini-voices.json.",
    )
    parser.add_argument(
        "--resume-gemini",
        action="store_true",
        help="Skip lines already recorded with provider='gemini' in voice-manifest.json.",
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="Regenerate all MP3 files even if they already exist.",
    )
    parser.add_argument(
        "--concurrency",
        type=int,
        default=2,
        help="Number of concurrent TTS requests (default: 2).",
    )
    parser.add_argument(
        "--list-vbee-voices",
        action="store_true",
        help="Fetch and print Northern Vietnamese voice codes from Vbee API (requires VBEE_TOKEN).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview SSML/text formatting and voice mapping without calling TTS APIs.",
    )
    args = parser.parse_args()

    gemini_api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    vbee_app_id = os.environ.get("VBEE_APP_ID", "").strip()
    vbee_token = os.environ.get("VBEE_TOKEN", "").strip()
    vbee_callback_url = os.environ.get("VBEE_CALLBACK_URL", "").strip()

    if args.list_vbee_voices:
        if not vbee_token:
            print("ERROR: `--list-vbee-voices` requires VBEE_TOKEN in environment.", file=sys.stderr)
            raise SystemExit(2)
        list_vbee_voices(vbee_token)
        return

    speaker_filter: set[str] | None = None
    if args.speakers.strip():
        speaker_filter = {s.strip() for s in args.speakers.split(",") if s.strip()}
        unknown = sorted(s for s in speaker_filter if s not in SPEAKER_CONFIGS)
        if unknown:
            print(f"ERROR: Unknown speakerId(s): {', '.join(unknown)}", file=sys.stderr)
            raise SystemExit(2)

    provider = resolve_provider(args.provider, gemini_api_key, vbee_app_id, vbee_token)
    effective_concurrency = max(1, min(args.concurrency, 3 if provider in ("gemini", "vbee") else args.concurrency))
    asyncio.run(
        generate_all(
            provider=provider,
            gemini_api_key=gemini_api_key,
            gemini_model=args.gemini_model,
            vbee_app_id=vbee_app_id,
            vbee_token=vbee_token,
            vbee_callback_url=vbee_callback_url,
            speaker_filter=speaker_filter,
            recreate_voices=args.recreate_voices,
            resume_gemini=args.resume_gemini,
            force=args.force,
            concurrency=effective_concurrency,
            dry_run=args.dry_run,
        )
    )


if __name__ == "__main__":
    main()
