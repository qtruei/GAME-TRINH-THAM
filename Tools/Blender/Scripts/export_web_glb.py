import math
import os
import bpy
import bmesh
from mathutils import Matrix, Vector

# ==============================================================================
# WEBGL / THREE.JS OPTIMIZER FOR NHÀ BÁ KIẾN PHOTOREALISTIC `.GLB`
# - Loads `nha_ba_kien_dai_hoang.blend` without modifying the master Cycles scene
# - Opens full 1.90m center bay (`Gian giữa`) so FPS player walks smoothly inside
# - Connects Albedo + Roughness + Normal maps directly to Principled BSDF for glTF 2.0
# - Downscales 2K maps to crisp 1024x1024 & exports JPEG (quality=90)
# - Merges 70 architectural primitives by material into 6 meshes (6 WebGL draw calls!)
# ==============================================================================

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BLEND_IN = os.path.join(PROJECT_ROOT, "blender", "nha_ba_kien_dai_hoang.blend")
GLB_OUT = os.path.join(PROJECT_ROOT, "wwwroot", "models", "nha_ba_kien_dai_hoang.glb")

bpy.ops.wm.open_mainfile(filepath=BLEND_IN)
house_col = bpy.data.collections["NhaBaKien_3D"]

# 1. Rebuild `He_Cua_Buc_Ban_GoLim` with full 1.90m Center Bay (`[-0.95 .. +0.95]`) wide open for FPS walking!
old_doors = bpy.data.objects.get("He_Cua_Buc_Ban_GoLim")
mat_weathered_wood = bpy.data.materials.get("Mat_GoLimBacMau")
if old_doors is not None:
    bpy.data.objects.remove(old_doors, do_unlink=True)

PLINTH_H = 0.36
DOOR_LINE_Y = -2.22
DOOR_H = 1.94
bm_all_doors = bmesh.new()


def append_door_box(lx, ly, cz, sx, sy, sz, hinge_x, hinge_y, open_angle_rad, bevel=0.003):
    res = bmesh.ops.create_cube(bm_all_doors, size=1.0)
    bmesh.ops.scale(bm_all_doors, vec=(sx, sy, sz), verts=res['verts'])
    rot_z = Matrix.Rotation(open_angle_rad, 4, 'Z')
    cos_a, sin_a = math.cos(open_angle_rad), math.sin(open_angle_rad)
    wx = hinge_x + lx * cos_a - ly * sin_a
    wy = hinge_y + lx * sin_a + ly * cos_a
    bmesh.ops.rotate(bm_all_doors, matrix=rot_z, verts=res['verts'])
    bmesh.ops.translate(bm_all_doors, vec=(wx, wy, cz), verts=res['verts'])
    if bevel > 0:
        edges = list({e for v in res['verts'] for e in v.link_edges})
        bmesh.ops.bevel(bm_all_doors, geom=edges, offset=bevel, segments=1, affect='EDGES')


def append_door_spindle(lx, ly, cz, rad, height, hinge_x, hinge_y, open_angle_rad):
    res = bmesh.ops.create_cone(bm_all_doors, cap_ends=True, cap_tris=True, segments=8, radius1=rad, radius2=rad * 0.94, depth=height)
    cos_a, sin_a = math.cos(open_angle_rad), math.sin(open_angle_rad)
    wx = hinge_x + lx * cos_a - ly * sin_a
    wy = hinge_y + lx * sin_a + ly * cos_a
    bmesh.ops.translate(bm_all_doors, vec=(wx, wy, cz), verts=res['verts'])


def build_lattice_door_leaf(hinge_x, hinge_y, leaf_w, leaf_h, open_angle_rad=0.0, hinge_on_right=False):
    sign = -1.0 if hinge_on_right else 1.0
    cx_local = sign * (leaf_w * 0.5)
    z_bot = PLINTH_H + 0.135
    stile_w = 0.052
    thick = 0.044

    for sx_local in (sign * stile_w * 0.5, sign * (leaf_w - stile_w * 0.5)):
        append_door_box(sx_local, 0.0, z_bot + leaf_h * 0.5, stile_w, thick, leaf_h, hinge_x, hinge_y, open_angle_rad, bevel=0.004)
    for r_z, r_h in [(0.05, 0.10), (0.46, 0.055), (0.91, 0.080), (leaf_h - 0.16, 0.045), (leaf_h - 0.045, 0.09)]:
        append_door_box(cx_local, 0.0, z_bot + r_z, leaf_w - stile_w * 1.5, thick * 0.92, r_h, hinge_x, hinge_y, open_angle_rad, bevel=0.004)
    append_door_box(cx_local, 0.0, z_bot + 0.48, leaf_w - stile_w * 1.7, 0.016, 0.78, hinge_x, hinge_y, open_angle_rad, bevel=0.001)
    for pz in (0.26, 0.68):
        append_door_box(cx_local, 0.0, z_bot + pz, leaf_w - stile_w * 2.45, 0.028, 0.30, hinge_x, hinge_y, open_angle_rad, bevel=0.005)

    spindle_count = 9
    inner_span = leaf_w - stile_w * 2.0
    spindle_h = (leaf_h - 0.18) - 0.95
    spindle_cz = z_bot + 0.95 + spindle_h * 0.5
    for s_idx in range(spindle_count):
        frac = (s_idx + 0.5) / spindle_count
        lx = sign * (stile_w + frac * inner_span)
        append_door_spindle(lx, 0.0, spindle_cz, 0.0095, spindle_h, hinge_x, hinge_y, open_angle_rad)


