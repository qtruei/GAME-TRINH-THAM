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
