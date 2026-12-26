# Vũ Đại Kỳ Án · Đối chiếu mã nguồn R3F và TRELLIS

Nghiên cứu bổ sung cho [báo cáo đồ họa và điều tra](Nghien-cuu-do-hoa-va-dieu-tra.md). Bản sao Git nằm trong thư mục riêng `.references` của máy phát triển. Các liên kết bên dưới cố định theo commit để người khác có thể đối chiếu mà không cần bản sao cục bộ.

## Phát hiện trong kho game

So SHA-256 của 130 GLB ngay dưới hai thư mục custom và web cho 128 nội dung riêng. Hai cặp sau giống từng byte. Tổng kích thước hai bản trùng là 898.020 byte trên đĩa. Chưa đo số byte tải qua mạng hay mức sử dụng GPU của từng cảnh.

| Cặp trong wwwroot/models/web | Hướng xử lý |
|---|---|
| web_thung_may_dan.glb và web_thung_may_sau.glb | Thử tạo riêng dáng sâu lòng. Giữ nguyên khóa deepBasket và chiều cao mục tiêu khi so sánh |
| web_ghe_dau_cho_que.glb và web_ghe_xep_go_moc.glb | Kiểm tra xem hai vai trò có cần dáng khác nhau. Nếu dùng cùng một dáng thì cho hai khóa dùng chung tài nguyên |

[vietnameseArchitecture.js](../wwwroot/js/world/vietnameseArchitecture.js) đặt hai thúng cạnh nhau ở các dòng 1878–1880. Cùng dữ liệu có thể cho hình khác do tỉ lệ, hướng và ánh sáng. Chưa nên xóa tệp vì còn đường dẫn trong trình dựng cảnh.

## 1. React Three Fiber · Khi nào cần vẽ lại?

