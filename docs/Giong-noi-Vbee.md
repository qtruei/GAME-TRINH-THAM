# Hướng dẫn Giọng nói tiếng Việt (Vbee AI Voice & Edge TTS)

Pipeline sinh giọng nói cho **Làng Vũ Đại 3D** (`Tools/Audio/generate-voices.py`) hỗ trợ:
- **Vbee AI Voice (`--provider vbee`)**: API chính thức `https://vbee.vn/api/v1/tts` với giọng miền Bắc (`hn_male_*` / `hn_female_*`) và thẻ SSML `<break time="...ms"/>` tự động ngắt nghỉ theo dấu câu (`...`, `—`, `.`, `,`, `;`, `:`, `?`, `!`).
- **Edge Neural TTS (`--provider edge`)**: chế độ dự phòng miễn phí (tự động dùng khi chưa đặt biến môi trường Vbee), đã tinh chỉnh prosody mượt hơn (`pitch` trong `±6Hz`, `rate` trong `-14%..+8%`) để giảm cảm giác giọng AI cứng.

Mỗi lần chạy, script tự động đo thời lượng thực tế (`durationSec`) của từng file `.mp3` và ghi kèm nhịp nghỉ sau câu (`pauseAfterMs`) vào `wwwroot/data/voice-manifest.json` để cutscene mở đầu, 7 đoạn kết và thoại NPC đồng bộ chính xác theo giọng đọc.

---

## Chuyển toàn bộ 43 file sang giọng Vbee trong 2 lệnh

Lấy `App-Id` và `Access Token` (Bearer JWT) trong trang quản trị Vbee AIVoice Studio, sau đó chạy trong **PowerShell** tại thư mục gốc dự án:

```powershell
$env:VBEE_APP_ID = "<YOUR_VBEE_APP_ID>"; $env:VBEE_TOKEN = "<YOUR_VBEE_BEARER_TOKEN>"
python Tools/Audio/generate-voices.py --provider vbee --force
```

> **Mẹo kiểm tra danh sách mã giọng khả dụng trên tài khoản Vbee của bạn:**
> ```powershell
> python Tools/Audio/generate-voices.py --list-vbee-voices
> ```
> Nếu gói cước của bạn yêu cầu `callback_url`, đặt thêm `$env:VBEE_CALLBACK_URL = "https://..."` trước khi chạy.

---

## Bảng ánh xạ 17 nhân vật sang giọng Vbee miền Bắc

| `speakerId` | Nhân vật | Mã giọng Vbee (`voice_code`) | Giọng đọc | `speed_rate` | `pauseAfterMs` |
|---|---|---|---|---:|---:|
| `narrator` | Người dẫn chuyện | `hn_male_phuthang_news_48k-fhg` | Phú Thăng (Nam trầm) | `0.92` | `650`–`800` |
| `chi-pheo` | Chí Phèo | `hn_male_manhdung_news_48k-fhg` | Mạnh Dũng (Nam gai góc) | `1.04` | `420`–`500` |
| `npc-thi-no` | Thị Nở | `hn_female_ngochuyen_full_48k-fhg` | Ngọc Huyền (Nữ ấm áp) | `0.94` | `450` |
| `npc-ba-kien` | Cụ Bá Kiến | `hn_male_phuthang_news_48k-fhg` | Phú Thăng (Nam uy quyền) | `0.88` | `500` |
| `npc-tu-lang` | Thầy cúng Tự Lãng | `hn_male_thanhlong_talk_48k-fhg` | Thanh Long (Nam lém lỉnh) | `1.06` | `380` |
| `npc-lao-hac` | Lão Hạc | `hn_male_xuankien_vdts_48k-fhg` | Xuân Kiên (Nam chậm buồn) | `0.86` | `500` |
| `npc-ong-giao` | Ông Giáo | `hn_male_minhquan_news_48k-fhg` | Minh Quân (Nam nho nhã) | `0.95` | `460` |
| `npc-doi-tao` | Đội Tảo | `hn_male_manhdung_news_48k-fhg` | Mạnh Dũng (Nam gằn giọng) | `1.06` | `400` |
| `npc-truong-tuan` | Trương Tuần | `hn_male_thanhlong_talk_48k-fhg` | Thanh Long (Nam sắc gắt) | `1.08` | `360` |
| `npc-ba-ba` | Bà Ba Bá Kiến | `hn_female_maiphuong_vdts_48k-fhg` | Mai Phương (Nữ sắc sảo) | `1.02` | `420` |
| `npc-lao-lai-do` | Lão Lái Đò | `hn_male_xuankien_vdts_48k-fhg` | Xuân Kiên (Nam trầm thấp) | `0.90` | `450` |
| `npc-ba-hang-nuoc` | Bà Hàng Nước | `hn_female_huonggiang_news_48k-fhg` | Hương Giang (Nữ liến thoắng) | `1.08` | `360` |
| `npc-ba-ban-rong` | Bà Bán Rong | `hn_female_thuylinh_full_48k-fhg` | Thùy Linh (Nữ nhỏ nhẹ) | `1.02` | `400` |
| `npc-ong-tu-dinh` | Ông Từ Đình | `hn_male_phuthang_news_48k-fhg` | Phú Thăng (Nam trang nghiêm) | `0.86` | `500` |
| `npc-lang-ky` | Lang Ký | `hn_male_minhquan_news_48k-fhg` | Minh Quân (Nam từ tốn) | `0.96` | `440` |
| `npc-ong-an-xin` | Ông Ăn Xin | `hn_male_xuankien_vdts_48k-fhg` | Xuân Kiên (Nam thì thào) | `0.88` | `450` |
| `npc-thang-co` | Thằng Cò | `hn_female_thuylinh_full_48k-fhg` | Thùy Linh (Trong trẻo) | `1.08` | `360` |

---

## Cấu trúc `wwwroot/data/voice-manifest.json`

Mỗi mục trong manifest có đầy đủ trường đồng bộ thời gian:

```json
"narrator-intro-1": {
  "speakerId": "narrator",
  "category": "intro",
  "text": "Bảy năm lao tù không giết nổi Chí Phèo, nhưng đã bào mòn sạch sẽ gã canh điền hiền lành năm xưa.",
  "url": "/audio/voices/narrator/narrator-intro-1.mp3",
  "tone": "cold-noir-narrator",
  "provider": "edge",
  "voice": "vi-VN-NamMinhNeural",
  "durationSec": 6.74,
  "pauseAfterMs": 650
}
```
