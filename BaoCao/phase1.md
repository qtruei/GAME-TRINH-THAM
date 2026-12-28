# Đợt 1 — Mốc đo hiệu năng Làng Vũ Đại

## Phạm vi

Nhánh `perf/phase-1-baseline` tách từ `ab61eae`. Đo cây làm việc hiện tại, gồm sửa đổi và tệp chưa theo dõi có trước đợt này. Riêng checkout commit đo sẽ không khôi phục đủ các tài nguyên đó. Không đổi mã game, cấu hình đồ họa, dữ liệu lưu hay bản triển khai. Không đẩy lên Cloudflare.

- MVC biên dịch Release thành công trong 5,43 giây, 0 lỗi, 0 cảnh báo. Thư mục bin đầu ra 2 278 856 B, DLL ứng dụng 221 184 B. Đây là đầu ra biên dịch, chưa gồm toàn bộ tài nguyên phân phối. Máy chủ Development dùng content root dự án. 78 kiểm thử Node ở cấp Tools đạt.
- Bản tĩnh dựng riêng ở `obj/phase1-cf/dist-cf`, 655 tệp, 298 421 496 B (284,60 MiB). 654 tệp khớp byte với nguồn và một tệp _headers tạo mới. Bản dist-cf cũ giữ nguyên, 650 tệp, 298 377 261 B. Dùng kích thước thực của cây, bỏ qua con số làm tròn từ script.
- Chrome 159.0.8154.113, Playwright 1.66.1, AMD Radeon RX 6700 XT. Windows không phát hiện điện thoại kết nối phù hợp. Cảm ứng giả lập qua viewport, isMobile, hasTouch và deviceScaleFactor 2 trên cùng GPU máy tính. Không suy ra FPS, nhiệt, pin hay RAM điện thoại thật.

## Kết quả

Trung vị [nhỏ nhất–lớn nhất] qua ba lượt mỗi ô cấu hình. Trường không có khoảng giữ nguyên ở cả ba lượt sau làm tròn. Số liệu [MVC](phase1-mvc.json) và [tĩnh](phase1-cf.json).

| Nguồn | Thiết bị | Load ms | Ready ms | FPS dựng | 1% low | p95 ms | Lượt vẽ cảnh | Tam giác | JS heap MiB |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| BaoCao/phase1-mvc.json | pc | 267,3 [245,4–305,1] | 5.433,6 [5.219,6–12.764,4] | 175,5 [174,9–178,8] | 107 [101–107,5] | 7,4 [7–7,6] | 216 | 549.763 | 463,5 [314,2–488,9] |
| BaoCao/phase1-mvc.json | touch-emulated | 239,6 [226,7–257,1] | 6.837,2 [6.528,4–7.002,9] | 153,3 [142,3–176,4] | 93,9 [60,1–102,6] | 8,5 [7,5–11] | 335 | 598.623 | 413,2 [305,9–494,9] |
| BaoCao/phase1-cf.json | pc | 310,6 [243,6–522,3] | 4.980,8 [4.410,7–13.995,3] | 166,8 [158,1–172,7] | 91,6 [69,7–95,4] | 8 [7,9–9,8] | 216 | 549.763 | 301,1 [300,3–510,8] |
| BaoCao/phase1-cf.json | touch-emulated | 286,7 [254–292,8] | 6.316 [5.886,2–7.350,3] | 171,6 [170,6–178,8] | 85,8 [74,4–106,8] | 8,1 [6,8–8,3] | 335 | 598.623 | 426,7 [370,8–452,2] |

## Cách đọc

