# Đạo cụ điều tra từ Poly Haven

Ba mẫu dùng [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) theo [giấy phép của Poly Haven](https://polyhaven.com/license). Có thể chỉnh sửa, phân phối cùng game và dùng cho mục đích thương mại. Tên tác giả, đường dẫn mẫu gốc và mã giấy phép cũng nằm trong `scene.extras` của từng GLB.

| Mẫu gốc | Tác giả | Tệp trong `wwwroot/models/web/` | Rộng × cao × sâu (m) | Số tam giác |
| --- | --- | --- | --- | ---: |
| [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01) | James Ray Cock | `web_case_crate.glb` | 0,8253 × 0,3496 × 0,4090 | 6.576 |
| [Wooden Bucket 01](https://polyhaven.com/a/wooden_bucket_01) | James Ray Cock | `web_case_bucket.glb` | 0,3670 × 0,5499 × 0,3422 | 5.116 |
| [Lantern 01](https://polyhaven.com/a/Lantern_01) | Rajil Jose Macatangay | `web_case_lantern.glb` | 0,1221 × 0,2942 × 0,0972 | 33.902 |

## Đặt trong cảnh

Trục Y hướng lên. Đáy chạm Y = 0 và hình chiếu hộp bao có tâm tại X = Z = 0. Nhìn từ phía +Z để thấy chốt rương. Nắp và chốt giữ nguyên tư thế đóng. Chiều cao xô gồm cả quai, miệng xô ở khoảng 0,349 m. Tâm chụp kính đèn nằm ở độ cao khoảng 0,096 m trước khi đổi tỉ lệ.

Mỗi GLB nhúng ba ảnh JPEG 1024 × 1024 cho màu nền, pháp tuyến OpenGL và các kênh ARM (đỏ cho che khuất môi trường, lục cho độ nhám, lam cho tính kim loại). Dữ liệu lưới nén bằng Meshopt, cần `MeshoptDecoder` khi đọc bằng Three.js. Bản glTF gốc của đèn đặt hiệu ứng truyền sáng trên thân đồng và dùng chung ảnh JPEG đục cho kính. Bản game giữ thân đồng đục, đặt kính phi kim ở chế độ `BLEND` với alpha 0,24 để nhìn thấy ngọn lửa.

## Tạo lại và kiểm tra

Dùng bản glTF 2K với tệp `.bin` và thư mục `textures` đi kèm của từng mẫu. Giữ các thư mục con `wooden_crate_01`, `wooden_bucket_01`, `Lantern_01` dưới cùng một thư mục nguồn. Danh mục chính thức liệt kê các tệp phụ thuộc của [rương](https://api.polyhaven.com/files/wooden_crate_01), [xô](https://api.polyhaven.com/files/wooden_bucket_01) và [đèn](https://api.polyhaven.com/files/Lantern_01) ở mục `gltf.2k.gltf.include`.

Chạy từ thư mục gốc của GAME với các thư viện đã có trong `Tools/Props`. Thay đối số đường dẫn nếu thư mục nguồn nằm ở vị trí khác.

```powershell
node Tools/Props/pack-scene-props.mjs "$HOME/Downloads/VuDai-Props-2K"
node --test Tools/Props/scene-props.test.mjs
```

Công cụ tạo tệp mới hoặc giữ tệp có nội dung giống hệt. Nếu tệp đích đã có nội dung khác, công cụ sẽ dừng để tránh ghi đè. Có thể chạy kiểm thử trực tiếp trên ba GLB mà không cần bộ nguồn 2K.
