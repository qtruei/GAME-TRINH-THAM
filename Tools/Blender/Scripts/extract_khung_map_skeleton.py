"""
Read-only skeleton extractor for `khung map/Lang_Vu_Dai_Reality.blend1`.
Exports exact `231x196` terrain heightfield, peninsula mask, C-shaped Sông Châu Giang ribbon,
4 village ponds, brick road ribbons, and all 6-zone architectural/landscape anchor coordinates
into `wwwroot/js/config/khungMapSkeletonData.js`.
"""
import base64
import json
import math
import struct
from collections import defaultdict
import bpy
import mathutils


def cluster_points(pts, radius=5.0):
    clusters = []
    for p in pts:
        placed = False
        for cl in clusters:
            if math.hypot(p[0] - cl[0][0], p[2] - cl[0][2]) < radius:
                cl.append(p)
                placed = True
                break
        if not placed:
            clusters.append([p])
    result = []
    for cl in clusters:
        n = len(cl)
        result.append({
            "x": round(sum(it[0] for it in cl) / n, 2),
            "y": round(sum(it[1] for it in cl) / n, 2),
            "z": round(sum(it[2] for it in cl) / n, 2),
            "count": n,
        })
    return result


def main():
    # -------------------------------------------------------------------------
    # 1. Exact 231 x 196 Terrain Heightfield + Peninsula Material Mask
    # -------------------------------------------------------------------------
    t_obj = bpy.data.objects["Terrain_LangVuDai"]
    tmw = t_obj.matrix_world
    t_mesh = t_obj.data
    verts_w = [tmw @ v.co for v in t_mesh.vertices]

    xs = sorted(list(set(round(v.x, 3) for v in verts_w)))
    # Three.js Z = -Blender Y
    zs = sorted(list(set(round(-v.y, 3) for v in verts_w)))
    nx = len(xs)
    nz = len(zs)
    x_index = {val: i for i, val in enumerate(xs)}
    z_index = {val: i for i, val in enumerate(zs)}

    # Determine vertex material (1 = Mat_Village_Ground, 0 = Mat_Rice_Paddies)
    vert_village_votes = defaultdict(int)
    vert_total_votes = defaultdict(int)
    for poly in t_mesh.polygons:
        mname = (
            t_obj.material_slots[poly.material_index].material.name
            if poly.material_index < len(t_obj.material_slots)
            and t_obj.material_slots[poly.material_index].material
            else ""
        )
        is_vil = 1 if "Village_Ground" in mname else 0
        for vi in poly.vertices:
            vert_village_votes[vi] += is_vil
            vert_total_votes[vi] += 1

    heights_mm = [0] * (nx * nz)
    mask_u8 = [0] * (nx * nz)

    for vi, vw in enumerate(verts_w):
        ix = x_index[round(vw.x, 3)]
        iz = z_index[round(-vw.y, 3)]
        idx = iz * nx + ix
        # Store height in millimeters as signed Int16 (-32.7m .. +32.7m)
        heights_mm[idx] = max(-32000, min(32000, int(round(vw.z * 1000.0))))
        tot = vert_total_votes[vi]
        frac = (vert_village_votes[vi] / tot) if tot > 0 else 0.0
        mask_u8[idx] = int(round(frac * 255.0))

    height_bytes = struct.pack(f"<{len(heights_mm)}h", *heights_mm)
    mask_bytes = bytes(mask_u8)

    terrain_meta = {
        "nx": nx,
        "nz": nz,
        "minX": xs[0],
        "maxX": xs[-1],
        "minZ": zs[0],
        "maxZ": zs[-1],
        "heightsB64": base64.b64encode(height_bytes).decode("ascii"),
        "maskB64": base64.b64encode(mask_bytes).decode("ascii"),
    }

    # -------------------------------------------------------------------------
    # 2. Exact Sông Châu Giang Ribbon (`Song_Chau_Giang_Water`, 5 verts/row)
    # -------------------------------------------------------------------------
    r_obj = bpy.data.objects["Song_Chau_Giang_Water"]
    rmw = r_obj.matrix_world
    rv = [rmw @ v.co for v in r_obj.data.vertices]
    n_rows = len(rv) // 5
    river_samples = []
    for i in range(n_rows):
        left = rv[i * 5]
        mid = rv[i * 5 + 2]
        right = rv[i * 5 + 4]
        sx = round(mid.x, 2)
        sz = round(-mid.y, 2)
        if abs(sx) <= 235 and abs(sz) <= 235:
            river_samples.append({
                "x": sx,
                "z": sz,
                "y": round(mid.z, 3),
                "halfWidth": round((left - right).length * 0.5, 2),
            })

    # -------------------------------------------------------------------------
    # 3. Exact 4 Village Ponds (`Village_Ponds_Water`)
    # -------------------------------------------------------------------------
    p_obj = bpy.data.objects["Village_Ponds_Water"]
    pmw = p_obj.matrix_world
    pv = [pmw @ v.co for v in p_obj.data.vertices]
    ponds = []
    for i in range(len(pv) // 33):
        chunk = pv[i * 33 : (i + 1) * 33]
        pxs = [p.x for p in chunk]
        pzs = [-p.y for p in chunk]
        pys = [p.z for p in chunk]
        ponds.append({
            "cx": round((min(pxs) + max(pxs)) * 0.5, 2),
            "cz": round((min(pzs) + max(pzs)) * 0.5, 2),
            "rx": round((max(pxs) - min(pxs)) * 0.5, 2),
            "rz": round((max(pzs) - min(pzs)) * 0.5, 2),
            "waterY": round(sum(pys) / len(pys), 3),
        })

    # -------------------------------------------------------------------------
    # 4. Exact 5 Brick Road Ribbons (`Village_Brick_Roads`)
    # -------------------------------------------------------------------------
    rd_obj = bpy.data.objects["Village_Brick_Roads"]
    rdmw = rd_obj.matrix_world
    rdv = [rdmw @ v.co for v in rd_obj.data.vertices]
    adj = defaultdict(list)
    for e in rd_obj.data.edges:
        adj[e.vertices[0]].append(e.vertices[1])
        adj[e.vertices[1]].append(e.vertices[0])
    vis = set()
    raw_roads = []
    for start in range(len(rdv)):
        if start in vis:
            continue
        comp = []
        st = [start]
        vis.add(start)
        while st:
            c = st.pop()
            comp.append(c)
            for nb in adj[c]:
                if nb not in vis:
                    vis.add(nb)
                    st.append(nb)
        comp.sort()
        rows = len(comp) // 5
        pts = []
        widths = []
        for r in range(rows):
            v0 = rdv[comp[r * 5]]
            vm = rdv[comp[r * 5 + 2]]
            v4 = rdv[comp[r * 5 + 4]]
            # Subsample dense 51-row ribbons every 3rd vertex (keeping endpoints) so Sa Bàn 3D handles stay clean
            if r == 0 or r == rows - 1 or (rows <= 16 and r % 2 == 0) or (rows > 16 and r % 3 == 0):
                pts.append([round(vm.x, 2), round(-vm.y, 2)])
            widths.append((v0 - v4).length)
        raw_roads.append({
            "width": round(sum(widths) / max(1, len(widths)), 2),
            "points": pts,
        })

    roads_dict = {
        "westMainBrickRoad": raw_roads[0]["points"],
        "marketDinhBrickRoad": raw_roads[1]["points"],
        "northDinhFieldBrickRoad": raw_roads[2]["points"],
        "southIslandBrickLink": raw_roads[3]["points"],
        "eastResidentialBrickLink": raw_roads[4]["points"],
        # Earthen village & field paths matching khung map/image.png
        "xomNgheoDirtPath": [
            [-13.5, 8.5],
            [-22.0, 19.5],
            [-31.5, 25.5],
            [-39.5, 31.0],
            [-47.9, 45.5],
        ],
        "loGachDirtPath": [
            [-23.5, -14.5],
            [-36.0, -7.5],
            [-49.5, -5.5],
            [-60.5, -7.0],
        ],
        "westBankFieldRoad": [
            [-118.0, 48.0],
            [-112.0, 12.0],
            [-108.0, -24.0],
            [-88.0, -58.0],
            [-58.0, -92.0],
        ],
    }

    # -------------------------------------------------------------------------
    # 5. Extract Trees, Bananas, Bamboo, Docks, Boats, Stalls, Haystacks, Buffaloes
    # -------------------------------------------------------------------------
    shade_trees = []
    bamboo_canopies = []
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        nm = obj.name
        mw = obj.matrix_world
        loc = mw.to_translation()
        rot_z_deg = round(mw.to_euler().z * 57.29578, 1)
        bbox = [mw @ mathutils.Vector(c) for c in obj.bound_box]
        h = round(max(v.z for v in bbox) - min(v.z for v in bbox), 2)
        if any(nm.startswith(p) for p in ["BK_RealTree_", "XN_RealTree_", "Dinh_RealTree_", "ND_RealTree_", "RV_BankTree_"]):
            is_jacaranda = any("jacaranda" in (s.material.name if s.material else "") for s in obj.material_slots)
            shade_trees.append({
                "name": nm,
                "x": round(loc.x, 2),
                "z": round(-loc.y, 2),
                "y": round(loc.z, 3),
                "height": h,
                "rotDeg": rot_z_deg,
                "kind": "broadleaf" if is_jacaranda else "cypress_or_fig",
            })
        elif nm.startswith("XN_BambooCanopy_"):
            bamboo_canopies.append({
                "name": nm,
                "x": round(loc.x, 2),
                "z": round(-loc.y, 2),
                "y": round(loc.z, 3),
                "height": h,
                "rotDeg": rot_z_deg,
            })

    # Banana & Bamboo clusters
    vc_obj = bpy.data.objects["VuonChuoi_LuyTre_XomNgheo"]
    vcmw = vc_obj.matrix_world
    ban_pts = [
        [round((vcmw @ p.center).x, 2), round((vcmw @ p.center).z, 2), round(-(vcmw @ p.center).y, 2)]
        for p in vc_obj.data.polygons
        if vc_obj.material_slots[p.material_index].material.name != "Mat_Bamboo_Dry"
    ]
    bam_pts = [
        [round((vcmw @ p.center).x, 2), round((vcmw @ p.center).z, 2), round(-(vcmw @ p.center).y, 2)]
        for p in vc_obj.data.polygons
        if vc_obj.material_slots[p.material_index].material.name == "Mat_Bamboo_Dry"
    ]
    bananas = [c for c in cluster_points(ban_pts, 4.4) if c["count"] >= 20]
    bamboos = cluster_points(bam_pts, 5.2)

    # Docks & Boats
    db_obj = bpy.data.objects["Song_Docks_Boats_Hyacinth"]
    dbmw = db_obj.matrix_world
    boat_pts = [
        [round((dbmw @ p.center).x, 2), round((dbmw @ p.center).z, 2), round(-(dbmw @ p.center).y, 2)]
        for p in db_obj.data.polygons
        if db_obj.material_slots[p.material_index].material.name == "dark_wooden_planks"
    ]
    boats = [b for b in cluster_points(boat_pts, 5.2) if b["y"] < 0.5]

    # Hyacinths on river
    hyacinths = []
    for obj in bpy.context.scene.objects:
        if obj.name.startswith("RV_HyacinthLeaf_"):
            loc = obj.matrix_world.to_translation()
            rz = round(obj.matrix_world.to_euler().z, 2)
            hyacinths.append({"x": round(loc.x, 2), "y": round(loc.z, 3), "z": round(-loc.y, 2), "ry": rz})

    # Market stalls
    cq_obj = bpy.data.objects["Cho_Que_Stalls_Carts"]
    cqmw = cq_obj.matrix_world
    stall_pts = [
        [round((cqmw @ p.center).x, 2), round((cqmw @ p.center).z, 2), round(-(cqmw @ p.center).y, 2)]
        for p in cq_obj.data.polygons
        if cq_obj.material_slots[p.material_index].material.name == "reed_roof_03"
    ]
    market_stalls = cluster_points(stall_pts, 4.2)

    # Buffaloes
    bv_obj = bpy.data.objects["Buffaloes_And_Villagers"]
    bvmw = bv_obj.matrix_world
    buf_pts = [
        [round((bvmw @ p.center).x, 2), round((bvmw @ p.center).z, 2), round(-(bvmw @ p.center).y, 2)]
        for p in bv_obj.data.polygons
        if bv_obj.material_slots[p.material_index].material.name == "Mat_Buffalo_Hide"
    ]
    buffaloes = cluster_points(buf_pts, 2.5)

    payload = {
        "terrain": terrain_meta,
        "riverSamples": river_samples,
        "ponds": ponds,
        "roads": roads_dict,
        "shadeTrees": shade_trees,
        "bambooCanopies": bamboo_canopies,
        "bananaClusters": bananas,
        "bambooClusters": bamboos,
        "boats": boats,
        "hyacinths": hyacinths,
        "marketStalls": market_stalls,
        "buffaloes": buffaloes,
    }

    js_path = r"c:\Users\long\Desktop\GAME\wwwroot\js\config\khungMapSkeletonData.js"
    js_content = (
        "// Auto-extracted 1:1 structural skeleton from `khung map/Lang_Vu_Dai_Reality.blend1`\n"
        "// DO NOT EDIT MANUALLY — regenerate via `blender/extract_khung_map_skeleton.py`\n"
        f"export const KHUNG_MAP_SKELETON = {json.dumps(payload, ensure_ascii=False, separators=(',', ':'))};\n"
    )
    with open(js_path, "w", encoding="utf-8") as f:
        f.write(js_content)

    print(
        f"WROTE khungMapSkeletonData.js ({len(js_content)//1024} KB): "
        f"grid={nx}x{nz}, river={len(river_samples)}, ponds={len(ponds)}, "
        f"trees={len(shade_trees)}, bananas={len(bananas)}, boats={len(boats)}, stalls={len(market_stalls)}"
    )


if __name__ == "__main__":
    main()
