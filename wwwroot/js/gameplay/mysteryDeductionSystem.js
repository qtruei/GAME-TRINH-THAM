import { witnessTopics, supportsChallenge } from './witnessChallenges.js';
import { resolveFinale } from './endingResolver.js';
import { M13, newStory, choices, storyStep } from './storyBranchSystem.js';
/**
 * VŨ ĐẠI KỲ ÁN: ĐÊM CANH TƯ (SINH TỒN 72 GIỜ & BỨC TƯỜNG PHÁ ÁN LÒ GẠCH — 1941)
 * Pure-ESM 72-Hour Survival Loop, 3-Tier Oil Lamp & Sobriety/Withdrawal Gate,
 * Tangible Clue Extraction -> Lò Gạch Cũ 3D Brick Crime Wall (`carriedTangibles` -> `pinnedClueIds`),
 * Soft-Fail (-6h, +20 Suspicion, Confiscate Unpinned Tangibles) vs True Game Over (Gông Gỗ Lim),
 * Thị Nở Daily Safe-House Tasks, 4 "Golden Idol" Brick-Wall Logic Gates,
 * and 4-Round Bá Kiến Courtyard Showdown with seven branching endings.
 *
 * Zero DOM dependencies, zero per-frame heap allocations.
 */

export const KILN_SAFEHOUSE_POSE = Object.freeze({
  x: -61.85,
  y: null,
  z: -7.15,
  yaw: 0.48,
  pitch: -0.05,
  crouch: false,
});

export const NHA_NGANG_WAKE_POSE = Object.freeze({
  x: -52.65,
  y: null,
  z: -13.82,
  yaw: 0.52,
  pitch: -0.22,
  crouch: true,
});

export const MYSTERY_ZONES = Object.freeze([
  {
    id: 'zone-nha-ngang',
    code: 'Khu IV-A',
    name: 'Nhà Ngang Cuối Vườn Chuối (Hiện Trường Án Mạng)',
  },
  {
    id: 'zone-vuon-bep',
    code: 'Khu IV-B',
    name: 'Vườn Chuối, Chuồng Chó & Bếp Sau Dinh Bá Kiến',
  },
  {
    id: 'zone-dinh-co',
    code: 'Khu IV-C',
    name: 'Gian Chính Cụ Bá & Tả Vu Buồng Bà Ba',
  },
  {
    id: 'zone-cho-que',
    code: 'Khu VI',
    name: 'Hiệu Thuốc Thầy Lang Ký — Phố Chợ Quê',
  },
  {
    id: 'zone-mieu-bac',
    code: 'Khu X',
    name: 'Miếu Thổ Thần Cổ (Tự Lãng) & Gia Trang Đội Tảo',
  },
]);

export const MYSTERY_EXPERIMENTS = Object.freeze({
  wash_silk_thread: {
    id: 'wash_silk_thread',
    title: 'Đổ rượu nếp trắng rửa sợi chỉ bết máu đen',
    buttonLabel: 'Đổ rượu trắng rửa sợi chỉ máu',
    doneLabel: '✓ Đã rửa lộ sợi tơ tằm Hà Đông màu hoa hiên',
    locationHint: 'Chân phản gỗ Nhà Ngang / Bệ đèn Lò Gạch Cũ',
    requiredClueIds: ['clue-chi-to-hoa-hien'],
    requiresSobrietyGoldenOrDrunk: true,
    description:
      'Nhỏ vài giọt rượu nếp trắng lên sợi chỉ mảnh bết máu khô đen gỡ từ đinh sắt chân phản gỗ Nhà Ngang để tẩy lớp huyết khối.',
    resultTitle: 'Phát hiện Pháp y: Tơ Tằm Hà Đông Nhuộm Sắc Đỏ Cam Hoa Hiên!',
    resultText:
      'Máu đen vừa tan trong rượu trắng liền lộ rõ thớ tơ tằm Hà Đông óng ả nhuộm màu đỏ cam hoa hiên! Cả làng Vũ Đại chỉ có duy nhất xấp lụa may áo dài mới của Bà Ba Bá Kiến trong buồng Tả Vu mang sắc tơ đắt đỏ này.',
    unlocksNote: 'Sợi chỉ chân phản gỗ là tơ lụa Hà Đông màu hoa hiên rách từ gấu áo Bà Ba.',
  },
});

export const MYSTERY_EXPERIMENT_LIST = Object.freeze(Object.values(MYSTERY_EXPERIMENTS));

export const MYSTERY_CLUE_META = Object.freeze({
  // =========================================================================
  // MẮT XÍCH 1: PHÁ VỠ HIỆN TRƯỜNG GIẢ — NHÁT DAO SAU KHI CHẾT (M1, M2, M3)
  // =========================================================================
  'clue-vet-dao-nguc': {
    id: 'clue-vet-dao-nguc',
    code: 'M1',
    order: 1,
    title: '[M1] Vết Dao Bầu Cắm Ngực Lý Cường Không Máu Bắn Tia',
    shortTitle: '[M1] Dao bầu cắm ngực không máu bắn tia',
    sketchType: 'butcher_knife_chest',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-1',
    coords: { x: -52.15, y: 1.48, z: -13.45 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Con dao bầu chọc thịt lợn cắm lút cán giữa ngực Lý Cường nhưng quanh vách ván và chiếu cói không hề có một giọt máu động mạch bắn tia — chỉ có vết máu rỉ đặc sẫm.',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Thi thể Lý Cường nằm sấp gục cạnh chân phản gỗ Nhà Ngang cuối vườn chuối; cán con dao bầu quen thuộc cắm ngập trước ngực, nhưng vạt áo lụa trắng quanh lưỡi dao chỉ thấm một quầng máu sẫm nhỏ.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Trái tim người đang sống khi bị dao bầu đâm xuyên ngực tất phải phụt máu động mạch bắn tung tóe lên vách gỗ và người đâm. Đằng này mép vết rạch nhợt nhạt, không co cơ, không một giọt máu bắn tia!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Nhát dao bầu này được đâm vào một cái xác ĐÃ NGỪNG TIM TỪ TRƯỚC để dựng hiện trường giả đổ vấy cho gã Chí Phèo hay vác dao rạch mặt ăn vạ!',
      },
    ],
  },
  'clue-vet-mau-ao-chi': {
    id: 'clue-vet-mau-ao-chi',
    code: 'M2',
    order: 2,
    title: '[M2] Vết Máu Quệt Ngang Trên Áo Chí Phèo & Chén Rượu Cà Độc Dược',
    shortTitle: '[M2] Máu quệt ngang áo Chí & Chén rượu mê',
    sketchType: 'datura_cup_blood_smear',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-1',
    coords: { x: -52.85, y: 1.32, z: -14.05 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Trên vạt áo vải nâu rách của Chí Phèo chỉ có một vệt máu quệt bôi ngang đều tăm tắp; cạnh chỗ Chí nằm gục là chén rượu nếp lắng đầy cặn hạt Cà độc dược gây mê liệt.',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Sát chỗ Chí Phèo vừa choàng tỉnh dưới đất nện là chiếc chén sành lăn nghiêng còn nồng mùi rượu nếp hăng ngái; trên vạt áo ngực Chí có một vệt máu khô bôi quệt từ trái sang phải.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Kẻ cầm dao đâm người thật phải bị máu bắn lấm tấm dạng giọt tròn lên cổ tay và vạt trước, chứ không thể là vệt bàn tay ai đó cố tình quệt lưỡi dao bôi ngang lên áo một người đang nằm bất tỉnh! Đáy chén sành lắng cặn vỏ hạt Cà độc dược (Datura metel) ngâm rượu gây mê man suốt hai canh giờ.',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Ai đó đã nhử Chí Phèo tới Nhà Ngang uống chén rượu pha Cà độc dược cho gục say như chết, rồi quệt máu lên áo Chí và nhét hắn nằm cạnh xác Lý Cường!',
      },
    ],
  },
  'clue-sac-mat-tu-thi': {
    id: 'clue-sac-mat-tu-thi',
    code: 'M3',
    order: 3,
    title: '[M3] Sắc Mặt Tử Thi: Môi & Mười Đầu Ngón Tay Tím Ngắt',
    shortTitle: '[M3] Môi & mười đầu ngón tay tím ngắt (Vi mô)',
    sketchType: 'cyanotic_lips_hands',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-1',
    coords: { x: -51.82, y: 1.45, z: -13.12 },
    isMicro: true,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Khêu bấc đèn dầu soi sát mặt và bàn tay Lý Cường: vành môi, khóe mắt và cả mười giường móng tay đều tím đen sẫm thay vì trắng bệch như người chết mất máu.',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Đưa ngọn đèn dầu khêu sáng sát gương mặt cứng đờ của Lý Cường: hai bờ môi hắn tím ngắt như quả mồng tơi chín, đồng tử giãn to và khóe miệng rỉ vệt bọt đắng sẫm màu.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Người chết vì đâm thủng tim mất máu cấp thì da mặt và móng tay phải trắng bệch như sáp. Trái lại, sắc tím đen ở môi và mười đầu ngón tay là triệu chứng điển hình của ngạt liệt cơ hô hấp cấp tính do trúng độc thảo cực mạnh!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Nguyên nhân tử vong thật sự của Lý Cường là TRÚNG ĐỘC NGẠT THỞ, tuyệt đối không phải do nhát dao bầu cắm trước ngực!',
      },
    ],
  },

  // =========================================================================
  // MẮT XÍCH 2: LẬT TẨY THỜI GIAN TỬ VONG THẬT SỰ — CHẾT NGỬA TỪ CANH MỘT (M4, M5, M6)
  // =========================================================================
  'clue-de-giay-kho': {
    id: 'clue-de-giay-kho',
    code: 'M4',
    order: 4,
    title: '[M4] Đế Giày Vải Lý Cường Khô Ráo Trước Mưa Canh Ba',
    shortTitle: '[M4] Đế giày vải khô ráo trước mưa Canh Ba (Vi mô)',
    sketchType: 'dry_cloth_shoes',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-2',
    coords: { x: -51.55, y: 1.28, z: -13.88 },
    isMicro: true,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Cơn mưa rào đổ xuống vườn chuối từ đầu Canh Ba làm lối ra Nhà Ngang nhão nhoẹt bùn đỏ, nhưng viền đế khâu chỉ trắng trên đôi giày vải của Lý Cường lại khô cong sạch bùn!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Khêu sáng đèn soi sát hai bàn chân Lý Cường: dù ngoài hiên Nhà Ngang đất vườn chuối lầy lội nước mưa từ đầu Canh Ba, đôi giày vải khâu chỉ trắng của hắn không hề dính một vệt bùn ướt nào.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Đế vải bông hễ chạm đất ẩm sau mưa là ngấm nước sẫm màu ngay lập tức. Đế giày khô cong chỉ vương chút bụi gạch sân trong chứng tỏ Lý Cường đã bước vào Nhà Ngang từ TRƯỚC KHI cơn mưa đầu Canh Ba trút xuống!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Lý Cường không hề đi ra Nhà Ngang lúc Canh Tư để cãi nhau với Chí Phèo — hắn đã có mặt và bỏ mạng ở đây từ đầu tối (Canh Một – Canh Hai), rất lâu trước khi Chí Phèo mò tới!',
      },
    ],
  },
  'clue-vet-hoen-tu-thi': {
    id: 'clue-vet-hoen-tu-thi',
    code: 'M5',
    order: 5,
    title: '[M5] Vết Hoen Tử Thi Đóng Cứng Ở Lưng (Livor Mortis)',
    shortTitle: '[M5] Vết hoen tử thi đóng cứng ở lưng (Vi mô)',
    sketchType: 'back_livor_mortis',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-2',
    coords: { x: -52.42, y: 1.42, z: -13.02 },
    isMicro: true,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Xác Lý Cường đang nằm úp sấp dưới đất, nhưng khi vén áo lưng lên soi đèn thì toàn bộ mảng máu tụ hoen tử thi lại đóng cứng đỏ bầm dọc hai bả vai và sống lưng (ấn ngón tay không trắng)!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Lật nhẹ vạt áo sau lưng cái xác đang nằm úp sấp: dưới ánh đèn dầu sáng rõ mảng da dọc hai bả vai và thắt lưng tím bầm phẳng lì in hằn nếp ván gỗ.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Sau khi tim ngừng đập, máu tĩnh mạch dồn xuống phần thấp nhất theo trọng lực và mất 3–4 tiếng mới đóng cứng cố định (ấn tay không phai). Xác nằm úp sấp mà vết hoen tử thi cố định hoàn toàn ở LƯNG chứng tỏ Lý Cường đã chết trong tư thế NẰM NGỬA trên phản gỗ từ khoảng Canh Một, rồi tới Canh Tư mới bị lật úp xuống đất để cắm dao vào ngực!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Bằng chứng pháp y đanh thép: lúc Chí Phèo say khướt mò tới lúc Canh Tư thì Lý Cường đã chết cứng trên phản gỗ từ bốn tiếng trước rồi!',
      },
    ],
  },
  'clue-tu-the-co-cung': {
    id: 'clue-tu-the-co-cung',
    code: 'M6',
    order: 6,
    title: '[M6] Khớp Tay Co Cứng (Rigor Mortis) & Vệt Bụi Kéo Lê Từ Phản Gỗ',
    shortTitle: '[M6] Khớp tay co cứng & Vệt kéo lê từ phản gỗ',
    sketchType: 'rigor_drag_dust',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-2',
    coords: { x: -53.05, y: 1.34, z: -13.52 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Cánh tay phải Lý Cường co cứng đờ lơ lửng không chạm mặt đất theo tư thế nằm trên phản, kèm vệt quét sạch bụi kéo dài từ mép phản gỗ xuống nền đất nơi đặt xác.',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Trên mặt phản gỗ kê sát vách trong Nhà Ngang còn chén thuốc bắc đổ nghiêng; một vệt quét bệt qua lớp bụi mỏng kéo tuột từ mép phản xuống đúng vị trí xác Lý Cường nằm sấp.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Khớp hàm, cổ và khuỷu tay tử thi đều đã co cứng toàn phần (rigor mortis đạt đỉnh sau 4–5 giờ tử vong): cánh tay phải vẫn giữ nguyên góc gập ôm ngực lúc nằm ngửa trên phản khiến khuỷu tay kênh hẳn khỏi mặt đất khi bị lật sấp!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Hung thủ không đủ sức vác bổng Lý Cường mà đã kéo lê cái xác cứng đờ từ trên phản gỗ xuống đất vào khoảng Canh Tư để dàn cảnh đâm dao!',
      },
    ],
  },

  // =========================================================================
  // MẮT XÍCH 3: THU HẸP VÒNG VÂY — NGƯỜI ĐÀN BÀ ÁO LỤA HOA HIÊN TRONG NHÀ BÁ KIẾN (M7, M8, M9)
  // =========================================================================
  'clue-dan-cho-ba-kien': {
    id: 'clue-dan-cho-ba-kien',
    code: 'M7',
    order: 7,
    title: '[M7] Đàn Chó Dữ Vườn Bá Kiến Khỏe Mạnh Không Sủa Đêm Án Mạng',
    shortTitle: '[M7] Đàn chó dữ khỏe mạnh nhưng không sủa',
    sketchType: 'silent_guard_dogs',
    zoneId: 'zone-vuon-bep',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Vườn Chuối & Chuồng Chó Bá Kiến',
    gateId: 'gate-3',
    coords: { x: -47.2, y: 1.45, z: -16.8 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Đàn chó săn nhà Bá Kiến quanh vườn chuối và chuồng chó vẫn tinh anh, không hề trúng bả, hễ thấy người lạ như Chí Phèo là đánh hơi sủa rộ — thế mà suốt Canh Một tới Canh Ba lại im phăng phắc!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Bên chuồng chó cạnh lối thông từ sân trong Dinh Cơ xuống vườn chuối Nhà Ngang, máng ăn sạch tinh không có dấu hiệu thuốc mê hay bả độc; lũ chó săn vẫn gừ mũi thính nhạy trong đêm.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Lính tuần và gia nhân đều xác nhận trước lúc phát hiện xác Lý Cường ở Canh Tư, đàn chó dữ không hề sủa báo động một tiếng nào. Một kẻ ngoại tộc (như người của Đội Tảo hay Tự Lãng) lẻn qua vườn chuối chắc chắn đã bị đàn chó quây sủa vang động cả dinh!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Con chó kỳ quặc trong đêm tối: Đàn chó không sủa vì kẻ đi xuống Nhà Ngang đầu độc Lý Cường rồi quay lại dựng hiện trường giả chính là CHỦ NHÂN QUEN HƠI SỐNG NGAY TRONG NỘI VIỆN DINH BÁ KIẾN!',
      },
    ],
  },
  'clue-ba-la-ngon-bep': {
    id: 'clue-ba-la-ngon-bep',
    code: 'M8',
    order: 8,
    title: '[M8] Bã Lá Ngón Trong Đống Tro Bếp Mới Đổ & Chìa Khóa Đồng',
    shortTitle: '[M8] Bã lá ngón tro bếp & Chìa khóa đồng (Tang vật)',
    sketchType: 'gelsemium_ash_brass_key',
    zoneId: 'zone-vuon-bep',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Hàng Rào Bếp Sau Bá Kiến',
    gateId: 'gate-3',
    coords: { x: -54.3, y: 1.64, z: -11.5 },
    isMicro: false,
    isStolenTangible: true,
    requiresBrassKey: false,
    grantsBrassKey: true,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      '[TANG VẬT CẦM TAY — CẦN MANG VỀ GHIM TƯỜNG LÒ GẠCH]: Đống tro củi mới đổ sát hàng rào bếp sau Bá Kiến vùi bã rễ Lá Ngón sắc lẫn thảo dược bổ thận, kèm chiếc chìa khóa đồng rương khuê phòng đánh rơi!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Sát chân hàng rào tre sau vách bếp Dinh Bá Kiến có đống tro ướt vừa hất vội trong đêm; bới lớp tro xám ra thấy một gói bã thuốc cháy sém cùng chiếc chìa khóa đồng nhỏ chạm hình cánh bướm.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Bên cạnh các vị thục địa, kỷ tử của thang thuốc bổ thận, trong bã thuốc trộn đầy đoạn thân rễ Lá Ngón (Gelsemium elegans — kịch độc gây tím đen môi và liệt cơ thở chỉ sau một khắc)! Chiếc chìa khóa đồng rơi lẫn trong bã tro chính là chìa mở rương tư trang buồng Tả Vu.',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: '[ĐÃ GIẤU VÀO VẠT ÁO + NHẶT CHÌA KHÓA ĐỒNG]: Thang thuốc độc giết Lý Cường được sắc ngay tại bếp trong nhà Bá Kiến! Mau mang gói bã lá ngón này về ghim lên Tường Lò Gạch Cũ kẻo bị tuần đinh bắt là bị tịch thu mất!',
      },
    ],
  },
  'clue-chi-to-hoa-hien': {
    id: 'clue-chi-to-hoa-hien',
    code: 'M9',
    order: 9,
    title: '[M9] Sợi Chỉ Máu Mắc Đinh Sắt Chân Phản Gỗ',
    shortTitle: '[M9] Sợi chỉ máu chân phản gỗ (Vi mô · Tang vật)',
    sketchType: 'marigold_silk_nail',
    zoneId: 'zone-nha-ngang',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Nhà Ngang Cuối Vườn Chuối',
    gateId: 'gate-3',
    coords: { x: -51.92, y: 1.46, z: -12.74 },
    isMicro: true,
    isStolenTangible: true,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: 'wash_silk_thread',
    isRedHerring: false,
    summary:
      '[TANG VẬT VI MÔ — CẦN RỬA RƯỢU & GHIM TƯỜNG LÒ GẠCH]: Sợi chỉ mảnh bết đặc máu đen mắc vào mũ đinh sắt ở góc chân phản gỗ Nhà Ngang nơi xác Lý Cường bị kéo xuống.',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Khêu bấc đèn dầu soi sát góc chân phản gỗ Nhà Ngang: ngay cạnh vệt bụi kéo lê xác Lý Cường có một đầu đinh sắt nhô ra, quấn chặt một sợi chỉ mảnh dính bết máu khô đen kịt.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Lớp máu đông bọc kín làm sợi chỉ trông đen sẫm như chỉ khâu áo vải nâu thường dân. Phải dùng vài giọt rượu trắng bấm [Đổ rượu trắng rửa sợi chỉ máu] để tẩy sạch máu khô mới biết được chất tơ và màu nhuộm thật!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Lúc kéo xác Lý Cường khỏi phản gỗ để dựng hiện trường giả, gấu áo của kẻ thủ ác đã vướng đinh sắt rách lại sợi chỉ này! Hãy rửa rượu ngay và mang về ghim lên Tường Lò Gạch Cũ!',
      },
    ],
  },

  // =========================================================================
  // MẮT XÍCH 4: ĐẬP TAN NGOẠI PHẠM PHÒNG THUỐC PHIỆN CỤ BÁ (M10, M12, M13)
  // =========================================================================
  'clue-khay-thuoc-phien': {
    id: 'clue-khay-thuoc-phien',
    code: 'M10',
    order: 10,
    title: '[M10] Tẩu & Hộp Sái Thuốc Phiện Cụ Bá Pha Nhựa Anh Túc Đặc',
    shortTitle: '[M10] Tẩu thuốc phiện Cụ Bá pha nhựa anh túc đặc',
    sketchType: 'opium_pipe_tray',
    zoneId: 'zone-dinh-co',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Gian Chính Nhà Bá Kiến',
    gateId: 'gate-4',
    coords: { x: -44.36, y: 1.82, z: -28.96 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      'Hộp sái và bầu dọc tẩu trên khay đèn thuốc phiện phòng Cụ Bá bị trộn nhựa anh túc sống đậm đặc gấp ba lần bình thường, khiến người hút thiếp mê mẩn mất sạch khái niệm canh giờ.',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Trong gian ấm bên phải đại sảnh Dinh Cơ Bá Kiến, bộ khay đèn thuốc phiện khảm trai vẫn còn hơi ấm liu riu; chiếc tiêm sắt và cóng sành đọng lớp cao đen sánh bất thường.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Ngửi và cạy thử sái thuốc trong bầu tẩu: nhựa anh túc sống chưa cô kỹ được nhồi đặc gấp ba liều thường, pha thêm bột tâm sen toan táo nhân gây mê ngủ sâu suốt từ Canh Một tới tận trống Canh Tư mà người nằm hút cứ đinh ninh mình chỉ vừa chợp mắt chốc lát!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Cụ Bá Kiến thề sống thề chết rằng Bà Ba ngồi tiêm thuốc hầu ông suốt đêm, nhưng thực chất chính Bà Ba đã chuốc sái thuốc đậm đặc cho lão già ngủ mê để rảnh tay lẻn xuống Nhà Ngang!',
      },
    ],
  },
  'clue-guoc-moc-ba-ba': {
    id: 'clue-guoc-moc-ba-ba',
    code: 'M12',
    order: 11,
    title: '[M12] Đôi Guốc Mộc Ngoài Hiên Buồng Bà Ba Kẹt Lá Chuối Mục',
    shortTitle: '[M12] Đôi guốc mộc Bà Ba kẹt lá chuối mục (Vi mô · Tang vật)',
    sketchType: 'wooden_clogs_banana_leaf',
    zoneId: 'zone-dinh-co',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Tả Vu Buồng Bà Ba',
    gateId: 'gate-4',
    coords: { x: -32.23, y: 1.36, z: -29.67 },
    isMicro: true,
    isStolenTangible: true,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: false,
    summary:
      '[TANG VẬT VI MÔ — CẦN MANG VỀ GHIM TƯỜNG LÒ GẠCH]: Đôi guốc mộc xếp dưới hiên Tả Vu Buồng Bà Ba đã lau sạch mặt gỗ, nhưng khe đinh quai da còn ướt nước mưa lạnh buốt và kẹt mảnh lá chuối mục dính đất sét Nhà Ngang!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Khêu sáng đèn dầu soi đôi guốc mộc sơn đen cỡ nhỏ xếp khép nép sát cột hiên Tả Vu (Buồng Bà Ba): bề mặt gỗ vừa được khăn khô lau bóng như chưa từng bước xuống sân mưa.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Lật ngửa đế guốc soi sát chân đinh đóng quai nhung: kẽ da vẫn rỉ nước mưa lạnh ngắt và kẹt chặt một mẩu bẹ lá chuối tiêu mục trộn bùn đất sét đỏ đặc trưng của lối mòn vườn chuối dẫn xuống Nhà Ngang!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Bà Ba đã đội mưa từ vườn chuối Nhà Ngang chạy về buồng ngay trước tiếng trống điểm Canh Tư — thảo nào bàn chân bà ta lạnh cóng nước mưa! Mau giấu chiếc guốc tang vật này mang về Tường Lò Gạch!',
      },
    ],
  },
  'clue-ao-lua-so-no-buong': {
    id: 'clue-ao-lua-so-no-buong',
    code: 'M13',
    order: 12,
    title: '[M13] Áo Lụa Hoa Hiên Rách Gấu Đáy Rương & Cuốn Sổ Nợ Gốc Dưới Hũ Gạo',
    shortTitle: '[M13] Áo lụa hoa hiên rách & Sổ Nợ Gốc dưới hũ gạo (Tang vật)',
    sketchType: 'torn_silk_rice_jar_ledger',
    zoneId: 'zone-dinh-co',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Tả Vu Buồng Bà Ba',
    gateId: 'gate-4',
    coords: { x: -32.81, y: 1.68, z: -33.45 },
    isMicro: false,
    isStolenTangible: true,
    requiresBrassKey: true,
    grantsBrassKey: false,
    grantsOriginalLedger: true,
    experimentId: null,
    isRedHerring: false,
    summary:
      '[TANG VẬT TỐI THƯỢNG — MỞ KHÓA KẾT CỤC ẨN]: Dưới đáy rương khóa đồng trong buồng Bà Ba giấu tà áo dài lụa Hà Đông màu hoa hiên rách sứt gấu bết máu; sát dưới đáy hũ gạo sành bên cạnh là Cuốn Sổ Nợ Gốc và bức thư Lý Cường tống tình Bà Ba!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Mở ổ khóa đồng rương tư trang trong buồng Bà Ba và bới hũ gạo sành đặt sát vách: dưới lớp quần áo lụa là chiếc áo dài màu đỏ cam hoa hiên ẩm ướt, còn dưới đáy hũ gạo là cuốn sổ bìa sơn đen bọc vải dầu!',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Gấu áo dài lụa Hà Đông màu hoa hiên bị đinh sắt giật toạc một đường khuyết khớp hoàn hảo với sợi tơ máu ở chân phản gỗ Nhà Ngang! Kẹp trong Cuốn Sổ Nợ Gốc của nhà Bá Kiến là mảnh giấy Lý Cường ép Bà Ba: nếu không trộm sổ nợ giao cho hắn để hắn lật quyền cha già, sáng mai hắn sẽ phanh phui chuyện tư tình cho Cụ Bá cạo đầu bôi vôi thả trôi sông!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: '[ĐÃ THU GIỮ ÁO LỤA MÁU & CUỐN SỔ NỢ GỐC]: Toàn bộ động cơ và sát thủ đã lộ diện 100%! Hãy lập tức rút êm qua vườn chuối mang báu vật sinh tử này về ghim lên Tường Lò Gạch Cũ!',
      },
    ],
  },

  // =========================================================================
  // ĐỐI CHỨNG & 2 MỒI NHỬ ĐÁNH LẠC HƯỚNG (RED HERRINGS #13, #14, #15)
  // =========================================================================
  'clue-don-thuoc-lang-ky': {
    id: 'clue-don-thuoc-lang-ky',
    code: 'ĐC1',
    order: 13,
    title: '[Đối Chứng] Gói Thuốc Bổ Thận Gốc Lành Tính Tại Tiệm Thầy Lang Ký',
    shortTitle: '[Đối chứng] Gói thuốc bổ thận lành tính Thầy Lang Ký',
    sketchType: 'herbal_prescription',
    zoneId: 'zone-cho-que',
    zoneCode: 'Khu VI',
    zoneName: 'Khu VI - Hiệu Thuốc Phố Chợ',
    gateId: null,
    coords: { x: 15.2, y: 1.85, z: 9.1 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[LOẠI TRỪ NGHI PHẠM THẦY LANG KÝ]: Bốc đối chiếu thang thuốc bổ thận gốc lưu tại quầy Thầy Lang Ký chỉ gồm thục địa, hoài sơn, kỷ tử hoàn toàn lành tính — độc Lá Ngón bị kẻ trong nhà Bá Kiến bỏ thêm lúc sắc thuốc ở bếp!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Trên quầy gỗ thơm mùi cam thảo của hiệu thuốc Thầy Lang Ký ở Phố Chợ vẫn còn ngăn bốc sẵn thang thuốc bổ thận mà con ở nhà Bá Kiến ra lấy chiều hôm qua.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Kiểm tra từng vị thuốc khô và sổ mạch án: chỉ có thục địa, đỗ trọng, kỷ tử, cam thảo bắc — tuyệt nhiên không có lấy một mẩu rễ Lá Ngón rừng nào.',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Thầy Lang Ký hoàn toàn vô tội! Nếu đem gói thuốc lành tính này ghép vào bảng Mắt xích hung thủ là đi chệch hướng — độc Lá Ngón được trộn trực tiếp tại bếp sau Dinh Bá Kiến.',
      },
    ],
  },
  'clue-dong-bac-tu-lang': {
    id: 'clue-dong-bac-tu-lang',
    code: 'BẪY1',
    order: 14,
    title: '[Lời Nhắn Ma] Hai Hào Bạc Trắng Mới Tinh & Bầu Rượu Của Tự Lãng',
    shortTitle: '[Lời nhắn ma] Hai hào bạc & Bầu rượu Tự Lãng',
    sketchType: 'two_silver_dimes_gourd',
    zoneId: 'zone-mieu-bac',
    zoneCode: 'Khu X',
    zoneName: 'Khu X - Miếu Thổ Thần Cổ',
    gateId: null,
    coords: { x: 24.47, y: 2.02, z: -58.86 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[MỒI NHỬ TỰ LÃNG]: Lão thầy cúng Tự Lãng nhận 2 đồng hào bạc trắng còn thoảng mùi phấn sáp đàn bà từ bóng người trùm khăn đen lúc cuối Canh Ba để nhắn Chí Phèo "Cậu Lý Cường gọi ra Nhà Ngang uống rượu thưởng bạc"!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Trên bệ đá Miếu Thổ Thần Cổ bên cạnh bầu rượu của lão thầy cúng Tự Lãng là hai đồng hào bạc Đông Dương sáng loáng đặt cạnh thẻ hương tàn.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Đưa hai đồng hào bạc lên mũi ngửi không hề thấy mùi mồ hôi rượu chè của đàn ông mà thoảng nhẹ mùi phấn nụ hoa nhài khuê các! Tự Lãng thú nhận bóng người thuê lão đi gọi Chí Phèo xuống Nhà Ngang có giọng nói thanh mảnh cố đè khàn trong khăn đen.',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Tự Lãng chỉ là con rối tham hai hào bạc truyền lời nhắn ma đẩy Chí Phèo vào bẫy rượu mê, chứ bản thân lão thầy cúng già say khướt không phải hung thủ giết Lý Cường!',
      },
    ],
  },
  'clue-dau-chan-doi-tao': {
    id: 'clue-dau-chan-doi-tao',
    code: 'BẪY2',
    order: 15,
    title: '[Bẫy Nghi Phạm] Dấu Chân Đàn Ông Lạ Dẫm Cỏ Ướt Ngoài Tường Rào Vườn Chuối',
    shortTitle: '[Bẫy nghi phạm] Dấu chân người Đội Tảo ngoài tường rào',
    sketchType: 'wet_grass_footprints',
    zoneId: 'zone-vuon-bep',
    zoneCode: 'Khu IV',
    zoneName: 'Khu IV - Ngoài Tường Vườn Chuối',
    gateId: null,
    coords: { x: -49.8, y: 1.42, z: -21.5 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[BẪY NGHI PHẠM ĐỘI TẢO]: Ngoài bờ cỏ ướt sát chân tường rào vườn chuối có dấu chân đàn ông rình mò lúc nửa đêm của tay chân Đội Tảo, nhưng vết chân dừng hẳn bên ngoài bức tường cao — chưa hề bước lọt vào trong vườn!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Bên ngoài bức tường gạch bao quanh vườn chuối Dinh Bá Kiến có hai lốt giày đàn ông dẫm nát đám cỏ ướt mưa kèm tàn thuốc lá vấn rơi dưới đất.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Soi dọc mép tường gạch rêu phong và luống đất mềm phía BÊN TRONG tường rào: lớp rêu trên đỉnh tường còn nguyên vẹn không một vết trượt leo trèo, đất trong vườn không có lấy một dấu giày tương ứng, và đàn chó săn bên trong cũng không hề sủa!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Đàn em Đội Tảo chỉ rình mò ngoài ngõ nghe ngóng tin tức tranh chấp Sổ Nợ chứ không hề đột nhập vào Nhà Ngang! Đổ tội cho Đội Tảo trước mặt Cụ Bá là sập bẫy chết chắc!',
      },
    ],
  },

  'clue-goi-ba-lao-hac': {
    id: 'clue-goi-ba-lao-hac',
    code: 'BẪY3',
    order: 16,
    title: '[Bẫy Nghi Phạm] Gói Bả Chó Thạch Tín Giấu Dưới Chõng Tre Nhà Lão Hạc',
    shortTitle: '[Bẫy nghi phạm] Gói bả chó thạch tín nhà Lão Hạc',
    sketchType: 'arsenic_dog_bait',
    zoneId: 'dan-thuong',
    zoneCode: 'Khu IX',
    zoneName: 'Khu IX - Nhà Lão Hạc',
    gateId: null,
    coords: { x: 48.4, y: 1.48, z: 34.8 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[BẪY NGHI PHẠM LÃO HẠC]: Dưới gầm chõng tre nhà Lão Hạc giấu gói bả chó thạch tín xám ngoét — dễ khiến người vội vã kết tội Lão Hạc đầu độc Lý Cường trả mối hận mất vườn & Cậu Vàng!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Dưới chân chõng tre góc sân Lão Hạc có một gói giấy bản gấp tư buộc dây chuối khô, bên trong đựng thứ bột khoáng màu xám tro hăng mùi tỏi mốc.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Đây là bả chó pha Thạch tín sống: người uống phải sẽ bỏng rát thực quản, nôn mửa ra máu đen và co giật cào cấu dữ dội — trái ngược hoàn toàn với cái chết nằm ngửa êm ru, không nôn mửa, môi tím ngắt vì liệt hô hấp [M3] của Lý Cường!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Gói bả chó này là thứ Lão Hạc xin về giấu sẵn để tự kết liễu đời mình trong uất nghẹn chứ không hề đụng vào bát thuốc của Lý Cường! Hãy mang [M3] Sắc mặt tử thi ra bóc mẽ để Lão Hạc nói thật.',
      },
    ],
  },

  'clue-sach-duoc-ong-giao': {
    id: 'clue-sach-duoc-ong-giao',
    code: 'BẪY4',
    order: 17,
    title: '[Bẫy Nghi Phạm] Bản Thảo Độc Thảo Hán Nôm & Đơn Chuộc Vườn Bị Xé Nhà Ông Giáo',
    shortTitle: '[Bẫy nghi phạm] Sách độc thảo & đơn rách Ông Giáo',
    sketchType: 'scholar_poison_scroll',
    zoneId: 'xom-giua',
    zoneCode: 'Khu VIII',
    zoneName: 'Khu VIII - Nhà Ông Giáo Thứ',
    gateId: null,
    coords: { x: 2.45, y: 1.56, z: 19.85 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[BẪY NGHI PHẠM ÔNG GIÁO]: Sách Hán Nôm mở đúng trang Đoạn Trường Thảo (Lá ngón) đặt cạnh tờ đơn xin khất nợ bị Lý Cường xé rách chiều qua!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Trên bàn viết hiên nhà Ông Giáo có cuốn Nam Dược Thần Hiệu lật mở mục Đoạn Trường Thảo (Lá ngón) và Mạn Đà La (Cà độc dược) gạch bút son đỏ, bên cạnh là tờ đơn chuộc đất rách đôi in vết giày bùn của Lý Cường.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Vết mực son trên trang sách đã khô xỉn từ nhiều tháng trước khi Ông Giáo tra cứu viết truyện, còn mép giày Ông Giáo dính bùn ngõ Đông chứ không hề có đất sét đỏ vườn chuối; hơn nữa người ngoài như Ông Giáo tới gần cổng sau là đàn chó săn nhà Bá Kiến sủa vang ngay [M7]!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Ông Giáo có học thức và mối uất hận bị sỉ nhục, nhưng không thể bước qua đàn chó dữ nhà Bá Kiến trong im lặng. Dí [M7] Đàn chó Bá Kiến để Ông Giáo khai rõ việc xảy ra ở cổng sau lúc đầu hôm!',
      },
    ],
  },

  'clue-vet-keo-ben-do': {
    id: 'clue-vet-keo-ben-do',
    code: 'BẪY5',
    order: 18,
    title: '[Bẫy Nghi Phạm] Vệt Kéo Hòm Gỗ Nặng & Mái Chèo Bết Nhựa Đỏ Tại Bến Đò Chính',
    shortTitle: '[Bẫy nghi phạm] Vệt kéo hòm & mái chèo đỏ Bến Đò',
    sketchType: 'ferry_blood_oar',
    zoneId: 'ben-song',
    zoneCode: 'Khu I',
    zoneName: 'Khu I - Bến Đò Châu Giang',
    gateId: null,
    coords: { x: 12.2, y: 1.24, z: 63.9 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[BẪY NGHI PHẠM LÃO LÁI ĐÒ]: Bậc đá Bến Chính in vệt kéo hòm nặng lúc mưa Canh Ba kèm mái chèo bết vệt nâu đỏ như máu khô của Lão Lái Đò mang thù con gái bị Lý Cường ép chết!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Dọc bậc đá xanh sát mép nước sông Châu Giang có hai rãnh cày mới trên bùn ướt mưa Canh Ba, cạnh gốc đa giấu chiếc mái chèo gỗ nứt toác bết một mảng đặc quánh màu nâu đỏ.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Đưa mũi ngửi sát mảng nâu đỏ trên mái chèo thấy mùi chát nồng của nhựa vỏ cây sú đun đặc dùng xảm khe thuyền rò nước chứ hoàn toàn không tanh mùi huyết sắt; vệt kéo hòm lại xuất hiện lúc mưa Canh Ba, trong khi Lý Cường đã chết ngửa ở Nhà Ngang từ Canh Một [M4/M5]!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Lão Lái Đò nói dối vì sợ lộ chuyện chở lậu rượu nếp trốn tuần đinh đêm mưa. Hãy dí [M4] Đế giày khô hoặc [M5] Vết hoen tử thi để bóc mẽ lão!',
      },
    ],
  },

  'clue-vo-dao-hau-cung': {
    id: 'clue-vo-dao-hau-cung',
    code: 'BẪY6',
    order: 19,
    title: '[Bẫy Nghi Phạm] Giá Gỗ Tế Đình Mất Cắp Dao Bầu & Sổ Hương Hỏa Tẩy Xóa',
    shortTitle: '[Bẫy nghi phạm] Giá mất dao bầu & sổ hương hỏa Đình',
    sketchType: 'temple_missing_knife',
    zoneId: 'trung-tam',
    zoneCode: 'Khu V',
    zoneName: 'Khu V - Đại Đình Vũ Đại',
    gateId: null,
    coords: { x: 20.2, y: 1.46, z: -3.4 },
    isMicro: false,
    isStolenTangible: false,
    requiresBrassKey: false,
    grantsBrassKey: false,
    grantsOriginalLedger: false,
    experimentId: null,
    isRedHerring: true,
    summary:
      '[BẪY NGHI PHẠM ÔNG TỪ ĐÌNH]: Giá dao tế lễ ở Đình Làng mất đúng con dao bầu mổ lợn, đặt cạnh cuốn sổ công đức bị tẩy xóa mà Lý Cường vừa dọa bêu rếu Ông Từ!',
    tabs: [
      {
        id: 'observe',
        label: 'Quan sát',
        text: 'Trên khay gỗ sơn son cạnh hiên hậu cung Đình Làng còn hằn nguyên vệt bụi hình lưỡi dao bầu bản rộng vừa bị ai rút mất, sát bên là quyển sổ thu tiền dầu đèn có nhiều dòng cạo sửa.',
      },
      {
        id: 'forensic',
        label: 'Pháp y',
        text: 'Dù con dao bầu cắm trên ngực Lý Cường có nguồn gốc từ kho tế Đình Làng hay lều rượu, khám nghiệm pháp y [M1] đã khẳng định nhát dao ấy đâm vào xác chết đã ngừng tim từ lâu — chỉ là đạo cụ dựng hiện trường giả lúc Canh Tư!',
      },
      {
        id: 'deduce',
        label: 'Suy đoán',
        text: 'Ông Từ Giữ Đình đang giấu chuyện ai đã mượn con dao tế đình chiều hôm qua vì sợ vạ lây. Hãy dí [M1] Vết dao bầu không máu bắn tia để ép Ông Từ khai tên người mượn dao!',
      },
    ],
  },
});

