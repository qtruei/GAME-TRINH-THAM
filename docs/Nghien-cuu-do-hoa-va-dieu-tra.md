# Vũ Đại Kỳ Án · Bốn nguồn tham khảo cho bản điện thoại

## Quyết định đề xuất

Giữ Three.js, Razor và HUD hiện có. Ưu tiên quyền tự suy luận của người chơi, sau đó giảm việc thừa trong vòng lặp và làm ánh đèn nhất quán. Chỉ thử sản xuất thêm mô hình khi có đạo cụ thực sự thiếu. Đây là nghiên cứu trên mã nguồn hiện tại, gồm cả sửa đổi FPS cục bộ sau commit dde0559.

| Thứ tự | Việc thử | Giá trị | Điều kiện để giữ |
|---|---|---|---|
| 1 | Chọn ba vật chứng từ nhóm nối dây | Tránh điền sai ý người chơi | Không âm thầm bỏ thẻ hay ghi đè bản nháp |
| 2 | Tách dữ liệu cần cho từng khung hình | Giảm cấp phát khi đi trong làng | P95 ổn định hơn trên máy yếu, không làm chậm cập nhật truy đuổi |
| 3 | Một nguồn dao động cho đèn dầu | Lửa, chụp kính và ánh hắt cùng nhịp | Giữ độ sáng trung bình và khả năng đọc vật chứng |
| 4 | Một đạo cụ GLB thử nghiệm | Kiểm tra chất lượng tạo hình và công sửa | Đạt ngân sách tương đương đạo cụ sẵn có và rõ nguồn gốc |

## 1. Game UI Database và cách người chơi lập luận

