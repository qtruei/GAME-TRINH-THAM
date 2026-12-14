using LangVuDai.Mvc.Models;

namespace LangVuDai.Mvc.Services;

public sealed class VillageWorldService : IVillageWorldService
{
    private readonly IWebHostEnvironment _env;
    private readonly IConfiguration _config;

    private static readonly PlayerConfigDto DefaultPlayerConfig = new(
        StandEyeHeight: 1.68,
        CrouchEyeHeight: 0.96,
        WalkSpeed: 5.4,
        SprintSpeed: 9.2,
        CrouchSpeed: 2.4,
        ZoomSpeed: 2.8,
        BaseFov: 65,
        ZoomFov: 40,
        CollisionRadius: 0.42,
        Bounds: new BoundsDto(-98, 108, -73, 75)
    );

    private static readonly IReadOnlyList<WeatherPresetModel> Presets =
    [
        new("horror_night", "Trăng lạnh sương cuộn")
    ];

    private static readonly IReadOnlyList<double[]> RiverPoints =
    [
        [107.68, 209.31],
        [73.95, 139.06],
        [53.84, 107.18],
        [32.24, 86.56],
        [9.05, 75.55],
        [-14.33, 67.35],
        [-37.77, 57.80],
        [-60.97, 44.45],
        [-81.57, 25.81],
        [-91.88, 0.49],
        [-84.83, -24.05],
        [-63.84, -45.86],
        [-35.22, -65.67],
        [-5.77, -87.06],
        [20.73, -115.27],
        [48.85, -154.13]
    ];

    private static readonly IReadOnlyDictionary<string, IReadOnlyList<double[]>> RoadNetwork =
        new Dictionary<string, IReadOnlyList<double[]>>
        {
            ["westMainBrickRoad"] =
            [
                [-18.0, -12.0], [-16.4, -5.8], [-14.81, 1.81], [-12.86, 9.78], [-9.83, 17.59],
                [-5.62, 25.19], [-0.83, 32.64], [4.0, 40.0], [8.47, 47.4], [12.98, 54.74],
                [14.76, 57.2], [15.7, 61.4], [16.0, 64.1]
            ],
            ["baKienTamQuanSpur"] =
            [
                [-18.0, -12.0], [-21.2, -14.8]
            ],
            ["marketDinhBrickRoad"] =
            [
                [-18.0, -12.0], [-13.53, -9.51], [-7.1, -5.93], [-0.17, -2.15], [6.24, 1.2],
                [12.75, 4.5], [19.44, 7.8], [26.31, 11.26], [33.36, 16.13], [40.59, 20.35],
                [48.0, 21.0], [55.09, 16.74], [63.0, 9.8], [70.66, -0.57], [74.2, -13.5],
                [72.2, -26.5], [69.4, -36.2]
            ],
            ["loGachDongLuaSpur"] =
            [
                [72.2, -26.5], [75.0, -26.6]
            ],
            ["northDinhFieldBrickRoad"] =
            [
                [-18.0, -12.0], [-13.2, -16.8], [-8.2, -22.5], [-6.2, -31.8],
                [4.2, -35.8], [18.8, -46.2], [25.2, -50.2]
            ],
            ["southIslandBrickLink"] =
            [
                [24.0, 10.0], [21.41, 14.22], [17.7, 20.22], [14.0, 26.0], [10.3, 31.33],
                [6.59, 36.44], [4.0, 40.0]
            ],
            ["eastResidentialBrickLink"] =
            [
                [48.0, 21.0], [43.7, 27.07], [37.63, 35.7], [32.0, 44.0], [27.26, 51.63],
                [21.4, 58.2], [15.7, 61.4]
            ],
            ["xomNgheoDirtPath"] =
            [
                [-12.86, 9.78], [-21.0, 18.4], [-30.2, 26.2], [-38.6, 32.2], [-40.5, 38.4]
            ],
            ["loGachDirtPath"] =
            [
                [-14.81, 1.81], [-24.5, 4.4], [-35.5, 4.2], [-47.5, 0.6], [-55.4, -3.6]
            ],
            ["benSongFootpath"] =
            [
                [-0.83, 32.64], [-3.2, 42.5], [-4.3, 55.4]
            ],
            ["benDaLonSpur"] =
            [
                [-3.2, 42.5], [-12.8, 45.6], [-21.6, 47.8]
            ],
            ["xomBacGateSpur"] =
            [
                [-6.2, -31.8], [-10.62, -36.0]
            ],
            ["dongDinhPondAlley"] =
            [
                [70.66, -0.57], [64.8, -10.4], [57.71, -16.59]
            ],
            ["namGiaTrangAlley"] =
            [
                [37.63, 35.7], [38.71, 34.64]
            ],
            ["dongAoCaAlley"] =
            [
                [55.09, 16.74], [57.56, 19.34]
            ],
            ["nhoHocGateSpur"] =
            [
                [14.0, 26.0], [12.0, 24.59]
            ]
        };

    private static readonly IReadOnlyList<PondModel> VillagePonds =
    [
        new("main-dinh-pond", 51.0, -3.0, 15.18, 12.97),
        new("north-dinh-pond", 48.0, -38.0, 11.23, 9.25),
        new("south-buffalo-pond", 45.0, 67.0, 8.60, 7.11),
        new("east-garden-pond", 79.5, 12.0, 6.14, 5.12)
    ];