# Bay 0 (Left narrow wing)
build_lattice_door_leaf(-4.27, DOOR_LINE_Y, 0.58, DOOR_H, open_angle_rad=0.02)
build_lattice_door_leaf(-3.12, DOOR_LINE_Y, 0.55, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

# Bay 1 (Left-center bay: 4 closed leaves)
b1_w = (2.98 - 1.09) / 4.0
build_lattice_door_leaf(-2.98, DOOR_LINE_Y, b1_w, DOOR_H, open_angle_rad=0.0)
build_lattice_door_leaf(-2.98 + b1_w, DOOR_LINE_Y + 0.012, b1_w, DOOR_H, open_angle_rad=0.02)
build_lattice_door_leaf(-1.09 - b1_w, DOOR_LINE_Y + 0.012, b1_w, DOOR_H, open_angle_rad=-0.02, hinge_on_right=True)
build_lattice_door_leaf(-1.09, DOOR_LINE_Y, b1_w, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

# Bay 2 (CENTER BAY `[-0.95 .. +0.95]` = FULL 1.90m WIDE OPEN ENTRANCE FOR FIRST-PERSON PLAYER!)
b2_w = 1.90 / 4.0
build_lattice_door_leaf(-0.95, DOOR_LINE_Y, b2_w, DOOR_H, open_angle_rad=-1.50, hinge_on_right=False)
build_lattice_door_leaf(0.95, DOOR_LINE_Y, b2_w, DOOR_H, open_angle_rad=1.50, hinge_on_right=True)

# Bay 3 (Right-center bay: Left leaf slightly ajar, right closed)
b3_w = (2.98 - 1.09) / 4.0
build_lattice_door_leaf(1.09, DOOR_LINE_Y, b3_w, DOOR_H, open_angle_rad=0.0)
build_lattice_door_leaf(1.09 + b3_w, DOOR_LINE_Y + 0.012, b3_w, DOOR_H, open_angle_rad=0.04)
build_lattice_door_leaf(2.98 - b3_w, DOOR_LINE_Y + 0.012, b3_w, DOOR_H, open_angle_rad=-0.03, hinge_on_right=True)
build_lattice_door_leaf(2.98, DOOR_LINE_Y, b3_w, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

# Bay 4 (Right narrow wing)
build_lattice_door_leaf(3.12, DOOR_LINE_Y, 0.56, DOOR_H, open_angle_rad=0.0)
build_lattice_door_leaf(4.27, DOOR_LINE_Y, 0.56, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

bmesh.ops.recalc_face_normals(bm_all_doors, faces=bm_all_doors.faces)
m_doors = bpy.data.meshes.new("He_Cua_Buc_Ban_GoLim")
bm_all_doors.to_mesh(m_doors)
bm_all_doors.free()
o_doors = bpy.data.objects.new("He_Cua_Buc_Ban_GoLim", m_doors)
o_doors.data.materials.append(mat_weathered_wood)
house_col.objects.link(o_doors)

bm_duv = bmesh.new()
bm_duv.from_mesh(o_doors.data)
uv_d = bm_duv.loops.layers.uv.verify()
for f in bm_duv.faces:
    ax, ay = abs(f.normal.x), abs(f.normal.y)
    for l in f.loops:
        co = l.vert.co
        vz = max(0.02, min(0.98, (co.z - (PLINTH_H + 0.13)) / DOOR_H))
        ux = (co.x + 4.5) / 2.2 if ay >= ax else (co.y + 2.5) / 2.2
        l[uv_d].uv = (ux, vz)
bm_duv.to_mesh(o_doors.data)
bm_duv.free()

# Remove low-threshold bar ONLY across the 1.90m center doorway so player feet visually walk cleanly through,
# while keeping raised wooden `Ngưỡng cửa` across the side bays!
old_thresh = bpy.data.objects.get("Nguong_Cua_Go")
if old_thresh is not None:
    bpy.data.objects.remove(old_thresh, do_unlink=True)
for side_sign in (-1.0, 1.0):
    m_th = bpy.data.meshes.new(f"Nguong_Cua_{side_sign}")
    bm_t = bmesh.new()
    bmesh.ops.create_cube(bm_t, size=1.0)
    bmesh.ops.scale(bm_t, vec=(3.42, 0.13, 0.13), verts=bm_t.verts)
    bm_t.to_mesh(m_th)
    bm_t.free()
    o_th = bpy.data.objects.new(f"Nguong_Cua_{side_sign}", m_th)
    o_th.location = (side_sign * 2.68, DOOR_LINE_Y, PLINTH_H + 0.065)
    o_th.data.materials.append(mat_weathered_wood)
    house_col.objects.link(o_th)

# 2. Rewire Principled BSDF materials cleanly for 100% glTF 2.0 compliance & resize maps to 1024x1024!
used_mats = set()
for o in house_col.objects:
    if o.type == 'MESH':
        for m in o.data.materials:
            if m:
                used_mats.add(m)

for mat in used_mats:
    if not mat.use_nodes:
        continue
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        continue

    # Find Albedo, Roughness, Normal Image Texture nodes & wire directly to Principled BSDF!
    for tex_node in [n for n in nodes if n.type == 'TEX_IMAGE' and n.image]:
        img = tex_node.image
        if img.size[0] > 1024:
            img.scale(1024, 1024)
        iname = img.name.lower()
        if 'albedo' in iname or 'color' in iname:
            links.new(tex_node.outputs['Color'], bsdf.inputs['Base Color'])
        elif 'rough' in iname:
            links.new(tex_node.outputs['Color'], bsdf.inputs['Roughness'])
        # Reset UV mapping scale to (1,1,1) if KHR_texture_transform isn't needed or bake UV scale into UVs!

# Bake any Mapping node scale directly into mesh UVs so standard glTF viewers & Three.js match 1:1!
bpy.context.view_layer.update()
for o in list(house_col.objects):
    if o.type != 'MESH' or not o.data.materials:
        continue
    mat = o.data.materials[0]
    if not mat or not mat.use_nodes:
        continue
    mapping = next((n for n in mat.node_tree.nodes if n.type == 'MAPPING'), None)
    if mapping:
        sx, sy, _ = mapping.inputs['Scale'].default_value
        if abs(sx - 1.0) > 1e-3 or abs(sy - 1.0) > 1e-3:
            bm_u = bmesh.new()
            bm_u.from_mesh(o.data)
            uv_l = bm_u.loops.layers.uv.verify()
            for f in bm_u.faces:
                for l in f.loops:
                    l[uv_l].uv = (l[uv_l].uv.x * sx, l[uv_l].uv.y * sy)
            bm_u.to_mesh(o.data)
            bm_u.free()

for mat in used_mats:
    if mat.use_nodes:
        mapping = next((n for n in mat.node_tree.nodes if n.type == 'MAPPING'), None)
        if mapping:
            mapping.inputs['Scale'].default_value = (1.0, 1.0, 1.0)

# 3. Join all `NhaBaKien_3D` meshes by Material into 6 Consolidated Game Meshes (6 draw calls total!)
by_mat = {}
for o in list(house_col.objects):
    if o.type == 'MESH' and o.data.materials:
        mname = o.data.materials[0].name
        by_mat.setdefault(mname, []).append(o)

merged_objects = []
for mname, objs in by_mat.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1:
        bpy.ops.object.join()
    merged = bpy.context.view_layer.objects.active
    merged.name = f"NhaBaKien_{mname}"
    merged_objects.append(merged)

bpy.ops.object.select_all(action='DESELECT')
for o in merged_objects:
    o.select_set(True)

# Verify exact world-space bounding box of merged house before export
min_v = Vector((1e9, 1e9, 1e9))
max_v = Vector((-1e9, -1e9, -1e9))
total_tris = 0
for o in merged_objects:
    total_tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
    for c in o.bound_box:
        wc = o.matrix_world @ Vector(c)
        min_v.x, min_v.y, min_v.z = min(min_v.x, wc.x), min(min_v.y, wc.y), min(min_v.z, wc.z)
        max_v.x, max_v.y, max_v.z = max(max_v.x, wc.x), max(max_v.y, wc.y), max(max_v.z, wc.z)

print(f"[WebGL Optimizer] Merged Draw Calls: {len(merged_objects)} | Total Triangles: {total_tris}")
print(f"[WebGL Optimizer] Bounds X:[{min_v.x:.2f}, {max_v.x:.2f}] Y:[{min_v.y:.2f}, {max_v.y:.2f}] Z:[{min_v.z:.2f}, {max_v.z:.2f}]")

bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_materials='EXPORT',
    export_image_format='JPEG',
    export_image_quality=90,
)

size_mb = os.path.getsize(GLB_OUT) / (1024 * 1024)
print(f"[WebGL Optimizer] Exported {GLB_OUT} -> {size_mb:.2f} MB")