Theo [phỏng vấn về Game UI Database 2.0](https://www.gamedeveloper.com/design/game-ui-database-relaunches-with-new-features-video-support-and-over-55-000-screenshots), có thể lọc theo loại màn hình, điều khiển, chất liệu và thành phần HUD. Trang gốc chặn truy cập tự động. Các nhận xét dưới đây dựa trên giao diện của dự án. Khi tìm mẫu, nên chọn cùng tác vụ và kiểu điều khiển, xem cả lúc vào, thao tác và thoát. Tránh đánh giá theo ảnh tĩnh đẹp nhất.

**Lỗi chuyển từ dây đỏ sang mắt xích.** Trong [mobileBoard.js](../wwwroot/js/ui/mobileBoard.js), group() duyệt cả cụm liên thông rồi lọc theo danh sách vật chứng. Trong [mobileWall.js](../wwwroot/js/ui/mobileWall.js), nút dùng ký họa lấy group[i] cho ba ô. Nếu nối bốn thẻ qua cùng một nghi phạm, thẻ thứ tư theo danh sách sẽ bị bỏ qua dù người chơi vừa chọn nó. Nhóm hai thẻ còn có thể xóa lựa chọn thứ ba đang có.

**Tình huống thử.** Nối đôi giày, dao bầu, giá dao và áo qua một chân dung. Chạm Đối chiếu. Hiện bốn hình thu nhỏ, tên ngắn và số đã chọn. Cho người chơi tự chọn tối đa ba. Trên màn hình 568×320, dùng một hàng cuộn ngang, cố định nút Trở lại và Dùng lựa chọn. Nếu đang có bản nháp, chỉ thay phần người chơi xác nhận. Giữ vị trí và tỉ lệ thu phóng của tường khi quay lại. Màu đỏ biểu thị dây do Chí nối, con dấu riêng biểu thị kết luận đã kiểm chứng. Không tự tô sáng đáp án hoặc gợi ý người đáng nghi.

| Tác vụ | Điểm cần quan sát | Tiêu chí thử |
|---|---|---|
| Khám nghiệm | Bàn tay che chi tiết vừa chạm | Ghi nhận hiện bên cạnh ảnh, chụm hai ngón không chọn nhầm |
| Đọc lời khai | Dễ quên đang xem ai khi cuộn | Tên và hành động đóng dấu luôn gắn với người đang chọn |
| Đối chiếu | Nhóm có 0, 1, 2, 3, 4 và 6 vật chứng | Không mất thẻ, không điền trùng, hủy giữ bản nháp |
| Buộc tội | Dễ nhầm đổi dấu với kết thúc ván | Phân biệt lựa chọn tạm và hành động ra sân đối chất |

## 2. React Three Fiber và hiệu năng

[React Three Fiber](https://github.com/pmndrs/react-three-fiber) là trình kết xuất Three.js cho React. [Tài liệu hiệu năng](https://r3f.docs.pmnd.rs/advanced/scaling-performance) và [các lỗi thường gặp](https://r3f.docs.pmnd.rs/advanced/pitfalls) có giá trị ngay với JavaScript hiện tại. Chuyển cả game sang React sẽ thêm công tích hợp vòng đời cảnh, camera, sự kiện chạm và âm thanh, chưa có số đo chứng minh lợi ích.

- [assetLoader.js](../wwwroot/js/infrastructure/assetLoader.js) đã có cache, Meshopt, KTX2 và InstancedMesh. [villageArtConfig.js](../wwwroot/js/config/villageArtConfig.js) chia khu vực 16 m. Khi thử gom thêm chum, sọt hoặc cây cùng vật liệu, đo số lần vẽ lẫn số tam giác trong tầm nhìn. Gộp cả làng có thể khiến đối tượng khuất vẫn được vẽ. Xem [hướng dẫn Three.js](https://threejs.org/manual/pages/optimize-lots-of-objects.html).
- [main.js](../wwwroot/js/main.js) đã giữ nền dưới các bảng tĩnh và thay đổi độ phân giải theo thời gian khung hình. Duy trì vẽ liên tục cho NPC, đèn, mưa và truy đuổi. Khi đổi kích thước màn hình hoặc khôi phục WebGL phải vẽ lại nền ít nhất một lần.
- Điểm cần đo tiếp là getMysteryStateSnapshot() gọi getState() trong [mysteryDeductionSystem.js](../wwwroot/js/gameplay/mysteryDeductionSystem.js). Mỗi lần có thể dựng lại tập hợp, bản nháp, nghi phạm và cáo trạng. Đề xuất đọc riêng sinh tồn mỗi khung, chỉ dựng lại dữ liệu vụ án khi nhặt đồ, làm thí nghiệm, hỏi nhân chứng, thay giả thuyết, tải hoặc đặt lại ván. Đối chiếu cùng chuỗi thao tác trước khi bỏ đường đọc cũ. Không trì hoãn chuyển trạng thái bị phát hiện.
- [mobileBoard.js](../wwwroot/js/ui/mobileBoard.js) đang tạo lại các đường SVG khi kéo. Thử lưu đường theo hai đầu mút, cập nhật thuộc tính d của các dây chạm thẻ đang kéo một lần mỗi requestAnimationFrame. Chỉ ghi bản lưu khi thay đổi bố cục, liên kết hoặc kết thúc thao tác thu phóng. Đo với 9 người, 19 vật chứng và 30 dây tự nối.

## 3. TRELLIS và ngân sách mô hình

[Bài nghiên cứu](https://microsoft.github.io/TRELLIS/) trình bày biểu diễn 3D có thể giải mã thành nhiều dạng. Với game này, đầu ra phù hợp nhất là mesh có texture dưới dạng GLB. [Kho TRELLIS gốc](https://github.com/microsoft/TRELLIS) nêu cấu hình thử nghiệm Linux, NVIDIA từ 16 GB. Máy Windows với RX 6700 XT dùng trong lần đo trước nằm ngoài cấu hình đó. Chỉ đề xuất dùng ngoại tuyến trên máy phù hợp, chưa tải trọng số hoặc gửi hình ra ngoài. Kiểm tra giấy phép mô hình, từng mô-đun phụ và quyền với ảnh đầu vào.

Đã đọc JSON trong 130 GLB bằng [audit-models.mjs](../Tools/audit-models.mjs). Chạy lại từ thư mục dự án bằng `node Tools/audit-models.mjs` hoặc thêm `--json`. Mỗi định nghĩa mesh tính một lần. Số dưới đây không phải số tam giác render trong từng khung hoặc dung lượng VRAM. Hai cột nén đếm tệp khai báo extension.

| Thư mục | GLB | Meshopt | BasisU | Trung vị tam giác | Lớn nhất |
|---|---:|---:|---:|---:|---:|
| custom | 73 | 72 | 61 | 7.616 | 49.756 |
| web | 57 | 57 | 56 | 1.649 | 2.665 |

**Thử một chiếc giỏ tre đan bị sứt vành**, dùng ảnh tự chụp. Kiểm tra trước xem kho đã có vật thay thế chưa. So sánh với cách dựng thủ công cùng thời lượng. Xem cả mặt đáy, quai, bề dày, hướng đan và ánh sáng bị in vào texture. Dùng Blender sửa lưới, chuẩn tỉ lệ, pivot, UV, tạo va chạm đơn giản, bake chi tiết nhỏ vào normal map. Xuất GLB, nén Meshopt và KTX2, kiểm tra trong ánh đèn lẫn trời mưa. Mốc thử cho bản đặt ngoài cảnh là 1.000–2.000 tam giác, một primitive, texture 512 và khoảng 100–300 KiB. Đây là ngân sách đề xuất dựa vào bát gỗ 950 tam giác và bình gốm 1.650 tam giác, không phải yêu cầu của TRELLIS.

Tránh giao chi tiết quyết định đáp án cho mô hình sinh tự động. Đế giày khô, đường chỉ và dấu máu phải khớp giữa vật thể, ký họa 640×400, vùng chạm trong [mobilePlate.js](../wwwroot/js/ui/mobilePlate.js) và lời khai. Nếu chi phí chỉnh lưới cao hơn dựng tay hoặc họa tiết sai bối cảnh thì dừng thử.

## 4. Shadertoy và ánh sáng

Trang gốc không mở được trong công cụ nghiên cứu. Dùng [hướng dẫn tích hợp của Three.js](https://threejs.org/manual/pages/shadertoy.html) và [nội suy nhiễu](https://thebookofshaders.com/11/?lan=en) để đánh giá kỹ thuật. Không đưa shader cộng đồng vào dự án khi chưa kiểm tra giấy phép cụ thể.

**Đèn dầu.** [playerLanternRig.js](../wwwroot/js/world/systems/playerLanternRig.js) dùng hai cặp tần số khác nhau cho chụp kính và ánh hắt. Thử tạo một giá trị dao động theo thời gian ở CPU, nội suy mượt giữa các mẫu ngẫu nhiên cố định, rồi truyền cùng giá trị cho đèn rọi, đèn phụ, chụp kính và luồng sáng. Dùng nhiễu chậm cho cường độ, nhiễu nhanh biên độ thấp cho mép lửa. Giữ nguyên bán kính phát hiện và mức sáng trung bình. Giảm biên độ khi người chơi bật giảm chuyển động.

**Mưa và mặt sân.** Dùng mặt nạ độ ướt trong vật liệu sân, vệt gợn theo tọa độ thế giới để không trượt khi xoay camera. Ưu tiên biến thiên độ nhám và phản sáng gần đèn. Không phủ hạt mưa lên HUD hay giấy ghi chú. Chế độ nhẹ thử chỉ đổi độ nhám, chế độ cao mới thêm gợn. Không thêm một lượt hậu kỳ toàn màn hình chỉ để làm ướt vài viên gạch.

**Khi chuyển công thức GLSL.** Ánh xạ iTime sang thời gian của game, iResolution sang kích thước render target thực sau đổi độ phân giải, xác định rõ không gian màu và thứ tự tone mapping. [filmicPostShader.js](../wwwroot/js/world/shaders/filmicPostShader.js) đã có hạt phim và hiệu ứng say. Tránh chồng thêm cùng hiệu ứng. Dùng vật liệu giấy tĩnh cho sổ để giữ lợi ích ngừng vẽ nền.

## Kiểm chứng trước khi phát hành

1. Đo cùng bản lưu, vị trí, hướng nhìn, mức đèn, độ phân giải thực và chất lượng. Chạy xen kẽ A/B ít nhất ba lần, làm nóng trước khi lấy mẫu. Tách cảnh Nhà Ngang, sân đình, đuổi bắt và mở bảng. Ghi trung vị, P95 thời gian khung, số lần vẽ và lần khựng dài. Đo thêm sau 10 phút trên điện thoại thật.
2. Mốc đề xuất là P95 dưới 33,3 ms ở cấu hình 30 FPS hoặc 16,7 ms ở 60 FPS. Với bảng tĩnh đo độ trễ chạm, số lượt vẽ 3D nền và nút bị khuất thay vì chỉ nhìn FPS trình duyệt.
3. Thử 568×320 và 820×358, có thanh địa chỉ, bật giảm chuyển động, đổi hướng ngang dọc, quay lại từ nền. Tải lại sau ghi sổ, đổi dấu và gỡ dây. Chạy `node Tools/story.test.mjs` để kiểm tra logic, sau đó chơi thử các thao tác vì bài kiểm thử logic không đo giao diện.