export const MYSTERY_CLUE_LIST = Object.freeze(Object.values(MYSTERY_CLUE_META));

export const MYSTERY_RED_HERRING_REBUTTALS = Object.freeze({
  'clue-don-thuoc-lang-ky': {
    speaker: 'Chí Phèo lắc đầu gạt tờ giấy than',
    text: 'Thang thuốc bổ thận gốc ở tiệm Thầy Lang Ký toàn vị thuốc lành tính, chỉ dùng để loại trừ thầy lang khỏi diện tình nghi thôi — độc Lá Ngón thực sự nằm ở đống tro bếp nhà Bá Kiến kìa!',
  },
  'clue-dong-bac-tu-lang': {
    speaker: 'Chí Phèo nhíu mày nhìn nét phác hai hào bạc',
    text: 'Lão Tự Lãng chỉ tham hai hào bạc thơm mùi phấn đàn bà mà truyền lời nhắn ma dụ tao vào bẫy thôi! Ghép lão thầy cúng già ấy vào mắt xích sát thủ là lệch hướng rồi!',
  },
  'clue-dau-chan-doi-tao': {
    speaker: 'Chí Phèo buộc dây đay xám, nhíu mày gợn nghi',
    text: 'Dấu chân đàn em Đội Tảo dừng ở bờ cỏ BÊN NGOÀI tường rào, rêu trên đỉnh tường còn nguyên mà đàn chó dữ trong vườn cũng chẳng sủa... Buộc tạm giả thuyết này coi chừng sập bẫy trước mặt Cụ Bá!',
  },
  'clue-goi-ba-lao-hac': {
    speaker: 'Chí Phèo vân vê sợi dây đay xám đầy ái ngại',
    text: 'Gói bả chó dưới chõng Lão Hạc là thạch tín gây nôn thốc máu tươi, đằng này thằng Lý Cường nằm ngửa tím môi êm ru không một vết nôn... Nối Lão Hạc vào đây e là hàm oan người già đấy!',
  },
  'clue-sach-duoc-ong-giao': {
    speaker: 'Chí Phèo nheo mắt nhìn nét chữ nho trên tường gạch',
    text: 'Ông Giáo biết sách độc thảo thật, nhưng người ngoài mò vào vườn chuối sao lũ chó dữ nhà lão Bá không xé xác? Giả thuyết này vẫn hở sườn nặng lắm!',
  },
  'clue-vet-keo-ben-do': {
    speaker: 'Chí Phèo khịt mũi ngẫm nghĩ bên vách lò',
    text: 'Mái chèo Lão Lái Đò nồng mùi nhựa sú xảm thuyền chứ chẳng phải mùi máu tanh, vệt kéo lại có lúc mưa Canh Ba sau khi thằng Cường chết cứng từ đời nào...',
  },
  'clue-vo-dao-hau-cung': {
    speaker: 'Chí Phèo gõ khớp tay lên viên gạch ám khói',
    text: 'Ông Từ mất con dao bầu tế đình thật, nhưng nhát dao ấy đâm vào cái xác đã ngừng tim từ bốn tiếng trước! Cứ khóa tạm dây xám, nhưng coi chừng bắt nhầm người giữ dao!',
  },
  'silk-thread:unwashed': {
    speaker: 'Chí Phèo nheo mắt soi sợi chỉ đen trên tường gạch',
    text: 'Sợi chỉ gỡ ở đinh sắt chân phản gỗ vẫn còn bết đặc máu khô đen kịt, chưa rõ là chỉ vải nâu hay tơ lụa màu gì! Hãy bấm [Đổ rượu trắng rửa sợi chỉ máu] trong bảng khám nghiệm để lộ sắc tơ thật!',
  },
});

