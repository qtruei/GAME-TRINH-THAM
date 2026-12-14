import os
import math
import random
import bpy
import bmesh
from mathutils import Vector, Matrix, Euler

PROJECT_DIR = r"c:\Users\long\Desktop\GAME"
BLENDER_DIR = os.path.join(PROJECT_DIR, "blender")
MODELS_DIR = os.path.join(PROJECT_DIR, "wwwroot", "models")
CUSTOM_MODELS_DIR = os.path.join(MODELS_DIR, "custom")
os.makedirs(CUSTOM_MODELS_DIR, exist_ok=True)


def make_gltf_ready_mat(orig_mat, prefix="GLTF"):
    m_copy = orig_mat.copy()
    m_copy.name = f"{prefix}_{orig_mat.name}"
    if m_copy.use_nodes:
        nodes = m_copy.node_tree.nodes
        links = m_copy.node_tree.links
        out = next((n for n in nodes if n.type == 'OUTPUT_MATERIAL'), None)
        bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if out and bsdf:
            links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
            tex_nodes = [n for n in nodes if n.type == 'TEX_IMAGE' and n.image]
            if tex_nodes:
                for tn in tex_nodes:
                    iname = tn.image.name.lower()
                    if 'albedo' in iname:
                        links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
                    elif 'rough' in iname:
                        links.new(tn.outputs['Color'], bsdf.inputs['Roughness'])
            else:
                for lk in list(bsdf.inputs['Base Color'].links):
                    links.remove(lk)
                if "Xanh" in orig_mat.name or "Canopy" in orig_mat.name or "LaCay" in orig_mat.name:
                    bsdf.inputs['Base Color'].default_value = (0.11, 0.20, 0.045, 1.0)
                    bsdf.inputs['Roughness'].default_value = 0.60
                elif "Chay" in orig_mat.name:
                    bsdf.inputs['Base Color'].default_value = (0.34, 0.22, 0.095, 1.0)
                    bsdf.inputs['Roughness'].default_value = 0.78
    return m_copy


def export_objects_grouped_by_material(obj_list, glb_filepath, prefix, jpeg_quality=88):
    scene = bpy.context.scene
    temp_mats = {}
    by_mat = {}

    for src in obj_list:
        if src.type != 'MESH' or not src.data or not src.data.materials or len(src.data.polygons) == 0:
            continue
        orig_mat = src.data.materials[0]
        if orig_mat is None:
            continue
        if orig_mat.name not in temp_mats:
            temp_mats[orig_mat.name] = make_gltf_ready_mat(orig_mat, prefix)
        gmat = temp_mats[orig_mat.name]

        dup = src.copy()
        dup.data = src.data.copy()
        dup.parent = None
        dup.matrix_world = src.matrix_world.copy()
        dup.data.materials.clear()
        dup.data.materials.append(gmat)
        scene.collection.objects.link(dup)
        by_mat.setdefault(gmat.name, []).append(dup)

    merged_exports = []
    for mname, group_list in by_mat.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in group_list:
            o.select_set(True)
        bpy.context.view_layer.objects.active = group_list[0]
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        if len(group_list) > 1:
            bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        merged.name = f"{prefix}_{mname}"
        merged_exports.append(merged)

    bpy.ops.object.select_all(action='DESELECT')
    for o in merged_exports:
        o.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=glb_filepath,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_image_quality=jpeg_quality,
    )

    for o in merged_exports:
        mdata = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.meshes.remove(mdata)
    for gm in temp_mats.values():
        bpy.data.materials.remove(gm)

    sz_mb = os.path.getsize(glb_filepath) / (1024.0 * 1024.0)
    print(f"[BMAD Upgrade] Exported {glb_filepath} ({sz_mb:.2f} MB)")


def add_box_to_bm(bm, sx, sy, sz, cx, cy, cz, rot_euler=(0.0, 0.0, 0.0), bevel_w=0.0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=verts)
    if any(abs(a) > 1e-5 for a in rot_euler):
        rmat = Euler(rot_euler, 'XYZ').to_matrix()
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rmat, verts=verts)
    bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=verts)
    if bevel_w > 1e-5:
        vset = set(verts)
        edges = [e for e in bm.edges if e.verts[0] in vset and e.verts[1] in vset]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel_w, segments=1, affect='EDGES')
    return verts