    private static readonly IReadOnlyList<ZoneModel> VillageZones =
    [
        new(
            "ben-song",
            "KHU I",
            "Cổng Làng Cổ, Cây Đa – Bến Nước & Quán Chè Đầu Làng",
            "Cổng vòm gạch cổ 300 năm tuổi dưới tán đa rễ buông, mở thẳng từ Bến Đá chính qua quán nước đầu làng vào trục đường gạch nghiêng truyền thống.",
            new Vec3Dto(14.76, 0, 57.2),
            new Vec3Dto(15.8, 0, 62.5),
            new Vec3Dto(14.76, 2.5, 57.2),
            20.0
        ),
        new(
            "xom-ngheo",
            "KHU II",
            "Xóm Thợ Gốm & Ngư Dân Ven Sông Tây Nam",
            "Cụm nếp nhà vách đất mái ngói cổ nương theo đường cong bờ sông, kèm giàn bầu tre, thớt rìu chẻ củi, luống rau xanh và lối mòn dẫn ra bến nước.",
            new Vec3Dto(-31.5, 0, 25.0),
            new Vec3Dto(-24.5, 0, 21.5),
            new Vec3Dto(-35.0, 2.2, 33.5),
            18.5
        ),
        new(
            "lo-gach",
            "KHU III",
            "Lò Gạch Thủ Công Cổ Bên Bãi Bồi Ven Sông",
            "Tháp lò gạch bầu cổ truyền dựng trên bãi bồi phía Tây, bao quanh bởi lũy tre già và vườn chuối chắn gió.",
            new Vec3Dto(-61.56, 0, -7.3),
            new Vec3Dto(-51.5, 0, -2.5),
            new Vec3Dto(-61.56, 3.8, -7.3),
            16.5
        ),
        new(
            "ba-kien",
            "KHU IV",
            "Dinh Thự Quan Viên Họ Trần (Kiến Trúc Gia Tộc Bắc Bộ)",
            "Quần thể dinh thự chữ Môn hướng Đông Nam chuẩn mực: Cổng Tam Quan 8 mái, Bình phong cuốn thư chắn trực xung, bể cạn non bộ, hàng cau trước sân và Chính Đường 5 gian.",
            new Vec3Dto(-36.5, 0, -22.5),
            new Vec3Dto(-20.2, 0, -14.8),
            new Vec3Dto(-44.8, 3.4, -26.4),
            24.0
        ),
        new(
            "trung-tam",
            "KHU V",
            "Đình Làng Cổ Chồng Diêm 8 Mái, Giếng Đá & Cây Đa Sân Đình",
            "Hạt nhân tâm linh 'Tiền án hậu chẩm': Đại Đình gỗ lim 8 mái đao nhìn ra Sân Đình gạch Bát Tràng, 4 Trụ Biểu Nghi Môn, Bồn Cây Đa bát giác và Giếng Đá cổ.",
            new Vec3Dto(24.0, 0, -14.0),
            new Vec3Dto(17.5, 0, 1.8),
            new Vec3Dto(28.2, 4.2, -16.8),
            24.0
        ),
        new(
            "cho-que",
            "KHU VI",
            "Phố Chợ Phiên Ngã Ba Đình – Ao Làng",
            "Dãy 6 lều chợ cột tre mái tranh ngay ngắn đối diện Nghi Môn Sân Đình và 3 quán nước bờ ao bày chuối chín, vải thiều, tương Bần, ấm trà sứ cổ.",
            new Vec3Dto(21.0, 0, 9.5),
            new Vec3Dto(8.5, 0, 2.5),
            new Vec3Dto(24.5, 2.2, 11.6),
            16.5
        ),
        new(
            "ao-lang",
            "KHU VII",
            "Ao Đình Hoa Súng, Cầu Ao Tre & Xóm Đông Đình Ven Hồ",
            "Hồ sen hoa súng tụ thủy bên tả Đình Làng với cầu ao tre Bắc Bộ và khuôn viên nhà cổ chữ L bên bờ Bắc nhìn thẳng xuống mặt hồ.",
            new Vec3Dto(51.0, 0, -3.0),
            new Vec3Dto(32.2, 0, -3.0),
            new Vec3Dto(51.0, 0.8, -3.0),
            18.0
        ),
        new(
            "xom-giua",
            "KHU VIII",
            "Gia Đình Nho Học Giữa Làng (Khuôn Viên Chữ L Ngõ Xương Cá)",
            "Khuôn viên nhà thầy đồ khép kín tường gạch rêu phong: cổng ngõ mở ra ngõ gạch, bình phong cuốn thư, sân gạch trung tâm, xa quay sợi hiên nhà và hàng cau xanh.",
            new Vec3Dto(4.6, 0, 20.8),
            new Vec3Dto(14.8, 0, 22.0),
            new Vec3Dto(-1.0, 2.2, 19.6),
            16.5
        ),
        new(
            "dan-thuong",
            "KHU IX",
            "Hai Gia Trang Trung Nông Xóm Nam & Xóm Đông Ao Cá",
            "Hai khuôn viên truyền thống 'Nhà – Sân – Ao – Vườn' hướng Đông Nam nối ngõ xương cá: trước cau sau chuối, bể nước mưa gạch cổ, giàn bầu tre và sân phơi thóc.",
            new Vec3Dto(48.0, 0, 32.5),
            new Vec3Dto(36.5, 0, 34.5),
            new Vec3Dto(48.8, 2.4, 27.8),
            26.0
        ),
        new(
            "xom-bac",
            "KHU X",
            "Gia Trang Họ Nguyễn Phía Bắc & Miếu Thổ Thần Cổ",
            "Khuôn viên nhà ngói chữ U truyền thống hướng Đông Nam đón gió mát, bên cạnh lối đá xanh dẫn lên Miếu Thổ Thần rêu phong đầu Bắc làng.",
            new Vec3Dto(-6.5, 0, -44.5),
            new Vec3Dto(-0.5, 0, -32.5),
            new Vec3Dto(-9.8, 2.4, -51.6),
            18.5
        ),
        new(
            "lo-gach-dong-lua",
            "KHU XI",
            "Lò Gạch Cổ Giữa Đồng Lúa & Cầu Gỗ Hoàng Hôn",
            "Tháp lò gạch vuông vát nghiêng 13 bậc thang hẫng có cây mọc trên đỉnh tháp, nối với đường gạch đồng Đông bằng cầu ván gỗ uốn cong bắc qua ruộng lúa nước phản chiếu.",
            new Vec3Dto(90.0, 0, -31.0),
            new Vec3Dto(73.5, 0, -26.5),
            new Vec3Dto(90.0, 4.2, -31.0),
            20.0
        )
    ];

    public sealed record CaseBriefInfo(
        string Title,
        string Subtitle,
        string Era,
        int TotalClues,
        int TotalWitnesses,
        int TotalLogicGates,
        string Summary
    );

    public static readonly CaseBriefInfo CaseBrief = new(
        Title: "Vũ Đại Kỳ Án: Đêm Canh Tư (Sinh Tồn 72 Giờ)",
        Subtitle: "Sinh Tồn 72 Giờ · 9 Nghi Phạm · Bức Tường Ký Họa Than Củi Lò Gạch Cũ (19 Vật Chứng · 13 Nhân Chứng · 4 Mắt Xích)",
        Era: "Tháng Mười 1941 · Đại Hoàng · Hà Nam",
        TotalClues: 19,
        TotalWitnesses: 13,
        TotalLogicGates: 4,
        Summary:
            "Đêm Canh Tư tháng Mười năm 1941 — Chí Phèo choàng tỉnh trong cơn say khướt ngay tại Nhà Ngang cuối vườn chuối Dinh Bá Kiến bên xác Lý Cường bị cắm dao bầu trước ngực. " +
            "Giữa mạng lưới 9 nghi phạm ai cũng mang mối hận với Lý Cường và hạn 72 giờ sinh tử trước khi lính huyện về đóng gông gỗ lim, bạn phải rút tang vật bóc mẽ lời nói dối, thu thập 19 dấu vết pháp y & bẫy nghi phạm, đóng dấu loại trừ trên Bảng 9 Chân Dung Than Củi và chốt Bản Cáo Trạng 4 ô trước khi bước ra sân Bá Kiến."
    );