export const MYSTERY_SUSPECTS = Object.freeze([
  {
    id: 'npc-ba-ba',
    order: 1,
    name: 'Bà Ba Bá Kiến',
    shortName: 'Bà Ba',
    role: 'Vợ ba trẻ trong Tả Vu Dinh Bá Kiến',
    portraitType: 'suspect_ba_ba',
    isTrueCulprit: true,
    motive: 'Đánh cắp Cuốn Sổ Nợ Gốc định bán cho Đội Tảo lấy vàng trốn đi; bị Lý Cường bắt thóp dọa sáng mai gọt đầu bôi vôi.',
    trapSummary: 'Cụ Bá thề Bà Ba ngồi tiêm thuốc phiện hầu cụ trong Gian Chính suốt đêm không bước ra hiên.',
    lieStatement: '“Suốt từ đầu hôm tới rạng sáng tao ngồi tiêm thuốc phiện hầu Cụ lớn trong phòng kín, đôi guốc mộc xếp dưới hiên khô cong chưa hề bước nửa bước xuống vườn chuối!”',
    bustedConfession: 'Bà Ba siết cán quạt. “Cụ lớn ngủ quên một chốc. Tôi có bước ra hiên… Từ hiên đến Nhà Ngang còn cả một khu vườn, anh nhớ cho.”',
    wrongEvidenceReply: 'Bà Ba nhếch mép khinh bỉ: “Thứ rác rưởi ấy liên can gì tới buồng khuê của bà? Tuần đinh đâu, canh chừng thằng Chí Phèo nói càn này cho bà!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: null,
  },
  {
    id: 'npc-doi-tao',
    order: 2,
    name: 'Đội Tảo',
    shortName: 'Đội Tảo',
    role: 'Thủ lĩnh phe đối lập Gia Trang Xóm Bắc',
    portraitType: 'suspect_doi_tao',
    isTrueCulprit: false,
    motive: 'Tử thù tranh ghế Lý trưởng và đất bãi bồi với cha con Bá Kiến.',
    trapSummary: 'Dấu giày đàn ông lạ dẫm nát cỏ ướt ngoài bờ tường vườn chuối đêm mưa Canh Ba [BẪY2].',
    lieStatement: '“Đêm qua cả nhà tao đóng cổng đánh tổ tôm suốt tới sáng ở Xóm Bắc, tuyệt nhiên không có mống nào bén mảng tới gần bức tường đất vườn chuối nhà lão Bá!”',
    bustedConfession: 'Đội Tảo hạ giọng. “Ừ, người của tao có đứng ngoài tường. Có người hẹn ném cuốn sổ ra. Chờ đến mưa cũng chẳng thấy gì.”',
    wrongEvidenceReply: 'Đội Tảo quắc mắt vỗ bàn: “Mày lôi cái thứ vớ vẩn ấy ra dọa trẻ con à thằng Chí?! Cút ngay trước khi gia đinh tao đánh gãy chân!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-4-muon-dao',
    wrongTrialRebuttal:
      'Cụ Bá Kiến nheo mắt cáo già cười nhạt, còn Bà Ba nấp sau rèm thở phào nhẹ nhõm: “Dấu giày người Đội Tảo in trên cỏ ướt mưa Canh Ba ở BÊN NGOÀI tường rào, trong khi xác thằng Cường đế giày khô cong, hoen tử thi đóng cứng từ Canh Một và đàn chó săn trong vườn không sủa một tiếng! Nhưng tốt lắm Chí Phèo ạ — mày đã chỉ mặt Đội Tảo trước cả làng thì ông mượn lời khai của mày cùm đầu thằng Đội Tảo trước, rồi đóng gông mày lên phủ đền mạng luôn thể!”',
  },
  {
    id: 'npc-tu-lang',
    order: 3,
    name: 'Thầy Cúng Tự Lãng',
    shortName: 'Tự Lãng',
    role: 'Thầy cúng bợm rượu tại Miếu Thổ Thần Cổ',
    portraitType: 'suspect_tu_lang',
    isTrueCulprit: false,
    motive: 'Kẻ trực tiếp truyền lời nhắn ma dụ Chí Phèo xuống Nhà Ngang uống rượu mê lúc Canh Tư.',
    trapSummary: 'Giấu 2 đồng hào bạc trắng mới tinh của nhà Bá Kiến trên bệ đá Miếu Cổ [BẪY1].',
    lieStatement: '“Ấy chết... tối qua lão say nằm khểnh ở Miếu Thổ Thần từ chập tối, có gặp ai nhắn nhủ gì đâu! Hai đồng hào bạc trên hương án là tiền lão bói quẻ đầu tháng đấy chứ!”',
    bustedConfession: '“Được, tao có nhận hai hào để gọi mày tới Nhà Ngang. Người đưa tiền che mặt. Tay áo nó thơm mùi phấn, tao còn nhớ.”',
    wrongEvidenceReply: 'Tự Lãng ngửa cổ cười khà khà: “Chú đưa cái đó cho lão xem làm quái gì, lão say tít mù khơi có biết chữ nghĩa thuốc thang gì đâu!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-6-the-mang',
    wrongTrialRebuttal:
      'Trương Tuần bật cười khẩy trước sân đình: “Thằng Chí Phèo quẫn trí cắn càn rồi Cụ Lớn ơi! Lão Tự Lãng say mèm nằm gục trên bệ đá Miếu Thổ Thần từ hồi Canh Ba, chính bốn tên tuần đinh đi tuần qua miếu còn đá vào chân lão kiểm chứng — một lão già say ngoắc cần câu ở tận Xóm Bắc làm sao kéo nổi xác Cậu Lý Cường ở Nhà Ngang mà đàn chó dữ không xé xác?!”',
  },
  {
    id: 'npc-lang-ky',
    order: 4,
    name: 'Thầy Lang Ký',
    shortName: 'Lang Ký',
    role: 'Chủ hiệu thuốc Bắc Phố Chợ Vũ Đại',
    portraitType: 'suspect_lang_ky',
    isTrueCulprit: false,
    motive: 'Bị Lý Cường quỵt tiền thuốc, dọa đập tiệm; người trực tiếp bốc thang thuốc Lý Cường uống tối đó.',
    trapSummary: 'Bát thuốc bắc trên bàn trà Nhà Ngang chính là nguồn độc Lá ngón giết chết Lý Cường.',
    lieStatement: '“Thang thuốc lục vị tôi bốc cho cậu Cường lành như nước cơm, còn ai ở trong làng này tàng trữ hay hỏi thăm về rễ Lá ngón với Cà độc dược thì tôi tuyệt đối không nghe không biết gì hết!”',
    bustedConfession: 'Thầy Lang Ký vò mép đơn. “Tôi chỉ cân thuốc, người nhà mang về sắc. Sắc thêm thứ gì, tôi đâu dám đứng ra bảo đảm.”',
    wrongEvidenceReply: 'Thầy Lang Ký xua tay quầy quậy: “Anh đem thứ chẳng ăn nhập gì tới y lý ra dọa tôi thì ích gì! Đi chỗ khác kẻo tuần đinh thấy bây giờ!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-6-the-mang',
    wrongTrialRebuttal:
      'Thầy Lang Ký quỳ xuống giơ cao sổ thuốc gốc và gói thang mẫu trước mặt kỳ mục: “Oan cho thảo dân quá Cụ Lớn! Thang thuốc bổ thận gốc ở tiệm thảo dân toàn vị lành tính, còn bã rễ Lá ngón lại nằm ngay trong đống tro bếp sau dinh Cụ Lớn — thảo dân ở ngoài Phố Chợ cả đêm có vợ con và hàng phố làm chứng, làm sao lẻn qua đàn chó săn vào bếp dinh Cụ sắc độc được?!”',
  },
  {
    id: 'npc-lao-hac',
    order: 5,
    name: 'Lão Hạc',
    shortName: 'Lão Hạc',
    role: 'Lão nông nghèo khổ chủ nhân Cậu Vàng',
    portraitType: 'suspect_lao_hac',
    isTrueCulprit: false,
    motive: 'Bị Lý Cường ép giá cướp mảnh vườn để dành cho con trai và dọa bắt Cậu Vàng trừ nợ lãi cắt cổ.',
    trapSummary: 'Giấu gói bả chó thạch tín xám ngoét dưới chõng tre [BẪY3] và lẩn quất gần rào nhà Bá Kiến tối qua.',
    lieStatement: '“Tôi... tôi già cả gần đất xa trời rồi anh Chí ơi, tối qua tôi chỉ đóng cửa ngồi hút thuốc lào với Cậu Vàng ngoài hiên chứ trong nhà làm gì có cất giấu thứ thuốc độc bả chó nào...”',
    bustedConfession: 'Lão Hạc nhìn xuống đất. “Bả ấy tôi xin của Binh Tư. Tôi còn chưa mở gói. Anh đừng kể với ông giáo, tôi xin anh.”',
    wrongEvidenceReply: 'Lão Hạc ngơ ngác nhìn tờ ký họa, giọng buồn rầu: “Thứ này ở tận đâu trong dinh nhà giàu, lão già mù chữ như tôi biết sao được hả anh Chí...” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-5-xom-ngheo',
    wrongTrialRebuttal:
      'Lão Hạc chết lặng quỳ sụp giữa sân gạch lạnh, đôi mắt già nua ứa máu nhìn Chí Phèo không thốt nên lời, trong khi Thầy Lang Ký lắc đầu bẩm báo: “Thưa Cụ Lớn, gói bột dưới chõng Lão Hạc là bả chó thạch tín ăn vào cháy ruột nôn thốc máu đen, còn Cậu Lý Cường mất vì liệt hô hấp êm ru bởi độc Lá ngón sắc trong bếp nội viện! Thằng Chí Phèo vu vạ bừa cho lão già sắp chết đói để thoát tội đấy thôi!”',
  },
  {
    id: 'npc-ong-giao',
    order: 6,
    name: 'Ông Giáo (Thầy Đồ Thứ)',
    shortName: 'Ông Giáo',
    role: 'Trí thức nghèo Khuôn Viên Nho Học Giữa Làng',
    portraitType: 'suspect_ong_giao',
    isTrueCulprit: false,
    motive: 'Bị Lý Cường xé nát đơn xin khất nợ, tát nhục mạ trước cổng và dọa trình phủ bỏ tù.',
    trapSummary: 'Án thư mở sẵn sách Hán Nôm mục Lá ngón & Cà độc dược cạnh tờ đơn chuộc đất bị xé [BẪY4].',
    lieStatement: '“Chiều qua sau buổi dạy học tôi chỉ ngồi chép sách yên trong thư phòng suốt tối, chưa từng đặt chân tới gần cổng sau vườn chuối nhà Cụ Bá lấy một lần.”',
    bustedConfession: 'Ông Giáo tháo kính. “Tôi có mang đơn chuộc vườn đến cổng sau. Chó sủa, tôi phải lùi lại. Lát sau có tiếng guốc đi qua, chúng lại im.”',
    wrongEvidenceReply: 'Ông Giáo chau mày chỉnh lại vạt áo dài: “Anh Chí đang hoảng nên suy diễn vô căn cứ rồi, mảnh chứng cứ này chẳng liên quan gì tới việc đi lại của tôi cả!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-5-xom-ngheo',
    wrongTrialRebuttal:
      'Cụ Bá Kiến đập mạnh gậy song mây xuống bậc đá cười gằn: “Mày tưởng lôi chữ nghĩa sách thuốc ra đổ cho thằng Đồ Thứ là qua mặt được ông ư?! Lúc đầu Canh Một nó vừa thò mặt tới cổng sau là bốn con chó săn nhà ông đã sủa vang trời, thằng bếp ra chửi đuổi nó chạy mất dép ngay ngoài ngõ — nó có phép tàng hình qua mặt đàn chó để vào Nhà Ngang chuốc thuốc con ông chắc?!”',
  },
  {
    id: 'npc-lao-lai-do',
    order: 7,
    name: 'Lão Lái Đò Châu Giang',
    shortName: 'Lão Lái Đò',
    role: 'Phu đò đêm Bến Nước Sông Châu Giang',
    portraitType: 'suspect_lao_lai_do',
    isTrueCulprit: false,
    motive: 'Con gái duy nhất của lão từng bị Lý Cường cưỡng bức gán nợ dẫn tới gieo mình xuống sông.',
    trapSummary: 'Bậc đá Bến Chính hằn vệt kéo hòm nặng lúc mưa Canh Ba cùng mái chèo bết nhựa nâu đỏ [BẪY5].',
    lieStatement: '“Đêm qua gió lạnh mưa phùn lão buộc đò ngủ khoèo trong mui thuyền suốt từ chập tối, bậc đá Bến Chính vắng tanh làm gì có kéo hòm hay giấu mái chèo bết máu nào!”',
    bustedConfession: 'Lão lái đò ghé sát tai Chí. “Hai hòm rượu lậu. Tôi kéo xuống bến lúc trời mưa. Khai ra thì còn gì là kế sinh nhai?”',
    wrongEvidenceReply: 'Lão Lái Đò nhíu mày khua tay: “Chuyện trên bờ trong dinh nhà giàu anh đem ra bến sông hỏi lão thì biết đằng nào mà lần!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-6-the-mang',
    wrongTrialRebuttal:
      'Cụ Bá Kiến phẩy tay khinh miệt khi Trương Tuần đưa chiếc mái chèo lên ngửi: “Đồ ngu xuẩn! Trên mái chèo của lão lái đò nồng nặc mùi nhựa vỏ sú xảm thuyền chứ có nửa giọt máu nào đâu! Lão ấy kéo hòm rượu lậu ở tận Bến Sông lúc mưa rào cuối Canh Ba, trong khi con trai tao đã tắt thở nằm ngửa trên phản Nhà Ngang từ hồi Canh Một trời còn khô cong!”',
  },
  {
    id: 'npc-ong-tu-dinh',
    order: 8,
    name: 'Ông Từ Giữ Đình Vũ Đại',
    shortName: 'Ông Từ Đình',
    role: 'Thủ từ trông coi Đại Đình & Kho Tế Lễ',
    portraitType: 'suspect_ong_tu_dinh',
    isTrueCulprit: false,
    motive: 'Bị Lý Cường phát hiện cạo sửa sổ tiền dầu đèn công đức, dọa sáng mai phanh phui bêu rếu.',
    trapSummary: 'Giá gỗ hậu cung Đình Làng vừa mất biến đúng con dao bầu mổ lợn tế đình [BẪY6].',
    lieStatement: '“Ấy... đồ tế khí với dao mổ lợn cúng trong hậu cung Đại Đình lão khóa kỹ còn nguyên trên giá gỗ cả, chẳng thiếu mất con dao bầu nào hết anh Chí ạ!”',
    bustedConfession: 'Ông Từ khép cửa đình. “Chiều qua đã thiếu một con dao bầu. Không có ai ký mượn. Tôi cạo dòng ấy đi vì sợ làng bắt đền.”',
    wrongEvidenceReply: 'Ông Từ lần tràng hạt lắc đầu: “Mô Phật... anh Chí đưa nhầm thứ gì thế này, chuyện hương hỏa nhà Đình đâu có dính dáng tới vật ấy!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-6-the-mang',
    wrongTrialRebuttal:
      'Trương Tuần quát vang giữa sân gạch: “Chính miệng mày vừa vỗ ngực bảo nhát dao bầu trên ngực Cậu Lý Cường đâm vào xác đã chết cứng từ bốn tiếng trước không bắn một giọt máu — thế mà giờ mày lại quay sang vu cho Ông Từ giữ đình cầm dao bầu đâm chết người lúc Canh Một à?! Tự vả vào mồm mình thế thì chịu trói đi con ạ!”',
  },
  {
    id: 'npc-ba-hang-nuoc',
    order: 9,
    name: 'Bà Hàng Nước Phố Chợ',
    shortName: 'Bà Hàng Nước',
    role: 'Chủ quán nước & rượu nếp đầu Phố Chợ',
    portraitType: 'suspect_ba_hang_nuoc',
    isTrueCulprit: false,
    motive: 'Vừa bị Lý Cường đá vỡ chõng tre, hất đổ gánh hàng và dọa tịch thu lò nấu rượu nếp lậu.',
    trapSummary: 'Chính bầu rượu nếp pha Cà độc dược chuốc Chí Phèo ở Nhà Ngang xuất phát từ mẻ rượu quán bà.',
    lieStatement: '“Ối dào, tối qua trời chuyển lạnh tôi dọn chõng tắt bếp từ sớm, cả ngày chẳng bán giọt rượu nếp nào cho người trong Dinh Cụ Bá hay lão Tự Lãng đâu bác Chí ơi!”',
    bustedConfession: 'Bà hàng nước ngó ra đầu ngõ. “Chén sành ấy đi cùng vò rượu nhà tôi. Người trả tiền che mặt, còn người đến lấy là Tự Lãng.”',
    wrongEvidenceReply: 'Bà Hàng Nước bĩu môi phẩy quạt nan: “Bác Chí say quá hóa lẫn rồi, đưa cái thứ chẳng liên quan gì tới quán chè chén của tôi ra làm chi!” (+12% Nghi Ngờ)',
    wrongAccusationEndingId: 'ending-6-the-mang',
    wrongTrialRebuttal:
      'Cụ Bá Kiến bật cười lạnh lẽo: “Con mụ bán nước chè ngoài Phố Chợ chỉ bán vò rượu trắng cho người đi mua, mụ ấy bước chân vào gần tường rào vườn chuối là đàn chó săn nhà ông đã xé xác từ tám hoánh rồi! Không tìm nổi kẻ ở ngay trong nội viện mà đi đổ vấy cho mụ hàng nước — đóng gông thằng Chí Phèo lại cho ông!”',
  },
]);

export const MYSTERY_SUSPECTS_BY_ID = Object.freeze(
  Object.fromEntries(MYSTERY_SUSPECTS.map((s) => [s.id, s]))
);

export const MYSTERY_INDICTMENT_OPTIONS = Object.freeze({
  culprit: MYSTERY_SUSPECTS.map((s) => ({
    id: s.id,
    label: s.name,
  })),
  weapon: [
    { id: 'la-ngon-thuoc-bac', label: 'Thuốc sắc pha lá ngón' },
    { id: 'dao-bau-mo-lon', label: 'Dao bầu' },
    { id: 'ba-cho-thach-tin', label: 'Bả chó trộn vào trà' },
    { id: 'ruou-ca-doc-duoc', label: 'Rượu pha cà độc dược' },
  ],
  tod: [
    { id: 'canh-mot-phan-go', label: 'Cuối canh một, trên phản gỗ' },
    { id: 'canh-ba-mua-rao', label: 'Cuối canh ba, ngoài vườn chuối' },
    { id: 'canh-tu-nha-ngang', label: 'Giữa canh tư, bên bàn trà' },
  ],
  motive: [
    { id: 'so-no-goc', label: 'Che giấu việc lấy sổ nợ' },
    { id: 'tranh-ghe-ly-truong', label: 'Tranh chức lý trưởng' },
    { id: 'tra-thu-cuop-vuon', label: 'Trả thù mất vườn' },
    { id: 'bien-thu-huong-hoa', label: 'Che giấu việc biển thủ tiền hương hỏa' },
  ],
});

export const MYSTERY_TRUE_INDICTMENT = Object.freeze({
  culprit: 'npc-ba-ba',
  weapon: 'la-ngon-thuoc-bac',
  tod: 'canh-mot-phan-go',
  motive: 'so-no-goc',
});

export const MYSTERY_LOGIC_GATES = Object.freeze([
  {
    id: 'gate-1',
    actNumber: 1,
    code: 'Mắt xích 1',
    title: 'Mắt xích 1 — Phá Vỡ Hiện Trường Giả: Nhát Dao Sau Khi Chết',
    question:
      'Ba bằng chứng pháp y nào tại Nhà Ngang chứng minh Lý Cường KHÔNG chết vì nhát dao bầu và Chí Phèo bị chuốc rượu mê dàn cảnh?',
    requiredClues: ['clue-vet-dao-nguc', 'clue-vet-mau-ao-chi', 'clue-sac-mat-tu-thi'],
    requiredExperiments: [],
    radarLead:
      'Khêu sáng đèn dầu [F] (Nấc 2) khám kỹ thi thể Lý Cường, vết dao bầu trước ngực, sắc môi tím ngắt và chén rượu mê Cà độc dược ngay trong Nhà Ngang cuối vườn chuối, rồi lẩn qua bụi chuối rút về Lò Gạch Cũ!',
    conclusionTitle: 'Đã Khóa Mắt xích 1: Nhát Dao Đâm Xác Chết & Bẫy Rượu Cà Độc Dược',
    conclusionText:
      'Lý Cường tím đen môi và mười đầu ngón tay vì chết ngạt độc thảo từ trước; con dao bầu đâm vào ngực khi tim đã ngừng đập nên không có một giọt máu bắn tia, còn Chí Phèo bị chuốc rượu Cà độc dược nằm bất tỉnh rồi bị ai đó quệt máu ngang lên vạt áo!',
  },
  {
    id: 'gate-2',
    actNumber: 2,
    code: 'Mắt xích 2',
    title: 'Mắt xích 2 — Lật Tẩy Thời Gian Tử Vong: Chết Ngửa Từ Canh Một',
    question:
      'Ba dấu vết nào trên đôi giày và tử thi chứng minh Lý Cường đã chết nằm ngửa trên phản gỗ từ đầu tối (trước mưa Canh Ba) chứ không phải lúc Canh Tư?',
    requiredClues: ['clue-de-giay-kho', 'clue-vet-hoen-tu-thi', 'clue-tu-the-co-cung'],
    requiredExperiments: [],
    radarLead:
      'Giữ tay đèn đầm (Độ Tỉnh Táo Vùng Vàng 26–65) và bật đèn sáng [F] để soi kỹ đế giày vải trắng, lật áo soi vết hoen tử thi đóng cứng ở lưng và khớp tay co cứng cạnh vệt bụi kéo lê từ phản gỗ Nhà Ngang.',
    conclusionTitle: 'Đã Khóa Mắt xích 2: Tử Vong Trên Phản Gỗ Từ Canh Một — Kéo Xác Lúc Canh Tư',
    conclusionText:
      'Đế giày vải khô cong chứng tỏ Lý Cường vào Nhà Ngang trước cơn mưa đầu Canh Ba; vết máu hoen tử thi đã đóng cứng cố định ở sống lưng nằm ngửa cùng khớp tay co cứng lơ lửng chứng minh hắn chết trên phản gỗ từ khoảng Canh Một, tới Canh Tư mới bị kéo lê xuống đất lật úp cắm dao!',
  },
  {
    id: 'gate-3',
    actNumber: 3,
    code: 'Mắt xích 3',
    title: 'Mắt xích 3 — Thu Hẹp Vòng Vây: Tà Áo Lụa Hoa Hiên Nội Viện Bá Kiến',
    question:
      'Ba mắt xích nào chứng minh hung thủ không thể là kẻ đột nhập bên ngoài mà chính là người đàn bà mặc áo lụa Hà Đông màu hoa hiên sống trong Dinh Bá Kiến?',
    requiredClues: ['clue-dan-cho-ba-kien', 'clue-ba-la-ngon-bep', 'clue-chi-to-hoa-hien'],
    requiredExperiments: ['wash_silk_thread'],
    radarLead:
      'Dùng cơm nguội [R] dụ đàn chó dữ để kiểm tra chuồng chó vườn Bá Kiến, bới đống tro mới đổ sau hàng rào bếp tìm bã lá ngón & chìa khóa đồng, và rửa sạch máu trên sợi chỉ mắc ở đinh sắt chân phản gỗ!',
    conclusionTitle: 'Đã Khóa Mắt xích 3: Độc Lá Ngón Nấu Tại Bếp Trong & Tơ Lụa Hoa Hiên Bà Ba',
    conclusionText:
      'Đàn chó săn tinh anh không sủa một tiếng vì kẻ đi lại Nhà Ngang là chủ nhân quen hơi trong dinh; độc Lá Ngón giết Lý Cường được sắc ngay tại bếp sau Bá Kiến; và sợi chỉ vướng đinh chân phản gỗ sau khi rửa rượu chính là tơ tằm Hà Đông màu đỏ cam hoa hiên của áo dài Bà Ba!',
  },
  {
    id: 'gate-4',
    actNumber: 4,
    code: 'Mắt xích 4',
    title: 'Mắt xích 4 — Đập Tan Ngoại Phạm Phòng Thuốc Phiện Cụ Bá',
    question:
      'Ba bằng chứng quyết định nào bẻ gãy lời thề ngoại phạm của Cụ Bá Kiến và phơi bày động cơ Bà Ba sát hại Lý Cường để đoạt lại Cuốn Sổ Nợ Gốc?',
    requiredClues: ['clue-khay-thuoc-phien', 'clue-guoc-moc-ba-ba', 'clue-ao-lua-so-no-buong'],
    requiredExperiments: [],
    radarLead:
      'Đột nhập Gian Chính Dinh Bá Kiến khám khay đèn thuốc phiện của Cụ Bá, soi kỹ kẽ quai đôi guốc mộc xếp dưới hiên Tả Vu Buồng Bà Ba, và dùng Chìa Khóa Đồng (hoặc tay nghề Vùng Vàng) mở rương tư trang & hũ gạo trong buồng Bà Ba!',
    conclusionTitle: 'Đã Khóa Đủ 4/4 Mắt xích: Chân Tướng Đêm Canh Tư Hoàn Tất!',
    conclusionText:
      'Bà Ba nhồi nhựa anh túc đậm đặc gấp ba vào tẩu thuốc phiện cho Cụ Bá ngủ mê mất khái niệm giờ giấc, rồi xỏ guốc đội mưa lẻn xuống Nhà Ngang dựng hiện trường giả trước trống Canh Tư (kẽ guốc kẹt lá chuối mục, đáy rương giấu áo lụa hoa hiên rách gấu vấy máu, hũ gạo giấu Cuốn Sổ Nợ Gốc và thư tống tình của Lý Cường)! Hãy tới Cổng Dinh Cơ Bá Kiến mở màn Đối Chất Sinh Tử!',
  },
]);

export const MYSTERY_LOGIC_GATES_BY_ID = Object.freeze(
  Object.fromEntries(MYSTERY_LOGIC_GATES.map((g) => [g.id, g]))
);

