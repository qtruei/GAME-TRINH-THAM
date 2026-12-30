# Theo dõi Vũ Đại Kỳ Án

## Chạy trên máy

Chạy `start-admin.bat` với Node.js 24 trở lên để dựng lại `dist-cf`, dùng D1 cục bộ và thử [game](http://127.0.0.1:8791/). Cổng 5173 của ASP.NET vẫn độc lập. Trang quản trị và mọi API quản trị yêu cầu HTTPS cùng JWT Cloudflare Access hợp lệ, kể cả khi chạy thử. HTTP localhost trả 403. Không có chế độ bỏ qua đăng nhập.

## Bật trên Cloudflare Free

1. Tạo D1 tên `vudai-monitor` và áp dụng `schema.sql` một lần trước khi triển khai. Chạy các thay đổi schema riêng khi nâng cấp.
2. Trong Zero Trust → Access → Applications tạo ứng dụng Self-hosted cho `kyanvudai.online/admin` và `kyanvudai.online/admin/*`. Dùng One-time PIN gửi tới Gmail và bật xác minh hai bước cho hộp thư. Tạo một chính sách Allow với Include → Emails khớp đúng Gmail chủ sở hữu, không dùng cả miền gmail.com, không bật Bypass. Đặt phiên ứng dụng 15 phút. Dashboard kiểm tra /admin/session mỗi 30 giây khi đang mở và khi quay lại tab. Khóa trang chỉ xóa nội dung trên tab đó. Phiên chung còn hiệu lực có thể cấp lại quyền mà không hỏi PIN. Nút đăng xuất Access áp dụng cho tất cả ứng dụng của tổ chức. Thêm đường dẫn tương ứng trên www nếu dùng. Không đặt Access trên trang game hoặc `/_metrics`. Ghi lại Application Audience (AUD) và địa chỉ team. Worker kiểm tra chữ ký, thời hạn, issuer, audience và so khớp SHA-256 của email viết thường với `ownerDigest` trong worker.mjs. Đây là giá trị đối chiếu, không phải khóa bí mật. Thay đổi tài khoản cần cập nhật cả chính sách và mã Worker.
3. Workflow bật giám sát mặc định. Các biến Actions `D1_ID`, `ACCESS_ISSUER`, `ACCESS_AUD` có thể thay thế định danh mặc định khi chuyển tài khoản. Giữ token và Account ID trong Secrets. Không đưa mã PIN hoặc khóa API vào Git.
4. Chạy workflow deploy của dự án. Nhánh có giám sát dùng Wrangler, triển khai cùng tài nguyên tĩnh. Kiểm tra cửa sổ chưa đăng nhập bị chặn ở /admin và vẫn chơi được ở /. Đăng nhập để kiểm tra số liệu. Không có số liệu trước thời điểm bật.
5. Muốn tắt giám sát, đặt `VILLAGE_MONITOR=0` và chạy lại workflow. Dữ liệu D1 không tự bị xóa khi tắt Worker. Cron dọn dữ liệu cũng dừng, nên chủ động dọn D1 nếu ngưng sử dụng.

## Ý nghĩa và giới hạn

- Mã phiên ngẫu nhiên theo lần tải trang. Một phiên được tính khi có mẫu chơi trong gói tới máy chủ trong 5 phút gần nhất. Lượt bắt đầu là lần đầu đo được FPS khi vào chơi. Không tính thời gian ở menu. Cảm ứng/chuột là phân loại ước lượng từ con trỏ chính.
- Mỗi 5 giây lấy trung bình từ tối đa 120 khung hình game đã đo. Không khởi tạo vòng render. Mẫu đầu gửi ngay, sau đó gom 3 phút. Có thể gửi khi rời trang. Tab ẩn dừng lấy mẫu. Trình duyệt bật Global Privacy Control không gửi. Không gửi cookie hoặc lưu ID lâu dài. Thông báo lỗi rút gọn vẫn có thể chứa dữ liệu nhạy cảm, chỉ cho phép quản trị viên xem.
- Lỗi JavaScript, promise bị từ chối không xử lý, lỗi tải qua phần tử DOM và mất/không tạo được WebGL. Không bao gồm mọi lỗi bị game tự bắt. Tối đa 4 nhóm lỗi và 16 sự kiện mỗi gói. Tự tắt thu thập trong phiên sau lỗi mạng, quá 5 giây hoặc HTTP khác 204. Không cố gửi lại.
- Mỗi điểm Cloudflare giới hạn xấp xỉ 30 yêu cầu/IP/phút và 3 gói/phiên/phút. D1 chỉ nhận số thứ tự kế tiếp của phiên trong một giao dịch. Dọn trạng thái sau 48 giờ không hoạt động. Gói tối đa 8 KiB. Số liệu có thể thiếu hoặc bị giả mạo bằng phiên mới. Không dùng số liệu làm bằng chứng chống gian lận.
- Cron phút 02 tổng hợp giờ trước, dọn dữ liệu quá 30 ngày theo đợt. Báo cáo tính cả giờ hiện tại. Cron bị lỡ có thể gây khoảng trống. Wrangler dev không tự chạy cron như production. Xem log có phân trang, tìm kiếm trên dữ liệu đã tải.
- Ngân sách nội bộ 78.000 đơn vị/ngày UTC, cảnh báo trên admin từ 75%. Mỗi gói tính 6 đơn vị, có lỗi tính 8, đã dự phòng dọn dữ liệu. Tối đa 13.000 gói thường hoặc 9.750 gói có lỗi mỗi ngày. Đây là ngưỡng bảo vệ, không phải số dư thực tế của tài khoản. Gói vượt ngân sách bị từ chối, phiên hiện tại ngừng gửi. Phiên mới có thể gửi lại từ 07:00 giờ Việt Nam. Request bị chặn vẫn có thể tốn lượt Workers hoặc lượt đọc D1. Theo dõi cả hai trên Cloudflare. Chỉ /admin, /admin/* và /_metrics được định tuyến Worker trước. File tĩnh của game được phục vụ độc lập.
- Kiểm thử bằng `node Tools/monitor/collector.test.mjs` và `node Tools/monitor/worker.test.mjs` sau khi cài phụ thuộc.

[Định tuyến và giới hạn tài nguyên tĩnh](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) · [D1](https://developers.cloudflare.com/d1/platform/pricing/) · [Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/)