    private static readonly IReadOnlyDictionary<string, string> NpcIdAliases =
        new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
        {
            ["npc-lai-do"] = "npc-lao-lai-do",
            ["npc-ong-tu"] = "npc-ong-tu-dinh",
            ["npc-ba-chu-quan"] = "npc-ba-hang-nuoc"
        };

    private static readonly IReadOnlyList<ClueModel> VillageClues =
    [
        // === MẮT XÍCH 1: PHÁ VỠ HIỆN TRƯỜNG GIẢ — NHÁT DAO SAU KHI CHẾT (M1, M2, M3) ===
        new(
            "clue-vet-dao-nguc",
            "ba-kien",
            "[M1] Vết Dao Bầu Cắm Ngực Lý Cường Không Máu Bắn Tia",
            "Khám vết dao bầu cắm trước ngực tử thi Lý Cường tại Nhà Ngang",
            "Con dao bầu mổ lợn cắm ngập trước ngực Lý Cường giữa nền Nhà Ngang cuối vườn chuối, nhưng quanh cán dao và vách ván tuyệt nhiên không có một giọt máu động mạch phun bắn tia nào — trái tim nạn nhân đã ngừng đập từ lâu trước khi lưỡi dao này đâm xuống để ngụy tạo hiện trường!",
            new Vec3Dto(-52.15, 1.48, -13.45),
            3.0
        ),
        new(
            "clue-vet-mau-ao-chi",
            "ba-kien",
            "[M2] Vết Máu Quệt Ngang Trên Áo Chí Phèo & Chén Rượu Cà Độc Dược",
            "Soi vệt máu quệt ngang vạt áo & chén rượu cặn thảo mộc bên chiếu",
            "Trên vạt áo vải thô của Chí Phèo là một vệt máu đen đặc bị ai đó cầm giẻ quệt ngang đều tăm tắp khi Chí đã ngất lịm, nằm cạnh chiếc chén sành lăn nghiêng còn đọng cặn bột hạt Cà độc dược (Datura metel) gây mê liệt và ức chế nôn mửa.",
            new Vec3Dto(-52.85, 1.32, -14.05),
            3.0
        ),
        new(
            "clue-sac-mat-tu-thi",
            "ba-kien",
            "[M3] Sắc Mặt Tử Thi: Môi & Mười Đầu Ngón Tay Tím Ngắt",
            "Khêu sáng đèn dầu soi kỹ sắc môi & mười đầu ngón tay Lý Cường",
            "Dưới quầng đèn dầu khêu bấc sáng trưng, vành môi và cả mười đầu móng tay Lý Cường tím đen ngắt một màu thiếu dưỡng khí điển hình của độc chất làm tê liệt trung khu hô hấp — hoàn toàn không phải sắc mặt trắng bệch do mất máu cấp vì đâm chém.",
            new Vec3Dto(-51.82, 1.45, -13.12),
            2.8
        ),

        // === MẮT XÍCH 2: LẬT TẨY THỜI GIAN TỬ VONG THẬT SỰ — CHẾT NGỬA TỪ CANH MỘT (M4, M5, M6) ===
        new(
            "clue-de-giay-kho",
            "ba-kien",
            "[M4] Đế Giày Vải Lý Cường Khô Ráo Trước Mưa Canh Ba",
            "Khêu sáng đèn dầu lật soi đế giày vải của tử thi Lý Cường",
            "Ngoài vườn chuối mưa phùn đổ từ cuối Canh Ba làm bùn đất nhão nhoẹt, nhưng hai đế giày vải dưới chân Lý Cường lại khô cong không dính một hạt bùn ướt — chứng tỏ hắn đã bước vào Nhà Ngang và bỏ mạng từ đầu hôm khi trời còn khô ráo!",
            new Vec3Dto(-51.55, 1.28, -13.88),
            2.8
        ),
        new(
            "clue-vet-hoen-tu-thi",
            "ba-kien",
            "[M5] Vết Hoen Tử Thi Đóng Cứng Ở Lưng (Livor Mortis)",
            "Khêu sáng đèn dầu vạch vạt áo sau lưng tử thi nằm sấp",
            "Dù xác Lý Cường đang bị đặt nằm ÚP SẤP dưới đất, toàn bộ mảng máu tụ hoen tử thi (Livor Mortis) màu tím bầm lại đóng cứng cố định dọc hai bả vai và sống LƯNG, ấn ngón tay vào không còn trắng ra — bằng chứng y học đanh thép rằng nạn nhân đã chết NẰM NGỬA ít nhất 5–6 tiếng từ Canh Một rồi mới bị kéo lật sấp lúc Canh Tư!",
            new Vec3Dto(-52.42, 1.42, -13.02),
            2.8
        ),
        new(
            "clue-tu-the-co-cung",
            "ba-kien",
            "[M6] Khớp Tay Co Cứng (Rigor Mortis) & Vệt Bụi Kéo Lê Từ Phản Gỗ",
            "Kiểm tra khớp cổ tay co cứng & vệt bụi kéo lê từ phản gỗ xuống đất",
            "Hai khớp khuỷu tay và hàm Lý Cường đã co cứng toàn thân (Rigor Mortis chỉ đạt đỉnh sau 5–6 giờ tử vong), còn lớp bụi tro từ chiếc phản gỗ góc trong kéo dài thành vệt trượt nặng xuống nền đất nơi Chí Phèo nằm gục — xác chết đã bị lôi từ trên phản gỗ xuống để dàn cảnh!",
            new Vec3Dto(-53.05, 1.34, -13.52),
            3.0
        ),

        // === MẮT XÍCH 3: THU HẸP VÒNG VÂY — NGƯỜI ĐÀN BÀ ÁO LỤA HOA HIÊN TRONG NHÀ BÁ KIẾN (M7, M8, M9) ===
        new(
            "clue-dan-cho-ba-kien",
            "ba-kien",
            "[M7] Đàn Chó Dữ Vườn Bá Kiến Khỏe Mạnh Không Sủa Đêm Án Mạng",
            "Quan sát chuồng chó săn vườn sau Dinh Bá Kiến & máng ăn sạch bả",
            "Đàn chó săn hung dữ thả rông quanh vườn chuối và Nhà Ngang hoàn toàn khỏe mạnh, máng ăn sạch không hề dính bả mê, nhưng suốt đêm án mạng chúng không sủa lấy một tiếng — hung thủ ra vào Nhà Ngang và bếp sau bắt buộc phải là người chủ quen hơi sống ngay trong nội viện Dinh Bá Kiến!",
            new Vec3Dto(-47.2, 1.45, -16.8),
            3.6
        ),
        new(
            "clue-ba-la-ngon-bep",
            "ba-kien",
            "[M8] Bã Lá Ngón Trong Đống Tro Bếp Mới Đổ & Chìa Khóa Đồng",
            "Bới đống tro bếp mới đổ sau rào tre lấy gói bã lá ngón & chìa đồng",
            "Vùi dưới lớp tro bếp còn hơi ấm vừa đổ sát bờ rào tre sau chái bếp Dinh Bá Kiến là bã thuốc bắc trộn rễ Lá ngón ruột vàng và vỏ hạt Cà độc dược, nằm cạnh chiếc chìa khóa đồng chạm hoa thị bị tuột rơi trong lúc vội phi tang (tang vật cầm tay — phải mang về ghim lên Tường Lò Gạch kẻo bị tuần đinh lục thu!).",
            new Vec3Dto(-54.3, 1.64, -11.5),
            3.4
        ),
        new(
            "clue-chi-to-hoa-hien",
            "ba-kien",
            "[M9] Sợi Chỉ Máu Mắc Đinh Sắt Chân Phản Gỗ",
            "Khêu sáng đèn dầu gỡ sợi chỉ bết máu mắc đinh sắt chân phản gỗ",
            "Mắc căng vào mũ đinh sắt nhô ra ở chân chiếc phản gỗ trong Nhà Ngang — đúng chỗ xác Lý Cường bị kéo xuống đất — là một sợi chỉ tơ dệt mịn bị máu khô làm đen sẫm (tang vật cầm tay — cần rửa bằng rượu trắng để lộ sắc lụa Hà Đông màu hoa hiên và mang về ghim lên Tường Lò Gạch!).",
            new Vec3Dto(-51.92, 1.46, -12.74),
            2.8
        ),

        // === MẮT XÍCH 4: ĐẬP TAN NGOẠI PHẠM PHÒNG THUỐC PHIỆN CỤ BÁ (M10, M12, M13) ===
        new(
            "clue-khay-thuoc-phien",
            "ba-kien",
            "[M10] Tẩu & Hộp Sái Thuốc Phiện Cụ Bá Pha Nhựa Anh Túc Đặc",
            "Khám tẩu & hộp sái thuốc phiện trộn nhựa anh túc đặc phòng Cụ Bá",
            "Trên khay đèn thuốc phiện khảm trai trong Gian Chính, hộp sái thuốc đêm nay đặc quánh nhựa anh túc sống pha đậm gấp đôi mọi ngày — thứ thuốc khiến Cụ Bá Kiến vừa hút xong lúc đầu hôm đã lịm sâu mất sạch cảm giác canh giờ, tạo kẽ hở để người hầu đèn lẻn ra vườn sau dựng hiện trường!",
            new Vec3Dto(-44.36, 1.82, -28.96),
            3.4
        ),
        new(
            "clue-guoc-moc-ba-ba",
            "ba-kien",
            "[M12] Đôi Guốc Mộc Ngoài Hiên Buồng Bà Ba Kẹt Lá Chuối Mục",
            "Khêu sáng đèn dầu soi đôi guốc mộc ướt mưa dưới hiên buồng Bà Ba",
            "Đôi guốc mộc sơn đen xếp dưới hiên Tả Vu buồng Bà Ba đã được chùi vội mặt trên, nhưng kẽ quai nhung vẫn ướt lạnh nước mưa đêm và dưới khe đế gỗ kẹt chặt mảnh lá chuối mục lẫn đất sét đỏ chỉ có ở lối mòn Nhà Ngang cuối vườn chuối (tang vật cầm tay — mang về ghim lên Tường Lò Gạch!).",
            new Vec3Dto(-32.23, 1.36, -29.67),
            3.2
        ),
        new(
            "clue-ao-lua-so-no-buong",
            "ba-kien",
            "[M13] Áo Lụa Hoa Hiên Rách Gấu Đáy Rương & Cuốn Sổ Nợ Gốc Dưới Hũ Gạo",
            "Mở khóa đồng rương gỗ & lục đáy hũ gạo sành trong buồng Bà Ba",
            "Dưới đáy rương gỗ khóa đồng trong buồng Bà Ba giấu tấm áo dài lụa Hà Đông màu hoa hiên bị toạc mất một đường chỉ gấu áo khớp khít sợi chỉ ở chân phản Nhà Ngang; còn vùi sâu dưới đáy hũ gạo sành góc buồng chính là Cuốn Sổ Nợ Gốc bìa đen mà Bà Ba lén trộm định bán cho phe đối lập nên mới ra tay sát hại Lý Cường để bịt miệng!",
            new Vec3Dto(-32.81, 1.68, -33.45),
            3.4
        ),

        // === 3 MANH MỐI ĐỐI CHỨNG & BẪY ĐÁNH LẠC HƯỚNG (RED HERRINGS) ===
        new(
            "clue-don-thuoc-lang-ky",
            "cho-que",
            "[Đối Chứng] Gói Thuốc Bổ Thận Gốc Lành Tính Tại Tiệm Thầy Lang Ký",
            "Đối chứng phương thuốc bổ thận gốc trên quầy hiệu thuốc Thầy Lang Ký",
            "Sổ bốc thuốc và gói thang mẫu tại tiệm Thầy Lang Ký chứng minh thang thuốc bổ thận Lý Cường mua chiều qua chỉ gồm thục địa, hoài sơn, kỷ tử hoàn toàn lành tính — độc chất Lá ngón và Cà độc dược chắc chắn đã bị kẻ trong Dinh Bá Kiến sắc riêng pha lén vào bát thuốc lúc Canh Một!",
            new Vec3Dto(15.2, 1.85, 9.1),
            3.6
        ),
        new(
            "clue-dong-bac-tu-lang",
            "xom-bac",
            "[Lời Nhắn Ma] Hai Hào Bạc Trắng Mới Tinh & Bầu Rượu Của Tự Lãng",
            "Kiểm tra hai đồng hào bạc trắng & bầu rượu cúng trên bệ thờ Miếu Cổ",
            "Trên bệ đá Miếu Thổ Thần nơi lão thầy cúng Tự Lãng hay ngồi nhậu là hai đồng hào bạc trắng mới tinh còn thoảng mùi phấn sáp buồng khuê: chính kẻ hầu buồng trong Dinh Bá Kiến đã thuê Tự Lãng chuốc rượu dụ Chí Phèo mò vào Nhà Ngang lúc nửa đêm để làm con tốt thí mạng!",
            new Vec3Dto(24.47, 2.02, -58.86),
            3.6
        ),
        new(
            "clue-dau-chan-doi-tao",
            "ba-kien",
            "[Bẫy Nghi Phạm] Dấu Chân Đàn Ông Lạ Dẫm Cỏ Ướt Ngoài Tường Rào Vườn Chuối",
            "Soi vệt dấu chân đàn ông dẫm nát cỏ ướt ngoài tường rào vườn chuối",
            "Ngoài bờ tường đất rào vườn chuối có hàng dấu giày đàn ông dẫm trên cỏ đã ướt đẫm mưa cuối Canh Ba nhưng chỉ đứng thập thò bên ngoài tường chứ không hề bước lọt vào sân trong (bẫy nghi phạm Đội Tảo: đàn ông phe Đội Tảo chỉ mò tới ngoài rào đợi mua trộm Sổ Nợ sau khi Lý Cường đã chết cứng từ Canh Một!).",
            new Vec3Dto(-49.8, 1.42, -21.5),
            3.6
        ),
        new(
            "clue-goi-ba-lao-hac",
            "dan-thuong",
            "[Bẫy Nghi Phạm] Gói Bả Chó Thạch Tín Giấu Dưới Chõng Tre Nhà Lão Hạc",
            "Kiểm tra gói giấy bản buộc kín bột bả xám dưới gầm chõng tre nhà Lão Hạc",
            "Dưới gầm chõng tre góc sân Lão Hạc giấu một gói giấy bản gói bột bả chó thạch tín xám ngoét còn mới nguyên — bẫy nghi phạm dễ khiến người vội vàng kết tội Lão Hạc trả thù Lý Cường ép bán vườn và Cậu Vàng! Tuy nhiên thạch tín gây nôn thốc máu tươi và co giật dữ dội, hoàn toàn trái ngược cái chết nằm ngửa êm ru môi tím ngắt do Lá ngón của Lý Cường.",
            new Vec3Dto(48.4, 1.48, 34.8),
            3.6
        ),
        new(
            "clue-sach-duoc-ong-giao",
            "xom-giua",
            "[Bẫy Nghi Phạm] Bản Thảo Độc Thảo Hán Nôm & Đơn Chuộc Vườn Bị Xé Nhà Ông Giáo",
            "Soi cuốn sách chép tay mục Đoạn Trường Thảo & tờ đơn rách trên bàn Ông Giáo",
            "Trên án thư hiên nhà Ông Giáo mở sẵn trang sách Hán Nôm ghi chép tỉ mỉ độc tính Lá ngón và Cà độc dược, kẹp cạnh tờ đơn xin khất nợ chuộc vườn giúp Lão Hạc vừa bị Lý Cường xé toạc chiều qua! Một cái bẫy tình nghi sắc lẹm, nhưng đàn chó dữ nhà Bá Kiến đã sủa vang đuổi Ông Giáo ngay ngoài cổng sau từ đầu tối.",
            new Vec3Dto(2.45, 1.56, 19.85),
            3.6
        ),
        new(
            "clue-vet-keo-ben-do",
            "ben-song",
            "[Bẫy Nghi Phạm] Vệt Kéo Hòm Gỗ Nặng & Mái Chèo Bết Nhựa Đỏ Tại Bến Đò Chính",
            "Soi vệt kéo hòm nặng trên bậc đá ướt & mái chèo sẫm màu của Lão Lái Đò",
            "Trên bậc đá xanh Bến Đò Chính lúc mưa Canh Ba hằn sâu hai rãnh kéo vật nặng kèm chiếc mái chèo tre nứt bết vệt nâu đỏ sẫm như máu khô — bẫy nghi phạm chỉ vào Lão Lái Đò mang mối thù con gái bị Lý Cường bức tử! Nhưng mùi hăng chát trên mái chèo thực chất là nhựa vỏ sú xảm thuyền và hòm gỗ chỉ là rượu lậu chở lúc mưa.",
            new Vec3Dto(12.2, 1.24, 63.9),
            3.6
        ),
        new(
            "clue-vo-dao-hau-cung",
            "trung-tam",
            "[Bẫy Nghi Phạm] Giá Gỗ Tế Đình Mất Cắp Dao Bầu & Sổ Hương Hỏa Tẩy Xóa",
            "Khám giá dao mổ lợn tế lễ trống không bên hiên Đại Đình Vũ Đại",
            "Trên giá gỗ hậu cung Đình Làng do Ông Từ trông coi vừa mất biến đúng con dao bầu mổ lợn cúng đình bản rộng, đặt cạnh quyển sổ thu chi hương hỏa có vết cạo sửa mà Lý Cường vừa dọa phanh phui! Thế nhưng nhát dao bầu trên ngực Lý Cường chỉ đâm vào xác đã ngừng tim từ lâu để ngụy tạo hiện trường.",
            new Vec3Dto(20.2, 1.46, -3.4),
            3.6
        )
    ];