export const MYSTERY_TRIAL_ROUNDS = Object.freeze([
  {
    roundNumber: 1,
    id: 'round-1',
    title: 'Hiệp 1 / 4 — Bẻ Gãy Cáo Buộc "Chí Phèo Say Rượu Đâm Dao Bầu Giết Lý Cường"',
    speaker: 'Cụ Bá Kiến & Trương Tuần',
    speakerRole: 'Đứng trên bậc thềm đá Dinh Cơ chỉ gậy song mây xuống mặt Chí Phèo',
    testimony:
      '"Thằng Chí Phèo kia! Ông cho mày ba ngày không phải để mày mò tới sân dinh ông cãi chày cãi cối! Đêm qua tuần đinh bắt gặp mày nằm say be bét máu ngay cạnh xác thằng Lý Cường ở Nhà Ngang, con dao bầu của mày còn cắm lút cán giữa ngực nó — không mày đâm thì ma đâm chắc?!"',
    hint: 'Đập ra bằng chứng pháp y ở Mắt xích 1 chứng minh nhát dao bầu đâm vào xác đã ngừng tim, máu trên áo Chí là vết quệt dàn cảnh và Lý Cường chết ngạt vì trúng độc!',
    requiresProvocation: false,
    provocationPrompt: null,
    provocationChoices: [],
    acceptedClueIds: ['clue-vet-dao-nguc', 'clue-vet-mau-ao-chi', 'clue-sac-mat-tu-thi'],
    requiredExperimentByClue: {},
    breakthroughSpeaker: 'Chí Phèo vỗ ngực cười gằn trước thềm Dinh Cơ Bá Kiến',
    breakthroughText:
      '"Đâm người sống đang thở mà quanh ngực áo với vách gỗ không có lấy một giọt máu bắn tia hở Cụ Lớn?! Môi với mười đầu móng tay con trai cụ tím đen như quả mồng tơi vì ngạt độc từ đời nào, rồi kẻ giết nó mới chuốc rượu Cà độc dược cho tao gục xuống, quệt ngang một vệt máu lên áo tao rồi lôi xác cứng đờ ra cắm con dao bầu vào ngực để mượn tay quan huyện chém đầu thằng Chí này!"',
    wrongEvidenceRebuttal:
      'Trương Tuần quát lớn: "Con dao bầu cắm sờ sờ trước ngực Cậu Lý Cường kia kìa, thứ mày lôi ra chẳng bác bỏ được nhát dao ấy!" (Mất 1 ngọn lửa Uy Tín!)',
  },
  {
    roundNumber: 2,
    id: 'round-2',
    title: 'Hiệp 2 / 4 — Lật Tẩy Thời Gian Tử Vong: Chết Ngửa Trên Phản Từ Canh Một!',
    speaker: 'Cụ Bá Kiến (Tiên Chỉ Làng Vũ Đại)',
    speakerRole: 'Nheo đôi mắt cáo già cố ghìm giọng áp chế',
    testimony:
      '"Hừ... cứ cho là nó uống nhầm thứ gì đi nữa, thì chính lúc mưa rào cuối Canh Ba đầu Canh Tư nó mới đi xuống Nhà Ngang kiểm tra thóc rồi chạm mặt mày ở đó! Ngoài mày lảng vảng dưới mưa lúc Canh Tư thì làm gì có ai ở Nhà Ngang!"',
    hint: 'Trình ra bằng chứng ở Mắt xích 2 (đế giày vải khô trước mưa Canh Ba, vết hoen tử thi đóng cứng ở lưng nằm ngửa, hoặc khớp tay co cứng & vệt kéo lê từ phản gỗ)!',
    requiresProvocation: false,
    provocationPrompt: null,
    provocationChoices: [],
    acceptedClueIds: ['clue-de-giay-kho', 'clue-vet-hoen-tu-thi', 'clue-tu-the-co-cung'],
    requiredExperimentByClue: {},
    breakthroughSpeaker: 'Chí Phèo giơ bản ký họa than củi vạch trần bốn canh giờ chênh lệch',
    breakthroughText:
      '"Đi dưới mưa rào Canh Ba mà đế giày vải khâu chỉ trắng của Lý Cường lại khô cong sạch bùn hở Cụ?! Vén lưng áo nó lên mà xem: xác nằm úp sấp nhưng máu hoen tử thi đã đóng cứng tím bầm dọc sống lưng nằm ngửa trên phản gỗ từ hồi Canh Một, khớp khuỷu tay co cứng đờ kênh khỏi mặt đất, lại còn nguyên vệt bụi kéo lê từ trên phản xuống đất lúc Canh Tư! Lúc tao mò tới thì con trai cụ đã chết cứng từ bốn tiếng trước rồi!"',
    wrongEvidenceRebuttal:
      'Cụ Bá Kiến đập gậy: "Mày nói suông! Thứ ấy đâu chứng minh được thằng Cường chết từ hồi Canh Một trước cơn mưa!" (Mất 1 ngọn lửa Uy Tín!)',
  },
  {
    roundNumber: 3,
    id: 'round-3',
    title: 'Hiệp 3 / 4 — Khóa Chặt Vòng Vây Nội Viện: Đàn Chó Câm Lặng & Sợi Tơ Hoa Hiên',
    speaker: 'Trương Tuần (Đội Trưởng Tuần Đinh)',
    speakerRole: 'Cuống quýt chỉ tay ra phía tường rào vườn chuối đổ vấy cho ngoại tộc',
    testimony:
      '"Bẩm Cụ Lớn! Nếu Cậu Lý Cường bị hạ độc từ Canh Một thì đích thị là đám đàn em thằng Đội Tảo ngoài Xóm Bắc trèo tường vườn chuối lẻn vào bỏ độc rồi! Ngoài bờ cỏ sát tường rào vườn chuối vẫn còn in dấu giày đàn ông lạ rình mò kia kìa!"',
    hint: 'Đập ra bằng chứng ở Mắt xích 3 loại trừ hoàn toàn người ngoài và chỉ thẳng vào người đàn bà trong nội viện (Đàn chó dữ không sủa, Bã lá ngón tro bếp, hoặc Sợi chỉ tơ màu hoa hiên đã rửa rượu)!',
    requiresProvocation: false,
    provocationPrompt: null,
    provocationChoices: [],
    acceptedClueIds: ['clue-dan-cho-ba-kien', 'clue-ba-la-ngon-bep', 'clue-chi-to-hoa-hien'],
    requiredExperimentByClue: {
      'clue-chi-to-hoa-hien': 'wash_silk_thread',
    },
    breakthroughSpeaker: 'Chí Phèo ném gói bã lá ngón và sợi tơ đỏ cam hoa hiên ra giữa sân gạch',
    breakthroughText:
      '"Người lạ của Đội Tảo trèo tường vào vườn mà đàn chó săn dữ như cọp của nhà cụ không sủa lấy một tiếng suốt từ Canh Một tới Canh Ba ư?! Độc Lá Ngón không từ ngoài ngõ bay vào đâu — bã rễ Lá Ngón sắc lẫn thang thuốc bổ thận vừa đổ ngay trong đống tro bếp sau nhà cụ đây! Và lúc kẻ sát nhân kéo xác Lý Cường khỏi phản gỗ, cái đinh sắt chân phản đã giật đứt lại sợi tơ tằm Hà Đông nhuộm màu ĐỎ CAM HOA HIÊN độc nhất vô nhị trong buồng khuê dinh họ Bá!"',
    wrongEvidenceRebuttal:
      'Trương Tuần gân cổ cãi: "Dấu chân người lạ ở ngoài tường rào rành rành kia, chứng cứ của mày chưa khóa được kẻ gây án là người trong dinh!" (Mất 1 ngọn lửa Uy Tín!)',
  },
  {
    roundNumber: 4,
    id: 'round-4',
    title: 'Hiệp 4 / 4 — Đòn Khích Tướng Cụ Bá & Phơi Bày Bí Mật Buồng Bà Ba',
    speaker: 'Cụ Bá Kiến & Bà Ba Bá Kiến',
    speakerRole: 'Cụ Bá giận tím mặt đứng chắn trước thềm Tả Vu che cho người vợ ba trẻ',
    testimony:
      '"Câm ngay cái mồm láo xược của mày lại Chí Phèo! Cả đêm hôm ấy con Ba nó ngồi tiêm thuốc phiện hầu ông bên bàn đèn không rời nửa bước, chính mắt ông canh chừng nó tới sáng — đứa nào dám bảo nó lẻn xuống vườn chuối Nhà Ngang?!"',
    slippedTestimony:
      'Cụ Bá Kiến nổi cơn tự ái quát toạc ra: "Mày bảo ông hút thuốc mê mụ lẩm cẩm hả?! Ông còn tỉnh chán! Đúng lúc vừa dứt hồi trống điểm Canh Tư ngoài điếm canh ông choàng mở mắt, chính con Ba còn vén màn bước vào đắp lại chăn gấm cho ông, BÀN CHÂN NÓ CHẠM VÀO CHÂN ÔNG CÒN LẠNH NGẮT NHƯ ĐÁ NƯỚC MƯA kia kìa... Ơ... sao ở trong buồng ấm suốt đêm mà chân lại lạnh cóng nước mưa?!"',
    hint: 'Giai đoạn A: Tung câu "Chửi & Khích Tướng" xoáy vào chuyện Cụ Bá già lẩm cẩm hút thuốc mê mụ lẫn lộn canh giờ để lão tự hớ lời "bàn chân con Ba lạnh ngắt lúc trống Canh Tư". Giai đoạn B: Đập ra Tẩu thuốc phiện pha nhựa đặc, Đôi guốc mộc kẹt lá chuối hoặc Áo lụa hoa hiên rách & Cuốn Sổ Nợ Gốc!',
    requiresProvocation: true,
    provocationPrompt:
      'Cụ Bá Kiến đang lấy sĩ diện Tiên chỉ bảo vệ tuyệt đối ngoại phạm cho Bà Ba. Chí Phèo phải tung câu KHÍCH TƯỚNG nào để lão già tự ái buột miệng làm lộ sơ hở chết người?',
    provocationChoices: [
      {
        id: 'provoke-smash-altar',
        label:
          '"Ông mà cứ bênh chằm chặp vợ trẻ thì tao rút mảnh sành rạch mặt ăn vạ ngay giữa sân gạch nhà ông đây này!"',
        isCorrect: false,
        rebuttal:
          'Cụ Bá Kiến cười khẩy: "Trò rạch mặt ăn vạ của mày xưa rồi Chí ạ! Tuần đinh đâu, lôi cổ nó ra cùm lại!" (Khích tướng thất bại — Mất 1 ngọn lửa Uy Tín!)',
      },
      {
        id: 'provoke-canh-tu-opium-confused',
        label:
          '"Hố hố! Cụ Tiên chỉ già lẩm cẩm hút sái thuốc mê mụ hết cả người rồi, trống Canh Hai với Canh Tư còn nghe lẫn, vợ trẻ đi đâu dầm mưa tới sáng mới mò về buồng cũng chẳng hay!"',
        isCorrect: true,
        rebuttal:
          'Trúng ngay huyệt sĩ diện! Cụ Bá Kiến đỏ mặt tía tai quát cãi, tự buột miệng khai rằng lúc vừa dứt trống Canh Tư choàng tỉnh, Bà Ba bước vào đắp chăn mà "BÀN CHÂN LẠNH NGẮT NHƯ ĐÁ NƯỚC MƯA"!',
      },
      {
        id: 'provoke-beg-pardon',
        label:
          '"Bẩm Cụ Lớn, con trót dại nói càn, xin Cụ nghĩ lại xem tối hôm ấy có lúc nào Cụ ngủ quên chăng..."',
        isCorrect: false,
        rebuttal:
          'Cụ Bá Kiến vuốt râu lạnh băng: "Ông đã bảo ông không ngủ quên là không ngủ quên! Nhận tội đi con ạ!" (Khích tướng thất bại — Mất 1 ngọn lửa Uy Tín!)',
      },
    ],
    acceptedClueIds: [
      'clue-khay-thuoc-phien',
      'clue-guoc-moc-ba-ba',
      'clue-ao-lua-so-no-buong',
    ],
    requiredExperimentByClue: {},
    breakthroughSpeaker: 'Chí Phèo tung đôi guốc kẹt lá chuối và tà áo lụa hoa hiên rách ra sân dinh',
    breakthroughText:
      '"Chính miệng Cụ Tiên chỉ vừa nói đấy nhé: ở suốt bên bàn đèn ấm sực mà sao lúc trống Canh Tư bàn chân Bà Ba lại LẠNH NGẮT NƯỚC MƯA?! Vì bà ta đã nhồi nhựa anh túc sống gấp ba vào bầu tẩu thuốc phiện cho Cụ ngủ mê từ Canh Một tới Canh Tư! Sau khi pha Lá Ngón giết Lý Cường từ đầu tối để đoạt lại Cuốn Sổ Nợ Gốc và bức thư tống tình giấu dưới hũ gạo, cuối Canh Ba bà ta thuê Tự Lãng hai hào bạc lừa tao xuống uống rượu mê, rồi đội mưa lội vườn chuối xuống kéo xác cắm dao — kẽ đôi guốc mộc còn kẹt lá chuối mục và đáy rương buồng Bà Ba vẫn giấu nguyên tà áo lụa hoa hiên rách gấu đẫm máu Lý Cường đây!"',
    wrongEvidenceRebuttal:
      'Bà Ba nức nở chối biến: "Chân em lạnh chỉ vì đứng tựa cửa sổ nghe mưa thôi, chứng cứ anh đưa ra không buộc tội được em!" (Mất 1 ngọn lửa Uy Tín!)',
  },
]);

export const MYSTERY_ENDINGS = Object.freeze({
  'ending-7-escape': {
    id: 'ending-7-escape', code: 'KẾT CỤC 7 / 7', badge: 'Kết cục 7 · Kẻ trốn chạy',
    eyebrow: 'BẾN SÔNG CHÂU GIANG · TRƯỚC BÌNH MINH', title: 'Kẻ trốn chạy',
    subtitle: 'Chí thoát khỏi làng, án mạng vẫn chưa có lời giải.',
    quote: 'Đò sang bờ rồi. Còn cái tiếng giết người, biết bao giờ mới rũ được?',
    paragraphs: ['Lão lái đò chống sào. Chí nép dưới mui, nhìn ánh đèn trên bến lùi xa. Lần đầu sau bao đêm hắn được thở mà không phải nghe ngóng tiếng mõ.',
      'Trưa hôm ấy, Bá Kiến cho người đi khắp làng rao rằng kẻ giết Lý Cường đã trốn. Từ đó, chẳng ai còn dám hỏi về đêm canh tư.'],
  },
  'ending-1-true': {
    id: 'ending-1-true',
    code: 'KẾT CỤC 1 / 7 — KẾT THÚC CHUẨN (BI KỊCH LƯƠNG THIỆN NAM CAO)',
    badge: 'Kết Thúc Chuẩn — Tiếng Hỏi Lương Thiện Giữa Đêm Sương Vũ Đại',
    eyebrow: 'CHÂN TRUYỀN NAM CAO · DINH CƠ BÁ KIẾN & LÒ GẠCH CŨ 1941',
    title: 'Đập Tan Án Oan & Khước Từ Chiếc Vòng Kim Cô Mới Của Họ Bá',
    subtitle:
      '4/4 Mắt xích tường gạch hoàn tất • Bà Ba sụp đổ giữa sân dinh • Chí Phèo ném trả Cuốn Sổ Nợ Máu, giữ lấy phần người bên Thị Nở',
    quote:
      '"Tao muốn làm người lương thiện! Không ai cho tao lương thiện bằng thứ sổ nợ hút máu dân nghèo của nhà ông đâu Bá Kiến ạ!"',
    paragraphs: [
      'Dưới ánh đuốc chập chờn trước sân gạch Dinh Cơ Bá Kiến, Bà Ba đổ gục xuống bậc thềm đá xanh khi tà áo lụa Hà Đông màu hoa hiên rách gấu, đôi guốc kẹt lá chuối mục và bức thư tống tình của Lý Cường phơi bày toàn bộ bi kịch thối nát sau bức tường cao đại gia tộc.',
      'Cụ Bá Kiến rúng động đến tận xương tủy trước một Chí Phèo đầm tay, sắc bén chưa từng thấy. Sợ tai tiếng giết con loang ra quan huyện làm sụp đổ cơ nghiệp bốn đời, lão cáo già run rẩy hạ giọng hứa xóa sạch án vạ, ban cho năm mẫu ruộng bãi bồi và mời Chí làm tay chân thân tín thay Lý Cường thu nợ cả làng Vũ Đại.',
      'Chí Phèo nhìn chằm chằm vào Cuốn Sổ Nợ Gốc bìa sơn đen trên tay, rồi bất ngờ xé toạc xấp văn tự ném tung vào chậu lửa giữa sân dinh! Không thèm ngoái lại nhìn gương mặt chết lặng của Cụ Tiên chỉ, Chí lặng lẽ bước qua Cổng Tam Quan trở về vòm Lò Gạch Cũ — nơi hương cháo hành ấm nóng của Thị Nở đang bốc khói đợi hắn trước ánh bình minh xám bạc đầu tiên của một kiếp người tự do.',
    ],
    epilogueNote:
      'Bạn đã hoàn thành Kết Thúc Chuẩn đậm chất văn học hiện thực Nam Cao: phá giải trọn vẹn 4 Mắt xích trên Bức Tường Gạch Lò Gạch trong vòng 72 giờ và giữ trọn nhân tính của Chí Phèo.',
    isVictory: true,
  },
  'ending-2-secret': {
    id: 'ending-2-secret',
    code: 'KẾT CỤC 2 / 7 — KẾT THÚC ẨN (LIÊN MINH BÓNG TỐI & CHUYẾN ĐÒ TRỐN KHỎI VŨ ĐẠI)',
    badge: 'Kết Thúc Ẩn — Kẻ Nắm Cổ Họng Đại Địa Chủ Họ Bá',
    eyebrow: 'GIAO KÈO BÓNG TỐI · HŨ GẠO SỔ NỢ GỐC & BẾN ĐÒ SƯƠNG MÙ 1941',
    title: 'Dùng Cuốn Sổ Nợ Gốc Tống Tiền Ngược Bá Kiến, Đưa Thị Nở Cao Chạy Xa Bay',
    subtitle:
      'Nắm giữ Cuốn Sổ Nợ Gốc giấu dưới hũ gạo buồng Bà Ba • Đổi sự im lặng lấy túi bạc trắng lớn mở đường rời bỏ vĩnh viễn Vũ Đại',
    quote:
      '"Cái làng Vũ Đại này không dung tao làm người hiền, thì đêm nay cuốn sổ đen của nhà ông phải mở đường máu cho tao với con Nở đi xứ khác!"',
    paragraphs: [
      'Khi Bà Ba quỳ sụp dưới hiên Tả Vu và Cụ Bá Kiến tái xám mặt trước nguy cơ cả gia tộc họ Bá tan nát vì vụ án loạn luân độc sát con trưởng, Chí Phèo không hề ném Cuốn Sổ Nợ Gốc vào lửa mà lạnh lùng vỗ nhẹ bìa sổ sơn đen vào ngực áo.',
      'Một cuộc mặc cả ngầm tàn nhẫn khép lại ngay trước tiếng trống thu không Canh Năm: để bịt kín miệng thế gian và chôn vùi vụ bê bối dưới danh nghĩa "Cậu Lý Cường cảm hàn đột tử", Cụ Bá Kiến buộc phải cắn răng dốc két trao cho Chí Phèo túi bạc trắng hai trăm đồng Đông Dương cùng tờ giấy thông hành đóng triện Tiên chỉ.',
      'Khi sương mù còn phủ trắng mặt sông Châu Giang, chiếc đò tam bản lặng lẽ rẽ đám bèo tây rời bến. Chí Phèo ngồi ở mũi thuyền nhìn bóng Cây Đa và tháp Lò Gạch Cũ nhỏ dần sau màn sương, bên cạnh là Thị Nở ôm chặt tay nải — hai kẻ khốn cùng nhất làng Vũ Đại vĩnh viễn biến mất khỏi mảnh đất từng vắt kiệt máu và nước mắt của họ.',
    ],
    epilogueNote:
      'Bạn đã mở khóa Kết Thúc Ẩn "Liên Minh Bóng Tối": thu giữ thành công Cuốn Sổ Nợ Gốc dưới hũ gạo buồng Bà Ba và dùng chính thủ đoạn của hào lý để giải thoát Chí Phèo & Thị Nở.',
    isVictory: true,
  },
  'ending-3-bad': {
    id: 'ending-3-bad',
    code: 'KẾT CỤC 3 / 7 — KẾT THÚC XẤU (OAN HỒN LÒ GẠCH · GÔNG GỖ LIM XỬ TRẢM)',
    badge: 'Kết Thúc Xấu — Bảy Mươi Hai Giờ Cạn Kiệt & Án Chém Phủ Lý',
    eyebrow: 'BI KỊCH THẤT BẠI · GÔNG GỖ LIM KHÓA CỔ GIỮA SƯƠNG ĐÊM 1941',
    title: 'Hết Hạn 72 Giờ Giao Ước — Tiếng Gông Lim Khép Lại Kiếp Người',
    subtitle:
      'Quỹ thời gian 72 giờ cạn sạch, Độ Nghi Ngờ chạm đỉnh 100%, hoặc cáo buộc gãy vụn trước lưỡi thép của Cụ Bá Kiến',
    quote:
      '"Hết ba ngày đêm rồi Chí Phèo ơi... Mày không lôi được hung thủ thật ra ánh sáng, thì cái đầu trọc của mày phải đền mạng cho con trai ông!"',
    paragraphs: [
      'Thời hạn bảy mươi hai giờ mong manh đã khép lại trong tiếng trống ngũ liên dồn dập và ánh đuốc tuần đinh vây kín bốn ngả đường gạch. Không đủ bằng chứng ghim chặt bốn mắt xích trên bức tường Lò Gạch Cũ, mọi lời phân trần của một gã từng đi tù bảy năm đều bị Cụ Bá Kiến và Trương Tuần bẻ quặt thành lời thú tội cuồng sát.',
      'Hai thanh gông gỗ lim lạnh buốt sập khóa chặt quanh cổ Chí Phèo, chốt sắt đóng đanh vang chát chúa giữa sân gạch ướt sương. Lính lệ trên huyện về áp giải hắn đi qua dãy Phố Chợ trong tiếng xì xầm ghẻ lạnh của những kẻ hôm qua còn run sợ trước tiếng chửi của hắn.',
      'Trong lòng Lò Gạch Cũ bỏ hoang cuối bãi sông, nồi cháo hành Thị Nở nấu để phần đã nguội lạnh từ bao giờ, còn những mảnh giấy ký họa than củi dang dở trên vách gạch đỏ dần bị gió lùa cuốn rơi xuống đống tro tàn.',
    ],
    epilogueNote:
      'Gợi ý Sinh Tồn: Hãy luôn mang tang vật trộm được về ghim lên Tường Lò Gạch Cũ để không bị tịch thu khi bị bắt, dùng Cơm nguội [R] dụ chó dữ, giữ Độ Tỉnh Táo ở Vùng Vàng (26–65) khi soi vi mô & nối dây, và mở khóa đủ 4/4 Mắt xích trước khi đối chất Cụ Bá!',
    isVictory: false,
  },
  'ending-4-muon-dao': {
    id: 'ending-4-muon-dao',
    code: 'KẾT CỤC ÁN OAN 1 — CÁO GIÀ MƯỢN DAO DẸP ĐỘI TẢO & DIỆT KHẨU CHÍ PHÈO',
    badge: 'Kết Cục Án Oan — Sập Bẫy Dấu Giày Ngoài Tường Vườn Chuối',
    eyebrow: 'BI KỊCH MƯỢN DAO GIẾT NGƯỜI · SÂN GẠCH DINH CƠ BÁ KIẾN 1941',
    title: 'Đổ Tội Nhầm Cho Đội Tảo — Bá Kiến Mượn Tay Trừ Khử Cả Hai, Bà Ba Bình Yên Vô Sự!',
    subtitle:
      'Bỏ qua chi tiết đàn chó săn không sủa & đế giày khô từ Canh Một • Biến mình thành quân cờ thí mạng cho lão Tiên chỉ cáo già',
    quote:
      '“Khá lắm Chí Phèo ạ! Mày đã chỉ mặt thằng Đội Tảo trước cả hội đồng kỳ mục, thì ông mượn luôn lời thú của mày cùm đầu phe nó lại — rồi tiễn mày lên phủ đền mạng cho trọn đôi đường!”',
    paragraphs: [
      'Khi Chí Phèo lớn tiếng chỉ mặt Đội Tảo dựa trên vệt dấu giày ngoài bờ cỏ ướt mưa Canh Ba, đôi mắt già nua của Cụ Bá Kiến chợt lóe lên tia sáng độc địa. Dù thừa hiểu người ngoài không thể bước qua đàn chó dữ mà không có một tiếng sủa, lão cáo già lập tức vỗ bàn hùa theo lời cáo buộc ấy để vu cho Đội Tảo tội chủ mưu thuê Chí Phèo giết con trai lão!',
      'Chỉ trong một canh giờ trước lúc trời sáng, lính tuần và tay chân họ Bá ập sang Xóm Bắc trói gô Đội Tảo giải đi trong tiếng kêu oan dậy đất, dẹp phăng cái gai đối lập suốt mười năm của nhà họ Bá. Ngay sau đó, Trương Tuần trở mặt quật gậy khóa chiếc gông gỗ lim nặng trịch vào cổ "hung thủ trực tiếp cầm dao" Chí Phèo để bịt sạch đầu mối.',
      'Phía sau bức rèm thưa hiên Tả Vu, Bà Ba khẽ mỉm cười phe phẩy chiếc quạt lụa, lặng lẽ đốt nốt mảnh vải rách gấu áo màu hoa hiên trên ngọn đèn dầu — trở thành kẻ duy nhất nắm trọn gia sản họ Bá sau cái đêm mưa đẫm máu.',
    ],
    epilogueNote:
      'Phân tích Lỗ Hổng Suy Luận: Dấu chân người Đội Tảo chỉ dừng ở BÊN NGOÀI tường rào lúc mưa cuối Canh Ba, trong khi Lý Cường đế giày khô đã chết từ Canh Một và đàn chó dữ trong dinh không hề sủa! Hãy dùng [Đàn chó không sủa] & [Sợi chỉ tơ hoa hiên] để truy vào nội viện.',
    isVictory: false,
  },
  'ending-5-xom-ngheo': {
    id: 'ending-5-xom-ngheo',
    code: 'KẾT CỤC ÁN OAN 2 — NƯỚC MẮT XÓM NGHÈO & TIẾNG SỦA XÉ LÒNG CỦA CẬU VÀNG',
    badge: 'Kết Cục Án Oan — Đẩy Người Lương Thiện Cuối Cùng Vào Chỗ Chết',
    eyebrow: 'BI KỊCH ĐÁY XÃ HỘI NAM CAO · XÓM NGHÈO & LÒ GẠCH CŨ 1941',
    title: 'Buộc Tội Oan Người Cùng Khổ — Lão Hạc & Ông Giáo Chết Lặng Dưới Ánh Đuốc Họ Bá',
    subtitle:
      'Nhầm lẫn gói bả chó thạch tín / sách dược Hán Nôm với thang thuốc độc Lá ngón • Tự tay dập tắt đốm sáng lương thiện cuối cùng của Vũ Đại',
    quote:
      '“Anh Chí ơi... đến cả anh cũng nghĩ lão già này đành tâm giết người ư? Cậu Vàng ơi, ông cháu mình hết đường sống thật rồi!”',
    paragraphs: [
      'Giữa vòng vây gậy gộc rực lửa đuốc của đám tuần đinh sân nhà Bá Kiến, lời buộc tội vội vã của Chí Phèo giáng xuống như sét đánh ngang tai những con người nghèo khổ từng thương xót hắn nhất. Thầy Lang Ký và Cụ Bá Kiến chỉ mất vài câu bẻ gãy hoàn toàn bản cáo trạng non nớt: bả chó thạch tín gây nôn thốc máu đen chứ không êm ru như Lá ngón, và đàn chó săn đã sủa đuổi người lạ ngay từ cổng sau.',
      'Chứng cứ vỡ vụn, Chí Phèo bị quật ngã khóa chặt vào gông gỗ lim giải thẳng lên huyện đường. Đau đớn hơn cả nhát gậy trên lưng là ánh mắt rưng rưng tuyệt vọng của Lão Hạc và tiếng thở dài bất lực của Ông Giáo đứng chết trân ngoài cổng Tam Quan, kèm tiếng Cậu Vàng sủa gào thảm thiết vọng lại từ cuối xóm.',
      'Kẻ thủ ác thật sự mặc áo lụa hoa hiên trong buồng khuê Tả Vu ung dung thoát tội, để lại cả xóm nghèo chìm sâu vào bóng đêm nghi kỵ và oan nghiệt không lối thoát.',
    ],
    epilogueNote:
      'Phân tích Lỗ Hổng Suy Luận: Hãy mang [M3] Sắc mặt tử thi hoặc [M7] Đàn chó Bá Kiến bấm nút [📜 Rút Tang Vật Bóc Mẽ] khi nói chuyện với Lão Hạc và Ông Giáo để giải oan cho họ và nhận lời khai quý giá chỉ về bếp sau Dinh Bá Kiến!',
    isVictory: false,
  },
  'ending-6-the-mang': {
    id: 'ending-6-the-mang',
    code: 'KẾT CỤC ÁN OAN 3 — CON TỐT THẾ MẠNG & BẢN CÁO TRẠNG GÃY VỤN GIỮA SÂN ĐÌNH',
    badge: 'Kết Cục Án Oan — Bắt Nhầm Con Rối, Bỏ Sót Kẻ Giật Dây Trong Nội Viện',
    eyebrow: 'BI KỊCH SUY LUẬN LỆCH · GÔNG GỖ LIM KHÓA CỔ TRƯỚC THỀM ĐÁ 1941',
    title: 'Bản Cáo Trạng Đầy Kẽ Hở Bị Bá Kiến Đập Tan — Hung Thủ Áo Lụa Thoát Tội Hoàn Toàn!',
    subtitle:
      'Kết tội nhầm mắt xích bên ngoài hoặc điền sai hung khí / thời điểm tử vong • Gông gỗ lim khép chặt số phận Chí Phèo',
    quote:
      '“Mày vác những sợi dây đay chắp vá đầy mâu thuẫn này ra sân nhà ông để vu càn cho thiên hạ đấy phỏng?! Trương Tuần, đóng đanh chốt gông giải nó đi!”',
    paragraphs: [
      'Ngay khi Chí Phèo dõng dạc xướng tên kẻ tình nghi theo bản cáo trạng chắp vá bằng dây đay xám, Cụ Bá Kiến đã lạnh lùng chỉ thẳng ra mâu thuẫn chí tử giữa lời buộc tội ấy với thời điểm cơn mưa phùn Canh Ba, vết hoen tử thi đóng cứng từ Canh Một và sự im lặng tuyệt đối của đàn chó dữ trong khuôn viên dinh cơ.',
      'Người bị chỉ mặt oan ức gào khóc nức nở trước hội đồng kỳ mục, còn mọi uy tín đối chất của Chí Phèo sụp đổ chỉ trong chớp mắt. Không còn đường lùi, đám tuần đinh đồng loạt ập vào quật ngã Chí xuống nền gạch ướt, khóa sập chiếc gông gỗ lim lạnh ngắt ngang cổ hắn.',
      'Trên bậc thềm Tả Vu khuất bóng đèn lồng, tà áo lụa màu đỏ cam hoa hiên khẽ xoay người khép chặt cánh cửa gỗ lim, chôn vùi vĩnh viễn bí mật về chén thuốc độc Lá ngón đêm Canh Một.',
    ],
    epilogueNote:
      'Gợi ý Phá Án Chuẩn: Chú ý những Mắt xích đang buộc bằng Dây Đay Xám (giả thuyết còn kẽ hở) trên Tường Lò Gạch — hãy thay bằng các vật chứng pháp y khớp chặt thành Dây Gai Đỏ và kiểm tra kỹ cả 4 ô trong Bản Cáo Trạng trước khi ra sân đối chất!',
    isVictory: false,
  },
});

