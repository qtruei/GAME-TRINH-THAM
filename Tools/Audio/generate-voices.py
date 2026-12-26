#!/usr/bin/env python3
"""
Offline Vietnamese Voice Generation Pipeline for Làng Vũ Đại 3D.

Supports two TTS providers:
  1. Vbee AI Voice (`--provider vbee`, official Vietnamese TTS REST API)
     - Reads `VBEE_APP_ID` and `VBEE_TOKEN` from environment variables.
     - Uses authentic Northern Vietnamese (`hn_male_*` / `hn_female_*`) voices.
     - Injects natural SSML `<break time="...ms"/>` pauses at Vietnamese punctuation.
  2. Microsoft Edge Neural TTS (`--provider edge`, free fallback)
     - Uses `vi-VN-NamMinhNeural` / `vi-VN-HoaiMyNeural` with subtle human prosody
       (pitch within ±6Hz, rate within -14%..+8%) to avoid robotic/stretched artifacts.

Computes exact MP3 duration (`durationSec`) and records `pauseAfterMs` for every
voice line in `wwwroot/data/voice-manifest.json` so cutscenes and dialogues stay
synchronized with voice audio.

Usage:
    python Tools/Audio/generate-voices.py                  # auto (vbee if env set, else edge)
    python Tools/Audio/generate-voices.py --provider vbee --force
    python Tools/Audio/generate-voices.py --provider edge --force
    python Tools/Audio/generate-voices.py --list-vbee-voices
"""

from __future__ import annotations

import argparse
import asyncio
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

VBEE_TTS_ENDPOINT = "https://vbee.vn/api/v1/tts"
VBEE_VOICES_ENDPOINT = "https://vbee.vn/api/public/v1/voices"


