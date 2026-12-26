# Làng Vũ Đại 3D — Vũ Đại Kỳ Án: Đêm Canh Tư (1941)

Trò chơi trinh thám pháp y & sinh tồn lén lút góc nhìn thứ nhất trên nền **ASP.NET Core (.NET 10)** và **Three.js WebGL2** (hỗ trợ cả **Desktop PC 60–180Hz** và **Điện thoại xoay ngang Landscape**).

---

## 1. Cấu Trúc Thư Mục Dự Án

```text
GAME/
├── Assets/                     # Tài nguyên 3D gốc (chỉ đọc, mount qua /asset và /bg-grass)
│   ├── Models/                 # Thư viện mô hình GLB gốc (EXT_meshopt_compression + KTX2)
│   └── TerrainKtx2/            # Texture địa hình 2K KTX2 Basis Universal
├── Controllers/                # ASP.NET Core MVC & REST API (/api/world/*)
├── Data/                       # Bố cục bản đồ chuẩn chỉ đọc (village-layout.json)
├── Models/                     # C# Records & DTO cho thế giới, vật chứng và nhân chứng
├── Services/                   # Nghiệp vụ thế giới Làng Vũ Đại, điều tra & bố cục bản đồ
├── Tools/
│   └── Blender/                # Công cụ dựng hình & tối ưu hóa tài nguyên ngoại tuyến
│       ├── Scenes/             # File nguồn Blender (.blend)
│       ├── Backups/            # Bản sao lưu Blender (.blend1)
│       ├── Scripts/            # Script Python/Node.js xuất & nén GLB/KTX2
│       ├── Textures/           # Texture nguồn PBR cho kiến trúc cổ
│       └── Renders/            # Ảnh tham chiếu & bản vẽ khung bản đồ
├── Views/                      # Giao diện Razor MVC (Views/Village/Index.cshtml)
├── wwwroot/                    # Tài nguyên Web tĩnh (phục vụ nén Brotli/Gzip + ETag)
│   ├── basis/                  # Bộ giải mã WebAssembly Basis Universal KTX2
│   ├── css/                    # Giao diện Sơn mài – Đồng thau (village.css)
│   ├── data/                   # Cấu hình manifest tĩnh dự phòng (village-manifest.json)
│   ├── js/                     # Mã nguồn ES Modules 3D (config, gameplay, infrastructure, world)
│   ├── lib/three/              # Thư viện Three.js r170 & Meshopt Decoder
│   ├── models/                 # Kiến trúc Bắc Bộ, NPC khung xương & biến thể opt_*.glb
│   └── textures/pbr/           # Vật liệu PBR quét thực tế (KTX2)
├── appsettings.json            # Cấu hình đường dẫn Assets/Models & Assets/TerrainKtx2
├── LangVuDai.Mvc.csproj        # Cấu hình dự án .NET 10
└── Program.cs                  # Khởi chạy máy chủ Web, MIME KTX2/GLB & bộ nhớ đệm HTTP
```

---

## 2. Cách Khởi Chạy

Yêu cầu **.NET 10 SDK**. Mở terminal tại thư mục gốc `GAME` và chạy:

```powershell
dotnet run --urls "http://0.0.0.0:5173"
```

- **Trên máy tính (PC):** Mở trình duyệt tại `http://localhost:5173`
- **Trên điện thoại cùng mạng Wi-Fi (LAN):** Mở `http://<IP-máy-tính>:5173` và xoay ngang màn hình.

---

### Chơi trên điện thoại

Xoay ngang máy, kéo cần bên trái để đi, vuốt vùng bên phải để nhìn. Nút tương tác hiện gần ngón cái phải khi Chí nhìn vào một vật hoặc người ở gần. Mở **Túi** để xem địa đồ, nhấp rượu, ném cơm dụ chó, giả say hoặc xem số hào bạc. Mở **Menu** để chỉnh độ nhạy, đổi đồ họa hoặc bật bộ đếm FPS.

Thiết bị cảm ứng mặc định dùng chế độ **Nhẹ**. Khi bật FPS, góc màn hình hiển thị số khung hình trung bình mỗi giây trong lúc khám phá. Bộ đếm tạm ngừng khi mở bảng, xem phim hoặc chuyển sang ứng dụng khác. Để so sánh hai chế độ đồ họa, đứng cùng một chỗ và giữ nguyên góc nhìn.

## 3. Điều Khiển Cốt Lõi (Sinh Tồn 72 Giờ & Phá Án Lò Gạch)

