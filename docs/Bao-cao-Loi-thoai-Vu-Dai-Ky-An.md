# Báo cáo Tổng hợp Toàn bộ Lời thoại — Vũ Đại Kỳ Án: Đêm Canh Tư (1941)

> Tài liệu trích xuất **nguyên văn 100%** toàn bộ lời dẫn chuyện (Narrator) và lời thoại nhân vật (Chí Phèo & các NPC) từ toàn bộ mã nguồn dự án (bản lồng tiếng, cắt cảnh mở đầu/ăn vạ/sa lưới, thoại điều tra bản đồ, lời khai ngắn & phản ứng tang vật, 4 hiệp đối chất sân dinh, phản bác cáo trạng, 7 kết cục điện ảnh & văn học Nam Cao, sự kiện phân nhánh và thoại thì thầm động).

## Tổng quan & Thống kê Nguồn Dữ liệu

| Hạng mục | Số lượng | Nguồn trích xuất |
|---|---:|---|
| Tổng số câu đã có file lồng tiếng (`.mp3`) | **43 câu** (13 Dẫn chuyện · 3 Chí Phèo · 27 NPC) | `wwwroot/data/voice-manifest.json` |
| Hồ sơ giọng nói nhân vật (`VOICE_PROFILES`) | **17 hồ sơ** | `wwwroot/js/audio/voiceProfiles.js` |
| Cắt cảnh mở đầu / ăn vạ / sa lưới | **4 kịch bản** (18 phân đoạn phụ đề) | `wwwroot/js/gameplay/introCutsceneDirector.js` |
| Nhân chứng có lời khai ngắn & phản ứng tang vật | **15 nhân vật** + **10 phản ứng** | `wwwroot/js/gameplay/discovery.js` |
| Nhân vật có thoại bản đồ (Manifest & 3D NPC) | **13 NPC Manifest** · **13 NPC 3D** | `wwwroot/data/village-manifest.json`, `wwwroot/js/world/systems/npcCharacterSystem.js` |
| Nghi phạm (khai dối / thú nhận / phản pháo) | **9 nghi phạm** | `wwwroot/js/gameplay/mysteryDeductionSystem.js` |
| Phiên Đối Chất Sân Dinh Bá Kiến | **4 hiệp** + **8 phản bác chứng cứ giả** | `wwwroot/js/gameplay/mysteryDeductionSystem.js` |
| Kết cục điện ảnh 3D & Kết cục văn học | **7 kết cục** (11 biến thể thoại cảnh phim) | `wwwroot/js/gameplay/endingScenes.js`, `wwwroot/js/gameplay/mysteryDeductionSystem.js` |

---

## Mục lục