    private static readonly IReadOnlyList<NpcWitnessModel> VillageNpcs =
    [
        new(
            "npc-ba-hang-nuoc",
            "Bà Bán Rong Gánh Hàng Phố Chợ",
            "Chủ quán nước & gánh hàng dãy chợ đối diện Sân Đình",
            "Hỏi chuyện Bà Chủ Quán Nước đang trông gánh hàng Phố Chợ",
            new Vec3Dto(14.5, 1.5, 6.5),
            [
                "Ối giời ơi... bác Chí đấy ư?! Cả làng đang khua mõ ầm ĩ bảo bác đâm chết cậu Lý Cường ở Nhà Ngang cuối vườn chuối nhà Cụ Bá, hạn đúng ba ngày bảy mươi hai tiếng lính trên huyện về là đóng gông giải đi đấy!",
                "Chiều hôm qua tôi thấy cậu Lý Cường ghé tiệm Thầy Lang Ký ngay dãy chợ này cắt thang thuốc bổ thận đem về dinh, lúc sau lại thấy con ở buồng Bà Ba lén ra đầu chợ hỏi tìm lão Tự Lãng với bầu rượu nếp!",
                "Bác muốn sống thì đừng để tuần đinh tóm được khi trong vạt áo đang giấu đồ nhà Cụ Bá — hễ vớ được vật gì phải mang về Lò Gạch Cũ cất giấu ngay đi!"
            ]
        ),
        new(
            "npc-ong-tu-dinh",
            "Ông Từ Giữ Đình Vũ Đại",
            "Thủ từ Khu Trung Tâm Đại Đình",
            "Hỏi chuyện Ông Từ trước Nghi môn Sân Đình",
            new Vec3Dto(18.5, 1.5, -1.5),
            [
                "Nam mô A Di Đà Phật... Anh Chí nghe lão dặn: ba ngày bảy mươi hai tiếng ngắn chẳng tày gang, hễ bị đám tuần đinh quật gậy bắt được là mất đứt sáu tiếng đồng hồ nằm mê man lại thêm mang tiếng đấy!",
                "Đêm qua lão thức gõ chuông canh nên nhớ rành rọt từng khắc trời đất: Canh Một với Canh Hai trời lặng gió khô ráo hoàn toàn, mãi tới cuối Canh Ba sang đầu Canh Tư cơn mưa phùn lạnh mới đổ xuống rào rạt trên mái ngói!",
                "Hễ ai khai bước chân ra ngoài vườn lúc Canh Ba không ướt mưa, hay ai đi mưa lúc Canh Tư mà giả vờ ngủ trong buồng từ sớm, anh cứ lấy mốc mưa phùn ấy mà vạch mặt!"
            ]
        ),
        new(
            "npc-lao-hac",
            "Lão Hạc",
            "Lão nông Khu Gia Trang Dân Thường",
            "Trò chuyện cùng Lão Hạc bên sân phơi thóc vàng",
            new Vec3Dto(46.8, 1.5, 36.4),
            [
                "Anh Chí... người cùng khổ ở cái đất Vũ Đại này hễ sẩy chân là bị người ta đẩy xuống vực ngay. Nghe tin Cụ Bá cho anh bảy mươi hai giờ trước khi trình quan huyện, lão biết trong dinh họ Bá đang có kẻ muốn mượn tay quan trên bịt đầu mối cuốn Sổ Nợ Gốc!",
                "Cuốn Sổ Nợ Gốc bìa sơn đen ấy nắm văn tự cầm cố nửa ruộng vườn làng này. Chiều qua Lý Cường còn quát ầm lên rằng kẻ nào trong nội gia dám trộm Sổ Nợ đem rao bán cho phe Đội Tảo thì sáng mai hắn trình Cụ Bá cạo trọc bôi vôi!",
                "Mấy bụi chuối rậm sau vườn nhà Cụ Bá tối lắm, anh ngồi thụp xuống che bớt ánh đèn dầu thì tuần đinh khó thấy, nhưng đàn chó săn nhà ấy thính mũi lắm — phải có nắm cơm nguội ném ra dụ chúng mới êm được anh ạ."
            ]
        ),
        new(
            "npc-lao-lai-do",
            "Lão Lái Đò Châu Giang",
            "Chở đò đêm dọc 4 bến nước Sông Châu Giang",
            "Hỏi nhỏ Lão Lái Đò Bến Sông Châu Giang",
            new Vec3Dto(13.6, 1.5, 62.8),
            [
                "Khẽ cái mồm thôi anh Chí! Lính tuần chốt chặt bốn bến đò Sông Châu Giang rồi, chưa lật tẩy được hung thủ thật trong vòng bảy mươi hai giờ thì không con đò nào dám chở anh sang sông đâu!",
                "Khi đi trên đường gạch ngoài làng mà lỡ chạm mặt tuần đinh lúc chưa bị nghi ngờ quá nặng, anh cứ lăn đùng ra giả say hát nhảm như mọi bận — đám tuần đinh chán ghét chửi vài câu là bỏ đi, chứ chui vào trong tường rào Dinh Bá Kiến thì trò giả say không cứu được đâu!",
                "Còn muốn cạy mồm mấy gã bợm rượu lì lợm như lão Tự Lãng trên Miếu Cổ hay gã Đội Tảo bên Xóm Bắc, phải lúc nào trong người có dăm ba chén men máu liều anh mới dọa rạch mặt ăn vạ bắt chúng nhả bạc nhả lời được!"
            ]
        ),
        new(
            "npc-ba-kien",
            "Cụ Bá Kiến (Tiên Chỉ Làng Vũ Đại)",
            "Đại địa chủ Dinh Cơ Khu Tây Bắc",
            "Đối chất với Cụ Bá Kiến trước thềm Gian Chính Dinh Cơ",
            new Vec3Dto(-37.6, 1.85, -23.9),
            [
                "Hừ... Thằng Chí Phèo đấy ư? Sáng sớm người nhà tao phát hiện mày nằm bẹp cạnh xác thằng Lý Cường bị đâm dao bầu ngay trong Nhà Ngang cuối vườn chuối! Mềm nắn rắn buông — tao chưa báo lính huyện gông cổ mày ngay là vì cuốn Sổ Nợ Gốc của nhà tao cũng không cánh mà bay!",
                "Tao cho mày đúng bảy mươi hai giờ đồng hồ! Khôn hồn thì lùng cho ra kẻ nào mượn tay mày giết con tao và giấu cuốn Sổ Nợ Gốc ở đâu đem nộp lại trước thềm dinh này; bằng không hết bảy mươi hai tiếng hay để tuần đinh tóm cổ quá nhiều lần thì gông gỗ lim chờ sẵn!",
                "Đừng có nhìn láo vào buồng trong! Tối qua từ lúc lên đèn thuốc phiện, con Ba vợ ba tao ngồi tiêm thuốc hầu tao suốt đêm, mãi lúc trống điểm canh khuya nó mới trèo lên sập nằm cạnh — chân nó lạnh ngắt làm tao giật cả mình tỉnh giấc đấy!"
            ]
        ),
        new(
            "npc-thi-no",
            "Thị Nở",
            "Người đàn bà nấu Cháo Hành chờ Chí ở Lò Gạch Cũ",
            "Trò chuyện cùng Thị Nở bên vườn chuối lối về Lò Gạch Cũ",
            new Vec3Dto(-29.2, 1.5, 33.4),
            [
                "Anh Chí ơi... anh trốn khỏi cái Nhà Ngang đẫm máu ấy được rồi ư?! Tôi đem nồi cháo hành nóng với ổ rơm khô giấu sẵn cho anh ở đằng Lò Gạch Cũ rồi đấy, cứ về tới Lò Gạch là bọn tuần đinh không dám mò vào đâu!",
                "Mỗi lần tay anh run bần bật vì vã rượu hay đầu óc quay cuồng vì uống quá chén không nghĩ ngợi nối dây trên bức tường gạch được, anh cứ về Lò Gạch húp một bát cháo hành nóng của tôi là người tỉnh táo đầm tay ngay!",
                "Trước lúc nằm ổ rơm chợp mắt ở Lò Gạch, anh cứ dặn tôi một việc: tôi đi xin mấy nắm cơm nguội về cho anh ném dụ đàn chó săn nhà Cụ Bá, hoặc tôi lẻn qua bờ rào bếp sau dò la đống tro thuốc cho anh nhé!"
            ]
        ),
        new(
            "npc-ong-giao",
            "Ông Giáo (Thầy Đồ Thứ)",
            "Tri thức nghèo Khuôn Viên Nho Học Giữa Làng",
            "Trò chuyện cùng Ông Giáo trước sân gạch Nhà Nho Học",
            new Vec3Dto(3.85, 1.5, 20.55),
            [
                "Anh Chí, nép vào bóng hiên đi! Sách pháp y phương Tây tôi từng đọc ở Hà Nội viết rất rõ: người sống bị đâm trúng ngực máu phải phun thành tia; nếu vết dao không bắn máu mà môi tím ngắt, hoen máu lại tụ cứng ở LƯNG dù xác nằm sấp thì nạn nhân đã chết ngửa vì thuốc độc từ nhiều giờ trước!",
                "Những dấu vết nhỏ như sắc môi, rãnh đế giày hay sợi chỉ mắc đinh phản gỗ bắt buộc phải khêu đèn dầu lên nấc sáng nhất và giữ bàn tay không run mới soi thấy được; nếu sợi chỉ bết máu đen, anh hãy đổ rượu trắng rửa sạch sẽ lộ ra màu tơ thật.",
                "Trí nhớ người say dễ lẫn lộn lắm — anh hãy dùng than củi vẽ phác từng đầu mối rồi ghim hết lên Bức Tường Gạch cong trong lòng Lò Gạch Cũ. Khi đầu óc ở mức tỉnh táo vừa độ, căng dây nối đủ bốn mắt xích trên tường gạch ấy sẽ chỉ thẳng ra mặt hung thủ!"
            ]
        ),
        new(
            "npc-ong-an-xin",
            "Ông Hành Khất Già",
            "Lão ăn xin chống gậy đầu Phố Chợ – Ngã Ba Đình",
            "Hỏi chuyện Ông Hành Khất đang co ro bên đường gạch Phố Chợ",
            new Vec3Dto(4.2, 1.5, -0.6),
            [
                "Cậu Chí đi khẽ thôi! Đàn chó săn thả quanh vườn chuối nhà Cụ Bá mũi thính như ma — cậu có tắt đèn ngồi im trong bụi chuối mà đứng gần bảy tám thước chúng vẫn đánh hơi sủa ầm gọi tuần đinh chạy tới đấy!",
                "Muốn khóa mõm lũ chó ấy thì phải thủ sẵn nắm cơm nguội trộn mỡ trong túi, ném ra xa cho chúng chúi mũi tranh nhau ăn độ đôi mươi giây rồi lẻn nhanh qua Nhà Ngang với dãy Tả Vu!",
                "À này... lão thầy cúng Tự Lãng trên Miếu Thổ Thần mọi ngày rách mướp không có xu lẻ uống rượu, thế mà đêm qua tự dưng xóc leng keng hai đồng hào bạc trắng mới tinh trong túi đấy cậu Chí ạ!"
            ]
        ),
        new(
            "npc-thang-co",
            "Thằng Cò (Cậu Bé Chăn Trâu)",
            "Đứa trẻ nghèo đứng ngóng trâu bên Cổng Làng Cây Đa",
            "Hỏi nhỏ Thằng Cò đang đứng nấp bên Cổng Làng Cổ",
            new Vec3Dto(10.6, 1.5, 51.2),
            [
                "Chú Chí ơi! Tối qua cháu đi tìm trâu lạc nấp ngoài bờ tre vườn chuối nhà Cụ Bá từ chập tối Canh Một tới khuya nên cháu biết rõ lắm!",
                "Suốt từ Canh Một tới trước cơn mưa phùn cuối Canh Ba, trong Nhà Ngang có ánh đèn lập lòe mà cả đàn chó dữ nhà Cụ Bá nằm im re vẫy đuôi chẳng sủa tiếng nào — chắc chắn người ra vào Nhà Ngang lúc ấy là chủ trong dinh!",
                "Mãi tới lúc mưa phùn đã đổ ướt đẫm cỏ ngoài bờ tường rào mới có một gã đàn ông bên phe ông Đội Tảo mò tới đứng thập thò ngoài tường vườn chuối ngóng vào rồi lại bỏ chạy về Xóm Bắc thôi!"
            ]
        ),
        new(
            "npc-ba-ba",
            "Bà Ba Bá Kiến",
            "Vợ ba trẻ của Cụ Bá — Nghi phạm trong buồng khuê Tả Vu",
            "Dò hỏi Bà Ba đang phe phẩy quạt lụa trước hiên Tả Vu Dinh Cơ",
            new Vec3Dto(-40.6, 1.5, -25.8),
            [
                "Ấy chết... thằng Chí Phèo mất dạy! Cụ lớn cho mày bảy mươi hai giờ đi tìm kẻ trộm sổ chứ có cho mày bén mảng lại gần buồng khuê Tả Vu của tao đâu?!",
                "Đêm qua cậu Lý Cường uống thuốc gì ở Nhà Ngang rồi trúng gió hay bị ai đâm tao làm sao biết được! Suốt từ đầu hôm tao ngồi châm tẩu thuốc phiện hầu Cụ lớn trong Gian Chính không bước chân ra khỏi hiên lấy nửa bước!",
                "Mày liếc mắt nhìn đôi guốc mộc với cái rương khóa đồng trong buồng tao làm gì?! Biến ngay ra khỏi sân trong trước khi tao hô tuần đinh vào quật gậy lột sạch đồ trong áo mày bây giờ!"
            ],
            true
        ),
        new(
            "npc-tu-lang",
            "Thầy Cúng Tự Lãng",
            "Lão thầy cúng bợm rượu tại Miếu Thổ Thần Cổ",
            "Gặng hỏi Tự Lãng đang ôm bầu rượu bên bệ thờ Miếu Cổ",
            new Vec3Dto(23.2, 1.35, -56.2),
            [
                "Khà khà... Chú Chí đấy à! Hôm qua anh em mình uống cạn bầu rượu ở chợ vui thế, sao sáng ra thiên hạ đã đồn chú vác dao bầu đâm chết cậu Lý Cường trong Nhà Ngang rồi?",
                "Hai đồng hào bạc trắng trên bệ thờ ấy hả... ờ thì lộc thánh cho lão mua rượu cúng chứ ai thuê mướn gì đâu! Miệng lão khô khốc thế này, không có đồng bạc lẻ hay chén rượu cay — hoặc trừ phi thằng nào nổi máu chí phèo ăn vạ — thì còn lâu lão mới nhớ ra ai đã nhắn chú mò vào Nhà Ngang!",
                "Thôi đừng làm ầm lên nữa! Chính con ở thân tín buồng Bà Ba dúi cho lão hai hào bạc mới tinh còn thơm mùi phấn sáp với vò rượu pha sẵn, dặn lão rủ chú khuya mò vào Nhà Ngang uống nốt chỗ rượu thưởng đấy!"
            ],
            true
        ),
        new(
            "npc-lang-ky",
            "Thầy Lang Ký",
            "Chủ tiệm thuốc Bắc Phố Chợ Vũ Đại",
            "Hỏi Thầy Lang Ký về thang thuốc bổ thận của Lý Cường",
            new Vec3Dto(16.4, 1.4, 10.6),
            [
                "Này anh Chí, tiệm thuốc của lão làm ăn lương thiện ba đời, nếu anh đang bị tuần đinh truy nã rầm rộ khắp chợ thì chớ có đứng lâu trước cửa tiệm kẻo liên lụy lão!",
                "Chiều qua chính tay cậu Lý Cường tới tiệm lão bốc một thang lục vị bổ thận gồm toàn thục địa, hoài sơn, sơn thù, đỗ trọng lành như đất — gói thuốc đối chứng lão vẫn còn để ngay trên quầy kia kìa!",
                "Nếu xác cậu Cường môi và mười móng tay tím ngắt mà không hề nôn mửa, thì kẻ hạ độc đã cao tay sắc riêng rễ Lá ngón rồi pha thêm bột hạt Cà độc dược để kìm cơn nôn, làm nạn nhân lịm đi êm ru trên phản gỗ!"
            ],
            true
        ),
        new(
            "npc-doi-tao",
            "Đội Tảo",
            "Kỳ mục đối đầu phe Bá Kiến tại Gia Trang Xóm Bắc",
            "Chất vấn Đội Tảo trước sân Gia Trang Xóm Bắc",
            new Vec3Dto(-7.2, 1.4, -41.5),
            [
                "Hừ! Thằng Chí Phèo tưởng tao sợ cái thói chửi đổng của mày chắc? Thằng Lý Cường chết ở Nhà Ngang nhà lão Bá chứ có chết ở đất Xóm Bắc nhà tao đâu mà mày mò tới đây!",
                "Dấu giày đàn ông ngoài bờ tường vườn chuối lúc mưa Canh Ba ấy à... ừ thì đàn em tao có ra đứng ngoài bờ rào thật, nhưng là vì có đàn bà trong nội viện nhà lão Bá mật ước hẹn bán rẻ cuốn Sổ Nợ Gốc cho tao lấy vàng trốn đi!",
                "Đàn em tao đứng dầm mưa ngoài rào đợi mãi chẳng thấy mụ ấy đem sổ ra, nhòm qua khe rào đã thấy cửa Nhà Ngang khép hờ có xác người cứng đờ từ đời nào nên mới co giò chạy về — kẻ giết Lý Cường chính là mụ đàn bà giữ cuốn Sổ Nợ trong buồng ấy!"
            ],
            true
        )
    ];