- PC 1280×720 Cinematic và cảm ứng 844×390 Light. Cùng tọa độ trước dinh Bá Kiến, gọi setEyeView(-36.5,-22.5,-44,2,-26) sau khi isReady và isStreamComplete, bật lại vòng lặp. Chờ 4 giây, đo 5 giây. Mỗi cặp đảo thứ tự PC/cảm ứng so với cặp trước. Browser context mới, chung tiến trình Chrome trong từng bộ, không xóa cache GPU/hệ điều hành. Lượt đầu mỗi bộ chạy PC nên có thể chịu chi phí khởi tạo.
- Load là navigation.loadEventEnd. Ready là thời điểm quan sát được isReady tính từ điều hướng. Đo qua localhost với Playwright routing, không mô phỏng tốc độ mạng. Bản tĩnh chạy bằng Python, không áp dụng nén/cache ở edge. Mỗi lượt tĩnh có 404 ở /api/world/{manifest,save,layout}, đúng nhánh dự phòng tại wwwroot/js/main.js:1017–1055. Script tổng hợp chỉ cho phép đúng bộ ba này khi chọn static. MVC không có lỗi HTTP hay ngoại lệ trang được ghi nhận.
- Chèn bộ đếm vào phản hồi main.js trong bộ nhớ sau lệnh render gameplay thành công, ngay trước finally tại dòng 8346. FPS = (số mốc − 1) / số giây từ mốc đầu đến cuối. Đây là nhịp gửi khung dựng của game, chưa đo GPU hoàn tất hay số khung màn hình hiển thị. Trường quality.fps gốc vẫn null. 1% low là 1000 chia trung bình 1% khoảng khung dài nhất tính bằng ms, làm tròn số mẫu lên. p95 dùng thứ hạng gần trên. Không dùng bộ đếm số pass của Three.js làm FPS.
- Lượt vẽ và tam giác là trung vị số liệu cảnh lấy mỗi 30 khung, không gồm mọi pass hậu kỳ (main.js:778–799,947–948). Heap là usedJSHeapSize cuối mẫu, phụ thuộc thu gom rác. Chưa đo tổng RAM, VRAM, dung lượng qua mạng thật hoặc chơi lâu. Không so nhịp rAF cũ trong AUDIT.md với FPS này để tính mức tăng.

## Đo đối chiếu khung nhìn

[Lượt phụ MVC](phase1-touch720.json) đặt viewport cảm ứng 1280×720, canvas thực 1278×719, vẫn Light. Ghi nhận 216 lượt vẽ và 548 583 tam giác so với 335 và 598 623 ở 844×390. Cùng kích thước gần PC cho kết quả gần PC hơn. Cần kiểm soát tỷ lệ màn hình, độ phân giải và LOD trước khi quy chênh lệch cho chất lượng Light. Lượt này mở tiến trình mới, ready 20,25 giây, chỉ dùng đối chiếu hình học, không gộp vào trung vị. Heap dao động giữa các lần đo và thứ tự cao/thấp giữa hai cấu hình đổi theo máy chủ. Chưa đủ bằng chứng khẳng định Light dùng nhiều bộ nhớ hơn.

## Tái lập

Dùng thư mục đầu ra mới, giữ nguyên nguồn, chạy lần lượt để tránh hai lượt tranh GPU. Dùng .NET 10, Node, Python, Chrome và Playwright đã cài ở ngoài dự án. Đặt NODE_PATH tới node_modules chứa playwright nếu cần. Lệnh từ gốc dự án, chạy máy chủ ở các cửa sổ riêng.

```powershell
$release = Join-Path $env:TEMP ("village-" + [guid]::NewGuid())
dotnet build LangVuDai.Mvc.csproj --artifacts-path $release -c Release
dotnet "$release/bin/LangVuDai.Mvc/release/LangVuDai.Mvc.dll" --contentRoot "$PWD" --urls http://127.0.0.1:5388 --environment Development --Logging:LogLevel:Default Warning
```

Dựng tĩnh trong thư mục riêng để bảo vệ dist-cf gốc. Script build tự loại 6 GLB legacy. Bản đo cũng đã bỏ 6 tệp đó khi sao chép đầu vào.

```powershell
node -e "const fs=require('fs'),d='obj/control-repeat';fs.mkdirSync(d);for(const x of ['wwwroot','Assets/Models','Assets/TerrainKtx2','Data/village-layout.json','Tools/build-cloudflare-dist.mjs'])fs.cpSync(x,d+'/'+x,{recursive:true});require('child_process').execFileSync(process.execPath,['Tools/build-cloudflare-dist.mjs'],{cwd:d,stdio:'inherit'})"
python -m http.server 5389 --bind 127.0.0.1 --directory obj/control-repeat/dist-cf
```

```powershell
node --test --test-isolation=none --test-reporter=dot Tools/*.test.mjs
node Tools/measure-baseline.cjs http://127.0.0.1:5388/ mvc-repeat.json 3
node Tools/measure-baseline.cjs http://127.0.0.1:5389/ cf-repeat.json 3
node Tools/summarize-baseline.cjs mvc-repeat.json static:cf-repeat.json
node Tools/measure-baseline.cjs http://127.0.0.1:5388/ touch-repeat.json 1 touch-720
```