1. [Phần I — Lời Người Dẫn Chuyện (Narrator)](#phần-i--lời-người-dẫn-chuyện-narrator)
2. [Phần II — Lời thoại Nhân vật chính: Chí Phèo](#phần-ii--lời-thoại-nhân-vật-chính-chí-phèo)
3. [Phần III — Lời thoại Toàn bộ Nhân vật NPC](#phần-iii--lời-thoại-toàn-bộ-nhân-vật-npc)
4. [Phần IV — Kịch bản 4 Hiệp Đối Chất Sân Dinh Cơ Bá Kiến & Phản bác](#phần-iv--kịch-bản-4-hiệp-đối-chất-sân-dinh-cơ-bá-kiến--phản-bác)
5. [Phần V — Sự kiện Phân nhánh, Phản hồi Hệ thống & Lời Thì thầm Chung](#phần-v--sự-kiện-phân-nhánh-phản-hồi-hệ-thống--lời-thì-thầm-chung)

---

## Phần I — Lời Người Dẫn Chuyện (Narrator)

- **Hồ sơ giọng đọc:** Người Dẫn Chuyện — *Dẫn truyện & kết cục Vũ Đại Kỳ Án*
- **Sắc thái:** Nam trung trầm, khàn, chậm rãi, lạnh lẽo, âm sắc kể chuyện đêm kinh dị (`vi-VN-NamMinhNeural`)

### 1.1. Lời dẫn chuyện đã thu âm lồng tiếng (`voice-manifest.json`)

| STT | Mã thoại | Phân loại | Thời lượng | Nội dung nguyên văn |
|---:|---|---|---:|---|
| 1 | `narrator-intro-1` | intro | 6.74s | Bảy năm lao tù không giết nổi Chí Phèo, nhưng đã bào mòn sạch sẽ gã canh điền hiền lành năm xưa. |
| 2 | `narrator-intro-2` | intro | 6.89s | Hắn bước về làng với cái đầu trọc lốc, mặt chằng chịt sẹo và mối hận ngùn ngụt nhắm thẳng vào nhà Bá Kiến. |
| 3 | `narrator-intro-3` | intro | 8.28s | Giữa đêm mưa lạnh chốn hương thôn mục nát, thứ duy nhất hắn còn lại là hơi men rẻ tiền và lời chửi thề trước cổng nhà họ Bá. |
| 4 | `narrator-intro-4` | intro | 10.85s | Tự Lãng bảo cậu Cường có thưởng. Chí đến Nhà Ngang. Trên phản đã có một chén rượu. Sao rượu hôm nay đắng thế? |
| 5 | `narrator-intro-5` | intro | 8.69s | Nền gạch lạnh ngắt. Có tiếng lá chuối sột soạt. Chí cố mở mắt mà không sao nhấc nổi đầu. |
| 6 | `narrator-intro-6` | intro | 10.78s | Chí tỉnh dậy bên xác Lý Cường. Tiếng cụ Bá ngoài hiên vọng vào: Ba ngày. Tìm ra hung thủ, hay để tao giải lên phủ? |
| 7 | `narrator-ending-1` | ending | 7.46s | Gió trở chiều giữa sân dinh họ Bá. Tàn giấy cuốn sổ nợ bay ngược về phía cụ Bá Kiến. |
| 8 | `narrator-ending-2` | ending | 7.3s | Rạng đông trên sông Châu Giang. Dưới lớp vải điều, những đồng bạc chạm nhau theo nhịp sóng. |
| 9 | `narrator-ending-3` | ending | 8.38s | Gông gỗ lim khóa chặt ngang cổ trên đường lên phủ. Sau lũy tre, ngọn đèn của Thị Nở vẫn chưa tắt. |
| 10 | `narrator-ending-4` | ending | 7.66s | Cụ Bá đóng triện đỏ lên bản án Đội Tảo. Sau bức mành tả vu, Bà Ba khẽ thở phào. |
| 11 | `narrator-ending-5` | ending | 7.01s | Bát cơm nguội dần nơi xóm nghèo. Ngoài ngõ, tiếng mõ tuần đinh mỗi lúc một gần. |
| 12 | `narrator-ending-6` | ending | 7.06s | Mọi con mắt sân đình dồn về phía kẻ thế mạng. Bà Ba lặng lẽ lùi vào bóng tối. |
| 13 | `narrator-ending-7` | ending | 7.39s | Tiếng mõ đã tắt từ lâu bên bờ sông. Chí Phèo vẫn nghe tiếng người gọi mình là kẻ giết người. |

### 1.2. Phụ đề Cắt cảnh Mở đầu — Đêm Canh Tư 1941 (`introCutsceneDirector.js`)

| Phân đoạn | Thời gian | Địa điểm / Bối cảnh | Nhãn cảnh | Lời dẫn chuyện nguyên văn |
|---:|---|---|---|---|
| 1 | 0.35s – 4.95s | CỔNG LÀNG VŨ ĐẠI · ĐÊM MƯA PHÙN THÁNG MƯỜI | BẢY NĂM TÙ ĐÀY TRỞ VỀ | Bảy năm lao tù không giết nổi Chí Phèo, nhưng đã bào mòn sạch sẽ gã canh điền hiền lành năm xưa. |
| 2 | 5.15s – 9.45s | ĐƯỜNG GẠCH ĐẦU LÀNG · CANH BA | KẺ KHÔNG NHÀ, KHÔNG ĐẤT | Hắn bước về làng với cái đầu trọc lốc, mặt chằng chịt sẹo và mối hận ngùn ngụt nhắm thẳng vào nhà Bá Kiến — kẻ đã đẩy hắn vào chốn ngục tù. |
| 3 | 9.85s – 16.55s | CỔNG TAM QUAN DINH CƠ BÁ KIẾN | HƯƠNG THÔN MỤC NÁT | Giữa đêm mưa lạnh chốn hương thôn mục nát, thứ duy nhất hắn còn lại là hơi men rẻ tiền và lời chửi thề rạch mặt ăn vạ trước cổng nhà họ Bá. |
| 4 | 17.05s – 23.55s | LỐI MÒN VƯỜN CHUỐI · NHÀ NGANG BÁ KIẾN | LỜI NHẮN MA & CHÉN RƯỢU ĐỘC | Tự Lãng bảo cậu Cường có thưởng. Chí đến Nhà Ngang. Trên phản đã có một chén rượu. Sao rượu hôm nay đắng thế? |
| 5 | 23.95s – 29.15s | NỀN GẠCH NHÀ NGANG · GIỮA CANH TƯ | HIỆN TRƯỜNG GIẢ TRONG BÓNG TỐI | Nền gạch lạnh ngắt. Có tiếng lá chuối sột soạt. Chí cố mở mắt mà không sao nhấc nổi đầu. |
| 6 | 29.45s – 32.05s | NHÀ NGANG CUỐI VƯỜN CHUỐI · GIỜ 0 / 72 GIỜ | CANH TƯ · TIẾNG MÕ PHÁT HIỆN ÁN MẠNG | Chí tỉnh dậy bên xác Lý Cường. Tiếng cụ Bá ngoài hiên. “Ba ngày. Mày tìm ra đứa giết con tao và cuốn sổ, hay để tao giải lên phủ?” |

### 1.3. Phụ đề Cắt cảnh Sa Lưới Tuần Đinh & Trừ 6 Giờ (`introCutsceneDirector.js`)

**A. Sa lưới Tuần Đinh — Áp giải Phủ Đường (`CAPTURE_SUBTITLE_CUE_LIST`):**

1. **[0.12s – 2.12s · SA LƯỚI TUẦN ĐINH]** Ánh đèn tre rọi chói lòa — gậy tuần đinh vung xuống quật Chí Phèo ngã sấp xuống nền đất lạnh!
2. **[2.28s – 5.78s · GÔNG LIM KHÓA CỔ · HẾT ĐƯỜNG SỐNG]** Quỹ 72 giờ đã cạn hoặc nghi ngờ chạm đỉnh! Gông gỗ lim sập khóa chặt ngang cổ — giải thẳng lên phủ đường xử trảm!

**B. Sa lưới Tuần Đinh — Trừ 6 Giờ Sinh Tồn (`SOFT_FAIL_SUBTITLE_CUE_LIST`):**

1. **[0.08s – 2.55s · VỤT GẬY TRE · TỊCH THU TANG VẬT CHƯA GHIM]** Tuần đinh lục soát tịch thu tang vật trong vạt áo, quẳng xác Chí về Lò Gạch Cũ — Mất trắng 6 Giờ trong quỹ 72 Giờ!

### 1.4. Lời dẫn cảnh (câu chốt) trong 7 Kết cục điện ảnh 3D (`endingScenes.js`)

1. **ending-1-true (Đốt sổ nợ máu — Giữ Sổ Nợ Gốc)** — *(Sân dinh họ Bá)*
   - **[Sân dinh]:** Gió trở chiều. Tàn giấy bay ngược về phía cụ Bá.
2. **ending-1-true (Biến thể: Đã giao Sổ Nợ để cứu Thị Nở)** — *(Sân dinh họ Bá)*
   - **[Chí Phèo]:** Thôi. Tôi về ăn cháo.
3. **ending-2-secret (Đi cùng Thị Nở)** — *(Châu Giang · Rạng đông)*
   - **[Châu Giang]:** Dưới lớp vải điều, những đồng bạc chạm nhau theo nhịp sóng.
4. **ending-2-secret (Biến thể: Chí đi một mình cùng Lão Lái Đò)** — *(Châu Giang · Rạng đông)*
   - **[Châu Giang]:** Dưới lớp vải điều, những đồng bạc chạm nhau theo nhịp sóng.
5. **ending-3-bad (Oan hồn Lò Gạch)** — *(Đường lên phủ)*
   - **[Cuối đường làng]:** Sau lũy tre, ngọn đèn của Thị vẫn chưa tắt.
6. **ending-4-muon-dao (Cáo già mượn dao — Đổ tội Đội Tảo)** — *(Tả vu · Dinh Bá Kiến)*
   - **[Tả vu]:** Cụ Bá đóng triện. Sau bức mành, Bà Ba khẽ thở ra.
7. **ending-5-xom-ngheo (Nước mắt xóm nghèo — Đổ tội Ông Giáo)** — *(Xóm nghèo · Trước giờ chợ)*
   - **[Xóm nghèo]:** Bát cơm nguội dần. Ngoài ngõ, tiếng mõ mỗi lúc một gần.
8. **ending-5-xom-ngheo (Nước mắt xóm nghèo — Đổ tội Lão Hạc)** — *(Xóm nghèo · Trước giờ chợ)*
   - **[Xóm nghèo]:** Bát cơm nguội dần. Ngoài ngõ, tiếng mõ mỗi lúc một gần.
9. **ending-6-the-mang (Con tốt thế mạng — Buộc tội sai nhân vật khác)** — *(Sân đình · Sau lời buộc tội)*
   - **[Sân đình]:** Mọi con mắt dồn về phía người bị gọi tên. Bà Ba lùi vào bóng tối.
10. **ending-6-the-mang (Con tốt thế mạng — Cáo trạng Bà Ba có lỗ hổng, Chí tự mang họa)** — *(Sân đình · Sau lời buộc tội)*
   - **[Sân đình]:** Mọi con mắt dồn về phía người bị gọi tên. Bà Ba lùi vào bóng tối.
11. **ending-7-escape (Kẻ trốn chạy — Bến Châu Giang)** — *(Bến Châu Giang · Canh năm)*
   - **[Bờ bên kia]:** Tiếng mõ tắt từ lâu. Chí vẫn nghe tiếng người gọi mình là kẻ giết người.

### 1.5. Toàn văn Dẫn chuyện 7 Kết cục Văn học Nam Cao (`MYSTERY_ENDINGS` & biến thể)

#### Kết Thúc Chuẩn — Tiếng Hỏi Lương Thiện Giữa Đêm Sương Vũ Đại — Đập Tan Án Oan & Khước Từ Chiếc Vòng Kim Cô Mới Của Họ Bá
- **Bối cảnh:** CHÂN TRUYỀN NAM CAO · DINH CƠ BÁ KIẾN & LÒ GẠCH CŨ 1941
- **Phụ đề:** 4/4 Mắt xích tường gạch hoàn tất • Bà Ba sụp đổ giữa sân dinh • Chí Phèo ném trả Cuốn Sổ Nợ Máu, giữ lấy phần người bên Thị Nở
- **Câu trích dẫn:** *"Tao muốn làm người lương thiện! Không ai cho tao lương thiện bằng thứ sổ nợ hút máu dân nghèo của nhà ông đâu Bá Kiến ạ!"*
- **Nội dung dẫn truyện:**
  - Dưới ánh đuốc chập chờn trước sân gạch Dinh Cơ Bá Kiến, Bà Ba đổ gục xuống bậc thềm đá xanh khi tà áo lụa Hà Đông màu hoa hiên rách gấu, đôi guốc kẹt lá chuối mục và bức thư tống tình của Lý Cường phơi bày toàn bộ bi kịch thối nát sau bức tường cao đại gia tộc.
  - Cụ Bá Kiến rúng động đến tận xương tủy trước một Chí Phèo đầm tay, sắc bén chưa từng thấy. Sợ tai tiếng giết con loang ra quan huyện làm sụp đổ cơ nghiệp bốn đời, lão cáo già run rẩy hạ giọng hứa xóa sạch án vạ, ban cho năm mẫu ruộng bãi bồi và mời Chí làm tay chân thân tín thay Lý Cường thu nợ cả làng Vũ Đại.
  - Chí Phèo nhìn chằm chằm vào Cuốn Sổ Nợ Gốc bìa sơn đen trên tay, rồi bất ngờ xé toạc xấp văn tự ném tung vào chậu lửa giữa sân dinh! Không thèm ngoái lại nhìn gương mặt chết lặng của Cụ Tiên chỉ, Chí lặng lẽ bước qua Cổng Tam Quan trở về vòm Lò Gạch Cũ — nơi hương cháo hành ấm nóng của Thị Nở đang bốc khói đợi hắn trước ánh bình minh xám bạc đầu tiên của một kiếp người tự do.
- **Lời kết (Epilogue):** Bạn đã hoàn thành Kết Thúc Chuẩn đậm chất văn học hiện thực Nam Cao: phá giải trọn vẹn 4 Mắt xích trên Bức Tường Gạch Lò Gạch trong vòng 72 giờ và giữ trọn nhân tính của Chí Phèo.

#### Kết Thúc Ẩn — Kẻ Nắm Cổ Họng Đại Địa Chủ Họ Bá — Dùng Cuốn Sổ Nợ Gốc Tống Tiền Ngược Bá Kiến, Đưa Thị Nở Cao Chạy Xa Bay
- **Bối cảnh:** GIAO KÈO BÓNG TỐI · HŨ GẠO SỔ NỢ GỐC & BẾN ĐÒ SƯƠNG MÙ 1941
- **Phụ đề:** Nắm giữ Cuốn Sổ Nợ Gốc giấu dưới hũ gạo buồng Bà Ba • Đổi sự im lặng lấy túi bạc trắng lớn mở đường rời bỏ vĩnh viễn Vũ Đại
- **Câu trích dẫn:** *"Cái làng Vũ Đại này không dung tao làm người hiền, thì đêm nay cuốn sổ đen của nhà ông phải mở đường máu cho tao với con Nở đi xứ khác!"*
- **Nội dung dẫn truyện:**
  - Khi Bà Ba quỳ sụp dưới hiên Tả Vu và Cụ Bá Kiến tái xám mặt trước nguy cơ cả gia tộc họ Bá tan nát vì vụ án loạn luân độc sát con trưởng, Chí Phèo không hề ném Cuốn Sổ Nợ Gốc vào lửa mà lạnh lùng vỗ nhẹ bìa sổ sơn đen vào ngực áo.
  - Một cuộc mặc cả ngầm tàn nhẫn khép lại ngay trước tiếng trống thu không Canh Năm: để bịt kín miệng thế gian và chôn vùi vụ bê bối dưới danh nghĩa "Cậu Lý Cường cảm hàn đột tử", Cụ Bá Kiến buộc phải cắn răng dốc két trao cho Chí Phèo túi bạc trắng hai trăm đồng Đông Dương cùng tờ giấy thông hành đóng triện Tiên chỉ.
  - Khi sương mù còn phủ trắng mặt sông Châu Giang, chiếc đò tam bản lặng lẽ rẽ đám bèo tây rời bến. Chí Phèo ngồi ở mũi thuyền nhìn bóng Cây Đa và tháp Lò Gạch Cũ nhỏ dần sau màn sương, bên cạnh là Thị Nở ôm chặt tay nải — hai kẻ khốn cùng nhất làng Vũ Đại vĩnh viễn biến mất khỏi mảnh đất từng vắt kiệt máu và nước mắt của họ.
- **Lời kết (Epilogue):** Bạn đã mở khóa Kết Thúc Ẩn "Liên Minh Bóng Tối": thu giữ thành công Cuốn Sổ Nợ Gốc dưới hũ gạo buồng Bà Ba và dùng chính thủ đoạn của hào lý để giải thoát Chí Phèo & Thị Nở.

#### Kết Thúc Xấu — Bảy Mươi Hai Giờ Cạn Kiệt & Án Chém Phủ Lý — Hết Hạn 72 Giờ Giao Ước — Tiếng Gông Lim Khép Lại Kiếp Người
- **Bối cảnh:** BI KỊCH THẤT BẠI · GÔNG GỖ LIM KHÓA CỔ GIỮA SƯƠNG ĐÊM 1941
- **Phụ đề:** Quỹ thời gian 72 giờ cạn sạch, Độ Nghi Ngờ chạm đỉnh 100%, hoặc cáo buộc gãy vụn trước lưỡi thép của Cụ Bá Kiến
- **Câu trích dẫn:** *"Hết ba ngày đêm rồi Chí Phèo ơi... Mày không lôi được hung thủ thật ra ánh sáng, thì cái đầu trọc của mày phải đền mạng cho con trai ông!"*
- **Nội dung dẫn truyện:**
  - Thời hạn bảy mươi hai giờ mong manh đã khép lại trong tiếng trống ngũ liên dồn dập và ánh đuốc tuần đinh vây kín bốn ngả đường gạch. Không đủ bằng chứng ghim chặt bốn mắt xích trên bức tường Lò Gạch Cũ, mọi lời phân trần của một gã từng đi tù bảy năm đều bị Cụ Bá Kiến và Trương Tuần bẻ quặt thành lời thú tội cuồng sát.
  - Hai thanh gông gỗ lim lạnh buốt sập khóa chặt quanh cổ Chí Phèo, chốt sắt đóng đanh vang chát chúa giữa sân gạch ướt sương. Lính lệ trên huyện về áp giải hắn đi qua dãy Phố Chợ trong tiếng xì xầm ghẻ lạnh của những kẻ hôm qua còn run sợ trước tiếng chửi của hắn.
  - Trong lòng Lò Gạch Cũ bỏ hoang cuối bãi sông, nồi cháo hành Thị Nở nấu để phần đã nguội lạnh từ bao giờ, còn những mảnh giấy ký họa than củi dang dở trên vách gạch đỏ dần bị gió lùa cuốn rơi xuống đống tro tàn.
- **Lời kết (Epilogue):** Gợi ý Sinh Tồn: Hãy luôn mang tang vật trộm được về ghim lên Tường Lò Gạch Cũ để không bị tịch thu khi bị bắt, dùng Cơm nguội [R] dụ chó dữ, giữ Độ Tỉnh Táo ở Vùng Vàng (26–65) khi soi vi mô & nối dây, và mở khóa đủ 4/4 Mắt xích trước khi đối chất Cụ Bá!

#### Kết Cục Án Oan — Sập Bẫy Dấu Giày Ngoài Tường Vườn Chuối — Đổ Tội Nhầm Cho Đội Tảo — Bá Kiến Mượn Tay Trừ Khử Cả Hai, Bà Ba Bình Yên Vô Sự!
- **Bối cảnh:** BI KỊCH MƯỢN DAO GIẾT NGƯỜI · SÂN GẠCH DINH CƠ BÁ KIẾN 1941
- **Phụ đề:** Bỏ qua chi tiết đàn chó săn không sủa & đế giày khô từ Canh Một • Biến mình thành quân cờ thí mạng cho lão Tiên chỉ cáo già
- **Câu trích dẫn:** *“Khá lắm Chí Phèo ạ! Mày đã chỉ mặt thằng Đội Tảo trước cả hội đồng kỳ mục, thì ông mượn luôn lời thú của mày cùm đầu phe nó lại — rồi tiễn mày lên phủ đền mạng cho trọn đôi đường!”*
- **Nội dung dẫn truyện:**
  - Khi Chí Phèo lớn tiếng chỉ mặt Đội Tảo dựa trên vệt dấu giày ngoài bờ cỏ ướt mưa Canh Ba, đôi mắt già nua của Cụ Bá Kiến chợt lóe lên tia sáng độc địa. Dù thừa hiểu người ngoài không thể bước qua đàn chó dữ mà không có một tiếng sủa, lão cáo già lập tức vỗ bàn hùa theo lời cáo buộc ấy để vu cho Đội Tảo tội chủ mưu thuê Chí Phèo giết con trai lão!
  - Chỉ trong một canh giờ trước lúc trời sáng, lính tuần và tay chân họ Bá ập sang Xóm Bắc trói gô Đội Tảo giải đi trong tiếng kêu oan dậy đất, dẹp phăng cái gai đối lập suốt mười năm của nhà họ Bá. Ngay sau đó, Trương Tuần trở mặt quật gậy khóa chiếc gông gỗ lim nặng trịch vào cổ "hung thủ trực tiếp cầm dao" Chí Phèo để bịt sạch đầu mối.
  - Phía sau bức rèm thưa hiên Tả Vu, Bà Ba khẽ mỉm cười phe phẩy chiếc quạt lụa, lặng lẽ đốt nốt mảnh vải rách gấu áo màu hoa hiên trên ngọn đèn dầu — trở thành kẻ duy nhất nắm trọn gia sản họ Bá sau cái đêm mưa đẫm máu.
- **Lời kết (Epilogue):** Phân tích Lỗ Hổng Suy Luận: Dấu chân người Đội Tảo chỉ dừng ở BÊN NGOÀI tường rào lúc mưa cuối Canh Ba, trong khi Lý Cường đế giày khô đã chết từ Canh Một và đàn chó dữ trong dinh không hề sủa! Hãy dùng [Đàn chó không sủa] & [Sợi chỉ tơ hoa hiên] để truy vào nội viện.

#### Kết Cục Án Oan — Đẩy Người Lương Thiện Cuối Cùng Vào Chỗ Chết — Buộc Tội Oan Người Cùng Khổ — Lão Hạc & Ông Giáo Chết Lặng Dưới Ánh Đuốc Họ Bá
- **Bối cảnh:** BI KỊCH ĐÁY XÃ HỘI NAM CAO · XÓM NGHÈO & LÒ GẠCH CŨ 1941
- **Phụ đề:** Nhầm lẫn gói bả chó thạch tín / sách dược Hán Nôm với thang thuốc độc Lá ngón • Tự tay dập tắt đốm sáng lương thiện cuối cùng của Vũ Đại
- **Câu trích dẫn:** *“Anh Chí ơi... đến cả anh cũng nghĩ lão già này đành tâm giết người ư? Cậu Vàng ơi, ông cháu mình hết đường sống thật rồi!”*
- **Nội dung dẫn truyện:**
  - Giữa vòng vây gậy gộc rực lửa đuốc của đám tuần đinh sân nhà Bá Kiến, lời buộc tội vội vã của Chí Phèo giáng xuống như sét đánh ngang tai những con người nghèo khổ từng thương xót hắn nhất. Thầy Lang Ký và Cụ Bá Kiến chỉ mất vài câu bẻ gãy hoàn toàn bản cáo trạng non nớt: bả chó thạch tín gây nôn thốc máu đen chứ không êm ru như Lá ngón, và đàn chó săn đã sủa đuổi người lạ ngay từ cổng sau.
  - Chứng cứ vỡ vụn, Chí Phèo bị quật ngã khóa chặt vào gông gỗ lim giải thẳng lên huyện đường. Đau đớn hơn cả nhát gậy trên lưng là ánh mắt rưng rưng tuyệt vọng của Lão Hạc và tiếng thở dài bất lực của Ông Giáo đứng chết trân ngoài cổng Tam Quan, kèm tiếng Cậu Vàng sủa gào thảm thiết vọng lại từ cuối xóm.
  - Kẻ thủ ác thật sự mặc áo lụa hoa hiên trong buồng khuê Tả Vu ung dung thoát tội, để lại cả xóm nghèo chìm sâu vào bóng đêm nghi kỵ và oan nghiệt không lối thoát.
- **Lời kết (Epilogue):** Phân tích Lỗ Hổng Suy Luận: Hãy mang [M3] Sắc mặt tử thi hoặc [M7] Đàn chó Bá Kiến bấm nút [📜 Rút Tang Vật Bóc Mẽ] khi nói chuyện với Lão Hạc và Ông Giáo để giải oan cho họ và nhận lời khai quý giá chỉ về bếp sau Dinh Bá Kiến!

#### Kết Cục Án Oan — Bắt Nhầm Con Rối, Bỏ Sót Kẻ Giật Dây Trong Nội Viện — Bản Cáo Trạng Đầy Kẽ Hở Bị Bá Kiến Đập Tan — Hung Thủ Áo Lụa Thoát Tội Hoàn Toàn!
- **Bối cảnh:** BI KỊCH SUY LUẬN LỆCH · GÔNG GỖ LIM KHÓA CỔ TRƯỚC THỀM ĐÁ 1941
- **Phụ đề:** Kết tội nhầm mắt xích bên ngoài hoặc điền sai hung khí / thời điểm tử vong • Gông gỗ lim khép chặt số phận Chí Phèo
- **Câu trích dẫn:** *“Mày vác những sợi dây đay chắp vá đầy mâu thuẫn này ra sân nhà ông để vu càn cho thiên hạ đấy phỏng?! Trương Tuần, đóng đanh chốt gông giải nó đi!”*
- **Nội dung dẫn truyện:**
  - Ngay khi Chí Phèo dõng dạc xướng tên kẻ tình nghi theo bản cáo trạng chắp vá bằng dây đay xám, Cụ Bá Kiến đã lạnh lùng chỉ thẳng ra mâu thuẫn chí tử giữa lời buộc tội ấy với thời điểm cơn mưa phùn Canh Ba, vết hoen tử thi đóng cứng từ Canh Một và sự im lặng tuyệt đối của đàn chó dữ trong khuôn viên dinh cơ.
  - Người bị chỉ mặt oan ức gào khóc nức nở trước hội đồng kỳ mục, còn mọi uy tín đối chất của Chí Phèo sụp đổ chỉ trong chớp mắt. Không còn đường lùi, đám tuần đinh đồng loạt ập vào quật ngã Chí xuống nền gạch ướt, khóa sập chiếc gông gỗ lim lạnh ngắt ngang cổ hắn.
  - Trên bậc thềm Tả Vu khuất bóng đèn lồng, tà áo lụa màu đỏ cam hoa hiên khẽ xoay người khép chặt cánh cửa gỗ lim, chôn vùi vĩnh viễn bí mật về chén thuốc độc Lá ngón đêm Canh Một.
- **Lời kết (Epilogue):** Gợi ý Phá Án Chuẩn: Chú ý những Mắt xích đang buộc bằng Dây Đay Xám (giả thuyết còn kẽ hở) trên Tường Lò Gạch — hãy thay bằng các vật chứng pháp y khớp chặt thành Dây Gai Đỏ và kiểm tra kỹ cả 4 ô trong Bản Cáo Trạng trước khi ra sân đối chất!

#### Kết cục 7 · Kẻ trốn chạy — Kẻ trốn chạy
- **Bối cảnh:** BẾN SÔNG CHÂU GIANG · TRƯỚC BÌNH MINH
- **Phụ đề:** Chí thoát khỏi làng, án mạng vẫn chưa có lời giải.
- **Câu trích dẫn:** *Đò sang bờ rồi. Còn cái tiếng giết người, biết bao giờ mới rũ được?*
- **Nội dung dẫn truyện:**
  - Lão lái đò chống sào. Chí nép dưới mui, nhìn ánh đèn trên bến lùi xa. Lần đầu sau bao đêm hắn được thở mà không phải nghe ngóng tiếng mõ.
  - Trưa hôm ấy, Bá Kiến cho người đi khắp làng rao rằng kẻ giết Lý Cường đã trốn. Từ đó, chẳng ai còn dám hỏi về đêm canh tư.

#### Các đoạn dẫn chuyện biến thể theo lựa chọn trong game (`mysteryDeductionSystem.js`)
- **Kết cục 1 (Biến thể đã giao Sổ Nợ cứu Thị Nở):**
  - *Câu trích dẫn:* “Ông giữ lấy bạc đi. Tôi về ăn cháo.”
  - Áo lụa rách và những dòng Chí ghi trên tường đã đủ khiến Bà Ba cúi đầu. Bá Kiến kéo Chí ra một bên, đặt lên tay hắn một túi bạc để đổi lấy sự im lặng.
  - Chí đặt túi bạc xuống thềm. Cuốn sổ hắn đã giao để cứu Thị, giờ hắn cũng chẳng cần bạc của ai. Bên lò gạch, Thị đang quạt cho bếp đỏ lại.
- **Kết cục 2 (Biến thể Chí một mình xuống đò không có Thị Nở):**
  - *Câu trích dẫn:* “Bạc đủ rồi. Chèo đi.”
  - Bá Kiến trả đủ bạc để Chí im tiếng. Chí xuống bến với cuốn sổ trong tay. Thị không đến.
  - Hắn từng sợ những dòng tên trong sổ. Đêm nay hắn bắt đầu tính xem còn có thể đòi ai.
- **Kết cục 3 (Biến thể Nghi ngờ 100% / Bị bắt):**
  - Lời đồn lan khắp làng. Tuần đinh khép vòng vây trước khi Chí kịp tự minh oan.
- **Kết cục 3 (Biến thể Thua đối chất giữa sân đình):**
  - Giữa sân đình, lời phản bác của Chí không còn thuyết phục được ai. Bá Kiến hất hàm ra lệnh đóng gông.
- **Kết cục 3 (Biến thể Đối chất sớm khi chưa đủ 4 mắt xích):**
  - Chí Phèo mới nối được `<số>/4` Mắt xích trên Tường Lò Gạch đã nóng vội xông vào sân Dinh Cơ Bá Kiến đối chất! Chuỗi chứng cứ còn khuyết hổng lập tức bị cái lưỡi cáo già của Cụ Tiên chỉ và gậy tre Trương Tuần bẻ gãy không thương tiếc.
- **Kết cục 7 (Biến thể bỏ trốn khi vẫn giữ Cuốn Sổ Nợ Gốc trong vạt áo):**
  - Trong vạt áo hắn, cuốn sổ vẫn còn nguyên. Hắn đã đem theo chứng cứ duy nhất có thể buộc Bá Kiến mở miệng.

---

## Phần II — Lời thoại Nhân vật chính: Chí Phèo

- **Hồ sơ giọng đọc:** Chí Phèo — *Nhân vật chính — Kẻ bị vu oan giữa đêm Canh Tư*
- **Sắc thái:** Nam khàn rát, gằn giọng, bất cần pha chút cay đắng khi tỉnh rượu (`vi-VN-NamMinhNeural`)

### 2.1. Thoại lồng tiếng chính thức (`voice-manifest.json`)

| STT | Mã thoại | Phân loại | Thời lượng | Nội dung nguyên văn |
|---:|---|---|---:|---|
| 1 | `chi-pheo-wake` | monologue | 4.99s | Đầu nhức như búa bổ... Ai đổ máu lên áo ông thế này?! |
| 2 | `chi-pheo-extort` | challenge | 5.98s | Ối làng nước Vũ Đại ôi! Cả cái làng này hùa nhau gài bẫy giết thằng Chí Phèo này rồi! |
| 3 | `chi-pheo-confront` | reaction | 3.86s | Tao muốn làm người lương thiện, nhưng ai cho tao lương thiện? |

### 2.2. Thoại Cắt cảnh Chửi đổng & Rạch mặt ăn vạ (`introCutsceneDirector.js`)

#### Chửi đổng & rạch mặt ăn vạ trước Miếu Thổ Thần Cổ (Thầy Cúng Tự Lãng)
1. **[0.08s – 2.02s · CHÍ PHÈO ĐẬP VÒ SÀNH GÀO CHỬI]** “Ối làng nước Vũ Đại ôi! Lão Tự Lãng nhận bạc đâm thuê, lừa ông xuống Nhà Ngang uống rượu độc để gài án chém đầu cho ông đây này!”
2. **[2.12s – 4.08s · VUNG MẢNH SÀNH RẠCH MẶT ĂN VẠ]** Xoẹt! Chí Phèo nghiến răng rạch mảnh sành ngang má, máu nóng văng đỏ mặt: “Ông nằm chết vạ ngay trước miếu — mày không khai đứa nào thuê thì cả lò nhà mày mọt gông!”
3. **[4.18s – 6.36s · THẦY CÚNG TỰ LÃNG QUỲ SỤP KHAI THẬT]** Tự Lãng xanh mặt quỳ thụp đẩy 2 hào bạc trắng cùng bầu rượu ra đất: “Con lạy anh Chí! Là người đàn bà trùm khăn lụa thơm mùi phấn sáp trong dinh cụ Bá thuê lão!”

#### Chửi đổng & rạch mặt ăn vạ trước Gia Trang Xóm Bắc (Đội Tảo)
1. **[0.08s – 2.02s · CHÍ PHÈO ĐẬP MẢNH CHAI LA LÀNG]** “Ối làng nước ôi! Thằng Đội Tảo cho đàn em rình bờ tường vườn chuối định đổ vấy án giết thằng Lý Cường lên cổ bố mày đây này!”
2. **[2.12s – 4.08s · VUNG MẢNH SÀNH RẠCH MẶT ĂN VẠ]** Xoẹt! Chí vung mảnh sành rạch toạc gò má đầy sẹo: “Hôm nay ông đổ máu nằm vạ ngay giữa cổng nhà mày cho tuần đinh cả tổng kéo tới khám nhà!”
3. **[4.18s – 6.36s · ĐỘI TẢO TÁI MẶT QUĂNG BẠC ĐUỔI KHÉO]** Đội Tảo tái mặt quăng vội 2 hào bạc trắng và bầu rượu: “Cầm lấy rồi cút ngay! Đàn em tao chỉ đứng ngoài tường hóng mua Sổ Nợ Gốc chứ chưa bước nửa chân vào Nhà Ngang!”

#### Chửi đổng & rạch mặt ăn vạ (Biến thể chung ngoài đường làng)
1. **[0.08s – 2.02s · CHÍ PHÈO ĐẬP MẢNH SÀNH CHỬI ĐỔNG]** “Ối làng nước Vũ Đại ôi! Cả cái làng này hùa nhau gài bẫy giết thằng Chí Phèo này rồi!”
2. **[2.12s – 4.08s · VUNG MẢNH SÀNH RẠCH MẶT ĐỔ MÁU]** Xoẹt! Mảnh sành sắc lẹm rạch ngang má Chí Phèo, máu tươi túa xuống vạt áo nâu!
3. **[4.18s – 6.36s · KHIẾP VÍA QUĂNG BẠC & RƯỢU CẦU XIN]** Khiếp vía trước vệt máu ăn vạ, đối phương vội quăng ra 2 hào bạc trắng cùng bầu rượu sành khai hết sự thật!

### 2.3. Lời thoại của Chí Phèo trong 7 Kết cục điện ảnh (`endingScenes.js`)

- **ending-1-true (Đốt sổ nợ máu — Giữ Sổ Nợ Gốc):**
  - “Tên người ta kín từng trang. Ông định viết thêm tên tôi vào đâu?”
- **ending-1-true (Biến thể: Đã giao Sổ Nợ để cứu Thị Nở):**
  - “Tôi đã giao sổ để cứu Thị. Còn miệng tôi thì ông không mua được.”
  - “Thôi. Tôi về ăn cháo.”
- **ending-2-secret (Đi cùng Thị Nở):**
  - “Đủ để mình đi. Đừng hỏi nữa.”
- **ending-2-secret (Biến thể: Chí đi một mình cùng Lão Lái Đò):**
  - “Không. Bạc đủ rồi, chèo đi.”
- **ending-3-bad (Oan hồn Lò Gạch):**
  - “Cho tôi nhìn về cái lò một lần thôi.”
- **ending-6-the-mang (Con tốt thế mạng — Cáo trạng Bà Ba có lỗ hổng, Chí tự mang họa):**
  - “Tôi đã thấy… Chỉ là tôi chưa chứng minh được.”
- **ending-7-escape (Kẻ trốn chạy — Bến Châu Giang):**
  - “Lão cứ chèo. Đừng gọi tên tôi.”

### 2.4. Lời khích tướng của Chí Phèo tại Hiệp 4 Đối Chất (`MYSTERY_TRIAL_ROUNDS`)

- **Tình huống:** Cụ Bá Kiến đang lấy sĩ diện Tiên chỉ bảo vệ tuyệt đối ngoại phạm cho Bà Ba. Chí Phèo phải tung câu KHÍCH TƯỚNG nào để lão già tự ái buột miệng làm lộ sơ hở chết người?
- **[provoke-smash-altar]:** "Ông mà cứ bênh chằm chặp vợ trẻ thì tao rút mảnh sành rạch mặt ăn vạ ngay giữa sân gạch nhà ông đây này!"
- **[provoke-canh-tu-opium-confused · Phương án chuẩn]:** "Hố hố! Cụ Tiên chỉ già lẩm cẩm hút sái thuốc mê mụ hết cả người rồi, trống Canh Hai với Canh Tư còn nghe lẫn, vợ trẻ đi đâu dầm mưa tới sáng mới mò về buồng cũng chẳng hay!"
- **[provoke-beg-pardon]:** "Bẩm Cụ Lớn, con trót dại nói càn, xin Cụ nghĩ lại xem tối hôm ấy có lúc nào Cụ ngủ quên chăng..."

---

## Phần III — Lời thoại Toàn bộ Nhân vật NPC

### 3.1. Cụ Bá Kiến (`npc-ba-kien`)
- **Vai trò:** Tiên Chỉ Làng Vũ Đại — Đại địa chủ Dinh Cơ Khu Tây Bắc
- **Sắc thái giọng:** Nam già quyền uy, đĩnh đạc, giọng lạnh lùng mềm nắn rắn buông (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ba-kien-greet` *(greeting, 9.14s)*: “Hừ... Thằng Chí Phèo đấy ư? Tao cho mày đúng bảy mươi hai giờ tìm ra kẻ giết con tao và cuốn Sổ Nợ Gốc!”
- `npc-ba-kien-warn` *(warning, 6.34s)*: “Đừng có nhìn láo vào buồng trong! Hết ba ngày thì gông gỗ lim chờ sẵn!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Ba ngày, thằng Chí. Tìm cho ra đứa giết con tao và cuốn sổ nợ.”
- *(Lời khai 2)* “Đêm qua tao với dì Ba mày ở bên bàn đèn. Tao nhớ rõ lắm.”
- *(Phản ứng khi nhắc `clue-khay-thuoc-phien`)* “Tao hút có một điếu. Thằng nào bảo tao ngủ quên?”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Hừ... Thằng Chí Phèo đấy ư? Sáng sớm người nhà tao phát hiện mày nằm bẹp cạnh xác thằng Lý Cường bị đâm dao bầu ngay trong Nhà Ngang cuối vườn chuối! Mềm nắn rắn buông — tao chưa báo lính huyện gông cổ mày ngay là vì cuốn Sổ Nợ Gốc của nhà tao cũng không cánh mà bay!”
- *(Lượt 2)* “Tao cho mày đúng bảy mươi hai giờ đồng hồ! Khôn hồn thì lùng cho ra kẻ nào mượn tay mày giết con tao và giấu cuốn Sổ Nợ Gốc ở đâu đem nộp lại trước thềm dinh này; bằng không hết bảy mươi hai tiếng hay để tuần đinh tóm cổ quá nhiều lần thì gông gỗ lim chờ sẵn!”
- *(Lượt 3)* “Đừng có nhìn láo vào buồng trong! Tối qua từ lúc lên đèn thuốc phiện, con Ba vợ ba tao ngồi tiêm thuốc hầu tao suốt đêm, mãi lúc trống điểm canh khuya nó mới trèo lên sập nằm cạnh — chân nó lạnh ngắt làm tao giật cả mình tỉnh giấc đấy!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Hừ... Chí Phèo đấy ư? Bảy năm cơm tù vẫn chưa gọt hết cái đầu trọc với mặt chằng chịt sẹo của mày nhỉ, nửa đêm còn dám vác xác qua cổng Tam Quan vào tận thềm dinh nhà ông?!”
- *(Bản 3D · Lượt 2)* “Thằng Lý Cường con ông vừa bỏ mạng ngoài cái Lò Gạch Cũ chỗ mày nằm say! Cả đêm nay Bà Ba ngồi tiêm thuốc phiện hầu ông trong buồng ấm không rời nửa bước — chỉ có cái mạng tù tội của mày ngoài lò gạch thôi!”
- *(Bản 3D · Lượt 3)* “Muốn giữ cái mạng chó ấy thì cút khỏi thềm nhà ông! Trước khi gà gáy sáng mà mày không lôi được chứng cứ đứa nào hạ sát con trai ông ra ánh sáng, thì gông gỗ lim sẽ khóa chặt cổ mày!”

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Báo động xâm nhập sân dinh] Cụ Bá Kiến (quát lớn): Tuần đinh đâu! Thằng Chí Phèo đột nhập dinh ông — vây bắt lấy nó!
- [Phát hiện ánh đèn sân dinh] Cụ Bá Kiến: Đứa nào to gan rọi đèn mò vào sân dinh ông đấy?! Cút ngay!
- [Phản ứng khẩn cấp] Tuần đinh đâu! Giữ lấy nó!

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-1-true (Đốt sổ nợ máu — Giữ Sổ Nợ Gốc))* “Đưa sổ đây. Từ nay mày đứng bên tay phải ông.”
- *(ending-1-true (Biến thể: Đã giao Sổ Nợ để cứu Thị Nở))* “Cầm lấy. Chuyện đêm nay, để nó chết ở sân này.”
- *(ending-4-muon-dao (Cáo già mượn dao — Đổ tội Đội Tảo))* “Chính thằng Chí đã chỉ đích danh ông. Còn chối gì nữa?”

### 3.2. Bà Ba Bá Kiến (`npc-ba-ba`)
- **Vai trò:** Vợ ba trẻ của Cụ Bá — Nghi phạm trong buồng khuê Tả Vu
- **Sắc thái giọng:** Nữ sắc sảo, chua ngoa, lúng liếng nhưng ẩn giấu nọc độc lạnh lẽo (`vi-VN-HoaiMyNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ba-ba-greet` *(greeting, 6.17s)*: “Ấy chết... thằng Chí Phèo mất dạy! Ai cho mày bén mảng lại gần buồng khuê Tả Vu của tao?”
- `npc-ba-ba-warn` *(warning, 4.44s)*: “Biến ngay ra khỏi sân trong trước khi tao hô tuần đinh vào quật gậy bây giờ!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Tôi có ra khỏi phòng đâu. Cụ lớn đau lưng, tôi ngồi hầu suốt đêm.”
- *(Lời khai 2)* “Cậu Cường dạo này cứ hỏi tôi chuyện sổ sách. Cậu ấy có nói gì với anh không?”
- *(Phản ứng khi nhắc `clue-ao-lua-so-no-buong`)* “Anh lục cả rương quần áo của tôi đấy à? Đưa đây… cái áo ấy tôi bỏ lâu rồi.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Ấy chết... thằng Chí Phèo mất dạy! Cụ lớn cho mày bảy mươi hai giờ đi tìm kẻ trộm sổ chứ có cho mày bén mảng lại gần buồng khuê Tả Vu của tao đâu?!”
- *(Lượt 2)* “Đêm qua cậu Lý Cường uống thuốc gì ở Nhà Ngang rồi trúng gió hay bị ai đâm tao làm sao biết được! Suốt từ đầu hôm tao ngồi châm tẩu thuốc phiện hầu Cụ lớn trong Gian Chính không bước chân ra khỏi hiên lấy nửa bước!”
- *(Lượt 3)* “Mày liếc mắt nhìn đôi guốc mộc với cái rương khóa đồng trong buồng tao làm gì?! Biến ngay ra khỏi sân trong trước khi tao hô tuần đinh vào quật gậy lột sạch đồ trong áo mày bây giờ!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Ấy chết... anh Chí! Anh đi đứng khẽ cái chân chứ, Cụ lớn vừa mới chợp mắt bên bàn đèn thuốc phiện trong buồng ấm kia kìa... nửa đêm sương gió lạnh buốt thế này em có dám đặt chân ra khỏi bậc hiên Tả Vu nửa bước đâu!”
- *(Bản 3D · Lượt 2)* “Cậu Lý Cường là con trưởng cụ cả, cậu ấy đi uống rượu hương ẩm ngoài Đại Đình rồi ra Lò Gạch Cũ gặp ai em phận đàn bà khuê phòng làm sao biết được... Anh nhìn đôi guốc mộc em xếp ngay ngắn dưới hiên kia thì rõ!”
- *(Bản 3D · Lượt 3)* “Chìa khóa rương tư trang trong buồng em đánh rơi đâu mất từ chiều chưa kịp tìm, anh đừng có nghe lời đồn nhảm mà mò vào buồng riêng của em kẻo Cụ lớn tỉnh dậy gọi tuần đinh trói gô lại đấy!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Suốt từ đầu hôm tới rạng sáng tao ngồi tiêm thuốc phiện hầu Cụ lớn trong phòng kín, đôi guốc mộc xếp dưới hiên khô cong chưa hề bước nửa bước xuống vườn chuối!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Bà Ba siết cán quạt. “Cụ lớn ngủ quên một chốc. Tôi có bước ra hiên… Từ hiên đến Nhà Ngang còn cả một khu vườn, anh nhớ cho.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Bà Ba nhếch mép khinh bỉ: “Thứ rác rưởi ấy liên can gì tới buồng khuê của bà? Tuần đinh đâu, canh chừng thằng Chí Phèo nói càn này cho bà!” (+12% Nghi Ngờ)

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Hoảng hốt khi Chí rọi đèn gần sân buồng trong] Bà Ba Bá Kiến (giật mình kêu thất thanh): Ấy chết! Cụ lớn ơi, thằng Chí Phèo rọi đèn xông vào tận sân buồng trong đây này!

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-6-the-mang (Con tốt thế mạng — Buộc tội sai nhân vật khác))* “Một tờ cáo trạng như thế, ai dám tin?”
- *(ending-6-the-mang (Con tốt thế mạng — Cáo trạng Bà Ba có lỗ hổng, Chí tự mang họa))* “Một tờ cáo trạng như thế, ai dám tin?”

### 3.3. Thị Nở (`npc-thi-no`)
- **Vai trò:** Người đàn bà nấu Cháo Hành chờ Chí ở Lò Gạch Cũ
- **Sắc thái giọng:** Nữ mộc mạc, hơi ngọng nghệu chất phác nhưng ấm áp, lo âu chân thành (`vi-VN-HoaiMyNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-thi-no-greet` *(greeting, 4.58s)*: “Anh Chí ơi... anh trốn khỏi cái Nhà Ngang đẫm máu ấy được rồi ư?”
- `npc-thi-no-care` *(reaction, 5.26s)*: “Về Lò Gạch húp bát cháo hành nóng của tôi đi, người tỉnh táo đầm tay ngay!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Tôi để phần anh bát cháo. Đến lúc anh về chắc nguội mất rồi.”
- *(Lời khai 2)* “Mưa mãi tới cuối canh ba mới đổ. Tôi nhớ vì vừa kịp rút áo ngoài dây.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Anh Chí ơi... anh trốn khỏi cái Nhà Ngang đẫm máu ấy được rồi ư?! Tôi đem nồi cháo hành nóng với ổ rơm khô giấu sẵn cho anh ở đằng Lò Gạch Cũ rồi đấy, cứ về tới Lò Gạch là bọn tuần đinh không dám mò vào đâu!”
- *(Lượt 2)* “Mỗi lần tay anh run bần bật vì vã rượu hay đầu óc quay cuồng vì uống quá chén không nghĩ ngợi nối dây trên bức tường gạch được, anh cứ về Lò Gạch húp một bát cháo hành nóng của tôi là người tỉnh táo đầm tay ngay!”
- *(Lượt 3)* “Trước lúc nằm ổ rơm chợp mắt ở Lò Gạch, anh cứ dặn tôi một việc: tôi đi xin mấy nắm cơm nguội về cho anh ném dụ đàn chó săn nhà Cụ Bá, hoặc tôi lẻn qua bờ rào bếp sau dò la đống tro thuốc cho anh nhé!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Ái dà... anh Chí! Đúng là anh Chí bằng xương bằng thịt ra tù về thật rồi ư?! Tôi nấu sẵn bát cháo hành còn bốc khói đặt trước sân lều cũ đằng kia đợi anh từ chập tối tới giờ...”
- *(Bản 3D · Lượt 2)* “Ơ hay, sao tay áo anh lấm tro than với tanh nồng mùi máu thế kia?! Lúc sương mới buông tôi nấp dưới gốc chuối thấy một bóng áo chùng đen đi giày hạ gót sắt lẻn từ Lò Gạch Cũ vòng tắt lên ngõ sau dinh cụ Bá — chẳng phải dáng đi lảo đảo của anh đâu!”
- *(Bản 3D · Lượt 3)* “Anh mau húp miếng cháo cho tỉnh men rượu rồi lẻn sang hỏi Ông Giáo xem mảnh giấy dấu đỏ kia viết chữ gì, chứ tuần đinh đang khua mõ tre vây chặt lối bờ sông rồi đấy!”

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Thì thào cảnh báo tuần đinh] Thị Nở (thì thào): Suỵt! Anh Chí tắt đèn [F] cúi thấp [C] vào bụi chuối mau — tuần đinh tới kìa!
- [Phản ứng khi Nghi Ngờ ≥ 70% — discovery.js] Họ vừa sang hỏi tôi có thấy anh không. Tôi bảo từ sáng tôi ở ngoài đồng.

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-2-secret (Đi cùng Thị Nở))* “Họ trả anh bao nhiêu mà anh im từ nãy đến giờ?”

### 3.4. Ông Giáo (`npc-ong-giao`)
- **Vai trò:** Thầy Đồ Thứ — Tri thức nghèo Khuôn Viên Nho Học Giữa Làng
- **Sắc thái giọng:** Nam trung niên điềm đạm, rõ chữ, trí thức nho nhã nhưng u uất (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ong-giao-greet` *(greeting, 8.14s)*: “Anh Chí, nép vào bóng hiên đi! Vết dao không bắn máu mà môi tím ngắt là chết vì thuốc độc từ nhiều giờ trước.”
- `npc-ong-giao-clue` *(reaction, 6.14s)*: “Hãy ghim đủ đầu mối lên bức tường Lò Gạch, căng dây nối bốn mắt xích sẽ chỉ thẳng mặt hung thủ.”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Canh một tôi còn thức chấm bài. Nhà cụ Bá đã tắt đèn ở Nhà Ngang.”
- *(Lời khai 2)* “Người ta đồn anh giết người. Tôi hỏi ai tận mắt thấy, chẳng ai chịu nói.”
- *(Phản ứng khi nhắc `clue-vet-hoen-tu-thi`)* “Vết hoen ở lưng ư? Tôi từng đọc trong sách, người nằm lâu thì vết hoen hiện ở phía sát đất.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Anh Chí, nép vào bóng hiên đi! Sách pháp y phương Tây tôi từng đọc ở Hà Nội viết rất rõ: người sống bị đâm trúng ngực máu phải phun thành tia; nếu vết dao không bắn máu mà môi tím ngắt, hoen máu lại tụ cứng ở LƯNG dù xác nằm sấp thì nạn nhân đã chết ngửa vì thuốc độc từ nhiều giờ trước!”
- *(Lượt 2)* “Những dấu vết nhỏ như sắc môi, rãnh đế giày hay sợi chỉ mắc đinh phản gỗ bắt buộc phải khêu đèn dầu lên nấc sáng nhất và giữ bàn tay không run mới soi thấy được; nếu sợi chỉ bết máu đen, anh hãy đổ rượu trắng rửa sạch sẽ lộ ra màu tơ thật.”
- *(Lượt 3)* “Trí nhớ người say dễ lẫn lộn lắm — anh hãy dùng than củi vẽ phác từng đầu mối rồi ghim hết lên Bức Tường Gạch cong trong lòng Lò Gạch Cũ. Khi đầu óc ở mức tỉnh táo vừa độ, căng dây nối đủ bốn mắt xích trên tường gạch ấy sẽ chỉ thẳng ra mặt hung thủ!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Anh Chí... đừng sợ, bước nhanh vào bóng hiên đèn đây tôi xem nào. Bảy năm tù đày oan nghiệt đã đủ vắt kiệt một kiếp người, tôi không tin một người say mềm vừa đặt chân về làng lại hạ sát Lý Cường bằng nhát dao lạnh lùng chuẩn xác đến thế.”
- *(Bản 3D · Lượt 2)* “Đưa mảnh giấy rách kẹt dưới móng tay hắn tôi soi dưới ngọn đèn dầu... Trời đất ơi, nửa dấu triện son này thuộc bộ khế ước thâu tóm ruộng đất dân ngụ cư mà Lý Cường và phe cánh Đội Tảo đang cấu xé tranh đoạt ngay trong lòng hào lý!”
- *(Bản 3D · Lượt 3)* “Anh cứ mở cửa vào gian trong đọc bản thảo tôi chép trên bàn sách, rồi sang nhà Lão Hạc và gian khách dinh Bá Kiến đối chiếu văn tự gốc — đó là con đường duy nhất giải nỗi oan tày đình cho anh đêm nay!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Chiều qua sau buổi dạy học tôi chỉ ngồi chép sách yên trong thư phòng suốt tối, chưa từng đặt chân tới gần cổng sau vườn chuối nhà Cụ Bá lấy một lần.”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Ông Giáo tháo kính. “Tôi có mang đơn chuộc vườn đến cổng sau. Chó sủa, tôi phải lùi lại. Lát sau có tiếng guốc đi qua, chúng lại im.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Ông Giáo chau mày chỉnh lại vạt áo dài: “Anh Chí đang hoảng nên suy diễn vô căn cứ rồi, mảnh chứng cứ này chẳng liên quan gì tới việc đi lại của tôi cả!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Cụ Bá Kiến đập mạnh gậy song mây xuống bậc đá cười gằn: “Mày tưởng lôi chữ nghĩa sách thuốc ra đổ cho thằng Đồ Thứ là qua mặt được ông ư?! Lúc đầu Canh Một nó vừa thò mặt tới cổng sau là bốn con chó săn nhà ông đã sủa vang trời, thằng bếp ra chửi đuổi nó chạy mất dép ngay ngoài ngõ — nó có phép tàng hình qua mặt đàn chó để vào Nhà Ngang chuốc thuốc con ông chắc?!”

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Thì thào cảnh báo tuần đinh] Ông Giáo (thì thào): Suỵt... Anh Chí hạ đèn [F] nép sát hiên nhà tôi, đèn tuần đinh đang quét ngoài ngõ!

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-5-xom-ngheo (Nước mắt xóm nghèo — Đổ tội Ông Giáo))* “Nhờ lão cất hộ chồng vở. Chiều nay chúng nó còn đến.”
- *(ending-5-xom-ngheo (Nước mắt xóm nghèo — Đổ tội Lão Hạc))* “Lão cứ để tôi giữ hộ mảnh vườn.”

### 3.5. Lão Hạc (`npc-lao-hac`)
- **Vai trò:** Lão nông Khu Gia Trang Dân Thường
- **Sắc thái giọng:** Nam già yếu, run rẩy, nghẹn ngào đầy khắc khổ và thương cảm (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-lao-hac-greet` *(greeting, 6.17s)*: “Anh Chí... người cùng khổ ở cái đất Vũ Đại này hễ sẩy chân là bị đẩy xuống vực ngay.”
- `npc-lao-hac-warn` *(warning, 6.91s)*: “Đàn chó săn vườn cụ Bá thính mũi lắm, phải có nắm cơm nguội ném ra dụ chúng mới êm được.”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Cậu Vàng đêm qua nằm im. Lạ một điều, chó nhà cụ Bá cũng im.”
- *(Lời khai 2)* “Mỗi lần nghe tiếng guốc ngoài ngõ, thằng Vàng nhà tôi lại chồm lên.”
- *(Phản ứng khi nhắc `clue-goi-ba-lao-hac`)* “Gói giấy ở dưới chõng ấy à? Tôi còn chưa mở, anh nhìn cái lạt thì biết.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Anh Chí... người cùng khổ ở cái đất Vũ Đại này hễ sẩy chân là bị người ta đẩy xuống vực ngay. Nghe tin Cụ Bá cho anh bảy mươi hai giờ trước khi trình quan huyện, lão biết trong dinh họ Bá đang có kẻ muốn mượn tay quan trên bịt đầu mối cuốn Sổ Nợ Gốc!”
- *(Lượt 2)* “Cuốn Sổ Nợ Gốc bìa sơn đen ấy nắm văn tự cầm cố nửa ruộng vườn làng này. Chiều qua Lý Cường còn quát ầm lên rằng kẻ nào trong nội gia dám trộm Sổ Nợ đem rao bán cho phe Đội Tảo thì sáng mai hắn trình Cụ Bá cạo trọc bôi vôi!”
- *(Lượt 3)* “Mấy bụi chuối rậm sau vườn nhà Cụ Bá tối lắm, anh ngồi thụp xuống che bớt ánh đèn dầu thì tuần đinh khó thấy, nhưng đàn chó săn nhà ấy thính mũi lắm — phải có nắm cơm nguội ném ra dụ chúng mới êm được anh ạ.”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Anh Chí đấy à... Khổ thân anh, bảy năm biệt xứ nơi ngục tối nay trở về chẳng còn tấc đất cắm dùi, vừa đặt lưng xuống lò gạch hoang đã vướng ngay vạ máu giữa đêm trăng lạnh!”
- *(Bản 3D · Lượt 2)* “Chiều tối nay thằng Lý Cường còn vác giấy khế ước giả sang ép lão điểm chỉ bán rẻ mảnh vườn rau của thằng con đi phu đồn điền; lão uất quá sang gửi văn tự gốc nhờ Ông Giáo giữ hộ, còn gói bả chó trên phản gỗ trong nhà lão vẫn chưa nỡ bóc đâu anh ạ.”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Tôi... tôi già cả gần đất xa trời rồi anh Chí ơi, tối qua tôi chỉ đóng cửa ngồi hút thuốc lào với Cậu Vàng ngoài hiên chứ trong nhà làm gì có cất giấu thứ thuốc độc bả chó nào...”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Lão Hạc nhìn xuống đất. “Bả ấy tôi xin của Binh Tư. Tôi còn chưa mở gói. Anh đừng kể với ông giáo, tôi xin anh.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Lão Hạc ngơ ngác nhìn tờ ký họa, giọng buồn rầu: “Thứ này ở tận đâu trong dinh nhà giàu, lão già mù chữ như tôi biết sao được hả anh Chí...” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Lão Hạc chết lặng quỳ sụp giữa sân gạch lạnh, đôi mắt già nua ứa máu nhìn Chí Phèo không thốt nên lời, trong khi Thầy Lang Ký lắc đầu bẩm báo: “Thưa Cụ Lớn, gói bột dưới chõng Lão Hạc là bả chó thạch tín ăn vào cháy ruột nôn thốc máu đen, còn Cậu Lý Cường mất vì liệt hô hấp êm ru bởi độc Lá ngón sắc trong bếp nội viện! Thằng Chí Phèo vu vạ bừa cho lão già sắp chết đói để thoát tội đấy thôi!”

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Thì thào cảnh báo tuần đinh] Lão Hạc (thì thào): Suỵt... Anh Chí hạ đèn [F] nép sau đống rơm mau, tuần đinh đang tuần qua ngõ Xóm Đông!

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-5-xom-ngheo (Nước mắt xóm nghèo — Đổ tội Ông Giáo))* “Ông giáo đi rồi, ai dạy chữ cho lũ trẻ?”
- *(ending-5-xom-ngheo (Nước mắt xóm nghèo — Đổ tội Lão Hạc))* “Nó có về, ông đừng bảo nó người ta bắt tôi vì tội gì.”

### 3.6. Đội Tảo (`npc-doi-tao`)
- **Vai trò:** Kỳ mục đối đầu phe Bá Kiến tại Gia Trang Xóm Bắc
- **Sắc thái giọng:** Nam cục súc, trầm gắt, hách dịch và đầy tính đe dọa (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-doi-tao-greet` *(greeting, 7.85s)*: “Hừ! Thằng Chí Phèo tưởng tao sợ cái thói chửi đổng của mày chắc? Lý Cường chết ở nhà lão Bá chứ đâu phải đất tao!”
- `npc-doi-tao-deny` *(challenge, 4.87s)*: “Đàn em tao chỉ đứng ngoài tường hóng mua Sổ Nợ Gốc, chưa bước nửa chân vào Nhà Ngang!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Tao với lão Bá có thù. Cả làng biết. Thế thì đã sao?”
- *(Lời khai 2)* “Tường nhà lão cao lắm. Có đứng sát bên ngoài cũng chẳng trông được gì.”
- *(Phản ứng khi nhắc `clue-dau-chan-doi-tao`)* “Bờ tường ấy có phải đường riêng nhà tao đâu mà mày cứ hỏi?”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Hừ! Thằng Chí Phèo tưởng tao sợ cái thói chửi đổng của mày chắc? Thằng Lý Cường chết ở Nhà Ngang nhà lão Bá chứ có chết ở đất Xóm Bắc nhà tao đâu mà mày mò tới đây!”
- *(Lượt 2)* “Dấu giày đàn ông ngoài bờ tường vườn chuối lúc mưa Canh Ba ấy à... ừ thì đàn em tao có ra đứng ngoài bờ rào thật, nhưng là vì có đàn bà trong nội viện nhà lão Bá mật ước hẹn bán rẻ cuốn Sổ Nợ Gốc cho tao lấy vàng trốn đi!”
- *(Lượt 3)* “Đàn em tao đứng dầm mưa ngoài rào đợi mãi chẳng thấy mụ ấy đem sổ ra, nhòm qua khe rào đã thấy cửa Nhà Ngang khép hờ có xác người cứng đờ từ đời nào nên mới co giò chạy về — kẻ giết Lý Cường chính là mụ đàn bà giữ cuốn Sổ Nợ trong buồng ấy!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Mày nhìn cái gì hả thằng Chí Phèo?! Đúng, tối qua ông đi đôi giày da đóng đinh sắt rình ngoài bờ tường gạch Vườn Chuối nhà lão Bá Kiến để canh chừng thằng Lý Cường định cướp bãi bồi đấy!”
- *(Bản 3D · Lượt 2)* “Nhưng tường gạch cao quá đầu, cửa sau khóa trong — ông chỉ đứng rình bên ngoài tới đầu Canh Tư thấy im ắng rồi về Xóm Bắc, tuyệt nhiên chưa bước nửa bàn chân vào Nhà Ngang! Đứa nào đổ vấy cho ông, ông băm vằm!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Đêm qua cả nhà tao đóng cổng đánh tổ tôm suốt tới sáng ở Xóm Bắc, tuyệt nhiên không có mống nào bén mảng tới gần bức tường đất vườn chuối nhà lão Bá!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Đội Tảo hạ giọng. “Ừ, người của tao có đứng ngoài tường. Có người hẹn ném cuốn sổ ra. Chờ đến mưa cũng chẳng thấy gì.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Đội Tảo quắc mắt vỗ bàn: “Mày lôi cái thứ vớ vẩn ấy ra dọa trẻ con à thằng Chí?! Cút ngay trước khi gia đinh tao đánh gãy chân!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Cụ Bá Kiến nheo mắt cáo già cười nhạt, còn Bà Ba nấp sau rèm thở phào nhẹ nhõm: “Dấu giày người Đội Tảo in trên cỏ ướt mưa Canh Ba ở BÊN NGOÀI tường rào, trong khi xác thằng Cường đế giày khô cong, hoen tử thi đóng cứng từ Canh Một và đàn chó săn trong vườn không sủa một tiếng! Nhưng tốt lắm Chí Phèo ạ — mày đã chỉ mặt Đội Tảo trước cả làng thì ông mượn lời khai của mày cùm đầu thằng Đội Tảo trước, rồi đóng gông mày lên phủ đền mạng luôn thể!”

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-4-muon-dao (Cáo già mượn dao — Đổ tội Đội Tảo))* “Dấu chân ở ngoài tường. Có dấu nào bước qua cửa không?”

### 3.7. Thầy Cúng Tự Lãng (`npc-tu-lang`)
- **Vai trò:** Lão thầy cúng bợm rượu tại Miếu Thổ Thần Cổ
- **Sắc thái giọng:** Nam lè nhè say rượu, khề khà ma mị, nhấn nhá giảo hoạt (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-tu-lang-greet` *(greeting, 7.3s)*: “Khà khà... Chú Chí đấy à! Không có chén rượu cay thì còn lâu lão mới nhớ ra ai nhắn chú!”
- `npc-tu-lang-confess` *(reaction, 6.41s)*: “Con lạy anh Chí! Là người đàn bà trùm khăn lụa thơm mùi phấn sáp trong dinh cụ Bá thuê lão!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Tao chỉ nhắn lại mấy lời. Mày hỏi ai sai tao thì… trời tối, tao có nhìn rõ đâu.”
- *(Lời khai 2)* “Người ấy che kín mặt, nhưng đi qua còn vương mùi phấn.”
- *(Phản ứng khi nhắc `clue-dong-bac-tu-lang`)* “Bạc của tao, sao mày cứ lật đi lật lại thế?”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Khà khà... Chú Chí đấy à! Hôm qua anh em mình uống cạn bầu rượu ở chợ vui thế, sao sáng ra thiên hạ đã đồn chú vác dao bầu đâm chết cậu Lý Cường trong Nhà Ngang rồi?”
- *(Lượt 2)* “Hai đồng hào bạc trắng trên bệ thờ ấy hả... ờ thì lộc thánh cho lão mua rượu cúng chứ ai thuê mướn gì đâu! Miệng lão khô khốc thế này, không có đồng bạc lẻ hay chén rượu cay — hoặc trừ phi thằng nào nổi máu chí phèo ăn vạ — thì còn lâu lão mới nhớ ra ai đã nhắn chú mò vào Nhà Ngang!”
- *(Lượt 3)* “Thôi đừng làm ầm lên nữa! Chính con ở thân tín buồng Bà Ba dúi cho lão hai hào bạc mới tinh còn thơm mùi phấn sáp với vò rượu pha sẵn, dặn lão rủ chú khuya mò vào Nhà Ngang uống nốt chỗ rượu thưởng đấy!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Khà... anh Chí đấy à? Lão tưởng anh bị cùm trong huyện đường rồi chứ! Đêm qua có bóng người đàn bà trùm khăn lụa kín mặt, thơm nức mùi sáp phấn khuê phòng dúi cho lão tận hai đồng bạc trắng Đông Dương mới coóng...”
- *(Bản 3D · Lượt 2)* “Người ấy thuê lão nhét mảnh giấy hẹn nặc danh vào tay thằng Lý Cường lúc nó tan tiệc đình, bảo đúng Canh Ba ra Nhà Ngang cuối vườn chuối có việc mật! Hai đồng bạc lão còn đặt tạ lễ trên hương án đá trong Miếu Cổ kia kìa!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Ấy chết... tối qua lão say nằm khểnh ở Miếu Thổ Thần từ chập tối, có gặp ai nhắn nhủ gì đâu! Hai đồng hào bạc trên hương án là tiền lão bói quẻ đầu tháng đấy chứ!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** “Được, tao có nhận hai hào để gọi mày tới Nhà Ngang. Người đưa tiền che mặt. Tay áo nó thơm mùi phấn, tao còn nhớ.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Tự Lãng ngửa cổ cười khà khà: “Chú đưa cái đó cho lão xem làm quái gì, lão say tít mù khơi có biết chữ nghĩa thuốc thang gì đâu!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Trương Tuần bật cười khẩy trước sân đình: “Thằng Chí Phèo quẫn trí cắn càn rồi Cụ Lớn ơi! Lão Tự Lãng say mèm nằm gục trên bệ đá Miếu Thổ Thần từ hồi Canh Ba, chính bốn tên tuần đinh đi tuần qua miếu còn đá vào chân lão kiểm chứng — một lão già say ngoắc cần câu ở tận Xóm Bắc làm sao kéo nổi xác Cậu Lý Cường ở Nhà Ngang mà đàn chó dữ không xé xác?!”

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-6-the-mang (Con tốt thế mạng — Buộc tội sai nhân vật khác))* “Tôi giấu một chuyện. Tôi có giết người đâu!”

### 3.8. Thầy Lang Ký (`npc-lang-ky`)
- **Vai trò:** Chủ tiệm thuốc Bắc Phố Chợ Vũ Đại
- **Sắc thái giọng:** Nam trung niên cẩn trọng, giọng thầy thuốc khô ráo, điềm tĩnh dè chừng (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-lang-ky-greet` *(greeting, 6.94s)*: “Chiều qua cậu Lý Cường chỉ bốc thang lục vị bổ thận lành tính; môi tím ngắt không nôn chắc chắn trúng độc Lá ngón!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Lý Cường có lấy một thang thuốc bổ. Đơn tôi còn giữ.”
- *(Lời khai 2)* “Cậu ấy sai người đến lấy thuốc. Đã lâu rồi tôi chưa bắt mạch cho cậu ấy.”
- *(Phản ứng khi nhắc `clue-ba-la-ngon-bep`)* “Lá nấu nhừ đến thế này… Anh đừng bảo đây là thuốc tôi bốc đấy nhé.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Này anh Chí, tiệm thuốc của lão làm ăn lương thiện ba đời, nếu anh đang bị tuần đinh truy nã rầm rộ khắp chợ thì chớ có đứng lâu trước cửa tiệm kẻo liên lụy lão!”
- *(Lượt 2)* “Chiều qua chính tay cậu Lý Cường tới tiệm lão bốc một thang lục vị bổ thận gồm toàn thục địa, hoài sơn, sơn thù, đỗ trọng lành như đất — gói thuốc đối chứng lão vẫn còn để ngay trên quầy kia kìa!”
- *(Lượt 3)* “Nếu xác cậu Cường môi và mười móng tay tím ngắt mà không hề nôn mửa, thì kẻ hạ độc đã cao tay sắc riêng rễ Lá ngón rồi pha thêm bột hạt Cà độc dược để kìm cơn nôn, làm nạn nhân lịm đi êm ru trên phản gỗ!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Suỵt... anh Chí nói khẽ chứ! Tôi làm nghề bốc thuốc cứu người, đâu dám dây vào việc tày đình trong dinh Cụ Bá...”
- *(Bản 3D · Lượt 2)* “Chiều hôm trước con sen Tả Vu buồng Bà Ba có ra tiệm tôi lấy một lạng cao thuốc an thần cực mạnh để pha đèn thuốc phiện cho Cụ lớn dễ ngủ, còn hỏi dò tôi triệu chứng ngộ độc rễ Lá Ngón làm sao cho êm không thổ huyết!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Thang thuốc lục vị tôi bốc cho cậu Cường lành như nước cơm, còn ai ở trong làng này tàng trữ hay hỏi thăm về rễ Lá ngón với Cà độc dược thì tôi tuyệt đối không nghe không biết gì hết!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Thầy Lang Ký vò mép đơn. “Tôi chỉ cân thuốc, người nhà mang về sắc. Sắc thêm thứ gì, tôi đâu dám đứng ra bảo đảm.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Thầy Lang Ký xua tay quầy quậy: “Anh đem thứ chẳng ăn nhập gì tới y lý ra dọa tôi thì ích gì! Đi chỗ khác kẻo tuần đinh thấy bây giờ!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Thầy Lang Ký quỳ xuống giơ cao sổ thuốc gốc và gói thang mẫu trước mặt kỳ mục: “Oan cho thảo dân quá Cụ Lớn! Thang thuốc bổ thận gốc ở tiệm thảo dân toàn vị lành tính, còn bã rễ Lá ngón lại nằm ngay trong đống tro bếp sau dinh Cụ Lớn — thảo dân ở ngoài Phố Chợ cả đêm có vợ con và hàng phố làm chứng, làm sao lẻn qua đàn chó săn vào bếp dinh Cụ sắc độc được?!”

### 3.9. Ông Từ Giữ Đình Vũ Đại (`npc-ong-tu-dinh`)
- **Vai trò:** Thủ từ Khu Trung Tâm Đại Đình
- **Sắc thái giọng:** Nam già trang nghiêm, chậm rãi, âm vang trầm tĩnh nơi sân đình (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ong-tu-dinh-greet` *(greeting, 9.02s)*: “Nam mô A Di Đà Phật... Ba ngày bảy mươi hai tiếng ngắn chẳng tày gang, chớ để tuần đinh quật gậy.”
- `npc-ong-tu-dinh-clue` *(reaction, 6s)*: “Canh Một, Canh Hai trời khô ráo, mãi cuối Canh Ba mưa phùn mới đổ. Cứ lấy mốc mưa ấy mà vạch mặt!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Đồ thờ trong đình, ai mượn gì tôi đều chép cả.”
- *(Lời khai 2)* “Mõ vừa dứt, người ta đã gọi tên anh rồi.”
- *(Phản ứng khi nhắc `clue-vo-dao-hau-cung`)* “Chữ trong sổ là chữ tôi. Còn chỗ giấy bị cạo ấy… lâu rồi, tôi chẳng nhớ.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Nam mô A Di Đà Phật... Anh Chí nghe lão dặn: ba ngày bảy mươi hai tiếng ngắn chẳng tày gang, hễ bị đám tuần đinh quật gậy bắt được là mất đứt sáu tiếng đồng hồ nằm mê man lại thêm mang tiếng đấy!”
- *(Lượt 2)* “Đêm qua lão thức gõ chuông canh nên nhớ rành rọt từng khắc trời đất: Canh Một với Canh Hai trời lặng gió khô ráo hoàn toàn, mãi tới cuối Canh Ba sang đầu Canh Tư cơn mưa phùn lạnh mới đổ xuống rào rạt trên mái ngói!”
- *(Lượt 3)* “Hễ ai khai bước chân ra ngoài vườn lúc Canh Ba không ướt mưa, hay ai đi mưa lúc Canh Tư mà giả vờ ngủ trong buồng từ sớm, anh cứ lấy mốc mưa phùn ấy mà vạch mặt!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Mô Phật... anh Chí đấy ư? Chốn cửa Đình thâm nghiêm đêm khuya hương lạnh, anh mang mối hận bảy năm lao tù trở về xin đừng vung dao làm kinh động thần linh làng Vũ Đại...”
- *(Bản 3D · Lượt 2)* “Đầu giờ tối các bậc hào lý vừa bãi chiếu rượu mật nghị trên sàn gỗ Đại Đình: Lý Cường cãi vã dữ dội chuyện chia chác sổ tịch biên đất bãi sông rồi đùng đùng ôm chiếc tráp sơn đỏ bỏ ra hướng Lò Gạch Cũ — cuốn sổ sưu thuế vẫn còn bỏ quên cạnh trống cái trong đình đấy!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Ấy... đồ tế khí với dao mổ lợn cúng trong hậu cung Đại Đình lão khóa kỹ còn nguyên trên giá gỗ cả, chẳng thiếu mất con dao bầu nào hết anh Chí ạ!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Ông Từ khép cửa đình. “Chiều qua đã thiếu một con dao bầu. Không có ai ký mượn. Tôi cạo dòng ấy đi vì sợ làng bắt đền.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Ông Từ lần tràng hạt lắc đầu: “Mô Phật... anh Chí đưa nhầm thứ gì thế này, chuyện hương hỏa nhà Đình đâu có dính dáng tới vật ấy!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Trương Tuần quát vang giữa sân gạch: “Chính miệng mày vừa vỗ ngực bảo nhát dao bầu trên ngực Cậu Lý Cường đâm vào xác đã chết cứng từ bốn tiếng trước không bắn một giọt máu — thế mà giờ mày lại quay sang vu cho Ông Từ giữ đình cầm dao bầu đâm chết người lúc Canh Một à?! Tự vả vào mồm mình thế thì chịu trói đi con ạ!”

### 3.10. Lão Lái Đò Châu Giang (`npc-lao-lai-do`)
- **Vai trò:** Chở đò đêm dọc 4 bến nước Sông Châu Giang
- **Sắc thái giọng:** Nam trầm đục gió sương, khẽ khàng cảnh giác bên bến sông đêm (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-lao-lai-do-greet` *(greeting, 6.58s)*: “Khẽ cái mồm thôi anh Chí! Lính tuần chốt chặt bốn bến đò sông Châu Giang rồi!”
- `npc-lao-lai-do-warn` *(warning, 6.22s)*: “Ngoài đường gạch còn giả say qua mắt được, chứ chui vào dinh cụ Bá thì không cứu nổi đâu.”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Đêm qua có người kéo đồ ra bến. Nặng lắm, ván đò kêu răng rắc.”
- *(Lời khai 2)* “Từ khi trời đổ mưa, tôi chỉ chèo một chuyến.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Khẽ cái mồm thôi anh Chí! Lính tuần chốt chặt bốn bến đò Sông Châu Giang rồi, chưa lật tẩy được hung thủ thật trong vòng bảy mươi hai giờ thì không con đò nào dám chở anh sang sông đâu!”
- *(Lượt 2)* “Khi đi trên đường gạch ngoài làng mà lỡ chạm mặt tuần đinh lúc chưa bị nghi ngờ quá nặng, anh cứ lăn đùng ra giả say hát nhảm như mọi bận — đám tuần đinh chán ghét chửi vài câu là bỏ đi, chứ chui vào trong tường rào Dinh Bá Kiến thì trò giả say không cứu được đâu!”
- *(Lượt 3)* “Còn muốn cạy mồm mấy gã bợm rượu lì lợm như lão Tự Lãng trên Miếu Cổ hay gã Đội Tảo bên Xóm Bắc, phải lúc nào trong người có dăm ba chén men máu liều anh mới dọa rạch mặt ăn vạ bắt chúng nhả bạc nhả lời được!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Suỵt... hạ thấp đèn xuống anh Chí! Tuần đinh nhà cụ Bá vừa truyền lệnh phong tỏa hết bốn bến đò dọc vòng chữ C sông Châu Giang để chặn đường anh vượt sông trốn khỏi làng đấy!”
- *(Bản 3D · Lượt 2)* “Trước lúc tiếng mõ tre ngoài Lò Gạch Cũ rộ lên chừng nửa khắc, lão thấy một bóng áo tơi đen lẻn xuống bậc đá Bến Chính rửa vội lưỡi dao mảnh bén ngót dưới nước sông, để lại vệt bùn đất sét đỏ kéo ngược qua Cổng Làng lên cổng Tam Quan nhà cụ Bá kìa!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Đêm qua gió lạnh mưa phùn lão buộc đò ngủ khoèo trong mui thuyền suốt từ chập tối, bậc đá Bến Chính vắng tanh làm gì có kéo hòm hay giấu mái chèo bết máu nào!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Lão lái đò ghé sát tai Chí. “Hai hòm rượu lậu. Tôi kéo xuống bến lúc trời mưa. Khai ra thì còn gì là kế sinh nhai?”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Lão Lái Đò nhíu mày khua tay: “Chuyện trên bờ trong dinh nhà giàu anh đem ra bến sông hỏi lão thì biết đằng nào mà lần!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Cụ Bá Kiến phẩy tay khinh miệt khi Trương Tuần đưa chiếc mái chèo lên ngửi: “Đồ ngu xuẩn! Trên mái chèo của lão lái đò nồng nặc mùi nhựa vỏ sú xảm thuyền chứ có nửa giọt máu nào đâu! Lão ấy kéo hòm rượu lậu ở tận Bến Sông lúc mưa rào cuối Canh Ba, trong khi con trai tao đã tắt thở nằm ngửa trên phản Nhà Ngang từ hồi Canh Một trời còn khô cong!”

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Thì thào cảnh báo tuần đinh] Lão Lái Đò (thì thào): Suỵt! Hạ đèn [F] ngồi thụp xuống [C] bậc đá anh Chí, tuần đinh đang rọi bến sông!

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-2-secret (Biến thể: Chí đi một mình cùng Lão Lái Đò))* “Còn đợi ai nữa không, anh Chí?”
- *(ending-7-escape (Kẻ trốn chạy — Bến Châu Giang))* “Qua khúc quanh kia là không thấy làng nữa đâu.”

### 3.11. Bà Hàng Nước (`npc-ba-hang-nuoc`)
- **Vai trò:** Chủ quán nước & gánh hàng dãy chợ đối diện Sân Đình
- **Sắc thái giọng:** Nữ trung niên lanh lảnh, nhanh nhảu, thạo tin đồn phố chợ (`vi-VN-HoaiMyNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ba-hang-nuoc-greet` *(greeting, 6.5s)*: “Ối giời ơi, bác Chí đấy ư?! Cả làng đang khua mõ ầm ĩ bảo bác đâm chết cậu Lý Cường đấy!”
- `npc-ba-hang-nuoc-gossip` *(reaction, 5.16s)*: “Chiều qua tôi thấy con ở buồng Bà Ba lén ra đầu chợ hỏi tìm lão Tự Lãng với bầu rượu nếp.”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Canh ba mưa to, tôi dọn hàng muộn nên nhớ.”
- *(Lời khai 2)* “Từ đây trông sang chỉ thấy bóng người, ai mà dám chắc là ai.”
- *(Phản ứng khi nhắc `clue-vet-mau-ao-chi`)* “Chén mẻ men xanh thì hàng nào chả có. Anh nhìn tôi làm gì?”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Ối giời ơi... bác Chí đấy ư?! Cả làng đang khua mõ ầm ĩ bảo bác đâm chết cậu Lý Cường ở Nhà Ngang cuối vườn chuối nhà Cụ Bá, hạn đúng ba ngày bảy mươi hai tiếng lính trên huyện về là đóng gông giải đi đấy!”
- *(Lượt 2)* “Chiều hôm qua tôi thấy cậu Lý Cường ghé tiệm Thầy Lang Ký ngay dãy chợ này cắt thang thuốc bổ thận đem về dinh, lúc sau lại thấy con ở buồng Bà Ba lén ra đầu chợ hỏi tìm lão Tự Lãng với bầu rượu nếp!”
- *(Lượt 3)* “Bác muốn sống thì đừng để tuần đinh tóm được khi trong vạt áo đang giấu đồ nhà Cụ Bá — hễ vớ được vật gì phải mang về Lò Gạch Cũ cất giấu ngay đi!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Ối giời đất ơi... thằng Chí Phèo mới ở tù về! Nửa đêm đầu trọc mặt sẹo lù lù bước ra từ màn sương làm tôi rụng rời cả đôi quang gánh dứa chín đây này — tôi lạy anh, tôi không nợ nần gì anh đâu!”
- *(Bản 3D · Lượt 2)* “Tôi nói thật cho anh biết, quãng đầu canh hai lúc anh đã say khướt ngoài bãi bồi, chính mắt tôi thấy hai bóng người bịt khăn đen từ phía Đại Đình rẽ gấp xuống lối mòn Lò Gạch Cũ, đánh rơi cả chiếc nút lá chuối sặc mùi thạch tín dưới chõng hàng nước đằng kia kìa!”

**E. Khai dối, Thú nhận khi bị chất vấn & Phản bác (`mysteryDeductionSystem.js`):**
- **Lời khai ban đầu / khai dối:** “Ối dào, tối qua trời chuyển lạnh tôi dọn chõng tắt bếp từ sớm, cả ngày chẳng bán giọt rượu nếp nào cho người trong Dinh Cụ Bá hay lão Tự Lãng đâu bác Chí ơi!”
- **Lời thú nhận khi bị bẻ gãy ngoại phạm:** Bà hàng nước ngó ra đầu ngõ. “Chén sành ấy đi cùng vò rượu nhà tôi. Người trả tiền che mặt, còn người đến lấy là Tự Lãng.”
- **Phản ứng khi Chí đưa nhầm chứng cứ:** Bà Hàng Nước bĩu môi phẩy quạt nan: “Bác Chí say quá hóa lẫn rồi, đưa cái thứ chẳng liên quan gì tới quán chè chén của tôi ra làm chi!” (+12% Nghi Ngờ)
- **Lời phản pháo nếu bị buộc tội oan giữa sân đình:** Cụ Bá Kiến bật cười lạnh lẽo: “Con mụ bán nước chè ngoài Phố Chợ chỉ bán vò rượu trắng cho người đi mua, mụ ấy bước chân vào gần tường rào vườn chuối là đàn chó săn nhà ông đã xé xác từ tám hoánh rồi! Không tìm nổi kẻ ở ngay trong nội viện mà đi đổ vấy cho mụ hàng nước — đóng gông thằng Chí Phèo lại cho ông!”

### 3.12. Bà Bán Rong (`npc-ba-ban-rong`)
- **Vai trò:** Người bán hàng rong gánh chợ đầu đình Vũ Đại
- **Sắc thái giọng:** Nữ gánh hàng rong phố chợ, giọng rao ngân vang pha chút hốt hoảng (`vi-VN-HoaiMyNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ba-ban-rong-greet` *(greeting, 5.98s)*: “Này anh Chí, mua chén trà nóng hay hỏi chuyện chợ thì khẽ thôi, tuần đinh vừa lượn qua đầu đình!”
- `npc-ba-ban-rong-warn` *(warning, 4.97s)*: “Hễ nhặt được tang vật gì nhà cụ Bá thì mang về Lò Gạch cất ngay kẻo bị lục thu!”

### 3.13. Trương Tuần (`npc-truong-tuan`)
- **Vai trò:** Đội Trưởng Tuần Đinh canh đêm Làng Vũ Đại
- **Sắc thái giọng:** Nam quát tháo vang dội, gấp gáp, hung hăng hô hoán truy đuổi (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-truong-tuan-alert` *(alert, 5.54s)*: “Ai lấp ló ngoài bờ rào kia?! Khua mõ lên, thằng Chí Phèo đang trốn quanh đây!”
- `npc-truong-tuan-pursuit` *(pursuit, 4.42s)*: “Đứng lại! Khóa gông gỗ lim nó ngay, đừng để nó chạy thoát!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Cụ Bá còn cho anh thời giờ. Tôi chỉ làm theo lệnh cụ.”
- *(Lời khai 2)* “Lúc tôi đến thì nhà ngang đã chật người. Ai cũng bảo mình đến sau.”

**G. Thoại trong các Kết cục điện ảnh (`endingScenes.js`):**
- *(ending-3-bad (Oan hồn Lò Gạch))* “Khóa gông! Đừng để nó ngoái lại.”

### 3.14. Ông Hành Khất Già (`npc-ong-an-xin`)
- **Vai trò:** Lão ăn xin chống gậy đầu Phố Chợ – Ngã Ba Đình
- **Sắc thái giọng:** Nam già khàn đục, thều thào rụt rè nhưng tinh tường chuyện đêm (`vi-VN-NamMinhNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-ong-an-xin-greet` *(greeting, 8.88s)*: “Cậu Chí đi khẽ thôi! Lão Tự Lãng mọi ngày rách mướp mà đêm qua tự dưng xóc leng keng hai đồng hào bạc trắng!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Đêm ấy lạnh. Tôi nép bên cổng từ lúc chưa mưa.”
- *(Lời khai 2)* “Có người qua, chân đi guốc. Tôi chỉ nghe tiếng thôi.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Cậu Chí đi khẽ thôi! Đàn chó săn thả quanh vườn chuối nhà Cụ Bá mũi thính như ma — cậu có tắt đèn ngồi im trong bụi chuối mà đứng gần bảy tám thước chúng vẫn đánh hơi sủa ầm gọi tuần đinh chạy tới đấy!”
- *(Lượt 2)* “Muốn khóa mõm lũ chó ấy thì phải thủ sẵn nắm cơm nguội trộn mỡ trong túi, ném ra xa cho chúng chúi mũi tranh nhau ăn độ đôi mươi giây rồi lẻn nhanh qua Nhà Ngang với dãy Tả Vu!”
- *(Lượt 3)* “À này... lão thầy cúng Tự Lãng trên Miếu Thổ Thần mọi ngày rách mướp không có xu lẻ uống rượu, thế mà đêm qua tự dưng xóc leng keng hai đồng hào bạc trắng mới tinh trong túi đấy cậu Chí ạ!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Ấy... cậu Chí tha cho lão hành khất già này, lão cũng là phận tứ cố vô thân bị hào lý xua đuổi nằm co ro đầu ngã ba chợ giữa đêm sương giá giống cậu thôi!”
- *(Bản 3D · Lượt 2)* “Lão nằm im trong bóng tối nghe rõ mồn một tiếng giày hạ da của hai bóng đen từ lối mòn Lò Gạch Cũ chạy tắt qua bồn gạch Cây Đa Sân Đình, miệng thì thào: "Cứ đổ vấy hết tội cắt cổ Lý Cường lên đầu thằng Chí mới ra tù là êm chuyện khế ước!"...”
- *(Bản 3D · Lượt 3)* “Chúng giấu mảnh giấy hẹn mật nghị ngay gờ gạch bồn Cây Đa Sân Đình đằng kia kìa — cậu Chí mau qua đó tìm trước khi trời sáng!”

**F. Câu thì thầm & Cảnh báo động trong làng (`npcBrainAndGestures.js`):**
- [Thì thào cảnh báo tuần đinh] Ông Hành Khất (thì thào): Cậu Chí nép vào bóng tối mau! Đèn tuần đinh đang quét tới đầu ngã ba kìa!

### 3.15. Thằng Cò (`npc-thang-co`)
- **Vai trò:** Cậu bé chăn trâu đứng nấp bên Cổng Làng Cây Đa
- **Sắc thái giọng:** Thiếu niên chăn trâu, giọng cao trong, lanh lợi nhưng còn sợ sệt đêm tối (`vi-VN-HoaiMyNeural`)

**A. Thoại lồng tiếng chính thức (`voice-manifest.json`):**
- `npc-thang-co-greet` *(greeting, 6.74s)*: “Chú Chí ơi! Tối qua cháu nấp bờ tre thấy Nhà Ngang sáng đèn mà đàn chó dữ nằm im re không sủa tiếng nào!”

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Cháu nghe tiếng kéo trên sân. Cháu sợ quá, chẳng dám ngó.”
- *(Lời khai 2)* “Mưa tạt qua mái, cháu chẳng ngủ được.”

**C. Thoại chi tiết từ Manifest Làng (`village-manifest.json`):**
- *(Lượt 1)* “Chú Chí ơi! Tối qua cháu đi tìm trâu lạc nấp ngoài bờ tre vườn chuối nhà Cụ Bá từ chập tối Canh Một tới khuya nên cháu biết rõ lắm!”
- *(Lượt 2)* “Suốt từ Canh Một tới trước cơn mưa phùn cuối Canh Ba, trong Nhà Ngang có ánh đèn lập lòe mà cả đàn chó dữ nhà Cụ Bá nằm im re vẫy đuôi chẳng sủa tiếng nào — chắc chắn người ra vào Nhà Ngang lúc ấy là chủ trong dinh!”
- *(Lượt 3)* “Mãi tới lúc mưa phùn đã đổ ướt đẫm cỏ ngoài bờ tường rào mới có một gã đàn ông bên phe ông Đội Tảo mò tới đứng thập thò ngoài tường vườn chuối ngóng vào rồi lại bỏ chạy về Xóm Bắc thôi!”

**D. Thoại kịch bản dự phòng trên mô hình 3D (`npcCharacterSystem.js`):**
- *(Bản 3D · Lượt 1)* “Á... chú Chí đầu trọc! Chú đừng dọa cháu, cháu đứng nép dưới gốc đa Cổng Làng ngóng con trâu lạc từ tối nên cháu thấy chú lúc mới bước chân về làng mà!”
- *(Bản 3D · Lượt 2)* “Lúc chú Chí vừa tu chai rượu vừa lảo đảo đi qua Cổng Làng chưa được bao lâu, có một bóng người cao gầy bịt mặt cầm vật gì sáng loáng bám sát theo gót chú rẽ về phía Lò Gạch Cũ ven sông ấy chú ơi!”
- *(Bản 3D · Lượt 3)* “Bà cháu dặn đêm nay cấm bén mảng gần giếng đình với cổng nhà cụ Bá vì tuần đinh đang vây bắt chú đấy — chú đi trong sương nhớ cúi thấp đầu xuống nhé!”

### 3.16. Cậu Vàng (`npc-cau-vang`)
- **Vai trò:** Nhân vật phụ trong làng

**B. Lời khai nhân chứng & Phản ứng khi Chí mang vật chứng (`discovery.js`):**
- *(Lời khai 1)* “Cậu Vàng nghiêng đầu, khẽ rên một tiếng.”

---

## Phần IV — Kịch bản 4 Hiệp Đối Chất Sân Dinh Cơ Bá Kiến & Phản bác

*(Nguồn: `wwwroot/js/gameplay/mysteryDeductionSystem.js`)*

### Hiệp 1 — Hiệp 1 / 4 — Bẻ Gãy Cáo Buộc "Chí Phèo Say Rượu Đâm Dao Bầu Giết Lý Cường"
- **Người phát ngôn chính:** Cụ Bá Kiến & Trương Tuần *(Đứng trên bậc thềm đá Dinh Cơ chỉ gậy song mây xuống mặt Chí Phèo)*
- **Lời khai trước sân đuốc:** "Thằng Chí Phèo kia! Ông cho mày ba ngày không phải để mày mò tới sân dinh ông cãi chày cãi cối! Đêm qua tuần đinh bắt gặp mày nằm say be bét máu ngay cạnh xác thằng Lý Cường ở Nhà Ngang, con dao bầu của mày còn cắm lút cán giữa ngực nó — không mày đâm thì ma đâm chắc?!"
- **Gợi ý suy luận:** Đập ra bằng chứng pháp y ở Mắt xích 1 chứng minh nhát dao bầu đâm vào xác đã ngừng tim, máu trên áo Chí là vết quệt dàn cảnh và Lý Cường chết ngạt vì trúng độc!
- **Phản ứng vỡ trận (Chí Phèo vỗ ngực cười gằn trước thềm Dinh Cơ Bá Kiến):** "Đâm người sống đang thở mà quanh ngực áo với vách gỗ không có lấy một giọt máu bắn tia hở Cụ Lớn?! Môi với mười đầu móng tay con trai cụ tím đen như quả mồng tơi vì ngạt độc từ đời nào, rồi kẻ giết nó mới chuốc rượu Cà độc dược cho tao gục xuống, quệt ngang một vệt máu lên áo tao rồi lôi xác cứng đờ ra cắm con dao bầu vào ngực để mượn tay quan huyện chém đầu thằng Chí này!"
- **Lời bác bỏ khi Chí đưa sai bằng chứng:** Trương Tuần quát lớn: "Con dao bầu cắm sờ sờ trước ngực Cậu Lý Cường kia kìa, thứ mày lôi ra chẳng bác bỏ được nhát dao ấy!" (Mất 1 ngọn lửa Uy Tín!)

### Hiệp 2 — Hiệp 2 / 4 — Lật Tẩy Thời Gian Tử Vong: Chết Ngửa Trên Phản Từ Canh Một!
- **Người phát ngôn chính:** Cụ Bá Kiến (Tiên Chỉ Làng Vũ Đại) *(Nheo đôi mắt cáo già cố ghìm giọng áp chế)*
- **Lời khai trước sân đuốc:** "Hừ... cứ cho là nó uống nhầm thứ gì đi nữa, thì chính lúc mưa rào cuối Canh Ba đầu Canh Tư nó mới đi xuống Nhà Ngang kiểm tra thóc rồi chạm mặt mày ở đó! Ngoài mày lảng vảng dưới mưa lúc Canh Tư thì làm gì có ai ở Nhà Ngang!"
- **Gợi ý suy luận:** Trình ra bằng chứng ở Mắt xích 2 (đế giày vải khô trước mưa Canh Ba, vết hoen tử thi đóng cứng ở lưng nằm ngửa, hoặc khớp tay co cứng & vệt kéo lê từ phản gỗ)!
- **Phản ứng vỡ trận (Chí Phèo giơ bản ký họa than củi vạch trần bốn canh giờ chênh lệch):** "Đi dưới mưa rào Canh Ba mà đế giày vải khâu chỉ trắng của Lý Cường lại khô cong sạch bùn hở Cụ?! Vén lưng áo nó lên mà xem: xác nằm úp sấp nhưng máu hoen tử thi đã đóng cứng tím bầm dọc sống lưng nằm ngửa trên phản gỗ từ hồi Canh Một, khớp khuỷu tay co cứng đờ kênh khỏi mặt đất, lại còn nguyên vệt bụi kéo lê từ trên phản xuống đất lúc Canh Tư! Lúc tao mò tới thì con trai cụ đã chết cứng từ bốn tiếng trước rồi!"
- **Lời bác bỏ khi Chí đưa sai bằng chứng:** Cụ Bá Kiến đập gậy: "Mày nói suông! Thứ ấy đâu chứng minh được thằng Cường chết từ hồi Canh Một trước cơn mưa!" (Mất 1 ngọn lửa Uy Tín!)

### Hiệp 3 — Hiệp 3 / 4 — Khóa Chặt Vòng Vây Nội Viện: Đàn Chó Câm Lặng & Sợi Tơ Hoa Hiên
- **Người phát ngôn chính:** Trương Tuần (Đội Trưởng Tuần Đinh) *(Cuống quýt chỉ tay ra phía tường rào vườn chuối đổ vấy cho ngoại tộc)*
- **Lời khai trước sân đuốc:** "Bẩm Cụ Lớn! Nếu Cậu Lý Cường bị hạ độc từ Canh Một thì đích thị là đám đàn em thằng Đội Tảo ngoài Xóm Bắc trèo tường vườn chuối lẻn vào bỏ độc rồi! Ngoài bờ cỏ sát tường rào vườn chuối vẫn còn in dấu giày đàn ông lạ rình mò kia kìa!"
- **Gợi ý suy luận:** Đập ra bằng chứng ở Mắt xích 3 loại trừ hoàn toàn người ngoài và chỉ thẳng vào người đàn bà trong nội viện (Đàn chó dữ không sủa, Bã lá ngón tro bếp, hoặc Sợi chỉ tơ màu hoa hiên đã rửa rượu)!
- **Phản ứng vỡ trận (Chí Phèo ném gói bã lá ngón và sợi tơ đỏ cam hoa hiên ra giữa sân gạch):** "Người lạ của Đội Tảo trèo tường vào vườn mà đàn chó săn dữ như cọp của nhà cụ không sủa lấy một tiếng suốt từ Canh Một tới Canh Ba ư?! Độc Lá Ngón không từ ngoài ngõ bay vào đâu — bã rễ Lá Ngón sắc lẫn thang thuốc bổ thận vừa đổ ngay trong đống tro bếp sau nhà cụ đây! Và lúc kẻ sát nhân kéo xác Lý Cường khỏi phản gỗ, cái đinh sắt chân phản đã giật đứt lại sợi tơ tằm Hà Đông nhuộm màu ĐỎ CAM HOA HIÊN độc nhất vô nhị trong buồng khuê dinh họ Bá!"
- **Lời bác bỏ khi Chí đưa sai bằng chứng:** Trương Tuần gân cổ cãi: "Dấu chân người lạ ở ngoài tường rào rành rành kia, chứng cứ của mày chưa khóa được kẻ gây án là người trong dinh!" (Mất 1 ngọn lửa Uy Tín!)

### Hiệp 4 — Hiệp 4 / 4 — Đòn Khích Tướng Cụ Bá & Phơi Bày Bí Mật Buồng Bà Ba
- **Người phát ngôn chính:** Cụ Bá Kiến & Bà Ba Bá Kiến *(Cụ Bá giận tím mặt đứng chắn trước thềm Tả Vu che cho người vợ ba trẻ)*
- **Lời khai trước sân đuốc:** "Câm ngay cái mồm láo xược của mày lại Chí Phèo! Cả đêm hôm ấy con Ba nó ngồi tiêm thuốc phiện hầu ông bên bàn đèn không rời nửa bước, chính mắt ông canh chừng nó tới sáng — đứa nào dám bảo nó lẻn xuống vườn chuối Nhà Ngang?!"
- **Lời lỡ miệng sau khi bị khích tướng:** Cụ Bá Kiến nổi cơn tự ái quát toạc ra: "Mày bảo ông hút thuốc mê mụ lẩm cẩm hả?! Ông còn tỉnh chán! Đúng lúc vừa dứt hồi trống điểm Canh Tư ngoài điếm canh ông choàng mở mắt, chính con Ba còn vén màn bước vào đắp lại chăn gấm cho ông, BÀN CHÂN NÓ CHẠM VÀO CHÂN ÔNG CÒN LẠNH NGẮT NHƯ ĐÁ NƯỚC MƯA kia kìa... Ơ... sao ở trong buồng ấm suốt đêm mà chân lại lạnh cóng nước mưa?!"
- **Gợi ý suy luận:** Giai đoạn A: Tung câu "Chửi & Khích Tướng" xoáy vào chuyện Cụ Bá già lẩm cẩm hút thuốc mê mụ lẫn lộn canh giờ để lão tự hớ lời "bàn chân con Ba lạnh ngắt lúc trống Canh Tư". Giai đoạn B: Đập ra Tẩu thuốc phiện pha nhựa đặc, Đôi guốc mộc kẹt lá chuối hoặc Áo lụa hoa hiên rách & Cuốn Sổ Nợ Gốc!
- **Giai đoạn Khích tướng:** Cụ Bá Kiến đang lấy sĩ diện Tiên chỉ bảo vệ tuyệt đối ngoại phạm cho Bà Ba. Chí Phèo phải tung câu KHÍCH TƯỚNG nào để lão già tự ái buột miệng làm lộ sơ hở chết người?
  - *Phương án `provoke-smash-altar`:* "Ông mà cứ bênh chằm chặp vợ trẻ thì tao rút mảnh sành rạch mặt ăn vạ ngay giữa sân gạch nhà ông đây này!"
  - *Phương án `provoke-canh-tu-opium-confused` (Đúng):* "Hố hố! Cụ Tiên chỉ già lẩm cẩm hút sái thuốc mê mụ hết cả người rồi, trống Canh Hai với Canh Tư còn nghe lẫn, vợ trẻ đi đâu dầm mưa tới sáng mới mò về buồng cũng chẳng hay!"
  - *Phương án `provoke-beg-pardon`:* "Bẩm Cụ Lớn, con trót dại nói càn, xin Cụ nghĩ lại xem tối hôm ấy có lúc nào Cụ ngủ quên chăng..."
- **Phản ứng vỡ trận (Chí Phèo tung đôi guốc kẹt lá chuối và tà áo lụa hoa hiên rách ra sân dinh):** "Chính miệng Cụ Tiên chỉ vừa nói đấy nhé: ở suốt bên bàn đèn ấm sực mà sao lúc trống Canh Tư bàn chân Bà Ba lại LẠNH NGẮT NƯỚC MƯA?! Vì bà ta đã nhồi nhựa anh túc sống gấp ba vào bầu tẩu thuốc phiện cho Cụ ngủ mê từ Canh Một tới Canh Tư! Sau khi pha Lá Ngón giết Lý Cường từ đầu tối để đoạt lại Cuốn Sổ Nợ Gốc và bức thư tống tình giấu dưới hũ gạo, cuối Canh Ba bà ta thuê Tự Lãng hai hào bạc lừa tao xuống uống rượu mê, rồi đội mưa lội vườn chuối xuống kéo xác cắm dao — kẽ đôi guốc mộc còn kẹt lá chuối mục và đáy rương buồng Bà Ba vẫn giấu nguyên tà áo lụa hoa hiên rách gấu đẫm máu Lý Cường đây!"
- **Lời bác bỏ khi Chí đưa sai bằng chứng:** Bà Ba nức nở chối biến: "Chân em lạnh chỉ vì đứng tựa cửa sổ nghe mưa thôi, chứng cứ anh đưa ra không buộc tội được em!" (Mất 1 ngọn lửa Uy Tín!)

### Phản bác Chứng cứ Giả / Bẫy điều tra (`MYSTERY_RED_HERRING_REBUTTALS`)

- **`clue-don-thuoc-lang-ky` (Chí Phèo lắc đầu gạt tờ giấy than):** Thang thuốc bổ thận gốc ở tiệm Thầy Lang Ký toàn vị thuốc lành tính, chỉ dùng để loại trừ thầy lang khỏi diện tình nghi thôi — độc Lá Ngón thực sự nằm ở đống tro bếp nhà Bá Kiến kìa!
- **`clue-dong-bac-tu-lang` (Chí Phèo nhíu mày nhìn nét phác hai hào bạc):** Lão Tự Lãng chỉ tham hai hào bạc thơm mùi phấn đàn bà mà truyền lời nhắn ma dụ tao vào bẫy thôi! Ghép lão thầy cúng già ấy vào mắt xích sát thủ là lệch hướng rồi!
- **`clue-dau-chan-doi-tao` (Chí Phèo buộc dây đay xám, nhíu mày gợn nghi):** Dấu chân đàn em Đội Tảo dừng ở bờ cỏ BÊN NGOÀI tường rào, rêu trên đỉnh tường còn nguyên mà đàn chó dữ trong vườn cũng chẳng sủa... Buộc tạm giả thuyết này coi chừng sập bẫy trước mặt Cụ Bá!
- **`clue-goi-ba-lao-hac` (Chí Phèo vân vê sợi dây đay xám đầy ái ngại):** Gói bả chó dưới chõng Lão Hạc là thạch tín gây nôn thốc máu tươi, đằng này thằng Lý Cường nằm ngửa tím môi êm ru không một vết nôn... Nối Lão Hạc vào đây e là hàm oan người già đấy!
- **`clue-sach-duoc-ong-giao` (Chí Phèo nheo mắt nhìn nét chữ nho trên tường gạch):** Ông Giáo biết sách độc thảo thật, nhưng người ngoài mò vào vườn chuối sao lũ chó dữ nhà lão Bá không xé xác? Giả thuyết này vẫn hở sườn nặng lắm!
- **`clue-vet-keo-ben-do` (Chí Phèo khịt mũi ngẫm nghĩ bên vách lò):** Mái chèo Lão Lái Đò nồng mùi nhựa sú xảm thuyền chứ chẳng phải mùi máu tanh, vệt kéo lại có lúc mưa Canh Ba sau khi thằng Cường chết cứng từ đời nào...
- **`clue-vo-dao-hau-cung` (Chí Phèo gõ khớp tay lên viên gạch ám khói):** Ông Từ mất con dao bầu tế đình thật, nhưng nhát dao ấy đâm vào cái xác đã ngừng tim từ bốn tiếng trước! Cứ khóa tạm dây xám, nhưng coi chừng bắt nhầm người giữ dao!
- **`silk-thread:unwashed` (Chí Phèo nheo mắt soi sợi chỉ đen trên tường gạch):** Sợi chỉ gỡ ở đinh sắt chân phản gỗ vẫn còn bết đặc máu khô đen kịt, chưa rõ là chỉ vải nâu hay tơ lụa màu gì! Hãy bấm [Đổ rượu trắng rửa sợi chỉ máu] trong bảng khám nghiệm để lộ sắc tơ thật!

### Phản bác khi Bản Cáo Trạng Bà Ba điền sai chi tiết pháp y (`mysteryDeductionSystem.js`)
- **Bà Ba Bá Kiến:** “Thằng Chí Phèo điên rồ nói năng tiền hậu bất nhất Cụ Lớn kìa! `<các chi tiết mâu thuẫn về hung khí / thời điểm / động cơ>`! Cáo trạng tự mâu thuẫn thế này thì đóng gông nó giải lên huyện thôi!”

---

## Phần V — Sự kiện Phân nhánh, Phản hồi Hệ thống & Lời Thì thầm Chung

### 5.1. Sự kiện Phân nhánh (`storyBranchSystem.js`)
- **Chiếc khăn của Thị:** Một tên tuần đinh thả chiếc khăn xuống trước mặt Chí. “Đưa sổ đây. Tao thả nó.”
  - *Lựa chọn 1:* Đưa sổ cho hắn
  - *Lựa chọn 2:* Giấu sổ vào vạt áo

### 5.2. Thoại phản ứng đặc biệt khi chất vấn / điều tra (`mysteryDeductionSystem.js`)
- **Thầy Lang Ký (khi Nghi ngờ quá cao và chưa đút lót):** Thầy Lang Ký nhìn quanh rồi cài then cửa. “Người ta đồn về anh nhiều quá. Tôi còn phải làm ăn.”
- **Nhân chứng từ chối trả lời tiếp sau khi hỏi sai chủ đề:** “Tôi nói hết rồi. Đừng hỏi lại nữa.”
- **Nhân chứng bác bỏ hai chứng cứ không liên quan:** “Chuyện này với chuyện kia thì liên quan gì? Thôi, tôi còn việc.”
- **Cụ Bá Kiến (khi không có bằng chứng):** Cụ Bá lắc đầu. “Mày lấy gì làm bằng?”

### 5.3. Lời dẫn Trống Cái Đại Đình (`stealthPursuitSystem.js`)
- **Trống Cái Đại Đình Vũ Đại:** “TÙNG! TÙNG! TÙNG! Ba hồi trống đại đình vang rền khắp Làng Vũ Đại, phơi bày bộ khế ước máu và kẻ chủ mưu cắt cổ Lý Cường!”

### 5.4. Các câu thì thầm / hô hoán dùng chung cho dân làng (`npcBrainAndGestures.js`)
- [Dân làng hoảng sợ khi bị phát hiện] <Tên nhân vật>: Ối làng nước ơi! Thằng Chí Phèo chạy đằng này!
- [Dân làng run rẩy khi Chí cầm đèn sáng] <Tên nhân vật> (run rẩy): Ối giời ơi anh Chí... xin anh hạ đèn [F] đi khẽ thôi kẻo tuần đinh nghe thấy!
- [Nhân chứng trẻ / dân làng nhắc cúi thấp] <Tên nhân vật> (thì thào): Chú Chí cúi thấp xuống [C]! Ánh đèn tuần đinh đang rọi tới kìa!
- [Phản ứng động chung khi có tuần đinh] Khẽ thôi… có tiếng chân ngoài ngõ!
