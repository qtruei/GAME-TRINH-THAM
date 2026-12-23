# Vũ Đại Kỳ Án | Phương án phân nhánh

Kết luận sau phản biện chéo về kịch bản, đối chất và lưu ván. Đây là thiết kế triển khai. Các mốc dòng bên dưới tham chiếu mã nguồn tại thời điểm rà soát.

## Trải nghiệm đã chốt

Giữ Bà Ba là hung thủ duy nhất, 72 giờ, bốn mắt xích, bốn vòng đối chất và bảy kết thúc. Dùng tiến độ điều tra để mở sự kiện. Người chơi không phải đợi đồng hồ đến một giờ cố định. Các nhánh cùng quay về sân dinh nhưng lời khai, đường đi và lựa chọn cuối phản ánh việc Chí đã làm.

| Mốc | Quyết định và hậu quả | Điều kiện tránh bế tắc |
|---|---|---|
| Tỉnh dậy | Soi xác để lấy manh mối sớm hoặc chạy qua vườn chuối để biết lối kín và bị nghi ngờ hơn. Lính khai theo nơi chặn được Chí. | Bỏ phim vẫn phải chọn. Có thể quay lại khám nghiệm. Chạy ở đây vẫn dẫn đến giao ước. |
| Sau giao ước | Tin Thị Nở để vào bếp sau hoặc lần theo người trả tiền cho Tự Lãng để biết đầu mối thuê mướn. | Tự Lãng có lợi ích riêng. Đổi lời thoại khi Chí có chứng cứ về tiền thuê. Kiểm tra lại thời điểm giao tiền trong lời khai. |
| Tìm vật chứng | Đột nhập dinh lấy M13 sớm hoặc gặp Đội Tảo lấy lời khai và biết đường vào buồng Bà Ba. | Gặp Đội Tảo không đồng nghĩa buộc tội ông ta. Cả hai tuyến đều tiếp cận được M13. |
| Trước đối chất | Sau khi ghim M13, Chí có thể giao sổ để đổi lấy an toàn cho Thị Nở hoặc giữ sổ làm đòn bẩy. Công khai sớm là hành động riêng khi đủ điều kiện đánh trống. | Báo rõ cái giá trước khi xác nhận. Nếu giữ sổ, Thị tự lánh nạn, lời kết chỉ cho nàng đi cùng nếu quan hệ phù hợp. Nếu công khai trước khi gặp biến cố, không tự ghi nhận đã cứu Thị. |
| Rời làng | Sau giao ước, tại bến sông, xác nhận rời làng khi chưa vào phiên xử. | Hủy xác nhận giữ nguyên ván. Không dùng chung thao tác với tống tiền. |

## Luật phân xử theo thứ tự

1. Ván đã kết thúc giữ nguyên kết quả. Hết giờ hoặc nghi ngờ đạt 100% dẫn đến E3 trước khi nhận hành động mới. Trong phiên, cạn uy tín do phản bác dẫn đến E3. Không áp dụng quy tắc uy tín cho cảnh bác cáo buộc sai vốn khởi tạo với 0 điểm.
2. Rời làng hợp lệ dẫn đến **E7 – Kẻ trốn chạy**. Không thể kích hoạt sau khi bắt đầu đối chất.
3. Giữ điều kiện đánh trống hiện tại, ít nhất hai mắt xích kể cả giả thuyết, hoặc điền đủ cáo trạng, hoặc chốt nghi phạm. Chưa đạt thì hướng dẫn điều tra tiếp. Mọi lối vào phiên xử đều hiện cùng bản tóm tắt và yêu cầu xác nhận. Chọn thử trên tường không kết án. Nếu tên đã chốt khác tên trong cáo trạng, buộc thống nhất trước khi gửi.
4. Khi xác nhận sai người, ưu tiên **E4 – Cáo già mượn dao** với Đội Tảo, **E5 – Nước mắt xóm nghèo** với Lão Hạc hoặc Ông Giáo, **E6 – Con tốt thế mạng** với nghi phạm phụ. Giữ cảnh phản bác trước khi kết thúc.
5. Cáo trạng đầy đủ nhưng sai chi tiết hoặc dùng giả thuyết chưa kiểm chứng thay chứng cứ dẫn đến **E6**. Chỉ thiếu mắt xích và vẫn cố đối chất sau cảnh báo dẫn đến **E3 – Oan hồn Lò Gạch**.
6. Đủ 4/4 và không vướng các lỗi trên thì vào bốn vòng hiện có. Không bắt điền lại cáo trạng nếu đã chứng minh đủ theo cơ chế hiện tại. Vòng cuối giữ khích tướng và chấp nhận M10, M12 hoặc M13. Nếu đã giao sổ, lời phản bác M13 dựa vào áo lụa và ghi chép.
7. Chỉ sau khi thắng cả bốn vòng mới nhận lựa chọn cuối. Đang giữ sổ thì đốt sổ để nhận **E1 – Bi kịch lương thiện** hoặc tống tiền để nhận **E2 – Liên minh bóng tối**. Đã giao sổ thì Bá Kiến mua sự im lặng, Chí từ chối để nhận biến thể E1. Lệnh sai trả lỗi, giữ nguyên màn hình. Không tự chọn kết thúc thay người chơi.