# Distinct Vietnamese voice profiles for all 17 speakers:
# - Vbee Northern Vietnamese (`hn_male_*` / `hn_female_*`) voice code + natural speed_rate
# - Edge TTS subtle human prosody (pitch within ±6Hz, rate within -14%..+8%)
# - Natural trailing pause (`pauseAfterMs`) for cutscene & dialogue synchronization
SPEAKER_CONFIGS: dict[str, dict[str, Any]] = {
    "narrator": {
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
    },
    {
        "lineId": "narrator-intro-2",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 650,
        "text": "Hắn bước về làng với cái đầu trọc lốc, mặt chằng chịt sẹo và mối hận ngùn ngụt nhắm thẳng vào nhà Bá Kiến.",
    },
    {
        "lineId": "narrator-intro-3",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 700,
        "text": "Giữa đêm mưa lạnh chốn hương thôn mục nát, thứ duy nhất hắn còn lại là hơi men rẻ tiền và lời chửi thề trước cổng nhà họ Bá.",
    },
    {
        "lineId": "narrator-intro-4",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 700,
        "text": "Tự Lãng bảo cậu Cường có thưởng. Chí đến Nhà Ngang. Trên phản đã có một chén rượu. Sao rượu hôm nay đắng thế?",
    },
    {
        "lineId": "narrator-intro-5",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 700,
        "text": "Nền gạch lạnh ngắt. Có tiếng lá chuối sột soạt. Chí cố mở mắt mà không sao nhấc nổi đầu.",
    },
    {
        "lineId": "narrator-intro-6",
        "speakerId": "narrator",
        "category": "intro",
        "pauseAfterMs": 800,
        "text": "Chí tỉnh dậy bên xác Lý Cường. Tiếng cụ Bá ngoài hiên vọng vào: Ba ngày. Tìm ra hung thủ, hay để tao giải lên phủ?",
    },
    # === NARRATOR: 7 ENDINGS (synced with endingScenes.js & endingDirector.js) ===
    {
        "lineId": "narrator-ending-1",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Gió trở chiều giữa sân dinh họ Bá. Tàn giấy cuốn sổ nợ bay ngược về phía cụ Bá Kiến.",
    },
    {
        "lineId": "narrator-ending-2",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Rạng đông trên sông Châu Giang. Dưới lớp vải điều, những đồng bạc chạm nhau theo nhịp sóng.",
    },
    {
        "lineId": "narrator-ending-3",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Gông gỗ lim khóa chặt ngang cổ trên đường lên phủ. Sau lũy tre, ngọn đèn của Thị Nở vẫn chưa tắt.",
    },
    {
        "lineId": "narrator-ending-4",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Cụ Bá đóng triện đỏ lên bản án Đội Tảo. Sau bức mành tả vu, Bà Ba khẽ thở phào.",
    },
    {
        "lineId": "narrator-ending-5",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Bát cơm nguội dần nơi xóm nghèo. Ngoài ngõ, tiếng mõ tuần đinh mỗi lúc một gần.",
    },
    {
        "lineId": "narrator-ending-6",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Mọi con mắt sân đình dồn về phía kẻ thế mạng. Bà Ba lặng lẽ lùi vào bóng tối.",
    },
    {
        "lineId": "narrator-ending-7",
        "speakerId": "narrator",
        "category": "ending",
        "pauseAfterMs": 750,
        "text": "Tiếng mõ đã tắt từ lâu bên bờ sông. Chí Phèo vẫn nghe tiếng người gọi mình là kẻ giết người.",
    },
    # === CHÍ PHÈO ===
    {
        "lineId": "chi-pheo-wake",
        "speakerId": "chi-pheo",
        "category": "monologue",
        "text": "Đầu nhức như búa bổ... Ai đổ máu lên áo ông thế này?!",
    },
    {
        "lineId": "chi-pheo-extort",
        "speakerId": "chi-pheo",
        "category": "challenge",
        "pauseAfterMs": 500,
        "text": "Ối làng nước Vũ Đại ôi! Cả cái làng này hùa nhau gài bẫy giết thằng Chí Phèo này rồi!",
    },
    {
        "lineId": "chi-pheo-confront",
        "speakerId": "chi-pheo",
        "category": "reaction",
        "text": "Tao muốn làm người lương thiện, nhưng ai cho tao lương thiện?",
    },
    # === THỊ NỞ ===
    {
        "lineId": "npc-thi-no-greet",
        "speakerId": "npc-thi-no",
        "category": "greeting",
        "text": "Anh Chí ơi... anh trốn khỏi cái Nhà Ngang đẫm máu ấy được rồi ư?",
    },
    {
        "lineId": "npc-thi-no-care",
        "speakerId": "npc-thi-no",
        "category": "reaction",
        "text": "Về Lò Gạch húp bát cháo hành nóng của tôi đi, người tỉnh táo đầm tay ngay!",
    },
    # === CỤ BÁ KIẾN ===
    {
        "lineId": "npc-ba-kien-greet",
        "speakerId": "npc-ba-kien",
        "category": "greeting",
        "text": "Hừ... Thằng Chí Phèo đấy ư? Tao cho mày đúng bảy mươi hai giờ tìm ra kẻ giết con tao và cuốn Sổ Nợ Gốc!",
    },
    {
        "lineId": "npc-ba-kien-warn",
        "speakerId": "npc-ba-kien",
        "category": "warning",
        "text": "Đừng có nhìn láo vào buồng trong! Hết ba ngày thì gông gỗ lim chờ sẵn!",
    },
    # === THẦY CÚNG TỰ LÃNG ===
    {
        "lineId": "npc-tu-lang-greet",
        "speakerId": "npc-tu-lang",
        "category": "greeting",
        "text": "Khà khà... Chú Chí đấy à! Không có chén rượu cay thì còn lâu lão mới nhớ ra ai nhắn chú!",
    },
    {
        "lineId": "npc-tu-lang-confess",
        "speakerId": "npc-tu-lang",
        "category": "reaction",
        "text": "Con lạy anh Chí! Là người đàn bà trùm khăn lụa thơm mùi phấn sáp trong dinh cụ Bá thuê lão!",
    },
    # === LÃO HẠC ===
    {
        "lineId": "npc-lao-hac-greet",
        "speakerId": "npc-lao-hac",
        "category": "greeting",
        "text": "Anh Chí... người cùng khổ ở cái đất Vũ Đại này hễ sẩy chân là bị đẩy xuống vực ngay.",
    },
    {
        "lineId": "npc-lao-hac-warn",
        "speakerId": "npc-lao-hac",
        "category": "warning",
        "text": "Đàn chó săn vườn cụ Bá thính mũi lắm, phải có nắm cơm nguội ném ra dụ chúng mới êm được.",
    },
    # === ÔNG GIÁO ===
    {
        "lineId": "npc-ong-giao-greet",
        "speakerId": "npc-ong-giao",
        "category": "greeting",
        "text": "Anh Chí, nép vào bóng hiên đi! Vết dao không bắn máu mà môi tím ngắt là chết vì thuốc độc từ nhiều giờ trước.",
    },
    {
        "lineId": "npc-ong-giao-clue",
        "speakerId": "npc-ong-giao",
        "category": "reaction",
        "text": "Hãy ghim đủ đầu mối lên bức tường Lò Gạch, căng dây nối bốn mắt xích sẽ chỉ thẳng mặt hung thủ.",
    },
    # === ĐỘI TẢO ===
    {
        "lineId": "npc-doi-tao-greet",
        "speakerId": "npc-doi-tao",
        "category": "greeting",
        "text": "Hừ! Thằng Chí Phèo tưởng tao sợ cái thói chửi đổng của mày chắc? Lý Cường chết ở nhà lão Bá chứ đâu phải đất tao!",
    },
    {
        "lineId": "npc-doi-tao-deny",
        "speakerId": "npc-doi-tao",
        "category": "challenge",
        "text": "Đàn em tao chỉ đứng ngoài tường hóng mua Sổ Nợ Gốc, chưa bước nửa chân vào Nhà Ngang!",
    },
    # === TRƯƠNG TUẦN (TUẦN ĐINH) ===
    {
        "lineId": "npc-truong-tuan-alert",
        "speakerId": "npc-truong-tuan",
        "category": "alert",
        "text": "Ai lấp ló ngoài bờ rào kia?! Khua mõ lên, thằng Chí Phèo đang trốn quanh đây!",
    },
    {
        "lineId": "npc-truong-tuan-pursuit",
        "speakerId": "npc-truong-tuan",
        "category": "pursuit",
        "text": "Đứng lại! Khóa gông gỗ lim nó ngay, đừng để nó chạy thoát!",
    },
    # === BÀ BA BÁ KIẾN ===
    {
        "lineId": "npc-ba-ba-greet",
        "speakerId": "npc-ba-ba",
        "category": "greeting",
        "text": "Ấy chết... thằng Chí Phèo mất dạy! Ai cho mày bén mảng lại gần buồng khuê Tả Vu của tao?",
    },
    {
        "lineId": "npc-ba-ba-warn",
        "speakerId": "npc-ba-ba",
        "category": "warning",
        "text": "Biến ngay ra khỏi sân trong trước khi tao hô tuần đinh vào quật gậy bây giờ!",
    },
    # === LÃO LÁI ĐÒ ===
    {
        "lineId": "npc-lao-lai-do-greet",
        "speakerId": "npc-lao-lai-do",
        "category": "greeting",
        "text": "Khẽ cái mồm thôi anh Chí! Lính tuần chốt chặt bốn bến đò sông Châu Giang rồi!",
    },
    {
        "lineId": "npc-lao-lai-do-warn",
        "speakerId": "npc-lao-lai-do",
        "category": "warning",
        "text": "Ngoài đường gạch còn giả say qua mắt được, chứ chui vào dinh cụ Bá thì không cứu nổi đâu.",
    },
    # === BÀ HÀNG NƯỚC ===
    {
        "lineId": "npc-ba-hang-nuoc-greet",
        "speakerId": "npc-ba-hang-nuoc",
        "category": "greeting",
        "text": "Ối giời ơi, bác Chí đấy ư?! Cả làng đang khua mõ ầm ĩ bảo bác đâm chết cậu Lý Cường đấy!",
    },
    {
        "lineId": "npc-ba-hang-nuoc-gossip",
        "speakerId": "npc-ba-hang-nuoc",
        "category": "reaction",
        "text": "Chiều qua tôi thấy con ở buồng Bà Ba lén ra đầu chợ hỏi tìm lão Tự Lãng với bầu rượu nếp.",
    },
    # === BÀ BÁN RONG ===
    {
        "lineId": "npc-ba-ban-rong-greet",
        "speakerId": "npc-ba-ban-rong",
        "category": "greeting",
        "text": "Này anh Chí, mua chén trà nóng hay hỏi chuyện chợ thì khẽ thôi, tuần đinh vừa lượn qua đầu đình!",
    },
    {
        "lineId": "npc-ba-ban-rong-warn",
        "speakerId": "npc-ba-ban-rong",
        "category": "warning",
        "text": "Hễ nhặt được tang vật gì nhà cụ Bá thì mang về Lò Gạch cất ngay kẻo bị lục thu!",
    },
    # === ÔNG TỪ ĐÌNH ===
    {
        "lineId": "npc-ong-tu-dinh-greet",
        "speakerId": "npc-ong-tu-dinh",
        "category": "greeting",
        "text": "Nam mô A Di Đà Phật... Ba ngày bảy mươi hai tiếng ngắn chẳng tày gang, chớ để tuần đinh quật gậy.",
    },
    {
        "lineId": "npc-ong-tu-dinh-clue",
        "speakerId": "npc-ong-tu-dinh",
        "category": "reaction",
        "text": "Canh Một, Canh Hai trời khô ráo, mãi cuối Canh Ba mưa phùn mới đổ. Cứ lấy mốc mưa ấy mà vạch mặt!",
    },
    # === EXTRA FUNCTIONAL VILLAGE WITNESSES ===
    {
        "lineId": "npc-lang-ky-greet",
        "speakerId": "npc-lang-ky",
        "category": "greeting",
        "text": "Chiều qua cậu Lý Cường chỉ bốc thang lục vị bổ thận lành tính; môi tím ngắt không nôn chắc chắn trúng độc Lá ngón!",
    },
    {
        "lineId": "npc-ong-an-xin-greet",
        "speakerId": "npc-ong-an-xin",
        "category": "greeting",
        "text": "Cậu Chí đi khẽ thôi! Lão Tự Lãng mọi ngày rách mướp mà đêm qua tự dưng xóc leng keng hai đồng hào bạc trắng!",
    },
    {
        "lineId": "npc-thang-co-greet",
        "speakerId": "npc-thang-co",
        "category": "greeting",
        "text": "Chú Chí ơi! Tối qua cháu nấp bờ tre thấy Nhà Ngang sáng đèn mà đàn chó dữ nằm im re không sủa tiếng nào!",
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

async def synthesize_line(
    entry: dict[str, Any],
    semaphore: asyncio.Semaphore,
    index: int,
    total: int,
    provider: str,
    vbee_app_id: str,
    vbee_token: str,
    vbee_callback_url: str,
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

    voice_used = cfg["vbee_voice"] if provider == "vbee" else cfg["voice"]
    synth_text = (
        format_vbee_ssml(entry["text"], is_narrator=is_narrator)
        if provider == "vbee"
        else format_edge_text(entry["text"])
    )

    if dry_run:
        print(
            f"[DRY {index:02d}/{total:02d}] ({provider}) {speaker_id}/{line_id} "
            f"voice={voice_used} pauseAfterMs={pause_after_ms}\n"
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
            max_attempts = 5 if provider == "vbee" else 20
            tmp_file = out_file.with_suffix(".mp3.tmp")
            for attempt in range(1, max_attempts + 1):
                try:
                    tmp_file.unlink(missing_ok=True)
                    if provider == "vbee":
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
                    await asyncio.sleep(min(6.0, 0.75 * attempt))
            if last_err is not None:
                raise RuntimeError(f"Failed to synthesize {line_id} via {provider}: {last_err}") from last_err
            if provider == "edge":
                await asyncio.sleep(0.25)

    size_bytes = out_file.stat().st_size
    if size_bytes <= 0:
        raise RuntimeError(f"Generated audio file is empty: {out_file}")

    duration_sec = measure_mp3_duration_sec(out_file)
    print(
        f"[{index:02d}/{total:02d}] ({provider}) {speaker_id}/{line_id}.mp3 "
        f"({size_bytes / 1024:.1f} KB, {duration_sec:.2f}s, +{pause_after_ms}ms)",
        flush=True,
    )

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


async def generate_all(
    provider: str,
    vbee_app_id: str,
    vbee_token: str,
    vbee_callback_url: str,
    force: bool = False,
    concurrency: int = 4,
    dry_run: bool = False,
) -> None:
    semaphore = asyncio.Semaphore(concurrency)
    total = len(VOICE_LINES)
    tasks = [
        synthesize_line(
            entry,
            semaphore,
            i + 1,
            total,
            provider=provider,
            vbee_app_id=vbee_app_id,
            vbee_token=vbee_token,
            vbee_callback_url=vbee_callback_url,
            force=force,
            dry_run=dry_run,
        )
        for i, entry in enumerate(VOICE_LINES)
    ]
    results = await asyncio.gather(*tasks)

    if dry_run:
        print(f"Dry run complete for {len(results)} voice lines (provider={provider}).")
        return

    manifest: dict[str, dict[str, Any]] = {}
    total_bytes = 0
    total_duration = 0.0
    for line_id, manifest_entry, size_bytes in results:
        manifest[line_id] = manifest_entry
        total_bytes += size_bytes
        total_duration += float(manifest_entry["durationSec"])

    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    MANIFEST_PATH.write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(
        f"Generated {len(manifest)} Vietnamese voice lines via `{provider}` "
        f"({total_bytes / 1024:.1f} KB total, {total_duration:.2f}s audio) -> {MANIFEST_PATH}"
    )


def resolve_provider(requested: str, app_id: str, token: str) -> str:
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
    return "vbee" if (app_id and token) else "edge"


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Generate Vietnamese neural voice lines (Vbee AI Voice / Edge TTS) for Làng Vũ Đại 3D."
    )
    parser.add_argument(
        "--provider",
        choices=("auto", "vbee", "edge"),
        default="auto",
        help="TTS provider: 'vbee' (requires VBEE_APP_ID & VBEE_TOKEN), 'edge' (free fallback), or 'auto' (default).",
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

    vbee_app_id = os.environ.get("VBEE_APP_ID", "").strip()
    vbee_token = os.environ.get("VBEE_TOKEN", "").strip()
    vbee_callback_url = os.environ.get("VBEE_CALLBACK_URL", "").strip()

    if args.list_vbee_voices:
        if not vbee_token:
            print("ERROR: `--list-vbee-voices` requires VBEE_TOKEN in environment.", file=sys.stderr)
            raise SystemExit(2)
        list_vbee_voices(vbee_token)
        return

    provider = resolve_provider(args.provider, vbee_app_id, vbee_token)
    effective_concurrency = max(1, min(args.concurrency, 3 if provider == "vbee" else args.concurrency))
    asyncio.run(
        generate_all(
            provider=provider,
            vbee_app_id=vbee_app_id,
            vbee_token=vbee_token,
            vbee_callback_url=vbee_callback_url,
            force=args.force,
            concurrency=effective_concurrency,
            dry_run=args.dry_run,
        )
    )


if __name__ == "__main__":
    main()