def assign_triplanar_uvs(bm, scale=0.45):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for lp in f.loops:
            co = lp.vert.co
            if az >= ax and az >= ay:
                lp[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ay >= ax:
                lp[uv_layer].uv = (co.x * scale, co.z * scale)
            else:
                lp[uv_layer].uv = (co.y * scale, co.z * scale)


def remove_mesh_islands_matching(mesh_obj, predicate_fn):
    """Deletes connected vertex islands whose bounding-box center `(cx, cy, cz)` matches `predicate_fn`."""
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    visited = set()
    to_delete = []

    for v in bm.verts:
        if v in visited:
            continue
        comp = []
        stack = [v]
        visited.add(v)
        while stack:
            cur = stack.pop()
            comp.append(cur)
            for e in cur.link_edges:
                nb = e.other_vert(cur)
                if nb not in visited:
                    visited.add(nb)
                    stack.append(nb)

        xs = [p.co.x for p in comp]
        ys = [p.co.y for p in comp]
        zs = [p.co.z for p in comp]
        cx = 0.5 * (min(xs) + max(xs))
        cy = 0.5 * (min(ys) + max(ys))
        cz = 0.5 * (min(zs) + max(zs))
        sx = max(xs) - min(xs)
        sy = max(ys) - min(ys)
        sz = max(zs) - min(zs)
        if predicate_fn(cx, cy, cz, sx, sy, sz):
            to_delete.extend(comp)

    if to_delete:
        bmesh.ops.delete(bm, geom=to_delete, context='VERTS')
        bm.to_mesh(mesh_obj.data)
        mesh_obj.data.update()
    bm.free()
    return len(to_delete)


# ==============================================================================
# PART 1: UPGRADE `lo_gach_cu_dai_hoang.blend` -> HOLLOW CRAWL-IN KILN CHAMBER!
# ==============================================================================
def upgrade_lo_gach_cu():
    blend_path = os.path.join(BLENDER_DIR, "lo_gach_cu_dai_hoang.blend")
    glb_out = os.path.join(MODELS_DIR, "lo_gach_cu_dai_hoang.glb")
    print(f"\n[BMAD Part 1] Opening {blend_path}...")
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    # Find main kiln collection (contains `Than_Lo_9200_Vien_Gach_3D`)
    bricks_obj = bpy.data.objects.get("Than_Lo_9200_Vien_Gach_3D")
    kiln_col = bricks_obj.users_collection[0] if bricks_obj and bricks_obj.users_collection else bpy.context.scene.collection

    # Remove old closed UV-sphere soot blocker (`Long_Lo_Den_MuoiThan`) and any prior hollow upgrades
    for old_name in (
        "Long_Lo_Den_MuoiThan",
        "Long_Lo_Rong_MuoiThan_360",
        "Vom_Ham_Chui_Lo_Gach",
        "Chong_Gach_Moc_Trong_Lo",
        "Chieu_Rach_Chi_Pheo",
    ):
        old_obj = bpy.data.objects.get(old_name)
        if old_obj:
            m = old_obj.data
            bpy.data.objects.remove(old_obj, do_unlink=True)
            if m and m.users == 0:
                bpy.data.meshes.remove(m)

    mat_soot = bpy.data.materials.get("Mat_LongLoMuoiThan") or bricks_obj.data.materials[0]
    mat_brick = bricks_obj.data.materials[0]
    mat_straw = bpy.data.materials.get("Mat_CoChayNau") or mat_soot

    KILN_H = 7.80
    BASE_R = 4.35
    TOP_VENT_R = 0.96
    DOOR_AZ = -1.12
    DOOR_OUT_HALF_W = 0.85
    DOOR_OUT_H = 2.00
    # Inner crawl stoke-hole (`1.20m` in Blender -> `1.42m` in world at 1.18x scale: blocks standing 1.74m, allows [C] crouch 1.02m!)
    DOOR_IN_HALF_W = 0.76
    DOOR_IN_CRAWL_H = 1.20

    def kiln_radius_at_z(z):
        t = max(0.0, min(1.0, z / KILN_H))
        curve = (1.0 - (t ** 1.65)) ** 0.74
        return TOP_VENT_R + (BASE_R - TOP_VENT_R) * curve

    def inner_radius_at_z(z):
        return max(0.58, kiln_radius_at_z(z) - 0.54)

    def is_in_inner_crawl_hole(az, z):
        if z > DOOR_IN_CRAWL_H:
            return False
        d_ang = (az - DOOR_AZ + math.pi) % (2.0 * math.pi) - math.pi
        arc_x = d_ang * inner_radius_at_z(z)
        zn = max(0.0, z / DOOR_IN_CRAWL_H)
        hw = DOOR_IN_HALF_W * max(0.0, (1.0 - zn ** 1.7) ** 0.60)
        return abs(arc_x) < hw

    # 1A. Inward-Facing 360° Hollow Vaulted Soot-Brick Chamber + Ash Floor + Top Smoke Vent Opening!
    bm_in = bmesh.new()
    z_rings = 34
    a_segs = 68
    grid = []
    for iz in range(z_rings + 1):
        z = (iz / z_rings) * 7.45
        ri = inner_radius_at_z(z)
        row = []
        for ia in range(a_segs):
            az = (ia / a_segs) * math.pi * 2.0 - math.pi
            # Subtle rough hand-stacked brick undulation inside firebox
            wob = math.sin(az * 14.0 + z * 9.0) * 0.018
            v = bm_in.verts.new((math.cos(az) * (ri + wob), math.sin(az) * (ri + wob), z))
            row.append((az, z, v))
        grid.append(row)

    for iz in range(z_rings):
        for ia in range(a_segs):
            ian = (ia + 1) % a_segs
            az0, z0, v00 = grid[iz][ia]
            az1, _, v10 = grid[iz][ian]
            _, z1, v11 = grid[iz + 1][ian]
            _, _, v01 = grid[iz + 1][ia]
            # Average azimuth taking wrap-around into account
            d_a = (az1 - az0 + math.pi) % (2.0 * math.pi) - math.pi
            az_mid = az0 + 0.5 * d_a
            z_mid = 0.5 * (z0 + z1)
            if is_in_inner_crawl_hole(az_mid, z_mid):
                continue
            # Winding reversed (`v00, v01, v11, v10`) so normals point INWARD toward `(0, 0, z)`!
            bm_in.faces.new([v00, v01, v11, v10])

    # Packed dark charcoal-ash floor disk (`z = 0.035m`) extending out through crawl tunnel mouth
    v_center = bm_in.verts.new((0.0, 0.0, 0.035))
    floor_ring = []
    for ia in range(a_segs):
        az = (ia / a_segs) * math.pi * 2.0 - math.pi
        d_door = abs((az - DOOR_AZ + math.pi) % (2.0 * math.pi) - math.pi)
        rf = (BASE_R + 0.12) if d_door < 0.28 else (inner_radius_at_z(0.04) + 0.06)
        floor_ring.append(bm_in.verts.new((math.cos(az) * rf, math.sin(az) * rf, 0.035)))
    for ia in range(a_segs):
        ian = (ia + 1) % a_segs
        bm_in.faces.new([v_center, floor_ring[ia], floor_ring[ian]])

    # Tapered Brick Crawl Tunnel connecting outer `2.00m` archway down to inner `1.20m` low crawl arch!
    arch_dir = Vector((math.cos(DOOR_AZ), math.sin(DOOR_AZ), 0.0))
    arch_tan = Vector((-math.sin(DOOR_AZ), math.cos(DOOR_AZ), 0.0))
    t_steps = 28
    out_ring_v = []
    in_ring_v = []
    for s in range(t_steps + 1):
        u = -1.0 + (s / t_steps) * 2.0
        # Outer arch profile
        zo = max(0.02, DOOR_OUT_H * max(0.0, 1.0 - (u ** 2) * 0.96))
        xo = u * DOOR_OUT_HALF_W
        ro = kiln_radius_at_z(zo) - 0.02
        po = arch_dir * math.sqrt(max(1.0, ro * ro - xo * xo)) + arch_tan * xo + Vector((0.0, 0.0, zo))
        # Inner low crawl-arch profile
        zi = max(0.02, DOOR_IN_CRAWL_H * max(0.0, 1.0 - (u ** 2) * 0.96))
        xi = u * DOOR_IN_HALF_W
        ri = inner_radius_at_z(zi) - 0.02
        pi = arch_dir * math.sqrt(max(1.0, ri * ri - xi * xi)) + arch_tan * xi + Vector((0.0, 0.0, zi))
        out_ring_v.append(bm_in.verts.new(po))
        in_ring_v.append(bm_in.verts.new(pi))

    for s in range(t_steps):
        # Inward-facing vault soffit & side reveals
        bm_in.faces.new([out_ring_v[s], in_ring_v[s], in_ring_v[s + 1], out_ring_v[s + 1]])

    # Also seal the crescent diaphragm above the inner `1.20m` crawl arch up to `2.15m` so zero light leaks around the arch!
    diaph_top_v = []
    diaph_in_b = []
    diaph_top_b = []
    for s in range(t_steps + 1):
        u = -1.0 + (s / t_steps) * 2.0
        zd = max(0.02, (DOOR_OUT_H + 0.12) * max(0.0, 1.0 - (u ** 2) * 0.94))
        xd = u * (DOOR_OUT_HALF_W + 0.14)
        rd = inner_radius_at_z(min(KILN_H, zd)) + 0.01
        pd = arch_dir * math.sqrt(max(1.0, rd * rd - xd * xd)) + arch_tan * xd + Vector((0.0, 0.0, zd))
        diaph_top_v.append(bm_in.verts.new(pd))
        # Slightly offset inner back-face (`-3cm` radially) so bmesh has real 2-sided thickness without duplicate face error!
        diaph_in_b.append(bm_in.verts.new(in_ring_v[s].co - arch_dir * 0.03))
        diaph_top_b.append(bm_in.verts.new(pd - arch_dir * 0.03))
    for s in range(t_steps):
        bm_in.faces.new([in_ring_v[s], diaph_top_v[s], diaph_top_v[s + 1], in_ring_v[s + 1]])
        bm_in.faces.new([diaph_top_b[s], diaph_in_b[s], diaph_in_b[s + 1], diaph_top_b[s + 1]])

    assign_triplanar_uvs(bm_in, scale=0.35)
    m_in = bpy.data.meshes.new("Long_Lo_Rong_MuoiThan_360")
    bm_in.to_mesh(m_in)
    bm_in.free()
    o_in = bpy.data.objects.new("Long_Lo_Rong_MuoiThan_360", m_in)
    o_in.data.materials.append(mat_soot)
    kiln_col.objects.link(o_in)

    # 1B. Exposed Inner Brick Crawl-Arch Rib + Stacked Unfired Clay Bricks & Hearth Ring Inside Chamber!
    bm_ib = bmesh.new()
    rng_k = random.Random(1945)
    # Visible low brick arch voussoirs right at the inner crawl throat (`z <= 1.24m`) so player clearly sees the crouch obstacle!
    for s in range(18):
        u = -0.92 + (s / 17.0) * 1.84
        zi = DOOR_IN_CRAWL_H * max(0.0, 1.0 - (u ** 2) * 0.92) + 0.04
        if zi < 0.22:
            continue
        xi = u * (DOOR_IN_HALF_W + 0.03)
        ri = inner_radius_at_z(zi) + 0.12
        pos_b = arch_dir * math.sqrt(max(1.0, ri * ri - xi * xi)) + arch_tan * xi + Vector((0.0, 0.0, zi))
        yaw_b = DOOR_AZ + math.pi * 0.5
        add_box_to_bm(bm_ib, 0.11, 0.24, 0.14, pos_b.x, pos_b.y, pos_b.z, rot_euler=(0.0, u * 0.55, yaw_b), bevel_w=0.008)

    # Perimeter stacks of handmade bricks inside the back & sides of the hollow chamber (`r ~ 3.05m`, leaving `5.2m` clear floor!)
    for stack_az in (0.45, 1.35, 2.35, -2.55):
        s_dir = Vector((math.cos(stack_az), math.sin(stack_az), 0.0))
        s_tan = Vector((-math.sin(stack_az), math.cos(stack_az), 0.0))
        base_c = s_dir * 3.02
        rows_n = rng_k.randint(5, 9)
        for r_i in range(rows_n):
            for c_i in range(-3, 4):
                if r_i == rows_n - 1 and abs(c_i) > 1:
                    continue
                bp = base_c + s_tan * (c_i * 0.23 + (r_i % 2) * 0.09) + Vector((0.0, 0.0, 0.08 + r_i * 0.075))
                add_box_to_bm(
                    bm_ib, 0.21, 0.11, 0.068,
                    bp.x, bp.y, bp.z,
                    rot_euler=(0.0, 0.0, stack_az + math.pi * 0.5 + rng_k.uniform(-0.04, 0.04)),
                    bevel_w=0.005,
                )

    # Small circle of charred hearth bricks near center-right `(0.55, 0.35)`
    for hi in range(9):
        ha = (hi / 9.0) * math.pi * 2.0
        add_box_to_bm(bm_ib, 0.20, 0.11, 0.08, 0.55 + math.cos(ha) * 0.38, 0.35 + math.sin(ha) * 0.38, 0.075, rot_euler=(0.0, 0.0, ha + 1.57), bevel_w=0.006)

    bmesh.ops.recalc_face_normals(bm_ib, faces=bm_ib.faces)
    assign_triplanar_uvs(bm_ib, scale=0.45)
    m_ib = bpy.data.meshes.new("Chong_Gach_Moc_Trong_Lo")
    bm_ib.to_mesh(m_ib)
    bm_ib.free()
    o_ib = bpy.data.objects.new("Chong_Gach_Moc_Trong_Lo", m_ib)
    o_ib.data.materials.append(mat_brick)
    kiln_col.objects.link(o_ib)

    # 1C. Tattered Old Woven Straw Mat (`Chiếu cói rách trong Lò Gạch Cũ — dấu tích Chí Phèo!`)
    bm_mat = bmesh.new()
    add_box_to_bm(bm_mat, 1.58, 0.92, 0.018, -0.78, 0.85, 0.046, rot_euler=(0.0, 0.0, 0.38), bevel_w=0.005)
    add_box_to_bm(bm_mat, 0.18, 0.90, 0.09, -1.48, 1.12, 0.08, rot_euler=(0.0, 0.0, 0.38), bevel_w=0.015)  # Rolled mat end
    bmesh.ops.recalc_face_normals(bm_mat, faces=bm_mat.faces)
    assign_triplanar_uvs(bm_mat, scale=0.8)
    m_mat = bpy.data.meshes.new("Chieu_Rach_Chi_Pheo")
    bm_mat.to_mesh(m_mat)
    bm_mat.free()
    o_mat = bpy.data.objects.new("Chieu_Rach_Chi_Pheo", m_mat)
    o_mat.data.materials.append(mat_straw)
    kiln_col.objects.link(o_mat)

    export_objects_grouped_by_material(list(kiln_col.objects), glb_out, "LoGach", jpeg_quality=86)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("[BMAD Part 1] Hollow Crawl-In `lo_gach_cu_dai_hoang.glb` COMPLETE!")


# ==============================================================================
# PART 2: UPGRADE `lo_gach_dong_lua_hoang_hon.blend` -> HOLLOW WALK-IN TOWER!
# ==============================================================================
def upgrade_lo_gach_dong_lua():
    blend_path = os.path.join(BLENDER_DIR, "lo_gach_dong_lua_hoang_hon.blend")
    glb_out = os.path.join(MODELS_DIR, "lo_gach_dong_lua_cau_go.glb")
    print(f"\n[BMAD Part 2] Opening {blend_path}...")
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    tower_obj = bpy.data.objects.get("Than_Thap_Lo_Gach_Vuong")
    landmark_col = tower_obj.users_collection[0] if tower_obj and tower_obj.users_collection else bpy.context.scene.collection

    # Remove the solid black blocker cube `Buong_Toi_Trong_Lo` and any previous hollow interior meshes
    for old_name in ("Buong_Toi_Trong_Lo", "Long_Thap_Lo_Gach_Rong_360", "Be_Gach_Nung_Trong_Thap"):
        old_obj = bpy.data.objects.get(old_name)
        if old_obj:
            m = old_obj.data
            bpy.data.objects.remove(old_obj, do_unlink=True)
            if m and m.users == 0:
                bpy.data.meshes.remove(m)

    mat_soot = bpy.data.materials.get("Mat_LongLoToi") or tower_obj.data.materials[0]
    arch_obj = bpy.data.objects.get("Vom_Cua_Lo_Gach")
    mat_brick = arch_obj.data.materials[0] if arch_obj and arch_obj.data.materials else tower_obj.data.materials[0]

    MOUND_Z = 0.22
    BASE_HALF = 2.38
    TOP_HALF = 1.88
    TOWER_H = 5.45
    DOOR_CX = 0.18
    DOOR_W = 1.56
    DOOR_H = 2.15
    ARCH_R = DOOR_W * 0.5
    SPRING_H = DOOR_H - ARCH_R
    TOWER_YAW = math.radians(25.0)
    rot_tower_m = Matrix.Rotation(TOWER_YAW, 4, 'Z')

    def half_width_at_z(z):
        t = max(0.0, min(1.0, (z - MOUND_Z) / TOWER_H))
        return BASE_HALF + (TOP_HALF - BASE_HALF) * t

    def inner_hw_at_z(z):
        return half_width_at_z(z) - 0.50

    # Build 4 inward-facing battered soot-brick walls + walkable floor slab (`z = 0.25m`)
    bm_ch = bmesh.new()
    z_lvls = 26
    u_divs = 24
    for face_idx in range(4):
        grid_v = []
        for iz in range(z_lvls + 1):
            tz = iz / z_lvls
            z = MOUND_Z + 0.02 + tz * (TOWER_H - 0.12)
            hwi = inner_hw_at_z(z)
            row = []
            for iu in range(u_divs + 1):
                tu = iu / u_divs
                s = (tu - 0.5) * 2.0 * hwi
                if face_idx == 0:    # Front (-Y)
                    pt = Vector((s, -hwi, z))
                elif face_idx == 1:  # Right (+X)
                    pt = Vector((hwi, s, z))
                elif face_idx == 2:  # Back (+Y)
                    pt = Vector((-s, hwi, z))
                else:                # Left (-X)
                    pt = Vector((-hwi, -s, z))
                row.append((pt, bm_ch.verts.new(pt)))
            grid_v.append(row)

        for iz in range(z_lvls):
            for iu in range(u_divs):
                p00, v00 = grid_v[iz][iu]
                _, v10 = grid_v[iz][iu + 1]
                p11, v11 = grid_v[iz + 1][iu + 1]
                _, v01 = grid_v[iz + 1][iu]
                if face_idx == 0:
                    cx_q = 0.5 * (p00.x + p11.x) - DOOR_CX
                    cz_q = 0.5 * (p00.z + p11.z) - MOUND_Z
                    in_rect = (abs(cx_q) < ARCH_R + 0.03) and (cz_q < SPRING_H)
                    in_semi = (cz_q >= SPRING_H) and ((cx_q ** 2 + (cz_q - SPRING_H) ** 2) < (ARCH_R + 0.03) ** 2)
                    if in_rect or in_semi:
                        continue
                # Reversed winding (`v00, v01, v11, v10`) so normals point INWARD into the kiln room!
                bm_ch.faces.new([v00, v01, v11, v10])

    # Walkable packed ash & brick floor at `z = MOUND_Z + 0.03 = 0.25m` (flush with bridge & doorstep!)
    hw_f = BASE_HALF - 0.05
    vf0 = bm_ch.verts.new((-hw_f, -hw_f - 0.10, MOUND_Z + 0.03))
    vf1 = bm_ch.verts.new((hw_f, -hw_f - 0.10, MOUND_Z + 0.03))
    vf2 = bm_ch.verts.new((hw_f, hw_f, MOUND_Z + 0.03))
    vf3 = bm_ch.verts.new((-hw_f, hw_f, MOUND_Z + 0.03))
    bm_ch.faces.new([vf0, vf1, vf2, vf3])

    assign_triplanar_uvs(bm_ch, scale=0.40)
    bmesh.ops.transform(bm_ch, matrix=rot_tower_m, verts=bm_ch.verts)
    m_ch = bpy.data.meshes.new("Long_Thap_Lo_Gach_Rong_360")
    bm_ch.to_mesh(m_ch)
    bm_ch.free()
    o_ch = bpy.data.objects.new("Long_Thap_Lo_Gach_Rong_360", m_ch)
    o_ch.data.materials.append(mat_soot)
    landmark_col.objects.link(o_ch)

    # Interior firing brick benches & stacked bricks along rear wall (`Y = +1.45`, leaving huge walkable room!)
    bm_fb = bmesh.new()
    add_box_to_bm(bm_fb, 2.85, 0.52, 0.42, 0.0, 1.48, MOUND_Z + 0.24, bevel_w=0.012)
    add_box_to_bm(bm_fb, 0.48, 1.65, 0.36, -1.48, 0.35, MOUND_Z + 0.21, bevel_w=0.012)
    rng_d = random.Random(2026)
    for r_i in range(5):
        for c_i in range(-4, 5):
            if r_i >= 3 and abs(c_i) > 2:
                continue
            add_box_to_bm(
                bm_fb, 0.21, 0.11, 0.07,
                c_i * 0.24 + (r_i % 2) * 0.08,
                1.48 + rng_d.uniform(-0.04, 0.04),
                MOUND_Z + 0.48 + r_i * 0.074,
                rot_euler=(0.0, 0.0, rng_d.uniform(-0.05, 0.05)),
                bevel_w=0.005,
            )
    bmesh.ops.recalc_face_normals(bm_fb, faces=bm_fb.faces)
    assign_triplanar_uvs(bm_fb, scale=0.45)
    bmesh.ops.transform(bm_fb, matrix=rot_tower_m, verts=bm_fb.verts)
    m_fb = bpy.data.meshes.new("Be_Gach_Nung_Trong_Thap")
    bm_fb.to_mesh(m_fb)
    bm_fb.free()
    o_fb = bpy.data.objects.new("Be_Gach_Nung_Trong_Thap", m_fb)
    o_fb.data.materials.append(mat_brick)
    landmark_col.objects.link(o_fb)

    export_objects_grouped_by_material(list(landmark_col.objects), glb_out, "LoGachDongLua", jpeg_quality=88)
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("[BMAD Part 2] Hollow Walk-In `lo_gach_dong_lua_cau_go.glb` COMPLETE!")


# ==============================================================================
# PART 3: UPGRADE `nha_dan_lang_vu_dai.blend` -> CLEAN OPEN DOOR FRAMES
#         + EXPORT 3 STANDALONE HINGED DOOR `.GLB` ASSETS (`custom/`)!
# ==============================================================================
def build_and_export_standalone_doors(mat_wood):
    """
    Exports 3 authentic Northern Vietnamese hinged door leaves to `wwwroot/models/custom/`.
    Convention in Blender before glTF `+Y Up` export:
      - Hinge axis sits along Blender `+Z` at `(X = 0, Y = 0)` -> exports to Three.js `+Y` at `(X = 0, Z = 0)`.
      - Leaf width extends along `+X` from `0` to `+W` -> exports to Three.js `+X` `[0 .. +W]`.
      - Leaf thickness sits along `Y` `[-T/2 .. +T/2]` -> exports to Three.js `Z` `[-T/2 .. +T/2]`.
      - Leaf height extends along `+Z` `[0 .. +H]` -> exports to Three.js `+Y` `[0 .. +H]`.
    """
    scene = bpy.context.scene

    def export_single_bm_door(bm, name, filename):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        uv_l = bm.loops.layers.uv.verify()
        for f in bm.faces:
            ax, ay, az = abs(f.normal.x), abs(f.normal.y), abs(f.normal.z)
            for lp in f.loops:
                co = lp.vert.co
                vz = max(0.03, min(0.97, co.z / 1.98))
                ux = co.x * 0.68 if ay >= ax else (co.y + 0.5) * 0.68
                lp[uv_l].uv = (ux, vz)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        obj = bpy.data.objects.new(name, mesh)
        obj.data.materials.append(mat_wood)
        scene.collection.objects.link(obj)
        out_path = os.path.join(CUSTOM_MODELS_DIR, filename)
        export_objects_grouped_by_material([obj], out_path, name, jpeg_quality=88)
        bpy.data.objects.remove(obj, do_unlink=True)
        bpy.data.meshes.remove(mesh)

    # 1. `canh_cua_nha_vach_dat.glb` (`1.02m × 1.84m` 3-Panel Rustic Wood Door + Wooden Latch Bar)
    bm1 = bmesh.new()
    dw1, dh1 = 1.02, 1.84
    add_box_to_bm(bm1, 0.075, 0.046, dh1, 0.038, 0.0, dh1 * 0.5, bevel_w=0.005)
    add_box_to_bm(bm1, 0.075, 0.046, dh1, dw1 - 0.038, 0.0, dh1 * 0.5, bevel_w=0.005)
    for rz in (0.045, 0.62, 1.22, dh1 - 0.045):
        add_box_to_bm(bm1, dw1 - 0.12, 0.046, 0.075, dw1 * 0.5, 0.0, rz, bevel_w=0.005)
    for pz_lo, pz_hi in [(0.08, 0.58), (0.66, 1.18), (1.26, dh1 - 0.08)]:
        add_box_to_bm(bm1, dw1 - 0.14, 0.022, pz_hi - pz_lo, dw1 * 0.5, 0.0, 0.5 * (pz_lo + pz_hi))
    # Front wooden pull handle & interior slide bolt (`then cài cửa gỗ`)
    add_box_to_bm(bm1, 0.032, 0.045, 0.18, dw1 - 0.11, -0.035, 0.92, bevel_w=0.005)
    add_box_to_bm(bm1, 0.24, 0.038, 0.048, dw1 - 0.15, 0.036, 0.94, bevel_w=0.005)
    export_single_bm_door(bm1, "CanhCuaVachDat", "canh_cua_nha_vach_dat.glb")

    # 2. `canh_cua_buc_ban.glb` (`0.68m × 1.98m` Traditional Carved `Thượng Song Hạ Bản` Lattice & Panel Leaf!)
    bm2 = bmesh.new()
    dw2, dh2 = 0.68, 1.98
    stile = 0.062
    add_box_to_bm(bm2, stile, 0.048, dh2, stile * 0.5, 0.0, dh2 * 0.5, bevel_w=0.004)
    add_box_to_bm(bm2, stile, 0.048, dh2, dw2 - stile * 0.5, 0.0, dh2 * 0.5, bevel_w=0.004)
    for rz, rh in [(0.055, 0.11), (0.94, 0.075), (1.76, 0.065), (dh2 - 0.05, 0.10)]:
        add_box_to_bm(bm2, dw2 - stile * 1.6, 0.046, rh, dw2 * 0.5, 0.0, rz, bevel_w=0.004)
    # Lower raised chamfered panel (`Hạ bản chạm nổi`)
    add_box_to_bm(bm2, dw2 - stile * 1.8, 0.020, 0.80, dw2 * 0.5, 0.0, 0.50)
    add_box_to_bm(bm2, dw2 - stile * 2.5, 0.034, 0.62, dw2 * 0.5, 0.0, 0.50, bevel_w=0.008)
    # Upper neck panel (`Ô cổ cửa`)
    add_box_to_bm(bm2, dw2 - stile * 1.9, 0.024, 0.12, dw2 * 0.5, 0.0, 1.85, bevel_w=0.004)
    # 7 Upper turned wooden spindles (`Thượng song chấn song tiện tròn`)
    n_sp = 7
    sp_span = dw2 - stile * 2.1
    for si in range(n_sp):
        sx_p = stile * 1.05 + ((si + 0.5) / n_sp) * sp_span
        res_s = bmesh.ops.create_cone(bm2, cap_ends=True, cap_tris=True, segments=8, radius1=0.011, radius2=0.011, depth=0.76)
        bmesh.ops.translate(bm2, vec=(sx_p, 0.0, 1.35), verts=res_s['verts'])
    # Handle block near meeting stile
    add_box_to_bm(bm2, 0.036, 0.068, 0.14, dw2 - 0.085, 0.0, 0.94, bevel_w=0.005)
    export_single_bm_door(bm2, "CanhCuaBucBan", "canh_cua_buc_ban.glb")

    # 3. `canh_cua_nha_ngang.glb` (`1.10m × 1.86m` Vertical-Plank Batten Kitchen Door w/ Z-Brace)
    bm3 = bmesh.new()
    dw3, dh3 = 1.10, 1.86
    n_planks = 6
    pw = dw3 / n_planks
    for pi in range(n_planks):
        add_box_to_bm(bm3, pw * 0.96, 0.032, dh3, (pi + 0.5) * pw, 0.0, dh3 * 0.5, bevel_w=0.004)
    # Upper & lower horizontal ledges + diagonal Z-brace on interior side (`+Y`)
    add_box_to_bm(bm3, dw3 - 0.08, 0.034, 0.09, dw3 * 0.5, 0.026, 0.24, bevel_w=0.004)
    add_box_to_bm(bm3, dw3 - 0.08, 0.034, 0.09, dw3 * 0.5, 0.026, dh3 - 0.24, bevel_w=0.004)
    diag_len = math.hypot(dw3 - 0.18, dh3 - 0.58)
    diag_ang = math.atan2(dh3 - 0.58, dw3 - 0.18)
    add_box_to_bm(bm3, diag_len, 0.030, 0.08, dw3 * 0.5, 0.026, dh3 * 0.5, rot_euler=(0.0, -diag_ang, 0.0), bevel_w=0.004)
    # Exterior rustic wooden handle
    add_box_to_bm(bm3, 0.034, 0.048, 0.18, dw3 - 0.11, -0.032, 0.92, bevel_w=0.005)
    export_single_bm_door(bm3, "CanhCuaNhaNgang", "canh_cua_nha_ngang.glb")


def upgrade_nha_dan():
    blend_path = os.path.join(BLENDER_DIR, "nha_dan_lang_vu_dai.blend")
    print(f"\n[BMAD Part 3] Opening {blend_path}...")
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    col_mud = bpy.data.collections.get("Nha_1_VachDat_MaiNgoi")
    col_main = bpy.data.collections.get("Nha_2_GachVoi_3Gian")
    col_wing = bpy.data.collections.get("Nha_3_NhaNgang_BepCo")

    # Fallback lookup by object membership if collection names differ
    if not col_mud:
        col_mud = bpy.data.objects["M1_NenDatBoViaGach"].users_collection[0]
    if not col_main:
        col_main = bpy.data.objects["M2_NenGachBatVaBacThem"].users_collection[0]
    if not col_wing:
        col_wing = bpy.data.objects["M3_NenGachNhaNgang"].users_collection[0]

    # Remember: `build_nha_dan_lang_vu_dai.py` shifted `col_mud` by `-8.5` (`M1_NenDatBoViaGach` orig x = 0 or weighted)
    # Wait: let's check exact X offset of `M1_BoNocVaGoHoiTamGiac` (originally created at `location.x = 0.0`!) and `M3_BoNocNhaNgang` (`orig location.x = 0.0`!)
    ridge1 = bpy.data.objects.get("M1_BoNocVaGoHoiTamGiac")
    ridge3 = bpy.data.objects.get("M3_BoNocNhaNgang")
    shift_mud = -ridge1.location.x if ridge1 else 0.0
    shift_wing = -ridge3.location.x if ridge3 else 0.0
    print(f"[BMAD Part 3] Restoring showcase X-offsets: shift_mud={shift_mud:.2f}, shift_wing={shift_wing:.2f}")

    for o in col_mud.objects:
        if o.parent is None:
            o.location.x += shift_mud
    for o in col_wing.objects:
        if o.parent is None:
            o.location.x += shift_wing
    bpy.context.view_layer.update()

    # Strip baked open door islands from M2 (`|cx| ~ 0.65, cy ~ -1.22`) and M3 (`cx ~ -0.78, cy ~ -1.15`)
    wd2 = bpy.data.objects.get("M2_CuaBucBanCuaSoPhanGo")
    if wd2:
        del_v2 = remove_mesh_islands_matching(
            wd2,
            lambda cx, cy, cz, sx, sy, sz: abs(abs(cx) - 0.65) < 0.09 and abs(cy - (-1.22)) < 0.16 and cz < 1.60,
        )
        print(f"[BMAD Part 3] Stripped {del_v2} baked open door vertices from M2_CuaBucBanCuaSoPhanGo")

    wd3 = bpy.data.objects.get("M3_CuaGoKhungMaiNhaNgang")
    if wd3:
        del_v3 = remove_mesh_islands_matching(
            wd3,
            lambda cx, cy, cz, sx, sy, sz: abs(cx - (-0.78)) < 0.10 and abs(cy - (-1.15)) < 0.16 and cz < 1.50,
        )
        print(f"[BMAD Part 3] Stripped {del_v3} baked open door vertices from M3_CuaGoKhungMaiNhaNgang")

    # Export 3 clean open-frame house `.glb`s (excluding `M1_CanhCuaGoPano3O` from `col_mud`)
    mud_objs = [o for o in col_mud.objects if o.name != "M1_CanhCuaGoPano3O"]
    export_objects_grouped_by_material(mud_objs, os.path.join(MODELS_DIR, "nha_vach_dat_mai_ngoi.glb"), "NhaVachDat")
    export_objects_grouped_by_material(list(col_main.objects), os.path.join(MODELS_DIR, "nha_ngoi_gach_chinh_3gian.glb"), "NhaGachChinh")
    export_objects_grouped_by_material(list(col_wing.objects), os.path.join(MODELS_DIR, "nha_ngang_bep_gach_co.glb"), "NhaNgangBep")

    # Build & export the 3 standalone high-detail hinged door leaves using `Mat_GoMocBacMau`!
    mat_wood = bpy.data.materials.get("Mat_GoMocBacMau") or wd2.data.materials[0]
    build_and_export_standalone_doors(mat_wood)

    # Restore showcase side-by-side offsets before saving `.blend`
    for o in col_mud.objects:
        if o.parent is None:
            o.location.x -= shift_mud
    for o in col_wing.objects:
        if o.parent is None:
            o.location.x -= shift_wing
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)
    print("[BMAD Part 3] All 3 Clean Village Houses + 3 Standalone Hinged Door GLBs COMPLETE!")


