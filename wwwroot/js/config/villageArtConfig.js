/**
 * Centralized 1900–1920 Northern Red River Delta (`Đồng bằng Bắc Bộ`) Art, Layout & Performance Configuration.
 * Designers can adjust LOD distances, grass density, wall paths, gates, areca palm rows, and lived-in props here
 * without modifying the core render or physics loops.
 */

export const PERF_LOD_CONFIG = {
  /** Spatial grid chunk size (meters) for splitting map-wide InstancedMesh into dense-fog-masked sectors */
  sectorChunkSize: 16.0,
  /** Maximum distance (meters) from camera for fine groundcover sectors (100% hidden by near horror fog beyond ~20m) */
  groundcoverMaxDist: 19.5,
  /** Maximum distance (meters) for tiny table-top market wares (<0.4m props on market stalls) */
  marketWaresMaxDist: 16.5,
  /** Maximum distance (meters) for courtyard & household props (<1.6m jars, firewood, brooms, stools) */
  smallPropMaxDist: 23.0,
  /** Maximum distance (meters) for medium compound structures (gates, bamboo fences, cisterns, trellises) */
  mediumArchMaxDist: 30.0,
  /** Maximum distance (meters) for dynamic lantern shadow casting on nearby gates, walls & trunks */
  shadowCastMaxDist: 15.5,
  /** Maximum distance (meters) for village houses & architectural groups completely hidden behind dense near fog */
  archFogCullDist: 34.0,
  /** Distance (meters) for throttling off-screen hearth smoke sprite updates */
  smokeActiveMaxDist: 28.0,
  /** Frequency (seconds) for distance LOD, radar & footstep-surface checks */
  lodTickInterval: 0.10,
  /** Adaptive 2/4-step Beer-Lambert volumetric fog raymarching fast-path */
  adaptiveFogSteps: true,
  /** Rolling 2s hysteresis dynamic resolution scaler (0.72..1.0) with CAS sharpening */
  dynamicResScaler: true,
  /** Two-stage progressive world unlock (fast Stage-1 entry + background Stage-2 streaming) */
  progressiveStage2Stream: true,
  /** Per-frame time-sliced GPU texture initialization budget (<= 2.0 ms/frame) */
  timeSlicedTexUpload: true,
  /** Screen-space DepthTexture volumetric Beer-Lambert fog pass (169x -> 1x raymarch dedup) */
  screenSpaceFogPass: true,
  /** Hardware-probed R11F_G11F_B10F 32-bit packed HDR FBOs (-50% bandwidth vs RGBA16F, auto RGBA16F fallback) */
  r11g11b10Hdr: true,
  /** Sub-horizon (topHeight <= 3.6m) 25.0m ground fog-wall & behind-camera frustum sector culling */
  horizonSafe25mCull: true,
  /** Post-upload CPU TypedArray mipmap buffer release (-512 MiB JS heap RAM) */
  freeCpuMipData: true,
  /** Coarse-pointer heritage multi-touch controller & mandatory landscape orientation gate */
  mobileTouchUi: true,
};

/** Compact valley & karst mountain rim configuration (trims redundant outer map wasteland) */
export const COMPACT_VALLEY_CONFIG = {
  /** Cropped terrain mesh bounds (radially clamped to the mountain spine so zero square corners stick out!) */
  terrainCrop: { minX: -124, maxX: 132, minZ: -104, maxZ: 100 },
  /** Tight playable boundary inside the inner mountain foothills */
  playableBounds: { minX: -104, maxX: 112, minZ: -80, maxZ: 82 },
  /** Elliptical limestone mountain perimeter hugging the river bend, village & eastern kiln */
  mountainRim: {
    cx: 4.0,
    cz: -2.0,
    rx: 123.0,
    rz: 99.0,
    count: 22,
    targetHeight: 14.2,
    baseY: -2.6,
  },
  /** Inner scatter cutoff ellipse (anything outside is culled as redundant outer margin) */
  scatterEllipse: { cx: 4.0, cz: -2.0, rx: 110.0, rz: 87.0 },
};

export const VILLAGE_ENTRANCE_CONFIG = {
  gate: { x: 14.76, z: 57.2, rotY: 0.627, scale: 1.22 },
  leftLimeWall: {
    id: 'arch:tuong-cong-lang-trai',
    label: 'Tường Vôi Trái Nối Trụ Cổng Làng',
    height: 1.56,
    thickness: 0.38,
    points: [
      [11.42, 59.84],
      [7.4, 58.6],
      [4.2, 56.8],
    ],
  },
  rightLimeWall: {
    id: 'arch:tuong-cong-lang-phai',
    label: 'Tường Vôi Phải Nối Trụ Cổng Làng',
    height: 1.52,
    thickness: 0.36,
    points: [
      [17.92, 54.91],
      [20.2, 54.4],
      [21.4, 55.1],
    ],
  },
  roadsideBambooFence: {
    id: 'arch:rao-tre-duong-vao',
    label: 'Hàng Rào Tre Bờ Vườn Đầu Làng',
    points: [
      [6.8, 51.4],
      [3.2, 46.2],
    ],
  },
  outerBambooClumps: [
    { type: 'mature', x: 22.6, z: 58.2, scale: 0.92, ry: 0.85 },
    { type: 'young', x: 21.4, z: 59.8, scale: 0.82, ry: 2.15 },
  ],
};