| Phím (PC) / Cảm ứng | Chức năng trong game |
| :--- | :--- |
| **`W A S D`** | Di chuyển qua 11 phân khu Làng Vũ Đại |
| **`Shift`** / **`Space`** / **`C`** | Chạy nước rút / Nhảy, bơi, rời đò / Cúi bò lẩn vào bụi chuối & Lò Gạch |
| **`E`** | Khám nghiệm vật chứng, thẩm vấn 13 nhân chứng, ghim ký họa lên **Tường Gạch Lò Gạch Cũ** |
| **`F`** | Chuyển 3 nấc **Đèn dầu** (*Khêu sáng soi vi mô* · *Vạt áo che đèn* · *Thổi tắt*) |
| **`1`** | Nhấp ngụm rượu giữ tay hết run (cân bằng Độ Tỉnh Táo ở **Vùng Vàng 26–65**) |
| **`R`** | Ném nắm cơm nguội dụ đàn chó săn nhà Bá Kiến (`24 giây`) |
| **`X`** | Giả say lăn vệ đường hát nhảm đánh lạc hướng Tuần Đinh ngoài đường làng |
| **`Tab`** | Mở **Vạt Áo & Trí Nhớ Tạm Thời** (hoặc bảng **Tường Lò Gạch** khi ở trong Lò Gạch Cũ) |
| **`M`** / **`P`** | Xem **Địa Đồ 11 Khu** (chỉ đọc) / Mở **Menu Tạm Dừng & Cài Đặt** (Âm thanh, Đồ họa) |

## Cốt truyện phân nhánh và lưu ván

Chí tự do khám phá ngay khi tỉnh dậy. Việc ở lại xem hiện trường hay rời đi, người Chí gặp trước giữa Thị Nở và Tự Lãng, và việc gặp Đội Tảo trước khi tìm thấy sổ đều ảnh hưởng đến câu chuyện. Khi ghim M13 ở Lò Gạch, quyết định giữ sổ hay cứu Thị. Có thể gặp Lão Lái Đò để rời làng trước phiên xử. Xem [luật bảy kết thúc](docs/Vu-Dai-Ky-An-Phan-Nhanh.md) nếu muốn xem trước nội dung.

Bản MVC lưu một ván cho mỗi hồ sơ trình duyệt trong `App_Data/Investigations`. Máy chủ cần quyền ghi thư mục này. Cookie nhận diện có thời hạn 90 ngày. Xóa cookie hoặc dùng trình duyệt khác sẽ mở ván riêng. Chơi lại thay thế ván hiện tại. Không đưa bản lưu vào Git hoặc bản phát hành. Bản chạy tĩnh dùng bộ nhớ cục bộ của trình duyệt.

Game lưu sau các quyết định, khi chuyển vòng đối chất và mỗi 8 giây khi khám phá. Nếu hai tab cùng ghi, máy chủ từ chối phiên bản cũ. Tải lại tab được cảnh báo để lấy trạng thái mới. Kho tệp dùng cho một tiến trình máy chủ. Vị trí tuần đinh và trạng thái cửa được dựng lại khi tải trang.

### Kiểm thử

- Chạy `node Tools/story.test.mjs` với Node.js 26 để kiểm tra nhánh truyện và phiên xử.
- Chạy `node --test Tools/Props/props.test.mjs Tools/Props/scene-props.test.mjs`, `python Tools/Props/test_trellis_prop.py` và `node Tools/audit-models.mjs` để kiểm tra đạo cụ 3D (xem [tài liệu đạo cụ Poly Haven](docs/Dao-cu-Poly-Haven.md)).
- Khi máy chủ chạy, dùng PowerShell 7 chạy `./Tools/test-investigation.ps1 -BaseUrl http://127.0.0.1:5278`, thay địa chỉ theo cổng thực tế. Bài thử tạo hai phiên mới và không đọc cookie trình duyệt của người chơi.

### Cảnh kết và nhịp chơi

- Mỗi kết thúc có ba cảnh quay 3D với phụ đề và âm thanh môi trường, tổng thời lượng khoảng 16 giây. Nhấn **Bỏ qua**, phím cách hoặc Esc để xem kết quả ngay. **Xem lại cảnh kết** giữ nguyên ván.
- Cảnh phim thay đổi theo người bị buộc tội, việc giao sổ cứu Thị và người đi cùng Chí. Nhân vật trong phim dùng bản sao bộ xương và chuyển động riêng.
- Một phút khám phá tương ứng một giờ trong truyện. Thời gian dừng khi đọc thoại, xem vật chứng hoặc đối chất. Ngủ sáu giờ giảm 10 điểm nghi ngờ. Bị bắt mất sáu giờ, tăng 20 điểm và mất tang vật chưa ghim.
- Độ rượu 26–65 cho phép cạy khóa trong 30 phút. Nếu chưa có chìa, có thể tìm Đội Tảo. Khi ngụm tiếp theo sẽ làm Chí ngất, game hỏi lại trước khi uống.
