# Đợt 2–8 · So sánh hiệu năng Làng Vũ Đại

Đo trên nhánh `perf/phase-1-baseline`, so với [đợt 1](phase1.md). Mốc đầu edf6d36, mốc game cuối 4ab3a00. Các thay đổi chưa commit có từ trước vẫn hiện diện trong cả hai cây đo, không đưa vào commit đợt này. Checkout riêng nhánh sẽ thiếu các tệp đó. Không triển khai lên môi trường thật.

## Kết quả chính

- Bản tĩnh từ 298 421 496 B (655 tệp) còn 290 826 004 B (642 tệp), giảm 7 595 492 B, khoảng 2,55%. Riêng lọc thư viện giảm 7 586 434 B. wwwroot từ 227 072 055 xuống 227 062 977 B. Dung lượng gói chưa nén khác lưu lượng tải game.
- Cùng điểm nhìn dinh Bá Kiến giảm 4 lượt vẽ cảnh và 1 772 tam giác ở mỗi cấu hình. Bản tĩnh không gọi ba API MVC, hết ba phản hồi 404 của mốc đầu.
- Thời gian sẵn sàng trung vị giảm trong cả bốn nhóm. Lượt PC đầu vẫn mất 12,26 giây trên MVC và 12,34 giây trên bản tĩnh. Cần tách lượt lạnh và lượt ấm khi đánh giá thêm. FPS ở nhiều lượt sát 180. Không quy toàn bộ chênh lệch cho mã mới.
- Heap PC tĩnh tăng từ 301,1 lên 396,2 MiB theo trung vị. Các khoảng đo chồng lấn. Ba nhóm khác giảm. Chưa đủ dữ liệu kết luận giảm RAM hoặc loại hết rò rỉ.

## Các đợt

| Đợt | Commit | Thay đổi và kiểm chứng |
|---|---|---|
| 2 | 334aa77 | Bỏ 4 hàm cục bộ không còn nơi gọi, giảm 12 409 B ở main.js. Không xóa cache Python hay bản sao lưu ngoài Git. |
| 3 | 0fbe948 | Lọc 13 JS/WASM của Draco, Ammo và Rhino khỏi gói khi không thấy phụ thuộc. So SHA-256 với bản giữ nguyên vendor. Dùng CF_KEEP_VENDOR=1 nếu dùng URL ghép động hoặc cấu hình từ xa. Có đếm byte toàn cây. |
| 4 | eb0d27b | Thu gọn vùng bao kiến trúc tĩnh và thu instance bị xóa về tâm sector với scale 0 thay cho tọa độ -999. Kiểm tra hình học 9 GLB, 35/68 vùng bao thu nhỏ. Không giảm độ chi tiết mô hình. |
| 5 | f4d1ac4 | Bỏ lượt vẽ khi khói ngoài tầm hoặc tắt và khi đom đóm đã mờ hoàn toàn trên cao. Giữ nhịp bóng đèn vì cờ chuyển động hiện chỉ xét cửa, chưa bao gồm mọi NPC. |
| 6 | 97e7863 | Preload module, đánh dấu HTML tĩnh lúc build, thu hồi listener và renderer khi thoát. MVC tiếp tục đọc API. |
| 7 | 4ab3a00 | Gom cập nhật giao diện joystick mỗi khung, giữ tính toán đầu vào đồng bộ. Khi p50 >25 ms kéo dài ở thiết bị cảm ứng, bước điều chỉnh giảm 0,14 thay vì 0,08. Giữ sàn 0,72. Chưa đo được nhánh quá tải trên điện thoại thật. |
| 8 | Báo cáo này | 84/84 kiểm thử Node đạt, Release 0 lỗi và 0 cảnh báo. CI kiểm tra 57 module JS, 6 CSS, 3 JSON, 642 tệp tĩnh, tệp lớn nhất 8,36 MiB. |

Mỗi đợt 2–7 đã dựng và mở bản tĩnh riêng trên cấu hình cảm ứng. Đợt cuối kiểm tra thêm cả PC và cảm ứng qua Chrome. Cần điều khiển nhận chuỗi 12 lần kéo và trở về giữa khi thả. Kích hoạt mở đầu, chuyển qua ba góc nhìn, kiểm tra cảnh chất vấn, đóng dấu, lái đò đều vào trạng thái phát. Sau khi hủy rồi tạo lại phiên, mỗi cấu hình vẫn có 25 manh mối, 15 NPC, 36 cửa và 315 thực thể. Đây là kiểm tra khởi chạy và trạng thái, chưa xem trọn từng cảnh hoặc kiểm tra hình ảnh từng khung.