// Alias `ending-4-bad` -> `ending-3-bad` so any legacy UI lookup resolves cleanly
export const MYSTERY_ENDINGS_COMPAT = Object.freeze({
  ...MYSTERY_ENDINGS,
  'ending-4-bad': MYSTERY_ENDINGS['ending-3-bad'],
});

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeIdArray(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const v = typeof arr[i] === 'string' ? arr[i].trim() : '';
    if (v && !out.includes(v)) out.push(v);
  }
  return out;
}

export const SECONDS_PER_CASE_HOUR = 60;
export const CAPTURE_SUSPICION = 20;
export function getSobrietyZone(sobriety) {
  const s = clamp(Number(sobriety) || 0, 0, 100);
  if (s < 26) return 'withdrawal';
  if (s <= 65) return 'golden';
  if (s < 86) return 'drunk';
  return 'blackout';
}

export function getSobrietyZoneLabel(zone) {
  if (zone === 'withdrawal') return 'Vật rượu — Tay run (0–25)';
  if (zone === 'golden') return 'Vùng Vàng — Đầm tay & Sáng trí (26–65)';
  if (zone === 'drunk') return 'Say khướt — Máu liều (66–85)';
  return 'Gục ngã — Quắc cần câu (86–100)';
}

function computeClockMeta(hoursRemaining, out = {}) {
  const rem = clamp(Number(hoursRemaining) || 0, 0, 72);
  const elapsedHours = 72.0 - rem; // Hour 0 starts at Night 1, Canh Tư (01:00 AM)
  const dayNumber = Math.min(3, Math.floor(elapsedHours / 24.0) + 1);
  const hourOfDay = (1.0 + elapsedHours) % 24.0;

  let watchName = 'Canh Tư';
  if (hourOfDay >= 19 && hourOfDay < 21) watchName = 'Canh Một';
  else if (hourOfDay >= 21 && hourOfDay < 23) watchName = 'Canh Hai';
  else if (hourOfDay >= 23 || hourOfDay < 1) watchName = 'Canh Ba';
  else if (hourOfDay >= 1 && hourOfDay < 3) watchName = 'Canh Tư';
  else if (hourOfDay >= 3 && hourOfDay < 5) watchName = 'Canh Năm';
  else if (hourOfDay >= 5 && hourOfDay < 10) watchName = 'Sương Sớm';
  else if (hourOfDay >= 10 && hourOfDay < 15) watchName = 'Giữa Ngày';
  else watchName = 'Chập Tối';

  const isDeepCurfew = hourOfDay >= 21 || hourOfDay < 5;
  out.hoursRemaining = +rem.toFixed(2);
  out.dayNumber = dayNumber;
  out.hourOfDay = +hourOfDay.toFixed(2);
  out.watchName = watchName;
  out.isDeepCurfew = isDeepCurfew;
  return out;
}

function normalizeLanternMode(mode) {
  if (mode === 2 || mode === 'bright') return 2;
  if (mode === 1 || mode === 'shrouded') return 1;
  if (mode === 0 || mode === 'off' || mode === false) return 0;
  if (mode === true) return 2;
  return 1;
}

function lanternModeToLabel(mode) {
  if (mode === 2) return 'bright';
  if (mode === 1) return 'shrouded';
  return 'off';
}