## Kiến trúc và thứ tự thực hiện

### P0 · Cô lập tiến trình và khóa luật

- `Program.cs:11`, `Services/CaseInvestigationService.cs:8–25`, `Controllers/WorldApiController.cs:31–83` dùng chung dữ liệu điều tra. Chuyển dữ liệu thay đổi sang kho theo phiên người chơi và mã ván. Kiểm tra quyền sở hữu trên mỗi thao tác. Chỉ đổi sang scoped sẽ mất dữ liệu giữa các request. Không nhập dữ liệu chung cũ vào ván mới.
- Lưu một bản trạng thái nhất quán phía máy chủ cho mỗi ván với phiên bản định dạng, số lần cập nhật, lựa chọn, sự kiện đã nhận, quan hệ, lượt thoại, ghi chú, vật chứng mang theo và đã ghim, thí nghiệm, giả thuyết, mắt xích, cáo trạng, đồng hồ, nghi ngờ, thể lực, độ tỉnh táo, checkpoint, phiên xử và kết quả. Từ chối ghi đè từ tab có dữ liệu cũ. Lưu ngay sau quyết định, định kỳ khi di chuyển và khi chuyển cảnh. Đặt lại chỉ tác động ván hiện tại.
- `wwwroot/js/main.js:1517–1525` đang phát lại khám phá khi tải. Khôi phục trực tiếp trạng thái rồi dựng giao diện một lần. Không cộng thưởng hay chạy lại lựa chọn. Giữ dữ liệu bố trí bản đồ riêng.
- Trong `wwwroot/js/gameplay/mysteryDeductionSystem.js:1133,1532–1534,2636–2646`, giữ ID M13 và tách quyền giữ sổ khỏi danh sách manh mối. Dùng ledgerStatus với các trạng thái unseen, held, confiscated, surrendered, burned. Tịch thu trước khi ghim cho phép thu hồi tại buồng Bà Ba. Giao để cứu Thị sau khi ghim giữ nguyên chứng cứ và không thể nhặt lại. Chỉ held cho phép đốt hoặc tống tiền.
- Tách luật sang hàm thuần trong `endingResolver.js`, giữ controller hiện tại quản lý phiên xử. Rà các điểm 2775–2782, 2910–3005, 3194–3250 và `main.js:2753–2769`. Chặn gọi tắt qua bến sông, bỏ suy đoán kết thúc từ chuỗi và chỉ mở màn kết khi controller trả thành công. Ghi kết quả và thay đổi sổ trong cùng lần lưu.

### P1 · Làm một tuyến chơi trọn vẹn

- Thêm `storyBranchSystem.js` quản lý lựa chọn, phản ứng NPC và nhiệm vụ. Chưa cần tách riêng hệ thống quan hệ cho cả làng. Dùng chung điểm bắt đầu sau khi tỉnh dậy cho xem phim, bỏ phim và chơi lại. Đồng bộ hướng dẫn ở `introCutsceneDirector.js:471`, lời khai chính ở `mysteryDeductionSystem.js:1147` và dự phòng ở `main.js:2388`.
- Dựng tuyến khám nghiệm → Thị Nở → đột nhập → ghim M13 → cứu Thị → thắng đối chất → từ chối Bá Kiến. Thử tải lại sau khi giao sổ. Chơi lại từ trước lựa chọn để xác nhận giữ sổ mở được cả E1 và E2. Cập nhật nội dung lựa chọn, lời thoại và đoạn kết ở cả controller lẫn giao diện.

### P2 · Mở rộng và nghiệm thu

- Hoàn thành tuyến chạy, Tự Lãng, Đội Tảo, E7 và phản ứng theo nhánh. Chỉ đầu tư phim kết khi đường đi đã kiểm chứng. Chưa chốt mức cộng nghi ngờ hay chi phí thời gian trước khi chơi thử.
- Kiểm thử tự động luật kết thúc và chuyển trạng thái. Dùng công cụ QA hiện có ở `main.js:7454` để dựng tình huống, sau đó chơi qua tương tác thật trên bàn phím và cảm ứng.

| Nhóm kiểm thử | Kết quả bắt buộc |
|---|---|
| 2 mở đầu × 2 đầu mối × 2 cách vào dinh | Cả 8 tổ hợp đều có đường lấy M13 và hoàn tất 4/4. Lựa chọn đầu còn tác dụng ở cảnh sau. |
| Sổ và checkpoint | Tịch thu trước ghim có đường lấy lại. Giao sau ghim, tải lại, ghim lại, xem lại phim đều không cấp sổ lần hai. |
| Kết thúc | Chạy đủ E1–E7, cả hai biến thể E1, E3 do hết giờ, nghi ngờ, mất uy tín và công khai sớm. Phân biệt E6 sai lập luận với E3 thiếu chứng cứ. |
| Tranh chấp | Bấm hai lần, lệnh lạ, gọi tống tiền sớm, hết giờ cùng lúc rời làng và tải lại giữa cảnh phản bác đều chỉ cho một kết quả hợp lệ. |
| Cách ly | Hai phiên độc lập không chia sẻ lời khai hay vật chứng. Reset một ván không đổi ván kia. Hai tab cùng ván không hồi sinh sổ bằng bản lưu cũ. |