## Dữ liệu đầy đủ

Trung vị [min–max] mỗi nhóm 3 lượt, mỗi lượt 5 giây sau 4 giây ổn định. Cùng Chrome, Playwright và RX 6700 XT theo phương pháp đợt 1. PC 1280×720 Cinematic, mô phỏng cảm ứng 844×390 Light. FPS tính trên lệnh dựng hoàn tất của game. Không đo màn hình vật lý, GPU điện thoại, kết nối CDN, tổng RAM, VRAM hoặc phiên chơi dài. So cùng cấu hình qua hai đợt vì hai viewport có góc nhìn khác nhau.

| Tệp | Cấu hình | Load ms | Ready ms | FPS dựng | 1% low | p95 ms | Lượt vẽ | Tam giác | Heap MiB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| BaoCao/phase1-mvc.json | pc | 267,3 [245,4–305,1] | 5.433,6 [5.219,6–12.764,4] | 175,5 [174,9–178,8] | 107 [101–107,5] | 7,4 [7–7,6] | 216 | 549.763 | 463,5 [314,2–488,9] |
| BaoCao/phase1-mvc.json | touch-emulated | 239,6 [226,7–257,1] | 6.837,2 [6.528,4–7.002,9] | 153,3 [142,3–176,4] | 93,9 [60,1–102,6] | 8,5 [7,5–11] | 335 | 598.623 | 413,2 [305,9–494,9] |
| BaoCao/phase1-cf.json | pc | 310,6 [243,6–522,3] | 4.980,8 [4.410,7–13.995,3] | 166,8 [158,1–172,7] | 91,6 [69,7–95,4] | 8 [7,9–9,8] | 216 | 549.763 | 301,1 [300,3–510,8] |
| BaoCao/phase1-cf.json | touch-emulated | 286,7 [254–292,8] | 6.316 [5.886,2–7.350,3] | 171,6 [170,6–178,8] | 85,8 [74,4–106,8] | 8,1 [6,8–8,3] | 335 | 598.623 | 426,7 [370,8–452,2] |
| BaoCao/phase8-mvc.json | pc | 175,1 [170,6–211,1] | 4.416,4 [4.399–12.259,2] | 179,6 [179–180,1] | 121,1 [110,2–127,3] | 6,6 [6,5–6,6] | 212 | 547.991 | 349 [325,8–375,1] |
| BaoCao/phase8-mvc.json | touch-emulated | 200,5 [176,4–222,4] | 5.677,3 [5.675,9–6.020,8] | 178 [177,4–180] | 112,5 [108,3–123,1] | 6,8 [6,5–6,9] | 331 | 596.851 | 378,7 [331,9–380,4] |
| BaoCao/phase8-cf.json | pc | 227 [193,8–417,1] | 4.119,4 [4.110–12.342,7] | 179,4 [179,2–180] | 117,3 [111,9–123,1] | 6,5 [6,4–6,6] | 212 | 547.991 | 396,2 [319,1–463,9] |
| BaoCao/phase8-cf.json | touch-emulated | 198,1 [196,7–241,4] | 5.459,3 [5.436,8–6.232,6] | 180 [179–180] | 124,7 [121,1–125,2] | 6,6 [6,5–6,7] | 331 | 596.851 | 405,6 [384,7–437,2] |

## Tái lập

Dùng hướng dẫn [đợt 1](phase1.md) với thư mục đối chứng mới, cổng MVC 5391 và tĩnh 5392. Gói đo cuối nằm ở `obj/phase-test-run/dist-cf`, giữ nguyên dist-cf cũ. Chỉ thêm tiền tố static: cho tệp cũ có đúng 3 phản hồi 404 dự kiến. Các lệnh đo dùng tên đầu ra mới.

```powershell
node --test --test-isolation=none Tools/*.test.mjs Tools/Props/*.test.mjs
node Tools/measure-baseline.cjs http://127.0.0.1:5391/ new-mvc.json 3
node Tools/measure-baseline.cjs http://127.0.0.1:5392/ new-cf.json 3
node Tools/summarize-baseline.cjs BaoCao/phase1-mvc.json static:BaoCao/phase1-cf.json new-mvc.json new-cf.json
node Tools/smoke-perf.cjs http://127.0.0.1:5392/
```
