import * as THREE from 'three';
import {
  VILLAGE_PONDS,
  WATER_LEVEL_RIVER,
  WATER_LEVEL_POND,
  getTerrainElevation,
} from '../../config/villageConfig.js';
import { bindVolumetricFogToScene } from '../shaders/volumetricFogShader.js';
import { getVietnameseCanvasRiceAssets } from './riceFieldCanvas.js';

export function createEcosystemPrefabSpawner({
  root,
  assetManager,
  registry,
  mixers,
  windHook,
  instancedBundles,
  riggedStoryNpcs,
  attachNpcGroundContactShadow,
  buildHangingBambooLantern,
}) {
  function computeAquaticSurfaceY(ax, az, baseOffset = 0.016) {
    for (const p of VILLAGE_PONDS) {
      if (p.cx > -500 && Math.hypot((ax - p.cx) / p.rx, (az - p.cz) / p.rz) < 1.08) {
        return (p.waterY ?? WATER_LEVEL_POND) + baseOffset;
      }
    }
    const ty = getTerrainElevation(ax, az);
    return ty < WATER_LEVEL_RIVER + 0.06 ? WATER_LEVEL_RIVER + baseOffset : ty + baseOffset;
  }

  async function spawnEcosystemPrefab({
    id,
    prefabType,
    label = null,
    x = 0,
    z = 0,
    rotY = 0,
    scale = 1.0,
  }) {
    // 1. Complete 20-Bone Rigged Northern Vietnamese Characters & Livestock
    const riggedCharSpecs = {
      'ba-kien-rigged': {
        url: '/models/custom/npc_ba_kien_rigged.glb',
        targetHeight: 1.78,
        bodyHeight: 1.78,
        girthXZ: [1.10, 1.14],
        title: 'Cụ Bá Kiến (Béo Bệ Vệ Áo Ngũ Thân Có Xương)',
      },
      'thi-no-rigged': {
        url: '/models/custom/npc_thi_no_rigged.glb',
        targetHeight: 1.67,
        bodyHeight: 1.67,
        girthXZ: [1.08, 1.08],
        title: 'Thị Nở (Đậm Người Váy Đụp Có Xương)',
      },
      'chi-pheo-rigged': {
        url: '/models/custom/npc_chi_pheo_rigged.glb?v=2',
        targetHeight: null,
        bodyHeight: 1.80,
        title: 'Chí Phèo (Vạm Vỡ Áo Cánh Ngắn Cầm Chai Rượu)',
      },
      'lao-hac-rigged': {
        url: '/models/custom/npc_lao_hac_rigged.glb?v=4',
        targetHeight: null,
        bodyHeight: 1.74,
        title: 'Lão Hạc Chống Gậy Đeo Tay Nải (Scan Gốc Có Xương)',
      },
      'ba-ban-rong-rigged': {
        url: '/models/custom/npc_ba_ban_rong_rigged.glb?v=4',
        targetHeight: null,
        bodyHeight: 1.72,
        title: 'Bà Bán Rong Quang Gánh Hoa Quả (Scan Gốc Có Xương)',
      },
      'ong-an-xin-rigged': {
        url: '/models/custom/npc_ong_an_xin_rigged.glb?v=4',
        targetHeight: null,
        bodyHeight: 1.73,
        title: 'Ông Ăn Xin Chống Gậy Cầm Bát (Scan Gốc Có Xương)',
      },
      'tre-con-nam-rigged': {
        url: '/models/custom/npc_tre_con_nam_rigged.glb?v=4',
        targetHeight: null,
        bodyHeight: 1.34,
        title: 'Trẻ Con Nam / Mục Đồng Chân Đất (Scan Gốc Có Xương)',
      },
      'ong-giao-rigged': {
        url: '/models/custom/npc_ong_giao_rigged.glb?v=2',
        targetHeight: null,
        bodyHeight: 1.84,
        title: 'Ông Giáo (Cao Gầy Thư Sinh Kính Tròn)',
      },
      'ky-muc-khan-xep': {
        url: '/models/custom/npc_ong_tu_rigged.glb?v=2',
        targetHeight: null,
        bodyHeight: 1.75,
        title: 'Ông Từ / Kỳ Mục (Áo Tế Đỏ Tía Râu Bạc)',
      },
      'tuan-dinh-cam-den': {
        url: '/models/custom/npc_tuan_dinh_rigged.glb?v=2',
        targetHeight: null,
        bodyHeight: 1.77,
        hasLantern: true,
        title: 'Tuần Đinh (Áo Cánh Thắt Đai Đỏ Cầm Đèn)',
      },
      'dan-lang-non-la': {
        url: '/models/custom/npc_tuan_dinh_rigged.glb?v=2',
        targetHeight: null,
        bodyHeight: 1.77,
        title: 'Nông Dân Đội Nón Lá (Áo Cánh Có Xương)',
      },
      'phu-nu-cho-que': {
        url: '/models/custom/npc_phu_nu_cho_rigged.glb?v=2',
        targetHeight: null,
        bodyHeight: 1.66,
        title: 'Bà Hàng & Thôn Nữ (Thon Thả Áo Tứ Thân)',
      },
    };
    if (riggedCharSpecs[prefabType]) {
      const rc = riggedCharSpecs[prefabType];
      const { wrapper, animations, root: skRoot, neckBone, headBone, rightHandBone } =
        await assetManager.createAnimatedClone(rc.url, { targetHeight: rc.targetHeight });
      const wy = getTerrainElevation(x, z);
      wrapper.position.set(x, wy, z);
      wrapper.rotation.y = rotY;
      if (rc.girthXZ) {
        wrapper.scale.set(scale * rc.girthXZ[0], scale, scale * rc.girthXZ[1]);
      } else {
        wrapper.scale.setScalar(scale);
      }
      root.add(wrapper);

      let lanternGrp = null;
      if (rc.hasLantern) {
        const built = buildHangingBambooLantern();
        lanternGrp = built.lanternGroup;
        lanternGrp.position.set(-0.24, 1.02, 0.14);
        wrapper.add(lanternGrp);
        registry.addFlickerLight(built.lightAnchor, 2.3);
      }

      let mixer = null;
      let idleAction = null;
      let talkAction = null;
      if (animations.length > 0) {
        mixer = new THREE.AnimationMixer(skRoot);
        const idleClip = animations.find((a) => /idle/i.test(a.name)) || animations[0];
        const talkClip = animations.find((a) => /talk/i.test(a.name)) || null;
        if (idleClip) {
          idleAction = mixer.clipAction(idleClip);
          idleAction.time = Math.random() * 1.5;
          idleAction.play();
        }
        if (talkClip && talkClip !== idleClip) {
          talkAction = mixer.clipAction(talkClip);
        }
      }
      registry.withOwner(id, () => registry.addCircleCollider(x, z, 0.44 * scale));
      const entry = registry.registerEditableEntity({
        id,
        label: label || rc.title,
        category: 'NhanVat',
        object3D: wrapper,
        worldX: x,
        worldY: wy,
        worldZ: z,
        rotY,
        scale,
        autoGround: true,
        yOffset: 0.0,
        prefabType,
        isSpawned: true,
      });
      const dynContactDisc = attachNpcGroundContactShadow(wrapper, rc.bodyHeight < 1.45 ? 0.44 : 0.54, 0.64);
      riggedStoryNpcs.push({
        holder: wrapper,
        contactDisc: dynContactDisc,
        talkPin: null,
        pinBaseY: rc.bodyHeight + 0.24,
        targetHeight: rc.bodyHeight,
        mixer,
        idleAction,
        talkAction,
        talkTimer: 0,
        neckBone,
        headBone,
        rightHandBone,
        lanternGrp,
        curYaw: 0,
        curPitch: 0,
        entry,
      });
      return entry;
    }

    if (prefabType === 'lon-que') {
      const { wrapper, animations, root: skRoot } = await assetManager.createAnimatedClone(
        'pig-v1-lod0.glb',
        { targetHeight: 0.72 }
      );
      const wy = getTerrainElevation(x, z);
      wrapper.position.set(x, wy, z);
      wrapper.rotation.y = rotY;
      wrapper.scale.setScalar(scale);
      root.add(wrapper);

      if (animations.length > 0) {
        const mixer = new THREE.AnimationMixer(skRoot);
        const chosen =
          animations.find((a) => a.name.toLowerCase().includes('root')) || animations[0];
        const action = mixer.clipAction(chosen);
        action.time = Math.random() * 2.0;
        action.play();
        mixers.push(mixer);
      }
      registry.withOwner(id, () => registry.addCircleCollider(x, z, 0.45 * scale));
      return registry.registerEditableEntity({
        id,
        label: label || 'Lợn Quê Chăn Thả (Mới)',
        category: 'NhanVat',
        object3D: wrapper,
        worldX: x,
        worldY: wy,
        worldZ: z,
        rotY,
        scale,
        autoGround: true,
        yOffset: 0.0,
        prefabType,
        isSpawned: true,
      });
    }

    // (All 4 villager roles `dan-lang-non-la`, `phu-nu-cho-que`, `ky-muc-khan-xep`, `tuan-dinh-cam-den` are now handled by `riggedCharSpecs` above!)

    // 3. Complete Catalog of ALL 51 Static / Swaying / Aquatic `.glb` Assets in `/asset/`
    // (Together with `pig-v1-lod0.glb` above = 52 / 52 `.glb` files in `/asset/`!)
    const ecoSpecs = {
      // Nhóm Cây Đơn Cổ Thụ, Cây Ăn Quả, Tre Đơn & Chuối Đơn (KHÔNG DÙNG KIT DÃY NHIỀU CÂY!)
      'cay-mit-don': { file: '/models/custom/cay_mit_co_thu_don.glb', h: 6.4, title: 'Cây Mít Cổ Thụ Đơn Sai Quả (Mới)', cat: 'CayCoi', colR: 0.55, wind: true, yOff: -0.04 },
      'cay-buoi-don': { file: '/models/custom/cay_buoi_vuon_don.glb', h: 4.5, title: 'Cây Bưởi Vườn Quê Đơn Sai Quả (Mới)', cat: 'CayCoi', colR: 0.42, wind: true, yOff: -0.04 },
      'cay-nhan-don': { file: '/models/custom/cay_nhan_vuon_don.glb', h: 5.2, title: 'Cây Nhãn Lồng Vườn Đơn (Mới)', cat: 'CayCoi', colR: 0.48, wind: true, yOff: -0.04 },
      'cay-xoan-don': { file: '/models/custom/cay_xoan_hoa_tim_don.glb', h: 6.8, nonUniformScale: [0.78, 1.0, 0.78], title: 'Cây Xoan Đào Hoa Tím Đơn (Mới)', cat: 'CayCoi', colR: 0.48, wind: true, yOff: -0.04 },
      'cay-bang-don': { file: '/models/custom/cay_bang_co_thu_don.glb', h: 7.8, title: 'Cây Bàng Cổ Thụ Tán Tầng Đơn (Mới)', cat: 'CayCoi', colR: 0.52, wind: true, yOff: -0.04 },
      'cay-bong-mat-don': { file: '/models/custom/cay_bong_mat_thon_don.glb', h: 7.6, title: 'Cây Bóng Mát Thân Thon Đơn (Mới)', cat: 'CayCoi', colR: 0.5, wind: true, yOff: -0.05 },
      'cay-da-anh-don': { file: 'nature-tree-broadleaf-kit.glb', include: /^TBI_/i, h: 8.6, title: 'Cây Bóng Mát Lá Nhỏ Đơn (Mới)', cat: 'CayCoi', colR: 0.5, wind: true, yOff: -0.05 },
      'cay-san-vuon-don': { file: '/models/custom/cay_canh_san_vuon_don.glb', h: 2.9, title: 'Cây Xanh Sân Vườn Đơn (Mới)', cat: 'CayCoi', colR: 0.32, wind: true, yOff: -0.03 },
      'cay-chuoi-don': { file: '/models/custom/cay_chuoi_don_buong.glb', h: 3.5, title: 'Cây Chuối Tiêu Đơn Có Buồng (Mới)', cat: 'CayCoi', colR: 0.28, wind: true, yOff: -0.03 },
      'cay-tre-don-thon': { file: 'nature-bamboo-kit.glb', include: /^BCN_/i, h: 7.4, title: 'Cây Tre Đơn Thân Mảnh (Mới)', cat: 'CayCoi', colR: 0.38, wind: true, yOff: -0.04 },
      'cay-tre-don-cao': { file: 'nature-bamboo-kit.glb', include: /^BCT_/i, h: 9.2, title: 'Cây Tre Đơn Thân Cao (Mới)', cat: 'CayCoi', colR: 0.42, wind: true, yOff: -0.05 },

      // Nhóm Cây Cổ Thụ, Tre & Cây Vườn Gốc (đã chuyển các nút dãy cây về mẫu cây đơn chuẩn!)
      'cay-da': { file: 'strangler-fig-v1-lod0.glb', h: 11.8, title: 'Cây Đa Cổ Thụ Rễ Buông (Mới)', cat: 'CayCoi', colR: 1.05, wind: true },
      'cay-bong-mat': { file: '/models/custom/cay_bong_mat_thon_don.glb', h: 7.8, title: 'Cây Bóng Mát Đơn (Mới)', cat: 'CayCoi', colR: 0.52, wind: true, yOff: -0.05 },
      'cay-bach-nuoc': { file: 'bald-cypress-v1-lod0.glb', h: 9.4, title: 'Cây Bách Ven Sông & Ao Đơn (Mới)', cat: 'CayCoi', colR: 0.58, wind: true, yOff: -0.08 },
      'cay-an-qua': { file: 'apple-tree-v1-lod0.glb', h: 5.2, hide: /apple|fruit/i, title: 'Cây Ăn Quả Sân Vườn Đơn (Mới)', cat: 'CayCoi', colR: 0.46, wind: true },
      'khom-tre': { file: 'bamboo-clump-v1-lod0.glb', h: 9.6, title: 'Bụi Tre Làng Ven Sông (Mới)', cat: 'CayCoi', colR: 0.85, wind: true, yOff: -0.05 },
      'rang-tre-bo-song': { file: 'nature-bamboo-kit.glb', include: /^BCT_/i, h: 9.2, title: 'Cụm Tre Đơn Bờ Sông (Mới)', cat: 'CayCoi', colR: 0.45, wind: true, yOff: -0.05 },
      'bui-tre-non': { file: 'young-bamboo-clump-v1-lod0.glb', h: 4.8, title: 'Bụi Tre Non Xanh (Mới)', cat: 'CayCoi', colR: 0.42, wind: true, yOff: -0.04 },
      'khom-chuoi': { file: 'banana_clump.glb', h: 4.2, title: 'Khóm Chuối Bãi Bồi (Mới)', cat: 'CayCoi', colR: 0.52, wind: true, yOff: -0.04 },
      'bui-cay-xanh': { file: 'juniper-shrub-v1-lod0.glb', h: 1.45, title: 'Bụi Cây Xanh Bờ Rào (Mới)', cat: 'CayCoi', colR: 0.45, wind: true },

      // Nhóm Mùa Màng, Rau Ngô & Rơm Rạ (Lúa Nước Canvas 2.5D + 5 GLB)
      'khom-lua-chin': { file: 'canvas:paddy-rice-25d', h: 0.88, nonUniformScale: [2.4, 1.0, 2.4], title: 'Khóm Lúa Nước Bắc Bộ Canvas 2.5D (Mới)', cat: 'CayCoi', wind: false },
      'luong-rau': { file: 'tilled-vegetable-bed-v1-lod0.glb', h: 0.28, title: 'Luống Rau Xanh Vườn Làng (Mới)', cat: 'CayCoi', yOff: 0.01 },
      'hang-ngo-xanh': { file: 'young-corn-row-v1-lod0.glb', h: 0.98, title: 'Hàng Ngô Xanh Thẳng Tắp (Mới)', cat: 'CayCoi', yOff: 0.04, wind: true },
      'bo-than-ngo': { file: 'corn-stalk-bundle-v1-lod0.glb', h: 1.72, title: 'Bó Thân Ngô Khô Dựng Sân (Mới)', cat: 'CanhQuan', colR: 0.42 },
      'tham-rom-ra': { file: 'loose-straw-patch-v1-lod0.glb', h: 0.14, title: 'Thảm Rơm Rạ Trải Sân (Mới)', cat: 'CanhQuan', yOff: 0.01 },
      'bu-nhin-rom': { file: 'scarecrow-v1-lod0.glb', h: 1.9, title: 'Bù Nhìn Rơm Canh Đồng (Mới)', cat: 'CanhQuan', colR: 0.35 },

      // Nhóm Hoa Lá, Thảm Cỏ & Thủy Sinh (12 GLB)
      'hoa-sung-ao': { file: 'water-lily-pads-v1-lod0.glb', h: null, title: 'Khóm Hoa Súng Ao Làng (Mới)', cat: 'CayCoi', aquatic: true, aqOff: 0.019 },
      'mang-beo-ao': { file: 'duckweed-patch-v1-lod0.glb', h: null, title: 'Mảng Bèo Tấm / Lục Bình (Mới)', cat: 'CayCoi', aquatic: true, aqOff: 0.014 },
      'cay-doc-mung': { file: 'elephant-ear-plant-v1-lod0.glb', h: 1.12, title: 'Cây Dọc Mùng Bờ Ao (Mới)', cat: 'CayCoi', wind: true, yOff: -0.03 },
      'co-lac-bo-song': { file: 'seagrass-patch-v1-lod0.glb', h: 1.06, title: 'Bụi Cỏ Lác Ven Sông (Mới)', cat: 'CayCoi', wind: true, yOff: -0.04 },
      'cay-chuoi-hoa': { file: 'bird-of-paradise-plant-v1-lod0.glb', h: 1.35, title: 'Khóm Chuối Hoa Cảnh (Mới)', cat: 'CayCoi', wind: true },
      'duong-xi-dong': { file: 'bracken-fern-v1-lod0.glb', h: 0.72, title: 'Khóm Dương Xỉ Đồng Nội (Mới)', cat: 'CayCoi', wind: true },
      'duong-xi-la-dai': { file: 'harts-tongue-fern-v1-lod0.glb', h: 0.58, title: 'Bụi Dương Xỉ Lá Dài (Mới)', cat: 'CayCoi', wind: true },
      'hoa-dai-que': { file: 'wildflower-patch-v1-lod0.glb', h: 0.44, title: 'Khóm Hoa Dại Ven Đường (Mới)', cat: 'CayCoi', wind: true },
      'bui-co-dai': { file: 'meadow-grass-patch-v1-lod0.glb', h: 0.48, title: 'Bụi Cỏ Dại Tự Nhiên (Mới)', cat: 'CayCoi', wind: true },
      'tham-co-ba-la': { file: 'clover-patch-v1-lod0.glb', h: 0.22, title: 'Thảm Cỏ Ba Lá Xanh (Mới)', cat: 'CayCoi' },
      'bui-gai-bo-tuong': { file: 'nettle-clump-v1-lod0.glb', h: 0.65, title: 'Bụi Cây Dại Chân Tường (Mới)', cat: 'CayCoi', wind: true },
      'cum-reu-xanh': { file: 'moss-tufts-v1-lod0.glb', h: 0.16, title: 'Đám Rêu Xanh Cổ Kính (Mới)', cat: 'CayCoi', yOff: 0.005 },

      // Nhóm Đạo Cụ Làng Quê, Gỗ & Phố Chợ (11 GLB)
      'gieng-lang': { file: 'village-well-v1-lod0.glb', h: 1.15, hide: /shingle|oak/i, title: 'Giếng Làng Gạch Đá Cổ (Mới)', cat: 'CanhQuan', colR: 1.5 },
      'hang-rao': { file: 'roundpole-fence-v1-lod0.glb', h: 1.15, title: 'Hàng Rào Cọc Gỗ Quê (Mới)', cat: 'CanhQuan', box: [2.8, 0.35] },
      'sap-hang-cho': { file: 'produce-display-v2-lod0.glb', h: 1.12, title: 'Sạp Nông Sản Phố Chợ (Mới)', cat: 'CanhQuan', box: [2.0, 1.1], yOff: 0.02 },
      'xe-keo': { file: 'laden-wooden-handcart-v1-lod0.glb', h: 1.08, title: 'Xe Kéo Gỗ Chở Hàng (Mới)', cat: 'CanhQuan', box: [1.85, 1.15], yOff: 0.02 },
      'bang-tin-lang': { file: 'frontier-notice-board-v1-lod0.glb', h: 2.15, title: 'Bảng Yết Thị / Hương Ước (Mới)', cat: 'CanhQuan', box: [1.6, 0.6] },
      'mang-nuoc-go': { file: 'frontier-water-trough-v1-lod0.glb', h: 0.65, title: 'Máng Nước Gỗ Chăn Nuôi (Mới)', cat: 'CanhQuan', box: [1.5, 0.65] },
      'dong-cui-kho': { file: 'log-pile-v1-lod0.glb', h: 1.05, title: 'Đống Củi Khô Xếp Gọn (Mới)', cat: 'CanhQuan', box: [1.8, 1.1] },
      'than-go-do': { file: 'fallen-log-v1-lod0.glb', h: 0.68, title: 'Thân Cây Gỗ Đổ Ven Đường (Mới)', cat: 'CanhQuan', box: [2.6, 0.65] },
      'goc-cay-co': { file: 'tree-stump-v1-lod0.glb', h: 0.72, title: 'Gốc Cây Cổ Thụ Cưa Ngang (Mới)', cat: 'CanhQuan', colR: 0.55 },
      'khuc-go-muc': { file: 'rotting-swamp-log-v1-lod0.glb', h: 0.52, title: 'Khúc Gỗ Mục Bến Nước (Mới)', cat: 'CanhQuan', yOff: -0.04 },
      're-cay-bo-nuoc': { file: 'swamp-root-tangle-v1-lod0.glb', h: 0.85, title: 'Chùm Rễ Cây Ngập Nước (Mới)', cat: 'CanhQuan', yOff: -0.04 },

      // Nhóm Đá Tự Nhiên, Kè Ao & Địa Hình (12 GLB)
      'tang-da': { file: 'limestone-boulder-large-v1-lod0.glb', h: 1.45, title: 'Tảng Đá Vôi Lớn (Mới)', cat: 'CanhQuan', colR: 0.9, yOff: -0.05 },
      'tang-da-nho': { file: 'limestone-boulder-small-v1-lod0.glb', h: 0.72, title: 'Tảng Đá Vôi Nhỏ (Mới)', cat: 'CanhQuan', colR: 0.45, yOff: -0.04 },
      'da-cuoi-lon': { file: 'erratic-boulder-v1-lod0.glb', h: 1.35, title: 'Khối Đá Cuội Cổ (Mới)', cat: 'CanhQuan', colR: 0.85, yOff: -0.05 },
      'da-chim-nua': { file: 'half-buried-boulder-v1-lod0.glb', h: 0.82, title: 'Tảng Đá Chìm Ven Đê (Mới)', cat: 'CanhQuan', colR: 0.65, yOff: -0.06 },
      'cum-da-reu': { file: 'mossy-rocks-v1-lod0.glb', h: 0.68, title: 'Cụm Đá Phủ Rêu Xanh (Mới)', cat: 'CanhQuan', colR: 0.6, yOff: -0.04 },
      'mom-da-nho': { file: 'rock-outcrop-v1-lod0.glb', h: 2.15, title: 'Mỏm Đá Lộ Thiên (Mới)', cat: 'CanhQuan', colR: 1.35, yOff: -0.08 },
      'da-ke-ao-a': { file: 'granite-pond-edge-stone-3-v1-lod0.glb', h: 0.42, title: 'Đá Xanh Kè Bờ Ao Mẫu A (Mới)', cat: 'CanhQuan', yOff: -0.04 },
      'da-ke-ao-b': { file: 'granite-pond-edge-stone-4-v1-lod0.glb', h: 0.42, title: 'Đá Xanh Kè Bờ Ao Mẫu B (Mới)', cat: 'CanhQuan', yOff: -0.04 },
      'da-buoc-chan': { file: 'granite-stepping-stone-1-v1-lod0.glb', h: 0.14, title: 'Phiến Đá Bước Dạo Sân Vườn (Mới)', cat: 'CanhQuan', yOff: 0.01 },
      'vach-dat-taluy': { file: 'road-cutting-v1-lod0.glb', h: 2.4, title: 'Bờ Đất Taluy Ven Đường (Mới)', cat: 'CanhQuan', yOff: -0.08 },
      'trien-da-dam': { file: 'scree-slope-v1-lod0.glb', h: 2.6, title: 'Triền Đá Dăm Sườn Đồi (Mới)', cat: 'CanhQuan', yOff: -0.08 },
      'day-nui-xa': { file: 'mountain-ridge-v1-lod0.glb', h: 32.0, title: 'Dãy Núi Đá Vôi Chân Trời (Mới)', cat: 'CanhQuan', yOff: -1.5 },
      'nui-da-voi-thu-hep': { file: 'mountain-ridge-v1-lod0.glb', h: 14.2, nonUniformScale: [0.58, 1.48, 0.50], title: 'Khối Núi Đá Vôi Thung Lũng (Mới)', cat: 'CanhQuan', yOff: -2.4 },

      // Trâu Nước (`domestic-water-buffalo.glb`)
      'trau-nuoc': { file: 'domestic-water-buffalo.glb', h: 1.52, title: 'Trâu Nước Đồng Quê (Mới)', cat: 'NhanVat', colR: 1.05 },

      // Nhóm 9: 27 Tài Nguyên Quét 3D PBR CC0 Trên Mạng (`/models/web/web_*.glb`)
      'web-ban-tra-co': { file: 'web_ban_tra_co.glb', h: 0.52, title: 'Bàn Trà Gỗ Gụ Chạm Cổ (Mới)', cat: 'CanhQuan', box: [0.85, 0.85], yOff: 0.0 },
      'web-ghe-truong-ky': { file: 'web_ghe_truong_ky.glb', h: 1.05, title: 'Ghế Trường Kỷ Gỗ Lim (Mới)', cat: 'CanhQuan', box: [0.65, 0.65], yOff: 0.0 },
      'web-don-go-co': { file: 'web_don_go_co.glb', h: 0.52, title: 'Đôn Gỗ Tròn Kê Chậu / Trà (Mới)', cat: 'CanhQuan', colR: 0.28, yOff: 0.0 },
      'web-binh-phong-go': { file: 'web_binh_phong_go.glb', h: 1.65, title: 'Bình Phong Gỗ Tứ Quý (Mới)', cat: 'CanhQuan', box: [1.3, 0.4], yOff: 0.0 },
      'web-tu-che-co': { file: 'web_tu_che_co.glb', h: 1.85, title: 'Tủ Chè Gỗ Gụ Cổ (Mới)', cat: 'CanhQuan', box: [1.0, 0.55], yOff: 0.0 },
      'web-loc-binh-gom': { file: 'web_loc_binh_gom.glb', h: 0.72, title: 'Lộc Bình Gốm Men Rạn (Mới)', cat: 'CanhQuan', colR: 0.24, yOff: 0.0 },
      'web-noi-dong-co': { file: 'web_noi_dong_co.glb', h: 0.38, title: 'Nồi Đồng Cổ Gia Truyền (Mới)', cat: 'CanhQuan', colR: 0.22, yOff: 0.0 },
      'web-den-long-go': { file: 'web_den_long_go.glb', h: 0.58, title: 'Đèn Lồng Gỗ Cổ Treo Hiên (Mới)', cat: 'CanhQuan', colR: 0.2, yOff: 0.0 },
      'web-den-dau-co': { file: 'web_den_dau_co.glb', h: 0.48, title: 'Đèn Dầu Hoa Kỳ Bằng Đồng (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-nam-ruou-sanh': { file: 'web_nam_ruou_sanh.glb', h: 0.32, title: 'Nậm Rượu Sành Làng Vũ Đại (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-ang-sanh-co': { file: 'web_ang_sanh_co.glb', h: 0.46, title: 'Ang Sành Cổ Đựng Nước (Mới)', cat: 'CanhQuan', colR: 0.35, yOff: 0.0 },
      'web-gau-go-gieng': { file: 'web_gau_go_gieng.glb', h: 0.38, title: 'Gầu Gỗ Múc Nước Giếng Làng (Mới)', cat: 'CanhQuan', colR: 0.22, yOff: 0.0 },
      'web-choi-quet-san': { file: 'web_choi_quet_san.glb', h: 1.25, title: 'Chổi Rễ Quét Sân Gạch (Mới)', cat: 'CanhQuan', colR: 0.2, yOff: 0.0 },
      'web-thang-go-tre': { file: 'web_thang_go_tre.glb', h: 1.75, title: 'Thang Gỗ Dựng Đống Rơm (Mới)', cat: 'CanhQuan', box: [0.85, 0.45], yOff: 0.0 },
      'web-bep-da-ngoai-troi': { file: 'web_bep_da_ngoai_troi.glb', h: 0.36, title: 'Bếp Đá Củi Tro Sân Quê (Mới)', cat: 'CanhQuan', colR: 0.65, yOff: 0.0 },
      'web-thung-may-dan': { file: 'web_thung_may_dan.glb', h: 0.36, title: 'Thúng Mây Tre Đan Thủ Công (Mới)', cat: 'CanhQuan', colR: 0.24, yOff: 0.0 },
      'web-ghe-dai-quan-nuoc': { file: 'web_ghe_dai_quan_nuoc.glb', h: 0.78, title: 'Ghế Gỗ Dài Quán Nước Chè (Mới)', cat: 'CanhQuan', box: [1.15, 0.48], yOff: 0.0 },
      'web-ghe-dau-cho-que': { file: 'web_ghe_dau_cho_que.glb', h: 0.42, title: 'Ghế Đẩu Gỗ Ngồi Quán Chợ (Mới)', cat: 'CanhQuan', colR: 0.26, yOff: 0.0 },
      'web-thung-go-u-mam': { file: 'web_thung_go_u_mam.glb', h: 0.82, title: 'Thùng Gỗ Ủ Tương / Nước Mắm (Mới)', cat: 'CanhQuan', colR: 0.4, yOff: 0.0 },
      'web-kien-go-ben-do': { file: 'web_kien_go_ben_do.glb', h: 0.38, title: 'Kiện Gỗ Chở Hàng Bến Đò (Mới)', cat: 'CanhQuan', box: [0.8, 0.42], yOff: 0.0 },
      'web-ban-go-quan-cho': { file: 'web_ban_go_quan_cho.glb', h: 0.56, title: 'Bàn Gỗ Mộc Hàng Quán Chợ (Mới)', cat: 'CanhQuan', box: [0.9, 0.45], yOff: 0.0 },
      'web-chau-cay-san-gach': { file: 'web_chau_cay_san_gach.glb', h: 0.56, title: 'Chậu Cây Cảnh Đất Nung (Mới)', cat: 'CayCoi', colR: 0.22, wind: true, yOff: 0.0 },
      'web-khom-mon-canh': { file: 'web_khom_mon_canh.glb', h: 0.68, title: 'Khóm Môn Cảnh Vườn Nhà (Mới)', cat: 'CayCoi', wind: true, yOff: -0.02 },
      'web-bui-la-dong': { file: 'web_bui_la_dong.glb', h: 0.65, title: 'Bụi Lá Dong Gói Bánh Chưng (Mới)', cat: 'CayCoi', wind: true, yOff: -0.02 },
      'web-duong-xi-co-thu': { file: 'web_duong_xi_co_thu.glb', h: 0.58, title: 'Khóm Dương Xỉ Xanh Tán Rộng (Mới)', cat: 'CayCoi', wind: true, yOff: -0.02 },
      'web-bui-cay-bui-ram': { file: 'web_bui_cay_bui_ram.glb', h: 0.85, title: 'Bụi Cây Bờ Dậu Tự Nhiên (Mới)', cat: 'CayCoi', wind: true, yOff: -0.02 },
      'web-canh-cui-kho': { file: 'web_canh_cui_kho.glb', h: 0.34, title: 'Cành Củi Khô Bãi Bồi (Mới)', cat: 'CanhQuan', yOff: -0.02 },
      'web-an-thu-co': { file: 'web_an_thu_ba_kien.glb', h: 0.82, title: 'Án Thư Gỗ Lim Chạm Cổ (Mới)', cat: 'CanhQuan', box: [1.35, 0.55], yOff: 0.0 },
      'web-chum-sanh-hien': { file: 'web_chum_sanh_hien.glb', h: 0.62, title: 'Chum Gốm Sành Hứng Nước (Mới)', cat: 'CanhQuan', colR: 0.24, yOff: 0.0 },
      'web-vo-tuong-ban': { file: 'web_vo_tuong_ban.glb', h: 0.44, title: 'Vò Sành Ủ Tương Bần (Mới)', cat: 'CanhQuan', colR: 0.2, yOff: 0.0 },
      'web-met-may-cho': { file: 'web_met_may_cho.glb', h: 0.16, title: 'Mẹt / Rổ Mây Đan Chợ Quê (Mới)', cat: 'CanhQuan', colR: 0.24, yOff: 0.0 },
      'web-bat-go-moc': { file: 'web_bat_go_moc.glb', h: 0.14, title: 'Bát Gỗ Mộc Cổ Truyền (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-khay-go-cham': { file: 'web_khay_go_cham.glb', h: 0.08, title: 'Khay Gỗ Chạm Khắc Cổ (Mới)', cat: 'CanhQuan', colR: 0.18, yOff: 0.0 },
      'web-bo-am-tra-su': { file: 'web_bo_am_tra_su.glb', h: 0.18, title: 'Bộ Ấm Chén Trà Sứ Cổ (Mới)', cat: 'CanhQuan', colR: 0.2, yOff: 0.0 },
      'web-den-cung-dinh-go': { file: 'web_den_cung_dinh_go.glb', h: 0.68, title: 'Đèn Cung Đình Gỗ Chạm (Mới)', cat: 'CanhQuan', colR: 0.25, yOff: 0.0 },
      'web-tu-thap-cham-co': { file: 'web_tu_thap_cham_co.glb', h: 0.78, title: 'Tủ Thấp Gỗ Chạm Cổ (Mới)', cat: 'CanhQuan', box: [0.95, 0.48], yOff: 0.0 },
      'web-chan-den-dong': { file: 'web_chan_den_dong.glb', h: 0.42, title: 'Chân Đèn Đồng Thờ Cổ (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-binh-dong-tho': { file: 'web_binh_dong_tho.glb', h: 0.36, title: 'Bình Hoa Đồng Thờ Cổ (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-binh-gom-men-ngoc': { file: 'web_binh_gom_men_ngoc.glb', h: 0.38, title: 'Bình Gốm Men Ngọc Cổ (Mới)', cat: 'CanhQuan', colR: 0.18, yOff: 0.0 },
      'web-xa-quay-soi-go': { file: 'web_xa_quay_soi_go.glb', h: 0.88, title: 'Xa Quay Sợi Dệt Vải Cổ (Mới)', cat: 'CanhQuan', box: [0.85, 0.45], yOff: 0.0 },
      'web-riu-che-cui': { file: 'web_riu_che_cui.glb', h: 0.44, title: 'Rìu Sắt Cán Gỗ Chẻ Củi (Mới)', cat: 'CanhQuan', colR: 0.18, yOff: 0.0 },
      'web-xeng-lam-vuon': { file: 'web_xeng_lam_vuon.glb', h: 0.96, title: 'Thuổng / Xẻng Sắt Làm Vườn (Mới)', cat: 'CanhQuan', colR: 0.18, yOff: 0.0 },
      'web-binh-tuoi-rau': { file: 'web_binh_tuoi_rau.glb', h: 0.38, title: 'Bình Tưới Rau Thiếc Cổ (Mới)', cat: 'CanhQuan', colR: 0.22, yOff: 0.0 },
      'web-thung-may-sau': { file: 'web_thung_may_sau.glb', h: 0.34, title: 'Thúng Mây Đan Sâu Lòng (Mới)', cat: 'CanhQuan', colR: 0.25, yOff: 0.0 },
      'web-nai-chuoi-chin': { file: 'web_nai_chuoi_chin.glb', h: 0.16, title: 'Nải Chuối Chín Vàng Quê (Mới)', cat: 'CanhQuan', colR: 0.18, yOff: 0.0 },
      'web-chum-vai-thieu': { file: 'web_chum_vai_thieu.glb', h: 0.14, title: 'Chùm Vải Thiều Chín Đỏ (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-qua-chanh-tuoi': { file: 'web_qua_chanh_tuoi.glb', h: 0.1, title: 'Đĩa Chanh Xanh Quán Nước (Mới)', cat: 'CanhQuan', colR: 0.12, yOff: 0.0 },
      'web-cu-hanh-kho': { file: 'web_cu_hanh_kho.glb', h: 0.12, title: 'Củ Hành Khô Chợ Quê (Mới)', cat: 'CanhQuan', colR: 0.14, yOff: 0.0 },
      'web-ghe-xep-go-moc': { file: 'web_ghe_xep_go_moc.glb', h: 0.38, title: 'Ghế Đẩu Xếp Gỗ Mộc (Mới)', cat: 'CanhQuan', colR: 0.24, yOff: 0.0 },
      'web-da-tang-reu-phong': { file: 'web_da_tang_reu_phong.glb', h: 0.76, title: 'Cụm Đá Tảng Rêu Phong Scan (Mới)', cat: 'CanhQuan', colR: 0.68, yOff: -0.05 },
      'web-goc-da-reu-co': { file: 'web_goc_da_reu_co.glb', h: 0.78, title: 'Gốc Cây Cổ Thụ Rêu Mục Scan (Mới)', cat: 'CanhQuan', colR: 0.58, yOff: -0.03 },
      'web-chau-bonsai-co': { file: 'web_chau_bonsai_dat.glb', topFile: 'web_tan_bonsai_xanh.glb', topH: 0.95, topY: 0.34, h: 0.52, title: 'Chậu Bonsai Gốm Đất Nung (Mới)', cat: 'CayCoi', colR: 0.28, wind: true, yOff: 0.0 },
      'web-co-trang-dau': { file: 'web_stork_egret.glb', h: 0.78, title: 'Chim Cò Trắng Đậu Bờ Ao (Mới)', cat: 'NhanVat', colR: 0.2, yOff: 0.0 },
      'web-khoai-lang-que': { file: 'web_khoai_lang_que.glb', h: 0.14, title: 'Củ Khoai Lang Quê Mới Dỡ (Mới)', cat: 'CanhQuan', colR: 0.16, yOff: 0.0 },
      'web-gung-tuoi-cho': { file: 'web_gung_tuoi_cho.glb', h: 0.12, title: 'Nhánh Gừng Tươi Chợ Phiên (Mới)', cat: 'CanhQuan', colR: 0.14, yOff: 0.0 },
      'web-qua-le-que': { file: 'web_qua_le_que.glb', h: 0.14, title: 'Quả Lê / Mắc Cọp Quê (Mới)', cat: 'CanhQuan', colR: 0.15, yOff: 0.0 },
    };
    const spec = ecoSpecs[prefabType];
    if (!spec) return null;

    let obj;
    if (spec.file === 'canvas:paddy-rice-25d') {
      const riceAssets = getVietnameseCanvasRiceAssets(windHook);
      const mesh = new THREE.Mesh(riceAssets.geometry, riceAssets.material);
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      obj = new THREE.Group();
      obj.add(mesh);
    } else {
      obj = await assetManager.createGroundedClone(spec.file, {
        targetHeight: spec.h,
        hideNodePattern: spec.hide || null,
        includeNodePattern: spec.include || null,
      });
    }
    if (spec.topFile) {
      const topPart = await assetManager.createGroundedClone(spec.topFile, {
        targetHeight: spec.topH,
      });
      topPart.position.y = spec.topY ?? 0.32;
      obj.add(topPart);
    }
    if (spec.nonUniformScale && obj.children[0]) {
      obj.children[0].scale.multiply(
        new THREE.Vector3(spec.nonUniformScale[0], spec.nonUniformScale[1], spec.nonUniformScale[2])
      );
    }
    if (spec.wind) {
      obj.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material = child.material.clone();
          windHook(child.material);
        }
      });
    }

    const isAquatic = Boolean(spec.aquatic);
    const aqOff = spec.aqOff ?? 0.016;
    const yOff = spec.yOff ?? -0.02;
    const wy = isAquatic ? computeAquaticSurfaceY(x, z, aqOff) : getTerrainElevation(x, z) + yOff;
    obj.position.set(x, wy, z);
    obj.rotation.y = rotY;
    obj.scale.setScalar(scale);
    root.add(obj);

    const walkableEcoSet = new Set([
      'tang-da',
      'tang-da-nho',
      'da-cuoi-lon',
      'da-chim-nua',
      'cum-da-reu',
      'mom-da-nho',
      'da-ke-ao-a',
      'da-ke-ao-b',
      'da-buoc-chan',
      'vach-dat-taluy',
      'trien-da-dam',
      'than-go-do',
      'goc-cay-co',
      'dong-cui-kho',
    ]);
    const isWalkableRockOrLog = walkableEcoSet.has(prefabType);
    const colTopY = spec.h ? wy + spec.h * scale * 0.85 : 999;

    registry.withOwner(id, () => {
      if (spec.colR) {
        registry.addBoxCollider3D({
          cx: x,
          cz: z,
          minY: wy - 0.2,
          maxY: isWalkableRockOrLog ? wy + (spec.h || 1.0) * scale * 0.55 : colTopY,
          sizeX: spec.colR * 1.85 * scale,
          sizeZ: spec.colR * 1.85 * scale,
          walkableTop: isWalkableRockOrLog,
        });
      }
      if (spec.box) {
        registry.addBoxCollider3D({
          cx: x,
          cz: z,
          minY: wy - 0.2,
          maxY: colTopY,
          sizeX: spec.box[0] * scale,
          sizeZ: spec.box[1] * scale,
          rotY,
          walkableTop: isWalkableRockOrLog || prefabType === 'hang-rao' || prefabType === 'mang-nuoc-go',
        });
      }
    });

    const entry = registry.registerEditableEntity({
      id,
      label: label || spec.title,
      category: spec.cat,
      object3D: obj,
      worldX: x,
      worldY: wy,
      worldZ: z,
      rotY,
      scale,
      autoGround: !isAquatic,
      yOffset: isAquatic ? wy : yOff,
      prefabType,
      isSpawned: true,
      onTransform: isAquatic
        ? (ent) => {
            if (ent.deleted) return;
            const nextY = computeAquaticSurfaceY(ent.x, ent.z, aqOff);
            ent.y = nextY;
            ent.yOffset = nextY;
            obj.position.y = nextY;
          }
        : null,
    });
    if (isWalkableRockOrLog) {
      registry.registerWalkableMesh(id, obj);
    }
    if (prefabType === 'xe-keo') {
      registry.registerDynamicProp(entry, 0.95);
    }
    return entry;
  }

  async function cloneFromInstancedBundle({
    id,
    bundleKey,
    label = null,
    x = 0,
    y = null,
    z = 0,
    rotY = 0,
    scale = 1.0,
  }) {
    const meta = instancedBundles.get(bundleKey);
    if (!meta) return null;
    const obj = await assetManager.createGroundedClone(meta.fileName, {
      targetHeight: meta.opts?.targetHeight || null,
      hideNodePattern: meta.opts?.hideNodePattern || null,
      includeNodePattern: meta.opts?.includeNodePattern || null,
    });
    const yOff = meta.yOffset ?? -0.02;
    const wy = Number.isFinite(y)
      ? y
      : meta.autoGround
        ? getTerrainElevation(x, z) + yOff
        : yOff;
    obj.position.set(x, wy, z);
    obj.rotation.y = rotY;
    obj.scale.setScalar(scale);
    root.add(obj);

    const entry = registry.registerEditableEntity({
      id,
      label: label || `${meta.label} (Nhân bản)`,
      category: meta.category || 'CayCoi',
      object3D: obj,
      worldX: x,
      worldY: wy,
      worldZ: z,
      rotY,
      scale,
      autoGround: meta.autoGround,
      yOffset: meta.autoGround ? wy - getTerrainElevation(x, z) : wy,
      prefabType: `clone-inst:${bundleKey}`,
      isSpawned: true,
    });
    return entry;
  }

  const rawSpawn = spawnEcosystemPrefab;
  async function wrappedSpawnEcosystemPrefab(opts) {
    const entry = await rawSpawn(opts);
    if (entry?.object3D) bindVolumetricFogToScene(entry.object3D);
    return entry;
  }

  const rawClone = cloneFromInstancedBundle;
  async function wrappedCloneFromInstancedBundle(opts) {
    const entry = await rawClone(opts);
    if (entry?.object3D) bindVolumetricFogToScene(entry.object3D);
    return entry;
  }

  return {
    spawnEcosystemPrefab: wrappedSpawnEcosystemPrefab,
    cloneFromInstancedBundle: wrappedCloneFromInstancedBundle,
  };
}