export function createMysteryDeductionController({
  onStateChanged = null,
  onDrumUnlockChanged = null,
  onKilnWallSynced = null,
  onCheckpointSaved = null,
} = {}) {
  const discoveredClueIds = new Set();
  const carriedTangibles = new Set();
  const pinnedClueIds = new Set();
  const completedExperiments = new Set();
  const solvedGates = new Set();
  const gateHypothesisMap = new Map(); // gateId -> { picks, speaker, doubtText } (Gray-twine locked false hypothesis!)
  const talkedNpcIds = new Set();
  const extortedNpcIds = new Set();
  const bribedNpcIds = new Set();
  const bustedNpcIds = new Set();
  const refusals = new Map();
  const gateDrafts = new Map();
  const suspectStamps = new Map(MYSTERY_SUSPECTS.map((s) => [s.id, 'suspect'])); // 'suspect' | 'cleared' | 'accused'
  let indictmentDraft = {
    culprit: '',
    weapon: '',
    tod: '',
    motive: '',
  };

  // 72-Hour Survival State (Way-A Awakening inside Nhà Ngang at Hour 0/72h, Canh Tư, Say Khướt 74!)
  let hoursRemaining = 72.0;
  let sobriety = 74.0;
  let suspicion = 18.0;
  let stamina = 100.0;
  let lanternMode = 1; // 2 = 'bright', 1 = 'shrouded', 0 = 'off'
  let inventory = {
    wineSips: 2,
    dogBaits: 2,
    silverCoins: 0,
  };
  let thiNoTaskToday = null; // null | 'fetch_dog_bait' | 'scout_kitchen_ash'
  let chaoHanhAvailableToday = true;
  let hasEatenChaoHanh = false;
  let hasBrassKey = false;
  let story = newStory();
  let hasOriginalLedger = false;
  let isHiddenInBanana = false;
  let lastConfrontUnlocked = false;
  let softFailCount = 0;

  let trial = {
    active: false,
    roundIndex: 0,
    credibility: 3,
    maxCredibility: 3,
    phase: 'idle', // 'idle' | 'evidence' | 'provocation' | 'finale_choice' | 'ended'
    round4Provoked: false,
    feedbackType: 'info',
    feedbackSpeaker: '',
    feedbackText: '',
    ended: false,
    endingId: null,
    endingReason: null,
  };

  function emitWallSync() {
    onKilnWallSynced?.([...pinnedClueIds], [...solvedGates]);
  }

  function emitChanges() {
    const nowUnlocked = canRingDrum();
    if (nowUnlocked !== lastConfrontUnlocked) {
      lastConfrontUnlocked = nowUnlocked;
      onDrumUnlockChanged?.(nowUnlocked, solvedGates.size + gateHypothesisMap.size);
    }
    onStateChanged?.(getState());
  }

  function recomputeKeyFlags() {
    hasBrassKey = story.metTao ||
      pinnedClueIds.has('clue-ba-la-ngon-bep') || discoveredClueIds.has('clue-ba-la-ngon-bep');
    hasOriginalLedger = story.ledger === 'held';
  }

  function storyState() {
    return { ...story, step: storyStep(story, pinnedClueIds) };
  }

  function chooseStory(action) {
    const step = Object.keys(choices).find(key => choices[key].includes(action));
    if (trial.active || trial.ended || !step || story[step]) return false;
    if (step === 'priority' && storyStep(story, pinnedClueIds) !== step) return false;
    story[step] = action;
    if (action === 'flee') suspicion = Math.min(100, suspicion + 10);

    if (action === 'rescue') story.ledger = 'surrendered';
    if (action === 'dinh') suspicion = Math.min(100, suspicion + 5);
    if (suspicion >= 100) Object.assign(trial, {
      ended: true, phase: 'ended', endingId: 'ending-3-bad', endingReason: 'suspicion_100'
    });
    recomputeKeyFlags();
    emitChanges();
    return true;
  }

  function storyTalk(id) {
    if (trial.ended || trial.active) return '';
    if (!story.ally && id === 'npc-thi-no') chooseStory('thi');
    if (!story.ally && id === 'npc-tu-lang') chooseStory('lang');
    if (!story.route && id === 'npc-doi-tao') chooseStory('tao');
    if (id === 'npc-lao-lai-do' && !story.ferryman) {
      story.ferryman = true;
      return 'Tôi có thể giấu anh dưới mui đò. Nhưng bước sang bờ bên kia rồi, ai ở lại đây minh oan cho anh?';
    }
    if (id === 'npc-thi-no' && story.priority === 'rescue') return 'Họ thả tôi rồi. Áo lụa còn đó, anh cứ nói hết những gì mình biết.';
    if (id === 'npc-thi-no' && story.priority === 'keep') return 'Tôi tự trốn ra được. Anh quý cuốn sổ ấy thì cứ giữ cho kỹ.';
    if (id === 'npc-doi-tao' && story.route === 'tao' && !story.metTao) {
      story.metTao = true;
      recomputeKeyFlags();
      return 'Tao chỉ đứng ngoài tường. Cái then đồng nhà ấy ấy à? Đẩy ngược một chút là bật. Đừng hỏi sao tao biết.';
    }
    if ((id === 'npc-thi-no' && story.ally === 'thi') ||
        (id === 'npc-tu-lang' && story.ally === 'lang')) {
      if (story.metAlly) return '';
      story.metAlly = true;
      if (story.ally === 'thi') suspicion = Math.max(0, suspicion - 8);
      else inventory.silverCoins++;
      return story.ally === 'thi'
        ? 'Tôi bảo tuần đinh anh ở bên lò. Đêm qua bên bếp nhà cụ Bá còn đỏ lửa muộn lắm. Mùi khét bay tận ra đây.'
        : 'Cầm lấy. Người ta cho tao đồng này để nhắn mày tới Nhà Ngang. Tao cứ tưởng mày đến lĩnh thưởng thật.';
    }
    return '';
  }

  function escapeVillage() {
    if (!story.ferryman || trial.active || trial.ended) return { ok: false };
    const failed = hoursRemaining <= 0 || suspicion >= 100;
    const endingId = failed ? 'ending-3-bad' : 'ending-7-escape';
    Object.assign(trial, { ended: true, phase: 'ended', endingId, endingReason: failed ? (hoursRemaining <= 0 ? 'timeout_72h' : 'suspicion_100') : 'escape' });
    emitChanges();
    return { ok: true, endingId, ending: getEndingPayload(endingId, trial.endingReason) };
  }

  function exportRun() {
    return structuredClone({
      story, hoursRemaining, sobriety, suspicion, stamina, lanternMode, inventory, trial,
      thiNoTaskToday, chaoHanhAvailableToday, hasEatenChaoHanh, softFailCount, indictmentDraft,
      ...Object.fromEntries(Object.entries(collections).map(([key, value]) => [key, [...value]]))
    });
  }

  const collections = { discoveredClueIds, carriedTangibles, pinnedClueIds, completedExperiments,
    solvedGates, gateHypothesisMap, talkedNpcIds, extortedNpcIds, bribedNpcIds, bustedNpcIds,
    gateDrafts, suspectStamps, refusals };

  function restoreRun(data) {
    const saved = structuredClone(data);
    if (saved && saved.refusals === undefined) saved.refusals = [];
    if (!saved?.story || !saved.trial || !saved.inventory ||
        Object.keys(collections).some(key => !Array.isArray(saved[key]))) throw Error('Bản lưu không hợp lệ');
    for (const [key, target] of Object.entries(collections)) {
      target.clear();
      for (const item of saved[key]) {
        if (target instanceof Map) target.set(item[0], item[1]);
        else target.add(item);
      }
    }
    ({ story, hoursRemaining, sobriety, suspicion, stamina, lanternMode, inventory, trial,
      thiNoTaskToday, chaoHanhAvailableToday, hasEatenChaoHanh, softFailCount, indictmentDraft } = saved);
    recomputeKeyFlags();
    lastConfrontUnlocked = canRingDrum();
  }

  function getClueMeta(clueId) {
    return MYSTERY_CLUE_META[clueId] || null;
  }

  function canInspectClue(clueId, opts = {}) {
    const meta = getClueMeta(clueId);
    if (!meta) {
      return { allowed: true, blockerType: null, title: '', reason: '', hint: '' };
    }

    if (clueId === 'clue-don-thuoc-lang-ky' && suspicion >= 60) {
      return {
        allowed: false,
        blockerType: 'high_suspicion',
        title: 'Cửa hiệu đóng kín',
        reason: 'Thầy Lang Ký nhìn quanh rồi cài then cửa. “Người ta đồn về anh nhiều quá. Tôi còn phải làm ăn.”',
        hint: '',
      };
    }

    const effLantern =
      opts && opts.lanternMode !== undefined
        ? normalizeLanternMode(opts.lanternMode)
        : lanternMode;

    if (meta.isMicro) {
      if (effLantern !== 2) {
        return {
          allowed: false,
          blockerType: 'dark_lamp',
          title: 'Trong bóng tối',
          reason: 'Ánh đèn yếu quá. Chí ghé sát vẫn không nhìn rõ.',
          hint: '',
        };
      }
      if (sobriety < 26) {
        return {
          allowed: false,
          blockerType: 'withdrawal_tremor',
          title: 'Tay run',
          reason: 'Quầng sáng chao đảo theo bàn tay đang run của Chí.',
          hint: '',
        };
      }
      if (sobriety >= 86) {
        return {
          allowed: false,
          blockerType: 'blackout_drunk',
          title: 'Quá chén',
          reason: 'Chí hoa mắt, đứng không vững.',
          hint: '',
        };
      }
    }

    if (meta.requiresBrassKey && !hasBrassKey && !discoveredClueIds.has(clueId)) {
      const inGolden = sobriety >= 26 && sobriety <= 65;
      if (!inGolden) {
        return {
          allowed: false,
          blockerType: 'brass_key',
          title: 'Ổ khóa đồng',
          reason: 'Chí thử luồn trâm vào khe khóa. Mũi trâm cứ trượt khỏi tay.',
          hint: '',
        };
      }
    }

    return { allowed: true, blockerType: null, title: meta.title, reason: '', hint: '' };
  }

  function discoverClue(clueId, opts = {}) {
    const check = canInspectClue(clueId, opts);
    const meta = getClueMeta(clueId);
    if (!check.allowed) {
      return {
        ok: false,
        blocked: true,
        blockerType: check.blockerType,
        title: check.title,
        reason: check.reason,
        hint: check.hint,
        clueId,
        clueMeta: meta,
      };
    }

    const alreadyDiscovered = discoveredClueIds.has(clueId);
    if (!alreadyDiscovered && !story.opening && meta?.zoneId === 'zone-nha-ngang')
      chooseStory('inspect');
    if (!alreadyDiscovered && clueId === M13 && !story.route) {
      chooseStory('dinh');
      if (trial.ended) return { ok: false, ended: true, endingId: trial.endingId };
    }
    let spentLockpickHalfHour = false;
    if (meta?.requiresBrassKey && !hasBrassKey && !alreadyDiscovered) {
      hoursRemaining = Math.max(0, hoursRemaining - 0.5);
      if (!hoursRemaining) {
        const failure = applySoftFail('timeout_72h');
        return { ...failure, ok: false, ended: true, spentLockpickHalfHour: true };
      }
      spentLockpickHalfHour = true;
    }

    discoveredClueIds.add(clueId);

    let addedToCoat = false;
    if (meta?.isStolenTangible && !pinnedClueIds.has(clueId)) {
      if (!carriedTangibles.has(clueId)) {
        carriedTangibles.add(clueId);
        addedToCoat = true;
      }
    }

    const prevBrass = hasBrassKey;
    const prevLedger = hasOriginalLedger;
    if (clueId === M13 && ['unseen', 'confiscated'].includes(story.ledger)) story.ledger = 'held';
    recomputeKeyFlags();

    onCheckpointSaved?.({
      id: 'kiln-safehouse',
      index: 1,
      label: 'Căn Cứ Lò Gạch Cũ — Bức Tường Phá Án',
      spawnPose: { ...KILN_SAFEHOUSE_POSE },
    });
    emitChanges();

    return {
      ok: true,
      blocked: false,
      alreadyDiscovered,
      clueId,
      clueMeta: meta,
      isStolenTangible: Boolean(meta?.isStolenTangible),
      addedToCoat,
      isPinnedOnWall: pinnedClueIds.has(clueId),
      spentLockpickHalfHour,
      grantedBrassKey: !prevBrass && hasBrassKey,
      grantedOriginalLedger: !prevLedger && hasOriginalLedger,
      carriedTangibles: [...carriedTangibles],
      pinnedClueIds: [...pinnedClueIds],
      availableExperiments: getClueExperiments(clueId),
      discoveredCount: discoveredClueIds.size,
      totalClues: MYSTERY_CLUE_LIST.length,
    };
  }

  function stashCluesToKilnWall() {
    let newlyPinnedCount = 0;
    for (const cid of discoveredClueIds) {
      if (!pinnedClueIds.has(cid)) {
        pinnedClueIds.add(cid);
        newlyPinnedCount++;
      }
    }
    for (const cid of carriedTangibles) {
      discoveredClueIds.add(cid);
      if (!pinnedClueIds.has(cid)) {
        pinnedClueIds.add(cid);
        newlyPinnedCount++;
      }
    }
    const stashedTangibles = [...carriedTangibles];
    carriedTangibles.clear();
    recomputeKeyFlags();
    emitWallSync();
    emitChanges();

    return {
      ok: true,
      newlyPinnedCount,
      stashedTangibles,
      pinnedClueIds: [...pinnedClueIds],
      pinnedCount: pinnedClueIds.size,
      solvedGates: [...solvedGates],
      message:
        newlyPinnedCount > 0
          ? `Đã ghim an toàn ${newlyPinnedCount} tờ ký họa than củi & tang vật lên Bức Tường Gạch Lò Gạch Cũ! Dù bị tuần đinh bắt cũng không thể bị tịch thu nữa.`
          : 'Toàn bộ ký họa và tang vật trong vạt áo đã được ghim chắc trên Bức Tường Gạch.',
    };
  }

  function canUseBrickWallDeduction() {
    const zone = getSobrietyZone(sobriety);
    if (zone === 'withdrawal') {
      return {
        allowed: false,
        zone,
        blockerType: 'withdrawal',
        reason:
          'Tay Chí cứ run. Đầu ghim trượt khỏi kẽ gạch.',
      };
    }
    if (zone === 'drunk' || zone === 'blackout') {
      return {
        allowed: false,
        zone,
        blockerType: 'too_drunk',
        reason:
          'Chí nhìn một tờ giấy thành hai. Hơi men vẫn còn nồng.',
      };
    }
    return { allowed: true, zone: 'golden', blockerType: null, reason: '' };
  }

  function getClueTabs(clueId) {
    const meta = getClueMeta(clueId);
    if (!meta) return [];
    const baseTabs = meta.tabs.map((t) => ({ ...t }));
    if (meta.experimentId && completedExperiments.has(meta.experimentId)) {
      const exp = MYSTERY_EXPERIMENTS[meta.experimentId];
      if (exp) {
        baseTabs.push({
          id: 'experiment',
          label: 'Kết quả Thí nghiệm',
          text: `${exp.resultTitle} ${exp.resultText}`,
        });
      }
    }
    return baseTabs;
  }

  function canRunExperiment(expId) {
    const exp = MYSTERY_EXPERIMENTS[expId];
    if (!exp) {
      return { allowed: false, completed: false, reason: 'Thí nghiệm không tồn tại.' };
    }
    const isDone = completedExperiments.has(expId);
    if (exp.requiresSobrietyGoldenOrDrunk && sobriety < 26) {
      return {
        allowed: false,
        completed: isDone,
        reason:
          'Tay run quá, rượu đổ cả ra ngoài.',
      };
    }
    const missing = exp.requiredClueIds.filter((id) => !discoveredClueIds.has(id));
    if (missing.length > 0) {
      return {
        allowed: false,
        completed: isDone,
        reason: 'Chí không còn giữ vật chứng này.',
      };
    }
    return { allowed: true, completed: isDone, reason: '' };
  }

  function getClueExperiments(clueId) {
    const meta = getClueMeta(clueId);
    if (!meta || !meta.experimentId) return [];
    const exp = MYSTERY_EXPERIMENTS[meta.experimentId];
    if (!exp) return [];
    const status = canRunExperiment(exp.id);
    return [
      {
        id: exp.id,
        title: exp.title,
        buttonLabel: exp.buttonLabel,
        doneLabel: exp.doneLabel,
        description: exp.description,
        canRun: status.allowed,
        completed: status.completed,
        missingReason: status.reason,
        resultTitle: exp.resultTitle,
        resultText: exp.resultText,
      },
    ];
  }

  function runExperiment(expId) {
    const exp = MYSTERY_EXPERIMENTS[expId];
    const check = canRunExperiment(expId);
    if (!exp || !check.allowed) {
      return {
        ok: false,
        alreadyCompleted: false,
        expId,
        experiment: exp || null,
        reason: check.reason || 'Chưa đủ điều kiện thực hiện thí nghiệm pháp y này.',
      };
    }
    const alreadyCompleted = completedExperiments.has(expId);
    completedExperiments.add(expId);
    globalThis.villageMonitor?.event('experiment', expId);
    emitChanges();
    return {
      ok: true,
      alreadyCompleted,
      expId,
      experiment: exp,
      resultTitle: exp.resultTitle,
      resultText: exp.resultText,
      unlocksNote: exp.unlocksNote,
      completedExperiments: [...completedExperiments],
    };
  }

  function setGateDraft(gateId, slotIndex, clueId) {
    if (!MYSTERY_LOGIC_GATES_BY_ID[gateId]) return null;
    const cur = gateDrafts.get(gateId) || ['', '', ''];
    const idx = clamp(Number(slotIndex) || 0, 0, 2);
    cur[idx] = clueId ? String(clueId) : '';
    gateDrafts.set(gateId, cur);
    return [...cur];
  }

  function getGateDraft(gateId) {
    const gate = MYSTERY_LOGIC_GATES_BY_ID[gateId];
    if (!gate) return ['', '', ''];
    if (solvedGates.has(gateId)) {
      return [...gate.requiredClues];
    }
    return [...(gateDrafts.get(gateId) || ['', '', ''])];
  }

  function evaluateGateAttempt(gateId, selectedClueIds = null) {
    const resolvedId =
      MYSTERY_LOGIC_GATES_BY_ID[gateId]
        ? gateId
        : gateId === 'act-1'
          ? 'gate-1'
          : gateId === 'act-2'
            ? 'gate-2'
            : gateId === 'act-3'
              ? 'gate-3'
              : gateId === 'act-4'
                ? 'gate-4'
                : gateId;

    const gate = MYSTERY_LOGIC_GATES_BY_ID[resolvedId];
    if (!gate) {
      return { ok: false, gateId: resolvedId, message: 'Không tìm thấy Mắt xích suy luận này.' };
    }

    if (solvedGates.has(resolvedId)) {
      return {
        ok: true,
        alreadySolved: true,
        gateId: resolvedId,
        gate,
        conclusionTitle: gate.conclusionTitle,
        message: gate.conclusionText,
        solvedCount: solvedGates.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        drumUnlocked: canRingDrum(),
      };
    }

    const wallCheck = canUseBrickWallDeduction();
    if (!wallCheck.allowed) {
      return {
        ok: false,
        gateId: resolvedId,
        gate,
        blockedBySobriety: true,
        sobrietyZone: wallCheck.zone,
        rebuttalSpeaker:
          wallCheck.blockerType === 'withdrawal'
            ? 'Cơn Vật Rượu Khóa Tay Nối Dây!'
            : 'Cơn Say Khướt Làm Nhòe Mắt Xích!',
        message: wallCheck.reason,
        solvedCount: solvedGates.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        drumUnlocked: canRingDrum(),
      };
    }

    const rawSlots = Array.isArray(selectedClueIds) ? selectedClueIds : getGateDraft(resolvedId);
    const picks = normalizeIdArray(rawSlots);

    if (picks.length < 3) {
      return {
        ok: false,
        gateId: resolvedId,
        gate,
        isRedHerring: false,
        rebuttalSpeaker: 'Chưa Ghim Đủ 3 Tờ Ký Họa Than Củi',
        message: `Cần chọn đủ 3 ký họa/tang vật khác nhau trên Tường Gạch để căng dây gai kiểm chứng ${gate.code} (hiện chọn ${picks.length}/3).`,
        solvedCount: solvedGates.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        drumUnlocked: solvedGates.size >= 2,
      };
    }

    const missing = picks.filter((id) => !discoveredClueIds.has(id) && !pinnedClueIds.has(id));
    if (missing.length > 0) {
      return {
        ok: false,
        gateId: resolvedId,
        gate,
        isRedHerring: false,
        rebuttalSpeaker: 'Thiếu Tang Vật Thực Địa',
        message:
          'Có tờ ký họa không còn ở đây.',
        solvedCount: solvedGates.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        drumUnlocked: solvedGates.size >= 2,
      };
    }

    // Determine whether these 3 distinct clues form the Canonical Forensic Truth (Red Hemp Twine)
    // OR a Plausible/Flawed False Hypothesis (Gray Jute Twine — locked onto the wall with Chí Phèo's inner doubt, allowing Wrong Accusations!)
    let redHerringHit = null;
    for (let i = 0; i < picks.length; i++) {
      const pid = picks[i];
      if (MYSTERY_RED_HERRING_REBUTTALS[pid]) {
        redHerringHit = { clueId: pid, ...MYSTERY_RED_HERRING_REBUTTALS[pid] };
        break;
      }
    }

    const unwashedSilk =
      (picks.includes('clue-chi-to-hoa-hien') && !completedExperiments.has('wash_silk_thread')) ||
      gate.requiredExperiments.some((expId) => picks.includes('clue-chi-to-hoa-hien') && !completedExperiments.has(expId));

    const reqSet = new Set(gate.requiredClues);
    let matchCount = 0;
    for (let i = 0; i < picks.length; i++) {
      if (reqSet.has(picks[i])) matchCount++;
    }

    const isExactTruth =
      !redHerringHit &&
      !unwashedSilk &&
      matchCount === 3 &&
      gate.requiredExperiments.every((expId) => completedExperiments.has(expId));

    // Pin all 3 chosen cards permanently onto the Brick Wall in BOTH Truth and False-Hypothesis cases!
    for (const cid of picks) {
      pinnedClueIds.add(cid);
      carriedTangibles.delete(cid);
    }
    gateDrafts.set(resolvedId, [...picks]);

    if (!isExactTruth) {
      solvedGates.delete(resolvedId);
      const doubtSpeaker = 'Chí Phèo';
      const doubtText = unwashedSilk
        ? 'Lớp máu khô che kín màu sợi chỉ.'
        : 'Vẫn còn chỗ chưa khớp. Chí buộc tạm một sợi đay xám.';

      gateHypothesisMap.set(resolvedId, {
        picks: [...picks],
        matchCount,
        isRedHerring: Boolean(redHerringHit),
        redHerringClueId: redHerringHit?.clueId || null,
        missingExperimentId: unwashedSilk ? 'wash_silk_thread' : null,
        speaker: doubtSpeaker,
        doubtText,
      });
      emitWallSync();
      emitChanges();

      return {
        ok: true,
        isHypothesis: true,
        isFalseHypothesis: true,
        twineColor: 'gray',
        alreadySolved: false,
        gateId: resolvedId,
        gate,
        matchCount,
        isRedHerring: Boolean(redHerringHit),
        redHerringClueId: redHerringHit?.clueId || null,
        missingExperimentId: unwashedSilk ? 'wash_silk_thread' : null,
        rebuttalSpeaker: doubtSpeaker,
        conclusionTitle: `Dây Đay Xám (Giả Thuyết Nghi Vấn) — ${gate.code}`,
        message: doubtText,
        solvedCount: solvedGates.size,
        lockedCount: solvedGates.size + gateHypothesisMap.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        drumUnlocked: canRingDrum(),
      };
    }

    gateHypothesisMap.delete(resolvedId);
    solvedGates.add(resolvedId);
    globalThis.villageMonitor?.event('gate', resolvedId);
    emitWallSync();
    emitChanges();

    return {
      ok: true,
      isHypothesis: false,
      isFalseHypothesis: false,
      twineColor: 'red',
      alreadySolved: false,
      gateId: resolvedId,
      gate,
      conclusionTitle: gate.conclusionTitle,
      message: gate.conclusionText,
      solvedCount: solvedGates.size,
      lockedCount: solvedGates.size + gateHypothesisMap.size,
      totalGates: MYSTERY_LOGIC_GATES.length,
      drumUnlocked: canRingDrum(),
    };
  }

  // =========================================================================
  // 9-SUSPECT PORTRAIT STAMPS, 4-SLOT GOLDEN IDOL INDICTMENT & PRESENT EVIDENCE
  // =========================================================================
  function setSuspectStamp(npcId, stamp = 'suspect') {
    const cleanId = String(npcId || '').replace(/^eco:/, '');
    if (!MYSTERY_SUSPECTS_BY_ID[cleanId]) {
      return { ok: false, reason: 'Không tìm thấy nghi phạm này trên Bảng 9 Chân Dung.' };
    }
    const validStamp =
      stamp === 'cleared' || stamp === 'accused' || stamp === 'suspect' ? stamp : 'suspect';
    if (validStamp === 'accused') {
      for (const [sid, cur] of suspectStamps.entries()) {
        if (cur === 'accused' && sid !== cleanId) {
          suspectStamps.set(sid, 'suspect');
        }
      }
      indictmentDraft.culprit = cleanId;
    } else if (indictmentDraft.culprit === cleanId) {
      indictmentDraft.culprit = '';
    }
    suspectStamps.set(cleanId, validStamp);
    emitChanges();
    return {
      ok: true,
      npcId: cleanId,
      stamp: validStamp,
      accusedSuspectId: getAccusedSuspectId(),
      indictment: { ...indictmentDraft },
    };
  }

  function cycleSuspectStamp(npcId) {
    const cleanId = String(npcId || '').replace(/^eco:/, '');
    const cur = suspectStamps.get(cleanId) || 'suspect';
    const next = cur === 'suspect' ? 'cleared' : cur === 'cleared' ? 'accused' : 'suspect';
    return setSuspectStamp(cleanId, next);
  }

  function getAccusedSuspectId() {
    if (indictmentDraft.culprit && MYSTERY_SUSPECTS_BY_ID[indictmentDraft.culprit]) {
      return indictmentDraft.culprit;
    }
    for (const [sid, st] of suspectStamps.entries()) {
      if (st === 'accused') return sid;
    }
    return '';
  }

  function setIndictmentSlot(slotKey, valueId) {
    if (!Object.prototype.hasOwnProperty.call(MYSTERY_INDICTMENT_OPTIONS, slotKey)) {
      return { ok: false, reason: 'Ô Cáo Trạng không hợp lệ.' };
    }
    const val = String(valueId || '').trim();
    const allowed = MYSTERY_INDICTMENT_OPTIONS[slotKey].some((o) => o.id === val);
    indictmentDraft[slotKey] = allowed ? val : '';
    if (slotKey === 'culprit') {
      for (const [sid, cur] of suspectStamps.entries()) {
        if (cur === 'accused' && sid !== val) suspectStamps.set(sid, 'suspect');
      }
      if (allowed) suspectStamps.set(val, 'accused');
    }
    emitChanges();
    return {
      ok: true,
      indictment: getIndictmentState(),
      drumUnlocked: canRingDrum(),
    };
  }

  function isIndictmentComplete() {
    return Boolean(
      indictmentDraft.culprit &&
        indictmentDraft.weapon &&
        indictmentDraft.tod &&
        indictmentDraft.motive
    );
  }

  function isIndictmentExactTruth() {
    return (
      indictmentDraft.culprit === MYSTERY_TRUE_INDICTMENT.culprit &&
      indictmentDraft.weapon === MYSTERY_TRUE_INDICTMENT.weapon &&
      indictmentDraft.tod === MYSTERY_TRUE_INDICTMENT.tod &&
      indictmentDraft.motive === MYSTERY_TRUE_INDICTMENT.motive
    );
  }

  function getIndictmentState() {
    const findLbl = (slot, id) =>
      MYSTERY_INDICTMENT_OPTIONS[slot]?.find((o) => o.id === id)?.label || '';
    return {
      ...indictmentDraft,
      culpritLabel: findLbl('culprit', indictmentDraft.culprit),
      weaponLabel: findLbl('weapon', indictmentDraft.weapon),
      todLabel: findLbl('tod', indictmentDraft.tod),
      motiveLabel: findLbl('motive', indictmentDraft.motive),
      isComplete: isIndictmentComplete(),
      isExactTruth: isIndictmentExactTruth(),
    };
  }

  function witnessChallenge(id) {
    const key = String(id || '').replace(/^eco:/, '');
    const last = refusals.get(key);
    // Reopening a panel, talking to the same NPC or reloading is not new evidence.
    const changed = last && (last.hours - hoursRemaining >= 6 - 1e-6 ||
      [...discoveredClueIds].some(c => !last.clues.includes(c)) ||
      [...talkedNpcIds].some(n => !last.people.includes(n)) ||
      [...completedExperiments].some(e => !last.experiments.includes(e)));
    return {
      topics: witnessTopics(key),
      blocked: Boolean(last && !changed),
      resolved: bustedNpcIds.has(key),
    };
  }

  function presentEvidenceToNpc(targetNpcId, clueId, otherId, topic) {
    const cleanId = String(targetNpcId || '').replace(/^eco:/, '');
    const cleanClue = String(clueId || '').trim();
    const suspect = MYSTERY_SUSPECTS_BY_ID[cleanId];
    const reject = message => ({ok:false, busted:false, message, reason:message});
    if (!suspect || trial.active || trial.ended || !talkedNpcIds.has(cleanId))
      return reject('Chưa thể chất vấn.');
    const status = witnessChallenge(cleanId);
    if (status.resolved) return reject('Chí đã ghi lời khai mới.');
    if (status.blocked) return reject('“Tôi nói hết rồi. Đừng hỏi lại nữa.”');
    if (!Number.isInteger(topic) || !status.topics[topic] || cleanClue === otherId ||
        ![cleanClue, otherId].every(id => MYSTERY_CLUE_META[id] && (discoveredClueIds.has(id) || pinnedClueIds.has(id))))
      return reject('Chọn một câu hỏi và hai ký họa khác nhau.');
    const isHit = supportsChallenge(cleanId, topic, cleanClue, otherId, completedExperiments);
    if (isHit) {
      bustedNpcIds.add(cleanId);
      talkedNpcIds.add(cleanId);
      suspicion = clamp(suspicion - 4.0, 0, 100);
      refusals.delete(cleanId);
      emitChanges();
      return {
        ok: true,
        busted: true,
        npcId: cleanId,
        clueId: cleanClue,
        suspectName: suspect.name,
        otherId, topic,
        suspicion: +suspicion.toFixed(1),
        message: suspect.bustedConfession,
      };
    }

    refusals.set(cleanId, {
      hours: hoursRemaining, clues: [...discoveredClueIds], people: [...talkedNpcIds],
      experiments: [...completedExperiments],
    });
    suspicion = clamp(suspicion + 12.0, 0, 100);
    if (suspicion >= 100) {
      trial.active = false;
      trial.phase = 'ended';
      trial.ended = true;
      trial.endingId = 'ending-3-bad';
      trial.endingReason = 'suspicion_100';
      emitChanges();
      return {
        ok: false,
        busted: false,
        trueGameOver: true,
        npcId: cleanId,
        clueId: cleanClue,
        suspicion: +suspicion.toFixed(1),
        endingId: 'ending-3-bad',
        ending: getEndingPayload('ending-3-bad', 'suspicion_100'),
        message:
          'Đưa tang vật trật lất đi vu càn khắp làng khiến Độ Nghi Ngờ chạm đỉnh 100% — đám tuần đinh lập tức ập tới khóa Gông Gỗ Lim!',
      };
    }

    emitChanges();
    return {
      ok: false,
      busted: false,
      npcId: cleanId,
      clueId: cleanClue,
      suspicion: +suspicion.toFixed(1),
      message: '“Chuyện này với chuyện kia thì liên quan gì? Thôi, tôi còn việc.”',
    };
  }

  // =========================================================================
  // 72-HOUR SURVIVAL & TACTILE CHÍ PHÈO ACTIONS
  // =========================================================================
  function tickSurvival(
    dtSec = 0.016,
    {
      isSprinting = false,
      isInTrespassZone = false,
      isHiddenInBanana: hiddenBanana = false,
      playerStamina01 = null,
      lanternMode: liveLantern = null,
    } = {},
    out = {}
  ) {
    const dt = clamp(Number(dtSec) || 0, 0, 0.25);
    isHiddenInBanana = Boolean(hiddenBanana);
    if (liveLantern !== null && liveLantern !== undefined) {
      lanternMode = normalizeLanternMode(liveLantern);
    }
    if (Number.isFinite(playerStamina01)) {
      stamina = clamp(playerStamina01 * 100.0, 0, 100);
    }

    // Gentle real-time alcohol metabolization (-1.4 sobriety / real minute) & slow clock tick
    if (dt > 0 && !trial.active && !trial.ended && hoursRemaining > 0 && suspicion < 100) {
      sobriety = clamp(sobriety - (1.4 / 60.0) * dt, 0, 100);
      hoursRemaining = Math.max(0, hoursRemaining - dt / SECONDS_PER_CASE_HOUR);
      if (isInTrespassZone && isSprinting && !isHiddenInBanana) {
        suspicion = clamp(suspicion + 0.35 * dt, 0, 100);
      }
    }

    const zone = getSobrietyZone(sobriety);
    const tremorIntensity = sobriety < 26 ? clamp((26.0 - sobriety) / 26.0, 0, 1) : 0;
    const drunkSwayIntensity = sobriety >= 66 ? clamp((sobriety - 65.0) / 35.0, 0, 1) : 0;

    let blackoutResult = null;
    if (!trial.active && !trial.ended) {
      if (hoursRemaining <= 0) blackoutResult = applySoftFail('timeout_72h');
      else if (suspicion >= 100) blackoutResult = applySoftFail('suspicion_100');
      else if (sobriety >= 86) blackoutResult = applySoftFail('blackout');
    }

    // Only the animation loop supplies a reusable object. Other callers own their results.
    out.hoursRemaining = hoursRemaining;
    out.sobriety = sobriety;
    out.sobrietyZone = zone;
    out.suspicion = suspicion;
    out.stamina = stamina;
    out.lanternMode = lanternMode;
    out.isHiddenInBanana = isHiddenInBanana;
    out.tremorIntensity = tremorIntensity;
    out.drunkSwayIntensity = drunkSwayIntensity;
    out.blackoutResult = blackoutResult;
    return out;
  }

  function drinkWineSip({ freeSip = false } = {}) {
    if (!freeSip && inventory.wineSips <= 0) {
      return {
        ok: false,
        sobriety,
        zone: getSobrietyZone(sobriety),
        triggeredBlackout: false,
        message:
          'Bầu rượu đã cạn.',
      };
    }
    if (!freeSip) {
      inventory.wineSips = Math.max(0, inventory.wineSips - 1);
    }
    sobriety = clamp(sobriety + 24.0, 0, 100);
    const zone = getSobrietyZone(sobriety);

    if (sobriety >= 86) {
      const sf = applySoftFail('blackout');
      return {
        ok: true,
        sobriety: sf.sobriety ?? sobriety,
        zone: getSobrietyZone(sobriety),
        triggeredBlackout: true,
        softFailResult: sf,
        message:
          'Quá chén! Hơi men bốc thẳng lên đỉnh đầu khiến Chí Phèo tối sầm mặt mũi gục ngã giữa đường — mất trắng 6 Giờ!',
      };
    }

    emitChanges();
    return {
      ok: true,
      sobriety: +sobriety.toFixed(1),
      zone,
      wineSipsRemaining: inventory.wineSips,
      triggeredBlackout: false,
      message:
        zone === 'golden'
          ? `Khà! Ngụm rượu đế ấm sực cổ họng đưa Độ Tỉnh Táo vào đúng Vùng Vàng (${Math.round(sobriety)}/100) — hai tay hết run, trí óc sáng trưng!`
          : `Chí Phèo ngửa cổ tu một ngụm rượu nồng (Độ Say ${Math.round(sobriety)}/100 — ${getSobrietyZoneLabel(zone)}).`,
    };
  }

  function eatChaoHanhAtKiln({ force = false } = {}) {
    if (!chaoHanhAvailableToday && !force) {
      return {
        ok: false,
        sobriety,
        stamina,
        message:
          'Nồi cháo hôm nay đã hết.',
      };
    }
    chaoHanhAvailableToday = false;
    hasEatenChaoHanh = true;
    stamina = 100.0;
    sobriety = 45.0; // Center of Vùng Vàng (26..65)!
    emitChanges();
    return {
      ok: true,
      sobriety: 45,
      stamina: 100,
      zone: 'golden',
      message:
        'Chí lấy tay áo lau mồ hôi trán. Người nhẹ đi, hai tay cũng hết run.',
    };
  }

  function assignThiNoTask(taskKey) {
    if (taskKey !== 'fetch_dog_bait' && taskKey !== 'scout_kitchen_ash') {
      return { ok: false, reason: 'Việc nhờ Thị Nở không hợp lệ.' };
    }
    thiNoTaskToday = taskKey;
    emitChanges();
    const label =
      taskKey === 'fetch_dog_bait'
        ? 'Thị Nở sẽ gom thêm +3 nắm Cơm nguội trộn xương dụ chó dữ đem về Lò Gạch sau giấc ngủ.'
        : 'Thị Nở nhận lời ghé qua bếp nhà cụ Bá.';
    return {
      ok: true,
      taskKey,
      message: `Đã dặn Thị Nở: ${label}`,
    };
  }

  function restAtKiln(hours = 6) {
    const h = clamp(Number(hours) || 6, 1, 12);
    hoursRemaining = Math.max(0, hoursRemaining - h);

    if (hoursRemaining <= 0) {
      trial.active = false;
      trial.phase = 'ended';
      trial.ended = true;
      trial.endingId = 'ending-3-bad';
      trial.endingReason = 'timeout_72h';
      emitChanges();
      return {
        ok: true,
        trueGameOver: true,
        hoursRemaining: 0,
        endingId: 'ending-3-bad',
        ending: getEndingPayload('ending-3-bad', 'timeout_72h'),
        message: 'Quỹ 72 giờ giao ước đã cạn sạch trong lúc Chí Phèo ngủ vùi dưới Lò Gạch Cũ!',
      };
    }

    chaoHanhAvailableToday = true;
    stamina = 100.0;
    sobriety = clamp(sobriety - 14.0, 8.0, 100.0);
    suspicion = Math.max(0, suspicion - (10 * h / 6));

    let deliveredReward = null;
    if (thiNoTaskToday === 'fetch_dog_bait') {
      inventory.dogBaits += 3;
      deliveredReward =
        'Thị Nở để lại bên nồi cháo +3 nắm Cơm nguội bọc lá chuối để dụ đàn chó nhà Bá Kiến!';
    } else if (thiNoTaskToday === 'scout_kitchen_ash') {
      discoveredClueIds.add('clue-ba-la-ngon-bep');
      pinnedClueIds.add('clue-ba-la-ngon-bep');
      carriedTangibles.delete('clue-ba-la-ngon-bep');
      recomputeKeyFlags();
      emitWallSync();
      deliveredReward =
        'Thị về, đặt một nắm lá nấu nhừ và chiếc chìa đồng lên vách lò.';
    }
    thiNoTaskToday = null;
    emitChanges();

    const clk = computeClockMeta(hoursRemaining);
    return {
      ok: true,
      trueGameOver: false,
      hoursSlept: h,
      hoursRemaining: clk.hoursRemaining,
      dayNumber: clk.dayNumber,
      watchName: clk.watchName,
      sobriety: +sobriety.toFixed(1),
      stamina,
      suspicion: +suspicion.toFixed(1),
      deliveredReward,
      message: deliveredReward
        ? `Đã chợp mắt ${h} giờ trên ổ rơm Lò Gạch (còn ${clk.hoursRemaining.toFixed(1).replace('.', ',')} giờ · Ngày ${clk.dayNumber} · ${clk.watchName}). ${deliveredReward}`
        : `Đã chợp mắt ${h} giờ trên ổ rơm Lò Gạch (còn ${clk.hoursRemaining.toFixed(1).replace('.', ',')} giờ · Ngày ${clk.dayNumber} · ${clk.watchName}). Nồi Cháo Hành nóng của Thị Nở đã bốc khói bên bếp tro!`,
    };
  }

  function consumeDogBait() {
    if (inventory.dogBaits <= 0) {
      return {
        ok: false,
        remaining: 0,
        message:
          'Chẳng còn hạt cơm nào.',
      };
    }
    inventory.dogBaits = Math.max(0, inventory.dogBaits - 1);
    emitChanges();
    return {
      ok: true,
      remaining: inventory.dogBaits,
      message: `Đã ném cơm nguội (còn ${inventory.dogBaits} nắm). Mồi dụ chó có tác dụng trong 24 giây.`,
    };
  }

  function performFeignDrunk(isInsideBaKienCompound = false) {
    if (isInsideBaKienCompound) {
      return {
        ok: false,
        calmedWatchmen: false,
        reason:
          'Đang đột nhập bên trong tường rào Dinh Cơ Bá Kiến — nằm lăn ra giả say ở sân tư dinh là tuần đinh đập gậy trói gô ngay! (Chỉ dùng được ngoài đường làng).',
      };
    }
    if (suspicion >= 60) {
      return {
        ok: false,
        calmedWatchmen: false,
        reason:
          'Độ Nghi Ngờ đã lên quá cao (>= 60%) — đám tuần đinh đang lùng gắt, không còn mắc lừa trò giả say lăn đường nữa!',
      };
    }
    if (sobriety < 40) {
      if (inventory.wineSips > 0) {
        inventory.wineSips -= 1;
        sobriety = clamp(sobriety + 20.0, 0, 84);
      } else {
        return {
          ok: false,
          calmedWatchmen: false,
          reason:
            'Người đang tỉnh khô không một chút mùi men (Độ Say < 40) — phải nhấp chút rượu [1] mới giả bộ say khướt lừa tuần đinh được!',
        };
      }
    }
    emitChanges();
    return {
      ok: true,
      calmedWatchmen: true,
      sobriety: +sobriety.toFixed(1),
      message:
        'Chí loạng choạng, lè nhè hát như người say.',
    };
  }

  function performSlashFaceExtort(targetNpcId = '') {
    const cleanId = String(targetNpcId || '').replace(/^eco:/, '');
    if (sobriety < 66) {
      if (inventory.wineSips > 0) {
        inventory.wineSips -= 1;
      }
      sobriety = clamp(Math.max(sobriety + 24.0, 68.0), 68.0, 84.0);
    }

    stamina = clamp(stamina - 22.0, 5.0, 100.0);
    suspicion = clamp(suspicion + 18.0, 0, 100.0);

    if (suspicion >= 100) {
      trial.active = false;
      trial.phase = 'ended';
      trial.ended = true;
      trial.endingId = 'ending-3-bad';
      trial.endingReason = 'suspicion_100';
      emitChanges();
      return {
        ok: false,
        trueGameOver: true,
        endingId: 'ending-3-bad',
        ending: getEndingPayload('ending-3-bad', 'suspicion_100'),
        reason:
          'Tiếng gào chửi rạch mặt vang động cả tổng khiến Độ Nghi Ngờ chạm 100% — toàn bộ tuần đinh lập tức ập tới khóa Gông Gỗ Lim!',
      };
    }

    inventory.wineSips += 1;
    inventory.silverCoins += 2;
    if (cleanId) extortedNpcIds.add(cleanId);

    let confession =
      'Khiếp vía trước vệt máu rạch mặt chí phèo, đối phương vội vàng quăng ra 2 đồng hào bạc trắng cùng 1 bầu rượu để tống khứ Chí đi!';
    if (cleanId === 'npc-tu-lang') {
      discoveredClueIds.add('clue-dong-bac-tu-lang');
      confession =
        'Lão Tự Lãng xanh mặt quỳ thụp lạy rối rít: "Con lạy anh Chí! Hai đồng hào bạc trắng thơm mùi phấn nụ kia là của một người đàn bà trùm khăn đen trong dinh cụ Bá dúi cho lão lúc cuối Canh Ba, thuê lão đi nhắn anh xuống Nhà Ngang uống rượu đấy!" (+2 Hào bạc, +1 Bầu rượu)';
    } else if (cleanId === 'npc-doi-tao') {
      discoveredClueIds.add('clue-dau-chan-doi-tao');
      confession =
        'Đội Tảo tái mặt ném ra hai hào bạc cùng bầu rượu: "Đừng ăn vạ trước cổng nhà tao! Đúng là đêm qua đàn em tao có đứng rình ngoài bờ tường vườn chuối hóng xem thằng Lý Cường giữ Cuốn Sổ Nợ Gốc ở đâu, nhưng cửa khóa chó dữ thế bố bảo chúng nó cũng chưa dám trèo vào trong!" (+2 Hào bạc, +1 Bầu rượu)';
    }

    emitChanges();
    return {
      ok: true,
      trueGameOver: false,
      targetNpcId: cleanId,
      stamina,
      suspicion,
      inventory: { ...inventory },
      confession,
      message: confession,
    };
  }

  function bribeWitness(targetNpcId = '') {
    const cleanId = String(targetNpcId || '').replace(/^eco:/, '');
    if (inventory.silverCoins <= 0 && inventory.wineSips <= 0) {
      return {
        ok: false,
        reason: 'Cần có ít nhất 1 Hào bạc trắng hoặc 1 Bầu rượu để đút lót / chuốc rượu cạy miệng!',
      };
    }
    const usedCoin = inventory.silverCoins > 0;
    if (usedCoin) inventory.silverCoins -= 1;
    else inventory.wineSips -= 1;

    if (cleanId) bribedNpcIds.add(cleanId);
    let confession =
      'Nhận chút lộc đêm sương, người đối diện hạ giọng tiết lộ hết chuyện thâm cung bí sử trong làng.';
    if (cleanId === 'npc-tu-lang') {
      discoveredClueIds.add('clue-dong-bac-tu-lang');
      confession =
        'Tự Lãng tợp ngụm rượu khà khà thú thật: "Nói nhỏ anh Chí nghe... kẻ trùm khăn đen thuê lão hai hào bạc để gọi anh xuống Nhà Ngang có bàn tay trắng muốt thơm mùi phấn sáp khuê phòng nhà cụ Bá đấy!"';
    } else if (cleanId === 'npc-doi-tao') {
      discoveredClueIds.add('clue-dau-chan-doi-tao');
      confession =
        'Đội Tảo ghé tai gằn giọng: "Thằng Lý Cường chết vì giữ Cuốn Sổ Nợ Gốc và nắm thóp chuyện khuất tất của dì Ba nó đấy! Lính của tao chỉ mới rình ngoài tường cỏ ướt thôi, tìm dưới hũ gạo trong buồng Tả Vu ấy!"';
    }
    emitChanges();
    return {
      ok: true,
      usedCoin,
      targetNpcId: cleanId,
      inventory: { ...inventory },
      confession,
      message: confession,
    };
  }

  function forageWorldItem(itemType) {
    if (itemType === 'wine') {
      inventory.wineSips = Math.min(6, inventory.wineSips + 2);
      emitChanges();
      return {
        ok: true,
        inventory: { ...inventory },
        message: `Chắt thêm được +2 ngụm rượu đế vào bầu hồ lô (hiện có ${inventory.wineSips} ngụm).`,
      };
    }
    if (itemType === 'bait') {
      inventory.dogBaits = Math.min(8, inventory.dogBaits + 2);
      emitChanges();
      return {
        ok: true,
        inventory: { ...inventory },
        message: `Vơ được +2 nắm Cơm nguội bọc lá chuối dụ chó [R] (hiện có ${inventory.dogBaits} nắm).`,
      };
    }
    if (itemType === 'coin') {
      inventory.silverCoins += 1;
      emitChanges();
      return {
        ok: true,
        inventory: { ...inventory },
        message: `Nhặt được +1 đồng hào bạc trắng (hiện có ${inventory.silverCoins} hào).`,
      };
    }
    return { ok: false, message: 'Vật phẩm không xác định.' };
  }

  function applySoftFail(reason = 'captured') {
    if (trial.ended || trial.active) return { ok: false, endingId: trial.endingId, trueGameOver: trial.ended };
    // A clock or suspicion limit ends the run without a second capture penalty.
    const limitReached = reason === 'timeout_72h' || reason === 'suspicion_100';
    const previousSuspicion = suspicion;
    const nextSusp = limitReached ? suspicion : suspicion + CAPTURE_SUSPICION;
    const nextHours = limitReached ? hoursRemaining : hoursRemaining - 6.0;

    if (reason === 'timeout_72h' || nextSusp >= 100.0 || nextHours <= 0.0) {
      suspicion = clamp(nextSusp, 0, 100);
      hoursRemaining = Math.max(0, reason === 'timeout_72h' ? 0 : nextHours);
      const endReason = hoursRemaining <= 0 ? 'timeout_72h' : 'suspicion_100';
      trial.active = false;
      trial.phase = 'ended';
      trial.ended = true;
      trial.endingId = 'ending-3-bad';
      trial.endingReason = endReason;
      emitChanges();
      return {
        ok: true,
        trueGameOver: true,
        reason: endReason,
        hoursRemaining,
        suspicion,
        endingId: 'ending-3-bad',
        ending: getEndingPayload('ending-3-bad', endReason),
        message:
          endReason === 'timeout_72h'
            ? 'Hết sạch 72 giờ giao ước! Cụ Bá Kiến phát lệnh đóng Gông Gỗ Lim giải Chí Phèo lên phủ!'
            : `Nghi ngờ: ${Math.round(previousSuspicion)}% → 100%. Cả làng vây bắt Chí Phèo!`,
      };
    }

    softFailCount++;
    hoursRemaining = nextHours;
    suspicion = nextSusp;
    stamina = 50.0;
    sobriety = 32.0;

    // Confiscate ONLY unbanked `carriedTangibles` — NEVER touch `pinnedClueIds` on the Lò Gạch Brick Wall!
    const confiscatedIds = [];
    for (const cid of carriedTangibles) {
      if (!pinnedClueIds.has(cid)) {
        if (cid === M13 && story.ledger === 'held') story.ledger = 'confiscated';
        confiscatedIds.push(cid);
        discoveredClueIds.delete(cid);
      }
    }
    carriedTangibles.clear();
    recomputeKeyFlags();
    emitChanges();

    const confiscatedLabel =
      confiscatedIds.length > 0
        ? `Tuần đinh lục vạt áo, lấy đi ${confiscatedIds.length} tang vật rồi mang trả chỗ cũ.`
        : 'Chí sờ lại vạt áo. Chẳng mất gì.';

    return {
      ok: true,
      trueGameOver: false,
      reason,
      softFailCount,
      confiscatedIds,
      discoveredClueIds: [...discoveredClueIds],
      pinnedClueIds: [...pinnedClueIds],
      hoursRemaining: +hoursRemaining.toFixed(2),
      suspicion: +suspicion.toFixed(1),
      stamina,
      sobriety,
      spawnPose: { ...KILN_SAFEHOUSE_POSE },
      message:
        reason === 'blackout'
          ? `Chí Phèo gục say bất tỉnh bị lôi về vứt ở Lò Gạch Cũ — Mất trắng 6 Giờ & +20 Độ Nghi Ngờ! ${confiscatedLabel}`
          : `Tuần đinh vụt gậy tre quẳng Chí Phèo về Lò Gạch Cũ — Trừ 6 Giờ & +20 Độ Nghi Ngờ! ${confiscatedLabel}`,
    };
  }

  function recordWitnessTalk(npcId) {
    if (!npcId) return;
    const cleanId = String(npcId).replace(/^eco:/, '');
    if (!talkedNpcIds.has(cleanId)) {
      talkedNpcIds.add(cleanId);
      emitChanges();
    }
  }

  /**
   * 100% Non-GPS Diegetic Investigative Guidance (ZERO meter distances, ZERO coordinates!).
   */
  function getRadarGuidance() {
    const clk = computeClockMeta(hoursRemaining);
    const zone = getSobrietyZone(sobriety);
    const statusChips = [
      `⏳ Còn ${clk.hoursRemaining.toFixed(1).replace('.', ',')} giờ · Ngày ${clk.dayNumber} · ${clk.watchName}`,
      `🍶 ${getSobrietyZoneLabel(zone)}`,
      `👁 Nghi ngờ ${Math.round(suspicion)}%`,
    ];
    if (carriedTangibles.size > 0) {
      statusChips.push(`🧥 Vạt áo: ${carriedTangibles.size} tang vật chưa ghim!`);
    }
    if (hasBrassKey) statusChips.push('🗝️ Chìa đồng');
    if (hasOriginalLedger) statusChips.push('📜 Sổ Nợ Gốc');

    let nextGate = null;
    for (let i = 0; i < MYSTERY_LOGIC_GATES.length; i++) {
      if (!solvedGates.has(MYSTERY_LOGIC_GATES[i].id)) {
        nextGate = MYSTERY_LOGIC_GATES[i];
        break;
      }
    }

    if (!nextGate) {
      return {
        actNumber: 4,
        actId: 'finale-ba-kien-courtyard',
        actCode: 'Đối Chất Sân Bá Kiến',
        actTitle: 'Đủ 4/4 Mắt xích Tường Gạch — Tiến Tới Cổng Dinh Cơ Bá Kiến Phá Án!',
        leadText:
          'Bốn mẩu chuyện đã khớp với nhau.',
        statusChips,
        sobrietyUnlocked: zone === 'golden',
        sobrietyZone: zone,
        hasBrassKey,
        hasOriginalLedger,
        carriedCount: carriedTangibles.size,
        pinnedCount: pinnedClueIds.size,
        solvedGatesCount: solvedGates.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        drumUnlocked: solvedGates.size >= 2,
        readyForFullTrial: solvedGates.size >= 4,
        hasCheckpoint: true,
        checkpointLabel: 'Căn Cứ Lò Gạch Cũ — Bức Tường Phá Án',
        canSecretBargain: canTriggerSecretBargain(),
      };
    }

    let leadText = nextGate.radarLead;
    if (carriedTangibles.size > 0) {
      leadText = `Đang giấu ${carriedTangibles.size} tang vật nóng trong vạt áo — mau lẩn qua bụi chuối rút về Lò Gạch Cũ ghim lên Bức Tường Gạch kẻo bị tuần đinh bắt là mất trắng!`;
    } else if (zone === 'drunk' && discoveredClueIds.size >= 3) {
      leadText =
        'Men rượu vẫn chưa tan hết.';
    } else if (zone === 'withdrawal') {
      leadText =
        'Tay đang run bần bật vì cơn vật rượu (< 26) — nhấn [1] nhấp một ngụm rượu hoặc về Lò Gạch ăn Cháo Hành cho đầm tay mới soi được manh mối vi mô!';
    }

    return {
      actNumber: nextGate.actNumber,
      actId: nextGate.id,
      actCode: nextGate.code,
      actTitle: nextGate.title,
      leadText,
      statusChips,
      sobrietyUnlocked: zone === 'golden',
      sobrietyZone: zone,
      hasBrassKey,
      hasOriginalLedger,
      carriedCount: carriedTangibles.size,
      pinnedCount: pinnedClueIds.size,
      solvedGatesCount: solvedGates.size,
      totalGates: MYSTERY_LOGIC_GATES.length,
      drumUnlocked: solvedGates.size >= 2,
      readyForFullTrial: solvedGates.size >= 4,
      hasCheckpoint: true,
      checkpointLabel: 'Căn Cứ Lò Gạch Cũ — Bức Tường Phá Án',
      canSecretBargain: canTriggerSecretBargain(),
    };
  }

  // =========================================================================
  // 4-ROUND BÁ KIẾN COURTYARD SHOWDOWN & 3 NAM CAO ENDINGS
  // =========================================================================
  function canRingDrum() {
    const totalLocked = solvedGates.size + gateHypothesisMap.size;
    return totalLocked >= 2 || isIndictmentComplete() || Boolean(getAccusedSuspectId());
  }

  function canTriggerSecretBargain() {
    return Boolean(trial.active && trial.phase === 'finale_choice' && hasOriginalLedger && solvedGates.size >= 4);
  }

  function getEndingPayload(endingId, variantReason = null) {
    const normId = endingId === 'ending-4-bad' ? 'ending-3-bad' : endingId;
    let base = MYSTERY_ENDINGS[normId] || MYSTERY_ENDINGS['ending-3-bad'];
    if (normId === 'ending-1-true' && story.ledger === 'surrendered') {
      base = { ...base, subtitle: 'Chí giữ lời với Thị Nở', quote: 'Ông giữ lấy bạc đi. Tôi về ăn cháo.',
        paragraphs: ['Áo lụa rách và những dòng Chí ghi trên tường đã đủ khiến Bà Ba cúi đầu. Bá Kiến kéo Chí ra một bên, đặt lên tay hắn một túi bạc để đổi lấy sự im lặng.',
          'Chí đặt túi bạc xuống thềm. Cuốn sổ hắn đã giao để cứu Thị, giờ hắn cũng chẳng cần bạc của ai. Bên lò gạch, Thị đang quạt cho bếp đỏ lại.'] };
    }
    if (normId === 'ending-2-secret' && !(story.ally === 'thi' && story.metAlly)) {
      base = { ...base, badge: 'Kết cục 2 · Liên minh bóng tối', eyebrow: 'Bến sông trước bình minh', title: 'Liên minh bóng tối', subtitle: 'Chí một mình xuống đò', quote: 'Bạc đủ rồi. Chèo đi.',
        paragraphs: ['Bá Kiến trả đủ bạc để Chí im tiếng. Chí xuống bến với cuốn sổ trong tay. Thị không đến.', 'Hắn từng sợ những dòng tên trong sổ. Đêm nay hắn bắt đầu tính xem còn có thể đòi ai.'] };
    }
    if (normId === 'ending-3-bad' && variantReason && variantReason !== 'timeout_72h') {
      const cause = variantReason === 'suspicion_100' || variantReason === 'caught'
        ? 'Lời đồn lan khắp làng. Tuần đinh khép vòng vây trước khi Chí kịp tự minh oan.'
        : 'Giữa sân đình, lời phản bác của Chí không còn thuyết phục được ai. Bá Kiến hất hàm ra lệnh đóng gông.';
      base = { ...base, badge: 'Kết cục 3 · Oan hồn Lò Gạch', title: 'Tiếng gông lim khép lại',
        paragraphs: [cause, ...base.paragraphs.slice(1)] };
    }
    const paragraphs = [...base.paragraphs];
    if (normId === 'ending-7-escape' && story.ledger === 'held')
      paragraphs.push('Trong vạt áo hắn, cuốn sổ vẫn còn nguyên. Hắn đã đem theo chứng cứ duy nhất có thể buộc Bá Kiến mở miệng.');
    if (normId === 'ending-3-bad' && variantReason === 'early_confrontation') {
      paragraphs[0] = `Chí Phèo mới nối được ${solvedGates.size}/4 Mắt xích trên Tường Lò Gạch đã nóng vội xông vào sân Dinh Cơ Bá Kiến đối chất! Chuỗi chứng cứ còn khuyết hổng lập tức bị cái lưỡi cáo già của Cụ Tiên chỉ và gậy tre Trương Tuần bẻ gãy không thương tiếc.`;
    }
    return {
      ...base,
      paragraphs,
      variantReason,
      stats: {
        discoveredCount: discoveredClueIds.size,
        pinnedCount: pinnedClueIds.size,
        totalClues: MYSTERY_CLUE_LIST.length,
        solvedGatesCount: solvedGates.size,
        totalGates: MYSTERY_LOGIC_GATES.length,
        completedExperimentsCount: completedExperiments.size,
        totalExperiments: MYSTERY_EXPERIMENT_LIST.length,
        talkedWitnessCount: talkedNpcIds.size,
        hoursRemaining: +hoursRemaining.toFixed(1),
        suspicion: Math.round(suspicion),
        credibilityRemaining: trial.credibility,
        maxCredibility: trial.maxCredibility,
      },
    };
  }

  function getTrialState() {
    if (trial.phase === 'wrong_accusation_rebuttal') {
      const accId = trial.accusedSuspectId || 'npc-doi-tao';
      const susp = MYSTERY_SUSPECTS_BY_ID[accId] || MYSTERY_SUSPECTS_BY_ID['npc-doi-tao'];
      return {
        active: trial.active,
        roundIndex: 0,
        roundNumber: 1,
        totalRounds: 1,
        roundId: 'wrong-accusation-round',
        roundTitle: `CÁO TRẠNG SAI LỆCH — KẾT TỘI OAN ${susp.name.toUpperCase()} GIỮA SÂN ĐÌNH!`,
        speaker: `Cụ Bá Kiến & ${susp.name}`,
        speakerRole: 'Đối chất Cáo Trạng Điền Khuyết dưới ánh đuốc sân gạch Dinh Cơ',
        testimony: trial.wrongRebuttalQuote || susp.wrongTrialRebuttal,
        hint: 'Bản cáo trạng hoặc dây đay xám của bạn có lỗ hổng chí tử — hãy bấm nút bên dưới để chứng kiến hệ quả của lời kết tội oan này!',
        credibility: 0,
        maxCredibility: 3,
        phase: 'wrong_accusation_rebuttal',
        accusedSuspectId: accId,
        accusedSuspectName: susp.name,
        pendingWrongEndingId: trial.pendingWrongEndingId || susp.wrongAccusationEndingId || 'ending-6-the-mang',
        round4Provoked: false,
        provocationPrompt: null,
        provocationChoices: [],
        feedbackType: 'defeat',
        feedbackSpeaker: trial.feedbackSpeaker,
        feedbackText: trial.feedbackText,
        ended: trial.ended,
        endingId: trial.endingId,
        ending: trial.endingId ? getEndingPayload(trial.endingId, trial.endingReason) : null,
        finaleChoices: [
          {
            id: 'accept_wrong_verdict',
            label: `Chứng Kiến Hệ Quả Cáo Trạng Sai Đối Với ${susp.shortName} (Mở Kết Cục Án Oan)`,
            description: 'Lỗ hổng pháp y đã bị Cụ Bá Kiến và Bà Ba vạch trần ngay trước hội đồng kỳ mục Làng Vũ Đại.',
          },
        ],
      };
    }

    const round = MYSTERY_TRIAL_ROUNDS[trial.roundIndex] || null;
    const testimonyText =
      round && round.id === 'round-4' && trial.round4Provoked && round.slippedTestimony
        ? round.slippedTestimony
        : round?.testimony || '';
    const finaleChoices =
      trial.phase === 'finale_choice'
        ? [
            {
              id: hasOriginalLedger ? 'burn_ledger' : 'refuse_offer',
              label: hasOriginalLedger ? 'Đốt Sổ Nợ Gốc' : 'Từ chối bạc của Bá Kiến',
              description:
                'Phơi bày sự thật, rửa sạch án oan và giữ trọn nhân tính trở về Lò Gạch bên nồi cháo hành của Thị Nở.',
            },
            ...(hasOriginalLedger
              ? [
                  {
                    id: 'secret_bargain',
                    label: 'Dùng Sổ Nợ Gốc tống tiền Bá Kiến',
                    description: 'Đổi sự im lặng lấy bạc và đường rời Vũ Đại.',
                  },
                ]
              : []),
          ]
        : [];

    return {
      active: trial.active,
      roundIndex: trial.roundIndex,
      roundNumber: round ? round.roundNumber : trial.roundIndex + 1,
      totalRounds: MYSTERY_TRIAL_ROUNDS.length,
      roundId: round ? round.id : null,
      roundTitle: round ? round.title : '',
      speaker: round ? round.speaker : '',
      speakerRole: round ? round.speakerRole : '',
      testimony: story.opening === 'flee' && trial.roundIndex === 0
        ? 'Mày bỏ đi, áo còn vấy máu. Dao của mày cắm giữa ngực Lý Cường. Sao mày phải chạy?' : testimonyText,
      hint: round ? round.hint : '',
      credibility: trial.credibility,
      maxCredibility: trial.maxCredibility,
      phase: trial.phase,
      round4Provoked: trial.round4Provoked,
      provocationPrompt: round?.provocationPrompt || null,
      provocationChoices: round?.provocationChoices
        ? round.provocationChoices.map((c) => ({ id: c.id, label: c.label }))
        : [],
      feedbackType: trial.feedbackType,
      feedbackSpeaker: trial.feedbackSpeaker,
      feedbackText: trial.feedbackText,
      ended: trial.ended,
      endingId: trial.endingId,
      ending: trial.endingId ? getEndingPayload(trial.endingId, trial.endingReason) : null,
      finaleChoices,
    };
  }

  function startTrial() {
    if (trial.active || trial.ended) return { ok: false, reason: 'Phiên xử đã bắt đầu hoặc kết thúc.' };
    if (storyStep(story, pinnedClueIds) === 'priority')
      return { ok: false, reason: 'Hãy quyết định giữ sổ hay cứu Thị Nở trước khi đánh trống.' };
    if (hoursRemaining <= 0 || suspicion >= 100) return applySoftFail(hoursRemaining <= 0 ? 'timeout_72h' : 'suspicion_100');
    const stamped = [...suspectStamps].find(([, value]) => value === 'accused');
    if (stamped && indictmentDraft.culprit && stamped[0] !== indictmentDraft.culprit)
      return { ok: false, reason: 'Tên trên cáo trạng khác người đã chốt. Hãy thống nhất trước khi đánh trống.' };
    if (!canRingDrum()) {
      return {
        ok: false,
        reason:
          'Cần ghim giấy than củi nối ít nhất 2 Mắt xích (hoặc điền Bản Cáo Trạng 4 ô / đóng dấu [☠ Chốt Hung Thủ]) trên Tường Lò Gạch Cũ trước khi ra sân đối chất Cụ Bá Kiến!',
      };
    }

    const accusedId = getAccusedSuspectId();
    const ind = getIndictmentState();

    const accusedWrongPerson = Boolean(accusedId && accusedId !== 'npc-ba-ba');
    const filledWrongIndictment = Boolean(ind.isComplete && !ind.isExactTruth);
    const hasGrayHypotheses = gateHypothesisMap.size > 0 && solvedGates.size < 4;

    if (accusedWrongPerson || filledWrongIndictment || hasGrayHypotheses) {
      const effSuspectId = accusedWrongPerson
        ? accusedId
        : ind.culprit && ind.culprit !== 'npc-ba-ba'
          ? ind.culprit
          : 'npc-tu-lang';
      const susp = MYSTERY_SUSPECTS_BY_ID[effSuspectId] || MYSTERY_SUSPECTS_BY_ID['npc-tu-lang'];
      const targetEndingId = accusedWrongPerson
        ? susp.wrongAccusationEndingId || 'ending-6-the-mang'
        : 'ending-6-the-mang';

      let rebuttalQuote = susp.wrongTrialRebuttal;
      let holeDetail = `Chí Phèo đứng giữa sân dinh dõng dạc chỉ mặt buộc tội ${susp.name}, nhưng lập luận lập tức vỡ vụn trước chứng cứ thực địa!`;

      if (!accusedWrongPerson && filledWrongIndictment) {
        const wrongParts = [];
        if (ind.weapon !== MYSTERY_TRUE_INDICTMENT.weapon) {
          wrongParts.push(`hung khí "${ind.weaponLabel}" mâu thuẫn hoàn toàn với triệu chứng tím môi không máu bắn tia ở Nhà Ngang`);
        }
        if (ind.tod !== MYSTERY_TRUE_INDICTMENT.tod) {
          wrongParts.push(`thời điểm "${ind.todLabel}" mâu thuẫn với đôi giày vải khô cong và vết hoen tử thi đóng cứng ở sống lưng từ Canh Một`);
        }
        if (ind.motive !== MYSTERY_TRUE_INDICTMENT.motive) {
          wrongParts.push(`động cơ "${ind.motiveLabel}" không giải thích được Cuốn Sổ Nợ Gốc biến mất trong dinh`);
        }
        rebuttalQuote = `Bà Ba phe phẩy quạt lụa đứng cạnh Cụ Bá Kiến mỉm cười sắc lạnh bẻ gãy từng chữ trong tờ Cáo Trạng của mày: “Thằng Chí Phèo điên rồ nói năng tiền hậu bất nhất Cụ Lớn kìa! ${wrongParts.join('; ')}! Cáo trạng tự mâu thuẫn thế này thì đóng gông nó giải lên huyện thôi!”`;
        holeDetail = `Bạn đã chỉ đúng tên Bà Ba nhưng điền sai chi tiết pháp y trong Bản Cáo Trạng 4 ô (${wrongParts.length} lỗ hổng), tạo cớ cho Bà Ba lật ngược thế cờ!`;
      } else if (!accusedWrongPerson && hasGrayHypotheses) {
        const firstHyp = [...gateHypothesisMap.values()][0];
        holeDetail = `Bạn mang theo ${gateHypothesisMap.size} Mắt xích buộc bằng Dây Đay Xám (giả thuyết chưa kiểm chứng: ${firstHyp?.doubtText || ''}) ra đối chất nên bị Cụ Bá Kiến bẻ gãy!`;
      }

      trial = {
        active: true,
        roundIndex: 0,
        credibility: 0,
        maxCredibility: 3,
        phase: 'wrong_accusation_rebuttal',
        accusedSuspectId: accusedWrongPerson ? effSuspectId : 'npc-ba-ba',
        pendingWrongEndingId: targetEndingId,
        wrongRebuttalQuote: rebuttalQuote,
        round4Provoked: false,
        feedbackType: 'defeat',
        feedbackSpeaker: 'Lỗ Hổng Pháp Y Bị Vạch Trần Ngay Giữa Sân Đuốc!',
        feedbackText: holeDetail,
        ended: false,
        endingId: null,
        endingReason: 'wrong_accusation',
      };
      emitChanges();
      return {
        ok: true,
        isWrongAccusation: true,
        ended: false,
        endingId: null,
        trialState: getTrialState(),
      };
    }

    if (solvedGates.size < 4) {
      trial = {
        active: false,
        roundIndex: 0,
        credibility: 0,
        maxCredibility: 3,
        phase: 'ended',
        round4Provoked: false,
        feedbackType: 'defeat',
        feedbackSpeaker: 'Cụ Bá Kiến quát vang giữa sân dinh',
        feedbackText:
          'Chưa khóa đủ 4/4 Mắt xích trên Tường Lò Gạch đã vội xông vào đối chất — lời buộc tội bị Cụ Bá bẻ gãy hoàn toàn!',
        ended: true,
        endingId: 'ending-3-bad',
        endingReason: 'early_confrontation',
      };
      emitChanges();
      return {
        ok: true,
        ended: true,
        endingId: 'ending-3-bad',
        ending: getEndingPayload('ending-3-bad', 'early_confrontation'),
        trialState: getTrialState(),
      };
    }

    trial = {
      active: true,
      roundIndex: 0,
      credibility: 3,
      maxCredibility: 3,
      phase: 'evidence',
      round4Provoked: false,
      feedbackType: 'info',
      feedbackSpeaker: 'Đêm Sinh Tử Trước Thềm Dinh Cơ Bá Kiến!',
      feedbackText:
        'Đuốc tre rực sáng sân gạch họ Bá. Đám đông im dần.',
      ended: false,
      endingId: null,
      endingReason: null,
    };
    emitChanges();
    return {
      ok: true,
      ended: false,
      endingId: null,
      trialState: getTrialState(),
    };
  }

  function failTrialToBadEnding(speaker, reasonText) {
    trial.credibility = 0;
    trial.active = false;
    trial.phase = 'ended';
    trial.ended = true;
    trial.endingId = 'ending-3-bad';
    trial.endingReason = 'credibility_zero';
    trial.feedbackType = 'defeat';
    trial.feedbackSpeaker = speaker;
    trial.feedbackText = reasonText;
    emitChanges();
    return {
      ok: false,
      correct: false,
      ended: true,
      endingId: 'ending-3-bad',
      ending: getEndingPayload('ending-3-bad', 'credibility_zero'),
      trialState: getTrialState(),
    };
  }

  function submitTrialProvocation(choiceId) {
    if (!trial.active || trial.ended) {
      return { ok: false, reason: 'Màn đối chất chưa mở hoặc đã kết thúc.', trialState: getTrialState() };
    }
    const round = MYSTERY_TRIAL_ROUNDS[trial.roundIndex];
    if (!round || !round.requiresProvocation || trial.phase !== 'provocation') {
      return {
        ok: false,
        reason: 'Hiệp hiện tại không ở giai đoạn Chửi & Khích Tướng.',
        trialState: getTrialState(),
      };
    }
    const choice =
      round.provocationChoices.find((c) => c.id === choiceId) ||
      (choiceId === 'provoke-canh-ba-confused'
        ? round.provocationChoices.find((c) => c.isCorrect)
        : null);
    if (!choice) {
      return { ok: false, reason: 'Lựa chọn khích tướng không hợp lệ.', trialState: getTrialState() };
    }

    if (!choice.isCorrect) {
      trial.credibility = Math.max(0, trial.credibility - 1);
      if (trial.credibility <= 0) {
        return failTrialToBadEnding('Cụ Bá Kiến truyền lệnh đóng gông!', choice.rebuttal);
      }
      trial.feedbackType = 'penalty';
      trial.feedbackSpeaker = 'Đòn Khích Tướng Trật Nhịp!';
      trial.feedbackText = choice.rebuttal;
      emitChanges();
      return { ok: true, correct: false, ended: false, trialState: getTrialState() };
    }

    trial.round4Provoked = true;
    trial.phase = 'evidence';
    trial.feedbackType = 'breakthrough';
    trial.feedbackSpeaker = 'Cụ Bá Kiến nóng mặt buột miệng hớ lời!';
    trial.feedbackText = 'Cụ Bá ngừng lại. Ngoài sân bỗng im phăng phắc.';
    emitChanges();
    return { ok: true, correct: true, ended: false, trialState: getTrialState() };
  }

  function submitTrialEvidence(clueId) {
    if (!trial.active || trial.ended) {
      return { ok: false, reason: 'Màn đối chất chưa mở hoặc đã kết thúc.', trialState: getTrialState() };
    }
    if (trial.phase === 'provocation') {
      return {
        ok: false,
        reason:
          'Cụ Bá vẫn đang nói.',
        trialState: getTrialState(),
      };
    }
    if (trial.phase !== 'evidence') {
      return {
        ok: false,
        reason: 'Đang chờ quyết định số phận Cuốn Sổ Nợ Gốc.',
        trialState: getTrialState(),
      };
    }

    const round = MYSTERY_TRIAL_ROUNDS[trial.roundIndex];
    if (!round) {
      return { ok: false, reason: 'Không tìm thấy hiệp đối chất.', trialState: getTrialState() };
    }

    if (!clueId || (!discoveredClueIds.has(clueId) && !pinnedClueIds.has(clueId))) {
      return {
        ok: false,
        reason: 'Bạn phải chọn một vật chứng đang nắm giữ hoặc đã ghim trên Tường Lò Gạch!',
        trialState: getTrialState(),
      };
    }

    const reqExp = round.requiredExperimentByClue?.[clueId];
    if (reqExp && !completedExperiments.has(reqExp)) {
      trial.credibility = Math.max(0, trial.credibility - 1);
      const msg =
        'Sợi chỉ chân phản gỗ chưa được đổ rượu trắng rửa sạch máu đen nên Trương Tuần cãi bay rằng đó chỉ là chỉ áo vải nâu! (Mất 1 ngọn lửa Uy Tín!)';
      if (trial.credibility <= 0) {
        return failTrialToBadEnding('Trương Tuần phản đòn áp đảo!', msg);
      }
      trial.feedbackType = 'penalty';
      trial.feedbackSpeaker = 'Tang Vật Chưa Qua Thí Nghiệm Rửa Rượu!';
      trial.feedbackText = msg;
      emitChanges();
      return { ok: true, correct: false, ended: false, trialState: getTrialState() };
    }

    if (!round.acceptedClueIds.includes(clueId)) {
      trial.credibility = Math.max(0, trial.credibility - 1);
      if (trial.credibility <= 0) {
        return failTrialToBadEnding(
          'Cạn 3/3 Ngọn Lửa Uy Tín — Gông Gỗ Lim Sập Xuống!',
          round.wrongEvidenceRebuttal
        );
      }
      trial.feedbackType = 'penalty';
      trial.feedbackSpeaker = 'Phản Bác Chưa Trúng Tử Huyệt!';
      trial.feedbackText = round.wrongEvidenceRebuttal;
      emitChanges();
      return { ok: true, correct: false, ended: false, trialState: getTrialState() };
    }

    const nextIdx = trial.roundIndex + 1;
    if (nextIdx < MYSTERY_TRIAL_ROUNDS.length) {
      const nextRound = MYSTERY_TRIAL_ROUNDS[nextIdx];
      trial.roundIndex = nextIdx;
      trial.phase = nextRound.requiresProvocation ? 'provocation' : 'evidence';
      trial.feedbackType = 'breakthrough';
      trial.feedbackSpeaker = round.breakthroughSpeaker;
      trial.feedbackText = round.breakthroughText;
      emitChanges();
      return {
        ok: true,
        correct: true,
        ended: false,
        advancedToRound: nextRound.roundNumber,
        trialState: getTrialState(),
      };
    }

    // Round 4 passed! Enter Finale Choice (Ending 1 True Nam Cao vs Ending 2 Secret Dark Alliance)
    trial.phase = 'finale_choice';
    trial.feedbackType = 'breakthrough';
    trial.feedbackSpeaker = round.breakthroughSpeaker;
    trial.feedbackText = !hasOriginalLedger ? 'Bà Ba cúi đầu. Bá Kiến đưa bạc mua sự im lặng của Chí.' : `${round.breakthroughText} — Bà Ba đã sụp đổ hoàn toàn và Cụ Bá Kiến tái mét cầu xin giữ kín gia biến! Chí Phèo sẽ định đoạt Cuốn Sổ Nợ Gốc và số phận mình thế nào?`;
    emitChanges();
    return {
      ok: true,
      correct: true,
      ended: false,
      awaitingFinaleChoice: true,
      trialState: getTrialState(),
    };
  }

  function chooseFinalePath(choiceId) {
    const endingId = resolveFinale(trial, choiceId, story.ledger);
    if (!endingId) return { ok: false, reason: 'Không thể chọn kết cục này trong tình trạng hiện tại.' };
    const pick = choiceId;
    if (pick === 'burn_ledger') story.ledger = 'burned';
    recomputeKeyFlags();
    if (pick === 'accept_wrong_verdict') {
      Object.assign(trial, { active: false, phase: 'ended', ended: true, endingId, endingReason: 'wrong_accusation' });
      emitChanges();
      return { ok: true, ended: true, endingId, ending: getEndingPayload(endingId), trialState: getTrialState() };
    }
    trial.active = false;
    trial.phase = 'ended';
    trial.ended = true;
    trial.endingId = endingId;
    trial.endingReason = pick || 'finale_choice';
    trial.feedbackType = 'victory';
    trial.feedbackSpeaker =
      endingId === 'ending-1-true'
        ? pick === 'refuse_offer' ? 'Chí từ chối bạc của Bá Kiến.' : 'Chí Phèo xé toạc Sổ Nợ Máu ném vào chậu lửa sân dinh!'
        : 'Chí Phèo khép chặt Sổ Nợ Gốc ép Cụ Bá Kiến giao bọc bạc trắng!';
    trial.feedbackText = getEndingPayload(endingId).subtitle;
    emitChanges();
    return {
      ok: true,
      ended: true,
      endingId,
      ending: getEndingPayload(endingId, trial.endingReason),
      trialState: getTrialState(),
    };
  }

  function triggerSecretRiverBargain() {
    if (!canTriggerSecretBargain()) {
      return {
        ok: false,
        reason:
          'Cụ Bá lắc đầu. “Mày lấy gì làm bằng?”',
      };
    }
    return chooseFinalePath('secret_bargain');
  }

  // Safe-house checkpoint helpers (Lò Gạch Cũ is always the persistent Safe House for Soft-Fail!)
  function hasCheckpoint() {
    return pinnedClueIds.size > 0 || hasEatenChaoHanh || softFailCount > 0;
  }

  function getCheckpointInfo() {
    return {
      id: 'kiln-safehouse',
      index: 1,
      label: 'Căn Cứ Lò Gạch Cũ — Bức Tường Phá Án',
      spawnPose: { ...KILN_SAFEHOUSE_POSE },
      discoveredCount: discoveredClueIds.size,
      pinnedCount: pinnedClueIds.size,
      solvedGatesCount: solvedGates.size,
    };
  }

  function restoreCheckpoint() {
    if (trial.active || trial.ended) return { ok: false };
    trial = {
      active: false,
      roundIndex: 0,
      credibility: 3,
      maxCredibility: 3,
      phase: 'idle',
      round4Provoked: false,
      feedbackType: 'info',
      feedbackSpeaker: '',
      feedbackText: '',
      ended: false,
      endingId: null,
      endingReason: null,
    };
    if (hoursRemaining <= 0) hoursRemaining = 12.0;
    if (suspicion >= 100) suspicion = 65.0;
    stamina = 75.0;
    sobriety = 45.0;
    emitChanges();
    return {
      ok: true,
      checkpointId: 'kiln-safehouse',
      index: 1,
      label: 'Căn Cứ Lò Gạch Cũ — Bức Tường Phá Án',
      spawnPose: { ...KILN_SAFEHOUSE_POSE },
      discoveredClueIds: [...discoveredClueIds],
      pinnedClueIds: [...pinnedClueIds],
      state: getState(),
    };
  }

  // Direct QA / UI State Setters
  function setSobriety(val) {
    sobriety = clamp(Number(val) || 0, 0, 100);
    emitChanges();
    return sobriety;
  }

  function setSuspicion(val) {
    suspicion = clamp(Number(val) || 0, 0, 100);
    emitChanges();
    return suspicion;
  }

  function setStamina(val) {
    stamina = clamp(Number(val) || 0, 0, 100);
    emitChanges();
    return stamina;
  }

  function setHoursRemaining(val) {
    hoursRemaining = clamp(Number(val) || 0, 0, 72);
    emitChanges();
    return hoursRemaining;
  }

  function setLanternMode(mode) {
    lanternMode = normalizeLanternMode(mode);
    emitChanges();
    return lanternMode;
  }

  function cycleLanternMode() {
    // 2 (Bright) -> 1 (Shrouded) -> 0 (Off) -> 2 (Bright)
    lanternMode = lanternMode === 2 ? 1 : lanternMode === 1 ? 0 : 2;
    emitChanges();
    return lanternMode;
  }

  function resetAll() {
    discoveredClueIds.clear();
    carriedTangibles.clear();
    pinnedClueIds.clear();
    completedExperiments.clear();
    solvedGates.clear();
    gateHypothesisMap.clear();
    talkedNpcIds.clear();
    extortedNpcIds.clear();
    bribedNpcIds.clear();
    bustedNpcIds.clear();
    refusals.clear();
    gateDrafts.clear();
    for (const s of MYSTERY_SUSPECTS) {
      suspectStamps.set(s.id, 'suspect');
    }
    indictmentDraft = { culprit: '', weapon: '', tod: '', motive: '' };

    hoursRemaining = 72.0;
    sobriety = 74.0;
    suspicion = 18.0;
    stamina = 100.0;
    lanternMode = 1;
    inventory = { wineSips: 2, dogBaits: 2, silverCoins: 0 };
    thiNoTaskToday = null;
    chaoHanhAvailableToday = true;
    hasEatenChaoHanh = false;
    hasBrassKey = false;
    story = newStory();
    hasOriginalLedger = false;
    isHiddenInBanana = false;
    softFailCount = 0;

    trial = {
      active: false,
      roundIndex: 0,
      credibility: 3,
      maxCredibility: 3,
      phase: 'idle',
      round4Provoked: false,
      feedbackType: 'info',
      feedbackSpeaker: '',
      feedbackText: '',
      ended: false,
      endingId: null,
      endingReason: null,
    };

    emitWallSync();
    emitChanges();
    return getState();
  }

  // Borrowed view for the renderer. Full getState snapshots remain independent.
  const liveFrame = {
    raw: {story: {}}, survival: {inventory: {}}, solvedGatesSet: new Set(), trial: null,
  };
  function readFrame() {
    const s = liveFrame.survival;
    computeClockMeta(hoursRemaining, s);
    s.sobriety = +sobriety.toFixed(1);
    s.sobrietyZone = getSobrietyZone(sobriety);
    s.suspicion = +suspicion.toFixed(1);
    Object.assign(s.inventory, inventory);
    liveFrame.raw.story.ledger = story.ledger;
    liveFrame.raw.story.priority = story.priority;
    liveFrame.trial = trial.ended ? getTrialState() : null;
    const gates = liveFrame.solvedGatesSet;
    if (gates.size !== solvedGates.size) {
      gates.clear();
      for (const id of solvedGates) gates.add(id);
    } else {
      for (const id of solvedGates) if (!gates.has(id)) {
        gates.clear();
        for (const key of solvedGates) gates.add(key);
        break;
      }
    }
    return liveFrame;
  }

  function getSurvivalSnapshot() {
    const clk = computeClockMeta(hoursRemaining);
    const zone = getSobrietyZone(sobriety);
    return {
      hoursRemaining: clk.hoursRemaining,
      dayNumber: clk.dayNumber,
      hourOfDay: clk.hourOfDay,
      watchName: clk.watchName,
      isDeepCurfew: clk.isDeepCurfew,
      sobriety: +sobriety.toFixed(1),
      sobrietyZone: zone,
      sobrietyZoneLabel: getSobrietyZoneLabel(zone),
      inGoldenZone: zone === 'golden',
      tremorIntensity: sobriety < 26 ? +clamp((26.0 - sobriety) / 26.0, 0, 1).toFixed(3) : 0,
      drunkSwayIntensity:
        sobriety >= 66 ? +clamp((sobriety - 65.0) / 35.0, 0, 1).toFixed(3) : 0,
      suspicion: +suspicion.toFixed(1),
      stamina: +stamina.toFixed(1),
      isWheezing: stamina < 20.0,
      lanternMode,
      lanternModeName: lanternModeToLabel(lanternMode),
      isHiddenInBanana,
      inventory: { ...inventory },
      carriedTangibles: [...carriedTangibles],
      pinnedClueIds: [...pinnedClueIds],
      thiNoTaskToday,
      chaoHanhAvailableToday,
      softFailCount,
    };
  }

  function getState() {
    const survival = getSurvivalSnapshot();
    const draftsObj = {};
    for (let i = 0; i < MYSTERY_LOGIC_GATES.length; i++) {
      const gid = MYSTERY_LOGIC_GATES[i].id;
      draftsObj[gid] = getGateDraft(gid);
    }
    const gateHypothesesObj = {};
    for (const [gid, hyp] of gateHypothesisMap.entries()) {
      gateHypothesesObj[gid] = { ...hyp, picks: [...hyp.picks] };
    }
    const stampsObj = {};
    for (const [sid, st] of suspectStamps.entries()) {
      stampsObj[sid] = st;
    }
    return {
      totalClues: MYSTERY_CLUE_LIST.length,
      discoveredCount: discoveredClueIds.size,
      discoveredClueIds: [...discoveredClueIds],
      carriedTangibles: [...carriedTangibles],
      pinnedClueIds: [...pinnedClueIds],
      pinnedCount: pinnedClueIds.size,
      completedExperiments: [...completedExperiments],
      solvedGates: [...solvedGates],
      solvedGatesCount: solvedGates.size,
      hypothesisGates: [...gateHypothesisMap.keys()],
      hypothesisGatesCount: gateHypothesisMap.size,
      gateHypotheses: gateHypothesesObj,
      lockedGatesCount: solvedGates.size + gateHypothesisMap.size,
      totalGates: MYSTERY_LOGIC_GATES.length,
      talkedNpcIds: [...talkedNpcIds],
      extortedNpcIds: [...extortedNpcIds],
      bribedNpcIds: [...bribedNpcIds],
      bustedNpcIds: [...bustedNpcIds],
      suspectStamps: stampsObj,
      accusedSuspectId: getAccusedSuspectId(),
      indictment: getIndictmentState(),
      hasEatenChaoHanh,
      hasBrassKey,
      hasOriginalLedger,
      staminaRegenMultiplier: hasEatenChaoHanh ? 1.2 : 1.0,
      staminaSpeedMultiplier: stamina < 20.0 ? 0.6 : 1.0,
      drumUnlocked: canRingDrum(),
      story: { ...story },
      readyForFullTrial: solvedGates.size >= 4 && (!getAccusedSuspectId() || getAccusedSuspectId() === 'npc-ba-ba'),
      canSecretBargain: canTriggerSecretBargain(),
      canDeduceOnBrickWall: survival.inGoldenZone,
      hasCheckpoint: hasCheckpoint(),
      checkpoint: getCheckpointInfo(),
      survival,
      gateDrafts: draftsObj,
      radarGuidance: getRadarGuidance(),
      trial: getTrialState(),
    };
  }

  return {
    KILN_SAFEHOUSE_POSE,
    NHA_NGANG_WAKE_POSE,
    getClueMeta,
    getAllClues: () => MYSTERY_CLUE_LIST,
    getSuspects: () => MYSTERY_SUSPECTS,
    getSuspectById: (id) => MYSTERY_SUSPECTS_BY_ID[String(id || '').replace(/^eco:/, '')] || null,
    getIndictmentOptions: () => MYSTERY_INDICTMENT_OPTIONS,
    setSuspectStamp,
    cycleSuspectStamp,
    setIndictmentSlot,
    getIndictmentState,
    presentEvidenceToNpc, witnessChallenge,
    getZones: () => MYSTERY_ZONES,
    storyState, chooseStory, storyTalk, escapeVillage, exportRun, restoreRun,
    // A forced return to the kiln ends the opening without a voluntary flight.
    // softFailCount also survives reload, unlike a one-frame teleport flag.
    leaveScene() { return !story.opening && !softFailCount && chooseStory('flee'); },
    getExperiments: () => MYSTERY_EXPERIMENT_LIST,
    getLogicGates: () => MYSTERY_LOGIC_GATES,
    getTrialRounds: () => MYSTERY_TRIAL_ROUNDS,
    getEndings: () => MYSTERY_ENDINGS_COMPAT,
    canInspectClue,
    discoverClue,
    onClueDiscovered: discoverClue,
    stashCluesToKilnWall,
    stashToKilnWall: stashCluesToKilnWall,
    canUseBrickWallDeduction,
    getClueTabs,
    getClueExperiments,
    canRunExperiment,
    runExperiment,
    setGateDraft,
    getGateDraft,
    evaluateGateAttempt,
    solveGate: evaluateGateAttempt,
    tickSurvival,
    drinkWineSip,
    drinkWine: drinkWineSip,
    eatChaoHanhAtKiln,
    eatChaoHanh: eatChaoHanhAtKiln,
    assignThiNoTask,
    restAtKiln,
    consumeDogBait,
    performFeignDrunk,
    feignDrunk: performFeignDrunk,
    performSlashFaceExtort,
    slashFaceExtort: performSlashFaceExtort,
    bribeWitness,
    forageWorldItem,
    addInventory({ wineSips = 0, dogBaits = 0, silverCoins = 0 } = {}) {
      if (Number.isFinite(Number(wineSips))) {
        inventory.wineSips = Math.max(0, inventory.wineSips + Math.round(Number(wineSips)));
      }
      if (Number.isFinite(Number(dogBaits))) {
        inventory.dogBaits = Math.max(0, inventory.dogBaits + Math.round(Number(dogBaits)));
      }
      if (Number.isFinite(Number(silverCoins))) {
        inventory.silverCoins = Math.max(0, inventory.silverCoins + Math.round(Number(silverCoins)));
      }
      emitChanges();
      return { ok: true, inventory: { ...inventory } };
    },
    applySoftFail,
    triggerSoftFail: applySoftFail,
    setSobriety,
    setSuspicion,
    setStamina,
    setHoursRemaining,
    setLanternMode,
    cycleLanternMode,
    recordWitnessTalk,
    getRadarGuidance,
    getStaminaRegenMultiplier: () => (hasEatenChaoHanh ? 1.2 : 1.0),
    canRingDrum,
    canConfrontBaKien: canRingDrum,
    canTriggerSecretBargain,
    triggerSecretRiverBargain,
    triggerSecretBargain: triggerSecretRiverBargain,
    startTrial,
    getTrialState,
    submitTrialProvocation,
    submitProvocation: submitTrialProvocation,
    submitTrialEvidence,
    submitEvidence: submitTrialEvidence,
    chooseFinalePath,
    chooseFinale: chooseFinalePath,
    getEndingPayload,
    hasCheckpoint,
    getCheckpointInfo,
    saveCheckpoint: () => getCheckpointInfo(),
    restoreCheckpoint,
    resetAll,
    getSurvivalSnapshot,
    // Preserve the HUD's discovery mirror without exporting the entire investigation.
    syncRadar(clues) {
      let dirty = clues.size !== discoveredClueIds.size;
      if (!dirty) {
        for (const id of discoveredClueIds) {
          if (!clues.has(id)) { dirty = true; break; }
        }
      }
      if (dirty) {
        clues.clear();
        for (const id of discoveredClueIds) clues.add(id);
      }
      return carriedTangibles.size;
    },
    readFrame,
    hasEatenPorridge: () => hasEatenChaoHanh,
    getState,
    getStateSnapshot: getState,
  };
}