    public VillageWorldService(IWebHostEnvironment env, IConfiguration config)
    {
        _env = env;
        _config = config;
    }

    public IReadOnlyList<ZoneModel> GetZones() => VillageZones;

    public IReadOnlyList<ClueModel> GetClues() => VillageClues;

    public ClueModel? FindClueById(string clueId) =>
        VillageClues.FirstOrDefault(c => string.Equals(c.Id, clueId, StringComparison.OrdinalIgnoreCase));

    public NpcWitnessModel? FindNpcById(string npcId)
    {
        var canonicalId = NpcIdAliases.TryGetValue(npcId, out var mapped) ? mapped : npcId;
        return VillageNpcs.FirstOrDefault(n => string.Equals(n.Id, canonicalId, StringComparison.OrdinalIgnoreCase));
    }

    public IReadOnlyList<WeatherPresetModel> GetWeatherPresets() => Presets;

    public AssetInventoryDto GetAssetInventory()
    {
        var glbDirName = _config["VillageAssets:GlbDirectory"] ?? "asset";
        var ktxDirName = _config["VillageAssets:Ktx2Directory"] ?? "BackGroud Crass";

        var glbPath = Path.Combine(_env.ContentRootPath, glbDirName);
        var ktxPath = Path.Combine(_env.ContentRootPath, ktxDirName);

        var glbFiles = Directory.Exists(glbPath)
            ? Directory.GetFiles(glbPath, "*.glb")
                .Select(Path.GetFileName)
                .Where(f => !string.IsNullOrEmpty(f))
                .Cast<string>()
                .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
                .ToList()
            : [];

        var ktxFiles = Directory.Exists(ktxPath)
            ? Directory.GetFiles(ktxPath, "*.ktx2")
                .Select(Path.GetFileName)
                .Where(f => !string.IsNullOrEmpty(f))
                .Cast<string>()
                .OrderBy(f => f, StringComparer.OrdinalIgnoreCase)
                .ToList()
            : [];

        return new AssetInventoryDto(glbFiles.Count, glbFiles, ktxFiles.Count, ktxFiles);
    }

    public VillageWorldManifestDto GetWorldManifest() =>
        new(
            WorldScale: 1.0,
            PlayerConfig: DefaultPlayerConfig,
            WeatherPresets: Presets,
            RiverControlPoints: RiverPoints,
            Roads: RoadNetwork,
            Ponds: VillagePonds,
            Zones: VillageZones,
            Clues: VillageClues,
            Npcs: VillageNpcs,
            Assets: GetAssetInventory()
        );
}
