import * as THREE from 'three';
import {
  VILLAGE_PONDS,
  WATER_LEVEL_RIVER,
  WATER_LEVEL_POND,
  getTerrainElevation,
} from '../../config/villageConfig.js';
import {
  addContactAoDecal,
  addDampSplashDecal,
  createVietnameseOilLamp,
  createGoldenHaystack,
  createSampanBoat,
} from './archMaterialEnhancers.js';

export function createArchitecturePrefabSpawner({
  root,
  mats,
  registry,
  assetManager,
  customBlenderProtos,
  riverBoats,
  goldenStrawMat,
  dryBambooMat,
  marketThatchMat,
  applyAncientGateMaterials,
  buildHollowHouse,
  spawnBrickPillarGate,
  spawnSingleArecaPalm,
  addMarketStallStructure,
  populateMarketStallWares,
  createPaddyDryingMatMesh,
  createWatchpostMesh,
  addLocalWallCollider,
  addLocalFloorSlab,
  addLocalFootprint,
}) {
  /**
   * Spawns a brand-new Architectural or Scenic Prefab anywhere on the map (for Sa Bàn 3D Asset Palette & saved layout reload).
   */
  async function spawnArchitecturePrefab({
    id,
    prefabType,
    label = null,
    x = 0,
    z = 0,
    rotY = 0,
    scale = 1.0,
  }) {
    if (prefabType === 'nha-vach-dat') {
      const res = buildHollowHouse({
        id,
        label: label || 'Nhà Vách Đất Mái Ngói (Mới)',
        x,
        z,
        rotY,
        w: 6.0,
        scale: scale || 1.08,
        isTiled: false,
        isSpawned: true,
      });
      return res.entry;
    }
    if (prefabType === 'nha-gach-3gian') {
      const res = buildHollowHouse({
        id,
        label: label || 'Nhà Ngói Gạch Chính 3 Gian (Mới)',
        x,
        z,
        rotY,
        w: 6.8,
        scale: scale || 1.12,
        isTiled: true,
        isSpawned: true,
      });
      return res.entry;
    }
    if (prefabType === 'nha-ngang-bep') {
      const res = buildHollowHouse({
        id,
        label: label || 'Nhà Ngang Bếp Gạch Cổ (Mới)',
        x,
        z,
        rotY,
        w: 5.4,
        scale: scale || 1.08,
        isTiled: true,
        isSideWing: true,
        isSpawned: true,
      });
      return res.entry;
    }

    if (prefabType === 'cong-go-2-canh') {
      const ent = spawnBrickPillarGate(
        id,
        label || 'Cổng Nhà Vôi & 2 Cánh Gỗ (Mới)',
        x,
        z,
        rotY,
        scale || 0.94,
        { initiallyOpen: false }
      );
      if (ent) ent.isSpawned = true;
      return ent;
    }
    if (prefabType === 'cay-cau-don-a' || prefabType === 'cay-cau-don-b' || prefabType === 'cay-cau-don-c') {
      const vIdx = prefabType === 'cay-cau-don-b' ? 1 : prefabType === 'cay-cau-don-c' ? 2 : 0;
      const vLabel =
        vIdx === 1
          ? 'Cây Cau Đơn Nghiêng Có Quả (Mới)'
          : vIdx === 2
            ? 'Cây Cau Đơn Vươn Cao (Mới)'
            : 'Cây Cau Đơn Dáng Thẳng (Mới)';
      const ent = spawnSingleArecaPalm(id, label || vLabel, x, z, rotY, scale || 1.0, vIdx);
      if (ent) ent.isSpawned = true;
      return ent;
    }

    const gy = getTerrainElevation(x, z);
    const grp = new THREE.Group();
    grp.position.set(x, gy, z);
    grp.rotation.y = rotY;
    grp.scale.setScalar(scale);
    root.add(grp);

    let defaultTitle = label || 'Công Trình Mới';
    let category = 'KienTruc';
    let autoGround = true;
    let yOff = 0.0;
    let onTransformHook = null;
    let spawnedGlbProto = null;

    if (prefabType === 'tuong-voi-bac-bo' || prefabType === 'tuong-voi-thap') {
      const isLow = prefabType === 'tuong-voi-thap';
      defaultTitle = label || (isLow ? 'Đoạn Tường Vôi Thấp (Mới)' : 'Đoạn Tường Gạch Trát Vôi Cổ (Mới)');
      category = 'CanhQuan';
      const segLen = isLow ? 3.6 : 3.8;
      const wH = isLow ? 1.16 : 1.54;
      const wT = isLow ? 0.30 : 0.36;
      const wMat = mats.limePlasterWallMat || mats.plasterWallMat;
      const bodyGeo = new THREE.BoxGeometry(segLen, wH + 0.14, wT, 6, 4, 1);
      const bPos = bodyGeo.attributes.position;
      const bCol = new Float32Array(bPos.count * 3);
      for (let i = 0; i < bPos.count; i++) {
        const hNorm = Math.max(0, Math.min(1, (bPos.getY(i) + (wH + 0.14) * 0.5) / (wH + 0.14)));
        bCol[i * 3] = hNorm;
        bCol[i * 3 + 1] = hNorm;
        bCol[i * 3 + 2] = hNorm;
      }
      bodyGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
      const bodyMesh = new THREE.Mesh(bodyGeo, wMat);
      bodyMesh.position.y = wH * 0.5 - 0.07;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      grp.add(bodyMesh);

      const copeMesh = new THREE.Mesh(
        new THREE.BoxGeometry(segLen + 0.08, 0.09, wT + 0.12),
        mats.roofTileMat
      );
      copeMesh.position.y = wH + 0.03;
      copeMesh.castShadow = true;
      copeMesh.receiveShadow = true;
      grp.add(copeMesh);

      registry.withOwner(id, () =>
        registry.addBoxCollider3D({
          cx: x,
          cz: z,
          minY: gy - 0.15,
          maxY: gy + (wH + 0.08) * scale,
          sizeX: segLen * scale,
          sizeZ: (wT + 0.08) * scale,
          rotY,
          walkableTop: isLow,
        })
      );
    } else if (prefabType === 'rao-tre-don') {
      defaultTitle = label || 'Mảng Hàng Rào Tre Đan (Mới)';
      category = 'CanhQuan';
      const fenceProto =
        customBlenderProtos.hangRaoTre ||
        (assetManager ? (await assetManager.loadCustomModel('/models/custom/hang_rao_tre_vuon.glb'))?.scene : null);
      if (fenceProto) {
        grp.add(fenceProto.clone(true));
      }
      registry.withOwner(id, () =>
        addLocalWallCollider(registry, x, z, rotY, 0, 0, 3.0, 0.24, scale)
      );
    } else if (prefabType === 'cong-khung-voi') {
      defaultTitle = label || 'Khung Cổng Ngõ Gạch Vôi Mái Ngói (Mới)';
      const frameProto =
        customBlenderProtos.congNgoKhung ||
        (assetManager ? applyAncientGateMaterials((await assetManager.loadCustomModel('/models/custom/cong_ngo_khung_bac_bo.glb'))?.scene) : null);
      if (frameProto) {
        grp.add(frameProto.clone(true));
      }
      addContactAoDecal(grp, 6.4, 2.0, 0.015, 0.42);
      registry.withOwner(id, () => {
        addLocalWallCollider(registry, x, z, rotY, -2.22, 0, 1.8, 0.52, scale);
        addLocalWallCollider(registry, x, z, rotY, 2.22, 0, 1.8, 0.52, scale);
      });
    } else if (prefabType === 'canh-cong-go-le') {
      defaultTitle = label || 'Cánh Cổng Gỗ Chấn Song Đơn (Mới)';
      category = 'CanhQuan';
      const leafProto =
        customBlenderProtos.canhCongGo ||
        (assetManager ? applyAncientGateMaterials((await assetManager.loadCustomModel('/models/custom/canh_cong_go_bac_bo.glb'))?.scene) : null);
      if (leafProto) {
        grp.add(leafProto.clone(true));
      }
      registry.withOwner(id, () =>
        addLocalWallCollider(registry, x, z, rotY, 0.6, 0, 1.22, 0.16, scale)
      );
    } else if (
      prefabType === 'chum-nuoc-gao-dua' ||
      prefabType === 'nia-ro-choi-rom' ||
      prefabType === 'bo-cui-bep' ||
      prefabType === 'chong-tre-hien'
    ) {
      category = 'CanhQuan';
      const propSpecs = {
        'chum-nuoc-gao-dua': { key: 'chumNuocGaoDua', url: '/models/custom/cum_chum_nuoc_gao_dua.glb', title: 'Chum Sành Nước Mưa & Gáo Dừa (Mới)', damp: true, colR: 0.46 },
        'nia-ro-choi-rom': { key: 'niaRoChoiRom', url: '/models/custom/cum_nia_ro_choi_rom.glb', title: 'Cụm Nia Tre, Rổ Đan & Chổi Rơm (Mới)', damp: false, colR: 0.25 },
        'bo-cui-bep': { key: 'boCuiBep', url: '/models/custom/bo_cui_ke_gach_bep.glb', title: 'Bó Củi Khô Kê Gạch Hiên Bếp (Mới)', damp: false, box: [1.15, 0.58] },
        'chong-tre-hien': { key: 'chongTre', url: '/models/custom/chong_tre_hien_nha.glb', title: 'Chõng Tre Mộc Đặt Hiên Nhà (Mới)', damp: false, walkableBox: [1.92, 0.94, 0.46] },
      };
      const ps = propSpecs[prefabType];
      defaultTitle = label || ps.title;
      const proto =
        customBlenderProtos[ps.key] ||
        (assetManager ? (await assetManager.loadCustomModel(ps.url))?.scene : null);
      if (proto) {
        grp.add(proto.clone(true));
      }
      if (ps.damp) addDampSplashDecal(grp, 1.45, 1.45, 0.016, 0.56);
      else addContactAoDecal(grp, 1.35, 1.2, 0.014, 0.36);
      registry.withOwner(id, () => {
        if (ps.colR) registry.addCircleCollider(x, z, ps.colR * scale);
        if (ps.box) addLocalWallCollider(registry, x, z, rotY, 0, 0, ps.box[0], ps.box[1], scale);
        if (ps.walkableBox) {
          registry.addBoxCollider3D({
            cx: x,
            cz: z,
            minY: gy - 0.1,
            maxY: gy + ps.walkableBox[2] * scale,
            sizeX: ps.walkableBox[0] * scale,
            sizeZ: ps.walkableBox[1] * scale,
            rotY,
            walkableTop: true,
          });
        }
      });
    } else if (
      prefabType === 'tam-quan-ba-kien' ||
      prefabType === 'tru-bieu-nghi-mon' ||
      prefabType === 'bon-cay-da-co' ||
      prefabType === 'chieu-coi-phoi-thoc'
    ) {
      const extraCustomSpecs = {
        'tam-quan-ba-kien': { key: 'tamQuan', url: '/models/custom/tam_quan_ba_kien_co.glb', title: 'Cổng Tam Quan 8 Mái Cổ (Mới)', cat: 'KienTruc', pillars: true },
        'tru-bieu-nghi-mon': { key: 'truBieu', url: '/models/custom/tru_bieu_nghi_mon_dinh.glb', title: 'Trụ Biểu Đá Xanh Nghi Môn (Mới)', cat: 'KienTruc', box: [0.88, 0.88] },
        'bon-cay-da-co': { key: 'bonCayDa', url: '/models/custom/bon_cay_da_bat_giac_co.glb', title: 'Bồn Gạch Bát Giác Cổ (Mới)', cat: 'CanhQuan', colR: 3.1 },
        'chieu-coi-phoi-thoc': { key: 'chieuThoc', url: '/models/custom/chieu_coi_phoi_thoc.glb', title: 'Chiếu Cói Trải Sân Phơi Thóc (Mới)', cat: 'CanhQuan', yLift: 0.02 },
      };
      const es = extraCustomSpecs[prefabType];
      defaultTitle = label || es.title;
      category = es.cat;
      if (es.yLift) {
        yOff = es.yLift;
        grp.position.y = gy + yOff;
      }
      const proto =
        customBlenderProtos[es.key] ||
        (assetManager ? (await assetManager.loadCustomModel(es.url))?.scene : null);
      if (proto) {
        grp.add(proto.clone(true));
      }
      registry.withOwner(id, () => {
        if (es.pillars) {
          addLocalWallCollider(registry, x, z, rotY, -3.4, 0, 2.2, 1.3, scale);
          addLocalWallCollider(registry, x, z, rotY, 3.4, 0, 2.2, 1.3, scale);
        }
        if (es.box) addLocalWallCollider(registry, x, z, rotY, 0, 0, es.box[0], es.box[1], scale);
        if (es.colR) registry.addCircleCollider(x, z, es.colR * scale);
      });
    } else if (prefabType === 'dong-rom') {
      defaultTitle = label || 'Đống Rơm Vàng (Mới)';
      category = 'CanhQuan';
      grp.add(createGoldenHaystack(goldenStrawMat, dryBambooMat, 1.0, customBlenderProtos.cayRom));
      registry.withOwner(id, () => registry.addCircleCollider(x, z, 1.45 * scale));
    } else if (prefabType === 'do-nan') {
      defaultTitle = label || 'Đò Nan Sông Châu Giang (Mới)';
      category = 'CanhQuan';
      autoGround = false;
      const computeBoatY = (bx, bz) => {
        for (const p of VILLAGE_PONDS) {
          if (p.cx > -500 && Math.hypot((bx - p.cx) / p.rx, (bz - p.cz) / p.rz) < 1.08) {
            return (p.waterY ?? WATER_LEVEL_POND) + 0.04;
          }
        }
        const ty = getTerrainElevation(bx, bz);
        return ty < WATER_LEVEL_RIVER + 0.12 ? WATER_LEVEL_RIVER + 0.05 : ty + 0.03;
      };
      yOff = computeBoatY(x, z);
      grp.position.y = yOff;
      grp.add(
        createSampanBoat(
          mats.ironwoodMat,
          marketThatchMat,
          0.98,
          mats.woodPlanksMat,
          customBlenderProtos.doNan
        )
      );
      onTransformHook = (ent) => {
        if (ent.deleted) return;
        const nextY = computeBoatY(ent.x, ent.z);
        ent.y = nextY;
        ent.yOffset = nextY;
        grp.position.y = nextY;
      };
    } else if (prefabType === 'leu-cho') {
      defaultTitle = label || 'Lều Chợ Quê Mái Tranh (Mới)';
      addMarketStallStructure(grp, 0.98, 0.98, 0.98, dryBambooMat);
      populateMarketStallWares(grp, Math.floor(Math.abs(x + z)));
      registry.withOwner(id, () =>
        registry.addBoxCollider3D({
          cx: x,
          cz: z,
          minY: gy - 0.1,
          maxY: gy + 0.54 * scale,
          sizeX: 2.7 * scale,
          sizeZ: 1.15 * scale,
          rotY,
          walkableTop: true,
        })
      );
    } else if (prefabType === 'tuong-gach') {
      defaultTitle = label || 'Đoạn Tường Gạch Cổ (Mới)';
      category = 'CanhQuan';
      const wm = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.68, 0.36), mats.redBrickWallMat);
      wm.position.y = 0.84;
      wm.castShadow = true;
      grp.add(wm);
      registry.withOwner(id, () =>
        registry.addBoxCollider3D({
          cx: x,
          cz: z,
          minY: gy - 0.1,
          maxY: gy + 1.68 * scale,
          sizeX: 6.5 * scale,
          sizeZ: 0.44 * scale,
          rotY,
          walkableTop: true,
        })
      );
    } else if (prefabType === 'cong-tru-gach') {
      defaultTitle = label || 'Cổng Trụ Biểu Gạch Cổ (Mới)';
      if (customBlenderProtos.congNgo) {
        grp.add(customBlenderProtos.congNgo.clone(true));
      } else {
        for (const sx of [-1.65, 1.65]) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.56, 3.3, 0.56), mats.redBrickWallMat);
          col.position.set(sx, 1.65, 0);
          col.castShadow = true;
          grp.add(col);
          const cap = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.74), mats.bluestoneMat);
          cap.position.set(sx, 3.42, 0);
          grp.add(cap);
          const lotus = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mats.bluestoneMat);
          lotus.position.set(sx, 3.72, 0);
          grp.add(lotus);
          const wing = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.65, 0.36), mats.redBrickWallMat);
          wing.position.set(sx + Math.sign(sx) * 0.95, 0.82, 0);
          wing.castShadow = true;
          grp.add(wing);
        }
      }
      registry.withOwner(id, () => {
        addLocalWallCollider(registry, x, z, rotY, -2.25, 0, 1.85, 0.55, scale);
        addLocalWallCollider(registry, x, z, rotY, 2.25, 0, 1.85, 0.55, scale);
      });
    } else if (prefabType === 'san-gach-do') {
      defaultTitle = label || 'Nền Sân Gạch Đỏ Phơi Thóc (Mới)';
      category = 'CanhQuan';
      const slab = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.56, 7.6), mats.courtyardBrickMat);
      slab.position.y = -0.14;
      slab.receiveShadow = true;
      grp.add(slab);
      const grainMat = new THREE.MeshStandardMaterial({ color: 0xdab248, roughness: 0.86 });
      const grain = createPaddyDryingMatMesh(4.8, 3.6, grainMat);
      grain.position.set(0, 0.142, 0);
      grp.add(grain);
      registry.withOwner(id, () => {
        addLocalFloorSlab(registry, x, z, rotY, 0, 0, 9.6, 7.6, gy + 0.14 * scale, scale);
        addLocalFootprint(registry, x, z, rotY, 0, 0, 9.8, 7.8, 'courtyard', scale);
      });
    } else if (prefabType === 'ben-da-song') {
      defaultTitle = label || 'Bậc Đá Xanh Bến Nước (Mới)';
      category = 'CanhQuan';
      if (customBlenderProtos.benDa) {
        const dockClone = customBlenderProtos.benDa.clone(true);
        dockClone.scale.set(4.2 / 4.76, 1.0, 1.0);
        grp.add(dockClone);
      } else {
        for (let s = 0; s < 5; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(4.2, 0.24, 0.68),
            mats.bluestoneMat
          );
          step.position.set(0, 0.12 - s * 0.18, s * 0.64);
          step.receiveShadow = true;
          step.castShadow = true;
          grp.add(step);
        }
        for (const px of [-2.15, 2.15]) {
          const bollard = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.13, 0.95, 8),
            mats.bluestoneMat
          );
          bollard.position.set(px, 0.35, 0.2);
          grp.add(bollard);
        }
      }
      registry.withOwner(id, () => {
        addLocalFloorSlab(registry, x, z, rotY, 0, 1.2, 4.2, 3.4, gy + 0.18 * scale, scale);
      });
    } else if (prefabType === 'cau-ao-tre') {
      defaultTitle = label || 'Cầu Ao Tre Bắc Bộ (Mới)';
      category = 'CanhQuan';
      if (customBlenderProtos.cauAo) {
        const cauClone = customBlenderProtos.cauAo.clone(true);
        cauClone.position.set(-2.05, 0.2, 0);
        grp.add(cauClone);
      } else {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.1, 1.15), dryBambooMat);
        deck.position.set(0, 0.24, 0);
        deck.castShadow = true;
        deck.receiveShadow = true;
        grp.add(deck);
        for (const lx of [-1.8, -0.6, 0.6, 1.8]) {
          for (const lz of [-0.46, 0.46]) {
            const stilt = new THREE.Mesh(
              new THREE.CylinderGeometry(0.05, 0.055, 1.85, 6),
              dryBambooMat
            );
            stilt.position.set(lx, -0.55, lz);
            grp.add(stilt);
          }
        }
        const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 4.4, 6), dryBambooMat);
        rail.rotation.z = Math.PI * 0.5;
        rail.position.set(0, 1.02, -0.48);
        grp.add(rail);
        for (const rx of [-1.8, 0, 1.8]) {
          const rPost = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 6), dryBambooMat);
          rPost.position.set(rx, 0.64, -0.48);
          grp.add(rPost);
        }
      }
      registry.withOwner(id, () => {
        addLocalFloorSlab(registry, x, z, rotY, 0, 0, 4.5, 1.25, gy + 0.28 * scale, scale);
      });
    } else if (prefabType === 'diem-canh') {
      defaultTitle = label || 'Điếm Canh Tuần Đinh (Mới)';
      grp.add(createWatchpostMesh());
      grp.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(1.38, 1.96, 1.24), 2.3, 14));
      registry.withOwner(id, () => {
        addLocalFloorSlab(registry, x, z, rotY, 0, 0, 3.6, 3.0, gy + 0.28 * scale, scale);
        addLocalWallCollider(registry, x, z, rotY, 0, -1.28, 3.35, 0.28, scale);
        addLocalWallCollider(registry, x, z, rotY, -1.58, 0, 0.28, 2.6, scale);
        addLocalWallCollider(registry, x, z, rotY, 1.58, 0, 0.28, 2.6, scale);
      });
    } else if (prefabType === 'binh-phong-da') {
      defaultTitle = label || 'Bình Phong Cuốn Thư Gạch Đá Cổ (Mới)';
      if (customBlenderProtos.binhPhongDa) {
        grp.add(customBlenderProtos.binhPhongDa.clone(true));
      } else {
        const m = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.1, 0.42), mats.redBrickWallMat);
        m.position.y = 1.05;
        grp.add(m);
      }
      addContactAoDecal(grp, 3.8, 1.4, 0.016, 0.42);
      registry.withOwner(id, () =>
        addLocalWallCollider(registry, x, z, rotY, 0, 0, 3.1, 0.62, scale)
      );
    } else if (prefabType === 'be-nuoc-mua') {
      defaultTitle = label || 'Bể Nước Mưa Xây Gạch Vôi Cổ (Mới)';
      category = 'CanhQuan';
      if (customBlenderProtos.beNuocMua) {
        grp.add(customBlenderProtos.beNuocMua.clone(true));
      } else {
        const m = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.08, 1.15), mats.redBrickWallMat);
        m.position.y = 0.54;
        grp.add(m);
      }
      addContactAoDecal(grp, 2.3, 1.8, 0.016, 0.42);
      registry.withOwner(id, () =>
        addLocalWallCollider(registry, x, z, rotY, 0, 0, 1.72, 1.24, scale)
      );
    } else if (prefabType === 'gian-bau-tre') {
      defaultTitle = label || 'Giàn Bầu Nậm Khung Tre Quê (Mới)';
      category = 'CayCoi';
      if (customBlenderProtos.gianBauTre) {
        grp.add(customBlenderProtos.gianBauTre.clone(true));
      }
      addContactAoDecal(grp, 3.6, 2.6, 0.014, 0.32);
    } else if (prefabType === 'cay-cau-trau') {
      defaultTitle = label || 'Cụm Cây Cau & Dây Trầu Không (Mới)';
      category = 'CayCoi';
      if (customBlenderProtos.cayCau) {
        grp.add(customBlenderProtos.cayCau.clone(true));
      }
      addContactAoDecal(grp, 1.9, 1.9, 0.015, 0.34);
      registry.withOwner(id, () => registry.addCircleCollider(x, z, 0.28 * scale));
    } else if (prefabType === 'den-dau-cot') {
      defaultTitle = label || 'Trụ Đèn Dầu Thắp Sáng (Mới)';
      category = 'CanhQuan';
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.55, 8), mats.ironwoodMat);
      post.position.y = 1.27;
      post.castShadow = true;
      grp.add(post);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.07), mats.ironwoodMat);
      arm.position.set(0.26, 2.45, 0);
      grp.add(arm);
      grp.add(createVietnameseOilLamp(mats, registry, new THREE.Vector3(0.52, 2.15, 0), 2.4, 15));
      registry.withOwner(id, () => registry.addCircleCollider(x, z, 0.25 * scale));
    } else if (assetManager) {
      const customGlbMap = {
        'dinh-lang': { url: '/models/dinh_lang_vu_dai_co.glb', title: 'Đình Làng Vũ Đại (Bản Sao)', box: [14.0, 10.5] },
        'nha-ba-kien': { url: '/models/nha_ba_kien_dai_hoang.glb', title: 'Nhà Bá Kiến (Bản Sao)', box: [9.2, 5.8] },
        'cong-lang': { url: '/models/cong_lang_cay_da_co.glb', title: 'Cổng Làng Cây Đa (Bản Sao)', box: [6.4, 2.6] },
        'mieu-gach-co': { url: '/models/ancient_brick_shrine.glb', title: 'Miếu Gạch Cổ Rêu Phong (Mới)', box: [9.8, 4.4] },
        'lo-gach-cu': { url: '/models/lo_gach_cu_dai_hoang.glb', title: 'Lò Gạch Cũ (Bản Sao)', box: [8.6, 8.6] },
        'lo-gach-dong-lua': { url: '/models/lo_gach_dong_lua_cau_go.glb', title: 'Lò Gạch Đồng Lúa (Bản Sao)', box: [4.8, 4.8] },
      };
      const spec = customGlbMap[prefabType];
      if (spec) {
        defaultTitle = label || spec.title;
        const gltf = await assetManager.loadCustomModel(spec.url);
        spawnedGlbProto = gltf.scene;
        grp.add(gltf.scene.clone(true));
        if (prefabType !== 'cong-lang' && prefabType !== 'mieu-gach-co') {
          registry.withOwner(id, () =>
            addLocalWallCollider(registry, x, z, rotY, 0, 0, spec.box[0] * 0.55, spec.box[1] * 0.55, scale)
          );
        }
      }
    }

    const entry = registry.registerEditableEntity({
      id,
      label: defaultTitle,
      category,
      object3D: grp,
      worldX: x,
      worldY: autoGround ? gy + yOff : yOff,
      worldZ: z,
      rotY,
      scale,
      autoGround,
      yOffset: yOff,
      prefabType,
      isSpawned: true,
      onTransform: onTransformHook,
    });
    if (spawnedGlbProto) {
      registry.registerWalkableMesh(id, grp, spawnedGlbProto);
    }
    if (prefabType === 'do-nan') {
      const phase = riverBoats.length * 0.8;
      riverBoats.push({ mesh: grp, baseY: yOff, phase, entry });
      registry.registerBoat({ id, mesh: grp, entry, phase });
    }
    return entry;
  }
  return spawnArchitecturePrefab;
}
