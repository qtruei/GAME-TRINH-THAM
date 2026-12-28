# Hiệu ứng chuyển động và cửa gỗ

Tệp `wwwroot/audio/foley/village-v1.mp3` dùng các đoạn thu từ Freesound. Trang từng mẫu ghi [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Các đoạn được cắt từ bản nghe thử HQ, chuyển mono 32 kHz, chỉnh mức, làm mềm đầu và cuối, thay đổi tốc độ một số tiếng cửa rồi ghép thành một MP3 80 kb/s.

| Đoạn trong game | Bản thu | Khoảng cắt từ bản gốc (giây) |
|---|---|---|
| Cỏ | [OwlStorm · Grassy Footstep 1](https://freesound.org/people/OwlStorm/sounds/151230/) | 0–0.51 |
| Bùn | [Breviceps · Walking through Mud](https://freesound.org/people/Breviceps/sounds/508179/) | 0.44–1.16, 1.76–2.55 |
| Lội nước | [ryansitz · Wading in Shallow Water](https://freesound.org/people/ryansitz/sounds/342932/) | 0.18–1.15, 1.21–2.19 |
| Quạt nước | [EpicWizard · Water Paddle 001](https://freesound.org/people/EpicWizard/sounds/316576/), [019](https://freesound.org/people/EpicWizard/sounds/316585/) | 0–1.30, 0–1.66 |
| Nước bắn | [Bia12 · wet footsteps](https://freesound.org/people/Bia12/sounds/583756/) | 2.31–3.33 |
| Bản lề | [ValentinPetiteau · Squeaky interior wooden door](https://freesound.org/people/ValentinPetiteau/sounds/557198/) | 4.45–5.35, 22.49–23.37 |
| Then cửa | [FenrirFangs · door bolt 6](https://freesound.org/people/FenrirFangs/sounds/213995/), [5](https://freesound.org/people/FenrirFangs/sounds/213996/) | 0–0.65, 0–0.72 |
| Nước bắn nhẹ | [EpicWizard · Water Paddle Impact 001](https://freesound.org/people/EpicWizard/sounds/316572/) | 0–0.63 |

Mốc phát trong tệp ghép nằm ở `clips` trong `wwwroot/js/audio/villageAudio.js`. Khi đổi độ dài đoạn, cập nhật các mốc và tên phiên bản tệp. Không thay đổi bán kính tiếng động của AI.