Đọc [loop.ts](https://github.com/pmndrs/react-three-fiber/blob/d23a8b4b6415ba8df3516a37d379c076c5343e28/packages/fiber/src/core/loop.ts#L57-L169). Ở chế độ demand, một yêu cầu cập nhật đơn lẻ đặt số khung còn lại thành 1. Yêu cầu ngay trong callback đặt thành 2 vì chính lượt đang chạy sẽ trừ 1. Yêu cầu nhiều khung có đường xử lý khác. Vòng lặp chỉ dừng khi mọi gốc đều hết việc.

Đã chạy trực tiếp hàm trong loop.ts bằng Node 26, bỏ khai báo kiểu và thay danh sách gốc, clock, requestAnimationFrame cùng gl.render bằng bộ đếm. Một gốc đang hoạt động, chế độ demand, không dùng XR. Đây là phép thử cơ chế lập lịch, không đo tốc độ GPU.

| Kích thích | Callback khung hình | Lần gọi render mặc định | Hàng đợi còn lại |
|---|---:|---:|---:|
| 100 lần invalidate trước cùng một nhịp | 1 | 1 | 0 |
| Yêu cầu thêm một khung từ bên trong lượt đầu | 2 | 2 | 0 |
| Một lượt với internal.priority bằng 1 | 1 | 0 | 0 |

**Điểm khác của game.** [main.js](../wwwroot/js/main.js) đặt lịch animate trước khi kiểm tra retainedSheet. Bản tối ưu hiện có tránh vẽ lại nền dưới bảng tĩnh nhưng callback vẫn thức theo màn hình. Khi đặt lịch theo nhu cầu, cần đánh thức lại từ mọi đường thoát, kể cả đóng bằng phím, nút chạm, chuyển từ sổ sang vật chứng và khôi phục ngữ cảnh WebGL. Nếu bỏ sót một đường thoát, người chơi thấy cảnh đứng yên. Chỉ triển khai nếu đo thấy lợi ích rõ trên điện thoại.

| Trạng thái | Cách cập nhật đề xuất | Điều kiện thử |
|---|---|---|
| Di chuyển, cắt cảnh, NPC đang nói | Duy trì nhịp dựng hình và một chủ sở hữu composer | Camera trả về đúng hướng khi đóng thoại |
| Mở tường | Chờ chuyển động camera kết thúc, giữ một ảnh nền | Kéo dây không gọi WebGL của làng |
| Đọc sổ, xem ký họa | Chỉ cập nhật DOM, vẽ lại nền khi kích thước hay bối cảnh thay đổi | Xoay máy hai lần rồi đóng, không có khung đen |
| Về game | Đặt lại mốc tính delta và mẫu đo độ phân giải | Đứng đọc 60 giây không làm nhân vật nhảy vị trí |

**Áp dụng trước cho bảng dây.** [mobileBoard.js](../wwwroot/js/ui/mobileBoard.js) dựng lại toàn bộ đường SVG trong draw khi kéo thẻ. Lưu path theo cặp ID và chỉ mục các dây kề mỗi thẻ. pointermove ghi tọa độ mới nhất, chỉ đặt một callback nếu chưa có lịch. Callback cập nhật transform và các dây kề. pointerup phải áp dụng tọa độ cuối trước khi kiểm tra đổi chỗ và lưu. Khi đổi chỗ, cập nhật cả hai thẻ. Hủy lịch khi chuyển tab hoặc vẽ lại bảng. Thử 9 nghi phạm, 19 vật chứng, 30 dây, trong đó thẻ di chuyển nối 3 dây. Mục tiêu là 3 lần cập nhật thuộc tính d mỗi nhịp kéo thông thường thay cho tạo lại 30 phần tử mỗi sự kiện. Đây là dự kiến, chưa đo trên game.

### Ba cơ chế khác dễ áp dụng sai

- [store.ts](https://github.com/pmndrs/react-three-fiber/blob/d23a8b4b6415ba8df3516a37d379c076c5343e28/packages/fiber/src/core/store.ts#L207-L227) hạ chỉ số performance.current và chờ 200 ms sau lần regress cuối. Thư viện không tự đổi độ phân giải ở đây. Game đã có bộ điều chỉnh độ phân giải riêng. Khi quay nhanh, thử giảm hiệu ứng phụ và phục hồi trễ, tránh gọi setSize theo từng lần vuốt.
- [hooks.tsx](https://github.com/pmndrs/react-three-fiber/blob/d23a8b4b6415ba8df3516a37d379c076c5343e28/packages/fiber/src/core/hooks.tsx#L85-L168) dùng lại loader và cache kết quả theo khóa. [reconciler.tsx](https://github.com/pmndrs/react-three-fiber/blob/d23a8b4b6415ba8df3516a37d379c076c5343e28/packages/fiber/src/core/reconciler.tsx#L293-L356) dời một số thao tác dispose sang lúc rảnh. Với [assetLoader.js](../wwwroot/js/infrastructure/assetLoader.js), phân biệt tài nguyên dùng chung và bản sao riêng. Thử rời rồi quay lại sân đình 10 lần, theo dõi bộ đếm texture và geometry sau khi ổn định. Đừng hủy texture dùng chung khi chỉ một bản sao ra khỏi tầm nhìn.
- [events.ts](https://github.com/pmndrs/react-three-fiber/blob/d23a8b4b6415ba8df3516a37d379c076c5343e28/packages/fiber/src/core/events.ts#L193-L235) lọc đối tượng nhận sự kiện trước khi raycast khi di chuyển con trỏ. Game đã loại theo bình phương khoảng cách trong findBestInteraction. Nếu đo thấy tìm mục tiêu tốn CPU, chỉ truy vấn NPC, cửa và vật chứng ở các ô không gian lân cận. Khi bấm tương tác vẫn phải kiểm tra lại ngay để tránh chọn nhầm vật vừa khuất.

## 2. TRELLIS · Từ ảnh thúng thật đến mô hình ở chợ

Đọc bản [TRELLIS gốc](https://github.com/microsoft/TRELLIS/tree/193e0502b5cb3eb5997ec457d5340e95d09b158e) và [FlexiCubes](https://github.com/MaxtirError/FlexiCubes/blob/815e075a2a400d06c48d94c347674344ed6ae5c5/flexicubes.py). Chưa chạy suy luận. Mã dựng lưới và hậu xử lý phụ thuộc CUDA. Máy Windows dùng RX 6700 XT nằm ngoài cấu hình Linux và GPU NVIDIA từ 16 GB mà kho gốc nêu. Không cần đưa Python, CUDA hay trọng số vào ứng dụng web.

### Các bước quyết định chất lượng

1. **Tách nền.** [preprocess_image](https://github.com/microsoft/TRELLIS/blob/193e0502b5cb3eb5997ec457d5340e95d09b158e/trellis/pipelines/trellis_image_to_3d.py#L86-L117) dùng trực tiếp RGBA có độ trong suốt, nếu không thì dùng rembg. Hộp bao lấy từ vùng alpha trên 80%, cạnh dài nhân 1,2 rồi ảnh được đưa về 518×518. Vành mảnh rất dễ bị cắt nếu mặt nạ quá mờ. Kiểm tra ảnh đã cắt, nhất là đáy và miệng thúng. Ảnh toàn trong suốt có thể làm phép lấy min trên tập rỗng thất bại.
2. **Cấu trúc và bề mặt.** [Pipeline](https://github.com/microsoft/TRELLIS/blob/193e0502b5cb3eb5997ec457d5340e95d09b158e/trellis/pipelines/trellis_image_to_3d.py#L162-L284) lấy đặc trưng ảnh, lấy mẫu cấu trúc không gian thưa, sinh SLAT trên các vị trí đã chọn và giải mã. Để xuất GLB theo [ví dụ](https://github.com/microsoft/TRELLIS/blob/193e0502b5cb3eb5997ec457d5340e95d09b158e/example.py#L47-L54), cần cả hình học và biểu diễn ngoại hình. Có thể bỏ đầu ra radiance field nếu chỉ dùng mesh và Gaussian.
3. **Nhiều góc.** [run_multi_image](https://github.com/microsoft/TRELLIS/blob/193e0502b5cb3eb5997ec457d5340e95d09b158e/trellis/pipelines/trellis_image_to_3d.py#L286-L381) ở chế độ stochastic luân phiên ảnh theo bước. multidiffusion tính dự đoán từng ảnh rồi trung bình hóa. Thử một ảnh chếch từ trên, sau đó ba ảnh cùng vật và ánh sáng gồm chếch, ngang, đáy. Giữ seed và số bước. So độ sâu, độ tròn, vành, đáy, thời gian và đỉnh VRAM. Nhiều góc không bảo đảm kích thước thực.
4. **Xuất GLB.** [to_glb](https://github.com/microsoft/TRELLIS/blob/193e0502b5cb3eb5997ec457d5340e95d09b158e/trellis/utils/postprocessing_utils.py#L399-L465) mặc định simplify=0.95 là mục tiêu loại 95% số mặt. Mẫu 40.000 mặt còn khoảng 2.000 trước các thay đổi tiếp theo. Thử bật và tắt fill_holes để phát hiện lỗi bịt miệng hoặc lỗ đan. Hàm dùng xatlas tạo UV, dựng 100 góc ở 1024, bake màu, đổi từ Z-up sang Y-up, đặt roughnessFactor bằng 1. Giảm texture_size đầu ra xuống 512 không tự giảm độ phân giải 100 ảnh trung gian. Tránh xoay trục thêm một lần khi nhập.
5. **Duyệt trước khi đưa vào game.** Bản thúng đang dùng có 1.648 tam giác, 2 primitive, 500.496 byte. Thử giới hạn bản mới ở 2.000 tam giác, tối đa 2 primitive và không lớn hơn bản cũ sau nén. Dùng hình học cho vành và lòng, normal map cho chi tiết sợi. Kiểm tra scale, điểm đặt đáy, bóng đổ, vùng va chạm và khả năng đọc dáng ở khoảng cách chơi. Kiểm tra Meshopt và BasisU bằng `node Tools/audit-models.mjs --json`. Thay đổi khóa phiên bản cache nếu thay tệp cùng tên.

### Thử nghiệm quyết định có đáng dùng AI hay không

So ảnh hiện tại, bản sửa tay trong Blender và bản TRELLIS đã làm sạch ở cùng góc máy trong chợ. Chỉ chọn TRELLIS nếu người thử nhận ra thúng sâu lòng, không thấy lỗi hình học khi soi đèn và tổng thời gian của người làm gồm cả sửa lưới, UV, vật liệu ít hơn dựng tay. Nếu chỉ cần thay đổi độ sâu của một dáng tròn đơn giản, sửa tay có thể nhanh hơn. Không giao nét quyết định đáp án trên vật chứng cho mô hình sinh tự động.

### Phạm vi và giấy phép

Hai kho chính được giữ riêng. Đọc LICENSE của bản đã ghim và giấy phép từng phần nếu đưa mã vào sản phẩm. FlexiCubes đi kèm có LICENSE Apache 2.0. Cần quyền dùng ảnh nguồn. Chưa cài phụ thuộc, tải trọng số hay gửi ảnh sang dịch vụ ngoài. Không có kết quả benchmark sinh mô hình trong báo cáo này.