export const NHO_HOC_COMPOUND_CONFIG = {
  mainHouse: { id: 'arch:nha-ong-giao', x: -1.64, z: 17.79, rotDeg: 63.5, w: 6.8, scale: 1.18 },
  sideWingStudy: { id: 'arch:cho-house-2', x: 7.79, z: 14.33, rotDeg: -26.5, w: 5.4, scale: 1.06 },
  kitchenWing: { id: 'arch:cho-house-3', x: 1.27, z: 27.4, rotDeg: 153.5, w: 5.4, scale: 1.08 },
  courtyard: { id: 'arch:san-gach-dao-cho', x: 4.8, z: 21.0, rotDeg: -26.5, width: 13.8, depth: 12.2 },
  gate: {
    id: 'arch:cong-dao-pho-cho',
    label: 'Cổng Nhà Nho Học',
    x: 11.06,
    z: 24.12,
    rotDeg: 63.5,
    scale: 0.92,
    initiallyOpen: false,
  },
  scrollScreen: { id: 'arch:binh-phong-nho-hoc', x: 7.75, z: 22.47, rotDeg: 63.5, scale: 0.82 },
  limeWalls: [
    {
      id: 'arch:tuong-pho-cho-0',
      label: 'Tường Vôi Thấp Cánh Đông Bắc Cổng Nhà Nho Học',
      height: 1.18,
      thickness: 0.30,
      points: [
        [12.30, 21.63],
        [13.68, 18.87],
        [10.35, 16.05],
      ],
    },
    {
      id: 'arch:tuong-pho-cho-1',
      label: 'Tường Vôi Thấp Cánh Tây Nam Cổng Nhà Nho Học',
      height: 1.22,
      thickness: 0.30,
      points: [
        [9.82, 26.61],
        [8.44, 29.37],
        [4.18, 28.45],
      ],
    },
    {
      id: 'arch:tuong-pho-cho-2',
      label: 'Tường Vôi Khép Góc Tây Bắc Khuôn Viên Nho Học',
      height: 1.26,
      thickness: 0.32,
      points: [
        [5.02, 13.38],
        [2.65, 12.60],
        [0.35, 14.12],
      ],
    },
    {
      id: 'arch:tuong-pho-cho-3',
      label: 'Tường Vôi Khép Góc Tây Nam Khuôn Viên Nho Học',
      height: 1.22,
      thickness: 0.30,
      points: [
        [-1.30, 25.67],
        [-3.45, 24.10],
        [-3.20, 21.22],
      ],
    },
  ],
  kitchenBambooFence: {
    id: 'arch:rao-tre-vuon-bep-nho-hoc',
    label: 'Hàng Rào Tre Vườn Rau Bếp Nho Học',
    points: [
      [4.20, 29.85],
      [4.95, 33.10],
      [1.40, 34.40],
    ],
  },
  arecaPalms: [
    { id: 'arch:cau-nho-hoc', label: 'Hàng Cau Sân Nhà Nho Học #1 (Đông Bắc Sân)', x: 6.45, z: 19.65, rotY: 0.35, scale: 0.90, variant: 0 },
    { id: 'arch:cau-nho-hoc-1', label: 'Hàng Cau Sân Nhà Nho Học #2 (Giữa Sân Bắc)', x: 4.35, z: 19.65, rotY: 1.55, scale: 0.90, variant: 1 },
    { id: 'arch:cau-nho-hoc-2', label: 'Hàng Cau Sân Nhà Nho Học #3 (Tây Nam Sân)', x: 4.55, z: 22.85, rotY: 2.75, scale: 0.92, variant: 2 },
    { id: 'arch:cau-nho-hoc-3', label: 'Cây Cau Vườn Sau Bếp Nhà Nho Học #4', x: 6.85, z: 31.65, rotY: 0.95, scale: 0.92, variant: 1 },
  ],
};

/** Patchy roadside & wall-foot grass clusters `[x, z, scale]` (easy to tune density without touching code) */
export const ROADSIDE_GRASS_CLUSTERS = [
  // Village gate flanking walls & outer bamboo clump
  [19.2, 55.6, 0.78], [20.8, 56.2, 0.86], [22.2, 57.2, 0.82], [10.4, 59.6, 0.72], [7.8, 59.2, 0.80],
  // Bamboo garden fence along village entrance road
  [8.2, 53.2, 0.82], [6.6, 51.2, 0.90], [5.1, 49.4, 0.86], [4.0, 48.0, 0.78],
  // Patchy roadside clusters along main road & alley edges
  [14.2, 50.8, 0.68], [11.6, 45.2, 0.72], [7.4, 37.8, 0.64], [0.8, 41.6, 0.70],
  [-4.2, 29.6, 0.74], [-8.8, 21.4, 0.72], [-11.8, 13.6, 0.70], [-15.8, 4.8, 0.74],
  // Outer low lime walls & kitchen bamboo fence of Gia Đình Nho Học
  [13.9, 18.9, 0.74], [11.8, 17.2, 0.72], [8.8, 29.6, 0.76], [6.4, 29.2, 0.78], [4.8, 32.6, 0.80],
  // Outer lime walls of Gia Trang Nam, Đông Ao Cá, Đông Đình & Xóm Bắc
  [41.4, 31.8, 0.76], [38.2, 38.0, 0.78], [59.6, 16.8, 0.76], [56.8, 23.2, 0.78],
  [54.2, -19.8, 0.74], [60.2, -17.2, 0.76], [-13.2, -38.4, 0.78], [-7.2, -35.4, 0.76],
  // Xóm Nghèo lane shoulders & banana garden borders
  [-18.8, 16.4, 0.78], [-24.6, 21.8, 0.82], [-28.8, 24.4, 0.76], [-34.6, 28.8, 0.84], [-41.8, 34.2, 0.80],
];