# ==============================================================================
# PART 4: UPGRADE `nha_ba_kien_dai_hoang.blend` -> CLEAR CENTER BAY FOR INTERACTIVE DOORS!
# ==============================================================================
def upgrade_nha_ba_kien():
    blend_path = os.path.join(BLENDER_DIR, "nha_ba_kien_dai_hoang.blend")
    glb_out = os.path.join(MODELS_DIR, "nha_ba_kien_dai_hoang.glb")
    if not os.path.exists(blend_path):
        print(f"[BMAD Part 4] Skipping {blend_path} (file not found)")
        return
    print(f"\n[BMAD Part 4] Opening {blend_path}...")
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    doors_obj = bpy.data.objects.get("He_Cua_Buc_Ban_GoLim")
    if doors_obj:
        # Strip ONLY the center-bay (`X in [-1.02 .. +1.02]`) baked door leaves so Three.js can attach interactive hinged double Cửa Bức Bàn!
        del_vbk = remove_mesh_islands_matching(
            doors_obj,
            lambda cx, cy, cz, sx, sy, sz: abs(cx) < 1.01 and -2.45 < cy < -1.55,
        )
        print(f"[BMAD Part 4] Stripped {del_vbk} center-bay baked door vertices from He_Cua_Buc_Ban_GoLim")

    house_col = doors_obj.users_collection[0] if doors_obj and doors_obj.users_collection else bpy.data.collections.get("NhaBaKien_3D")
    if house_col:
        bpy.ops.object.select_all(action='DESELECT')
        for o in house_col.objects:
            o.select_set(True)
        bpy.ops.export_scene.gltf(
            filepath=glb_out,
            export_format='GLB',
            use_selection=True,
            export_apply=True,
            export_materials='EXPORT',
        )
        sz_mb = os.path.getsize(glb_out) / (1024.0 * 1024.0)
        print(f"[BMAD Part 4] Exported {glb_out} ({sz_mb:.2f} MB)")
        bpy.ops.wm.save_as_mainfile(filepath=blend_path)


if __name__ == "__main__":
    upgrade_lo_gach_cu()
    upgrade_lo_gach_dong_lua()
    upgrade_nha_dan()
    upgrade_nha_ba_kien()
    print("\n[BMAD Upgrade] ALL KILNS & INTERACTIVE HOUSE DOOR GLBS GENERATED SUCCESSFULLY!")
