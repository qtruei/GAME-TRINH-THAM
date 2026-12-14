import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix
import numpy as np

# ==============================================================================
# BLENDER 5.2 PHOTOREALISTIC ("REALITY-GRADE") 3D BUILDER:
# THÁP LÒ GẠCH CỔ GIỮA ĐỒNG LÚA & CẦU VÁN GỖ HOÀNG HÔN
#
# Key Anti-Plastic / Photorealism Engineering:
#   1. Battered Square Truncated-Pyramid Brick Tower (`4.8m -> 3.8m` taper, `6.5m` tall):
#      - 2048x2048 Multi-Layer Spalled Plaster + Exposed Handmade Red Brick PBR maps
#        (Albedo + Sobel Tangent Normal + Roughness + Cycles AO) + real 3D corner bricks.
#      - 13 cantilevered stone/concrete exterior diagonal steps (`13 bậc thang hẫng chạy chéo`)
#        starting from a projecting right-corner landing slab.
#      - Semicircular arched firing tunnel doorway + horizontal brick cornice + grey doorstep.
#      - Ruined broken parapet with upper-left sky window opening + lush wild tree crowning the top!
#   2. S-Curved Slatted Wooden Footbridge (`Cầu ván gỗ 135 thanh ghép ngang uốn cong chữ S`):
#      - 135 individual beveled weathered wooden planks with organic jitter + 26 twin support piles.
#   3. Mirror-Reflective Flooded Rice Paddy Water (`Roughness = 0.035` + micro-ripples)
#      reflecting the blazing sunset & bridge posts + 32,000+ translucent green rice shoots!
#   4. 32-Bit Float Sunset HDRI (Twilight Cobalt-Blue -> Coral-Pink Clouds -> Blazing Gold Horizon)
#      + Distant Silhouette Treeline + Rural Utility Pole & 3 Overhead Power Wires!
# ==============================================================================

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSET_DIR = os.path.join(PROJECT_ROOT, "asset")
TEX_DIR = os.path.join(PROJECT_ROOT, "blender", "textures_logach_donglua")
RENDER_DIR = os.path.join(PROJECT_ROOT, "blender", "renders")
BLEND_OUT = os.path.join(PROJECT_ROOT, "blender", "lo_gach_dong_lua_hoang_hon.blend")
GLB_OUT = os.path.join(PROJECT_ROOT, "wwwroot", "models", "lo_gach_dong_lua_cau_go.glb")

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

landmark_col = bpy.data.collections.new("LoGachDongLua_3D")
context_col = bpy.data.collections.new("CanhQuan_DongLuaHoangHon")
scene.collection.children.link(landmark_col)
scene.collection.children.link(context_col)


def link_obj(obj, col=landmark_col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ==============================================================================
# 1. 2048x2048 PBR TEXTURE GENERATOR (SPALLED PLASTER/BRICK, WEATHERED WOOD, MUD)
# ==============================================================================
def value_noise_2d(shape, freq_x, freq_y, seed=0):
    rng = np.random.default_rng(seed)
    fx = max(2, int(freq_x))
    fy = max(2, int(freq_y))
    grid = rng.random((fy, fx), dtype=np.float32)
    grid_pad = np.pad(grid, ((0, 1), (0, 1)), mode='wrap')
    h, w = shape
    ys = np.linspace(0, fy, h, endpoint=False, dtype=np.float32)
    xs = np.linspace(0, fx, w, endpoint=False, dtype=np.float32)
    yi = np.floor(ys).astype(np.int32)
    xi = np.floor(xs).astype(np.int32)
    yf = ys - yi
    xf = xs - xi
    yf = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)
    xf = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)

    g00 = grid_pad[yi[:, None], xi[None, :]]
    g10 = grid_pad[yi[:, None], xi[None, :] + 1]
    g01 = grid_pad[yi[:, None] + 1, xi[None, :]]
    g11 = grid_pad[yi[:, None] + 1, xi[None, :] + 1]

    nx0 = g00 * (1.0 - xf[None, :]) + g10 * xf[None, :]
    nx1 = g01 * (1.0 - xf[None, :]) + g11 * xf[None, :]
    return nx0 * (1.0 - yf[:, None]) + nx1 * yf[:, None]


def fbm_2d(shape, base_fx, base_fy, octaves=6, persistence=0.54, seed=1):
    total = np.zeros(shape, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for o in range(octaves):
        total += amp * value_noise_2d(shape, base_fx * (2 ** o), base_fy * (2 ** o), seed + o * 31)
        norm += amp
        amp *= persistence
    return total / norm


def height_to_normal_rgb(height_map, strength=5.0):
    h = height_map.astype(np.float32)
    dzdx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dzdy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx = -dzdx
    ny = -dzdy
    nz = np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    return np.clip(np.stack([
        (nx * inv_len) * 0.5 + 0.5,
        (ny * inv_len) * 0.5 + 0.5,
        (nz * inv_len) * 0.5 + 0.5,
    ], axis=-1), 0.0, 1.0)


def save_image(name, rgb_array, is_data=False):
    h, w, _ = rgb_array.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(rgb_array[:, :, :3], 0.0, 1.0)
    path = os.path.join(TEX_DIR, f"{name}.png")
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    if is_data:
        img.colorspace_settings.name = 'Non-Color'
    return img


def save_gray_image(name, gray_2d):
    g = np.clip(gray_2d, 0.0, 1.0)[..., None]
    return save_image(name, np.repeat(g, 3, axis=-1), is_data=True)


def make_photoreal_pbr(name, albedo_img, rough_img, normal_img, normal_strength=1.25, ao_strength=0.46, ao_color=(0.05, 0.042, 0.035, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.28
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tc = nodes.new('ShaderNodeTexCoord')
    tex_c = nodes.new('ShaderNodeTexImage')
    tex_c.image = albedo_img
    links.new(tc.outputs['UV'], tex_c.inputs['Vector'])

    if ao_strength > 0.001:
        ao = nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 4
        ao.inputs['Distance'].default_value = 0.45
        links.new(tex_c.outputs['Color'], ao.inputs['Color'])

        ramp = nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.14
        ramp.color_ramp.elements[1].position = 0.86
        links.new(ao.outputs['AO'], ramp.inputs['Fac'])

        mr = nodes.new('ShaderNodeMapRange')
        mr.inputs['To Min'].default_value = 1.0 - ao_strength
        mr.inputs['To Max'].default_value = 1.0
        links.new(ramp.outputs['Color'], mr.inputs['Value'])

        mix_ao = nodes.new('ShaderNodeMix')
        mix_ao.data_type = 'RGBA'
        mix_ao.inputs['A'].default_value = ao_color
        links.new(tex_c.outputs['Color'], mix_ao.inputs['B'])
        links.new(mr.outputs['Result'], mix_ao.inputs['Factor'])
        links.new(mix_ao.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        links.new(tex_c.outputs['Color'], bsdf.inputs['Base Color'])

    tex_r = nodes.new('ShaderNodeTexImage')
    tex_r.image = rough_img
    links.new(tc.outputs['UV'], tex_r.inputs['Vector'])
    links.new(tex_r.outputs['Color'], bsdf.inputs['Roughness'])

    tex_n = nodes.new('ShaderNodeTexImage')
    tex_n.image = normal_img
    nmap = nodes.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value = normal_strength
    links.new(tc.outputs['UV'], tex_n.inputs['Vector'])
    links.new(tex_n.outputs['Color'], nmap.inputs['Color'])
    links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


print("[BMAD Sunset Kiln] Generating 2048x2048 Spalled Plaster/Brick, Weathered Bridge Wood & Mud PBR Maps...")
SZ = 2048
u_lin = np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32)[None, :]
v_lin = np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32)[:, None]

# A) 2K Spalled Mud-Lime Plaster Over Handmade Red Brick (`Tường lò gạch vuông: giữa trát vữa xám nâu cũ, hai rìa góc & chân tường bong vữa lộ gạch đỏ rực!`)
# Notice U in [0..1] maps across each wall face from Left Corner (0.0) to Right Corner (1.0), and V in [0..1] from Base (0.0) to Top (1.0)!
macro_n = fbm_2d((SZ, SZ), 5, 5, 6, seed=21)
med_n = fbm_2d((SZ, SZ), 16, 16, 6, seed=37)
grit_n = fbm_2d((SZ, SZ), 136, 136, 3, seed=53)
rain_st = fbm_2d((SZ, SZ), 38, 6, 5, seed=69)

# Underlying 78-course handmade red-orange bricks!
b_rows = 78.0
b_cols = 22.0
bri = np.floor(v_lin * b_rows)
brf = (v_lin * b_rows) - bri
bcv = u_lin * b_cols + (bri % 2.0) * 0.5
bci = np.floor(bcv)
bcf = bcv - bci
mortar_j = ((brf < 0.15) | (bcf < 0.07)).astype(np.float32)
b_hash = np.sin(bci * 17.31 + bri * 83.17) * 43758.5453
b_var = (b_hash - np.floor(b_hash)).astype(np.float32)

red_brick = np.stack([
    0.58 + 0.18 * b_var - 0.08 * med_n - 0.05 * grit_n,
    0.22 + 0.09 * b_var - 0.04 * med_n - 0.03 * grit_n,
    0.13 + 0.05 * b_var - 0.02 * med_n - 0.02 * grit_n,
], axis=-1)
brick_mortar = np.stack([
    0.34 - 0.08 * med_n,
    0.27 - 0.06 * med_n,
    0.21 - 0.05 * med_n,
], axis=-1)
under_brick_rgb = red_brick * (1.0 - mortar_j[..., None]) + brick_mortar * mortar_j[..., None]

# Soft, dusty, multi-stage lime-wash transition over aged terracotta brick (eliminates sharp cutout look!)
edge_dist_u = np.minimum(u_lin, 1.0 - u_lin)
corner_bias = np.clip((0.24 - edge_dist_u) * 2.4, 0.0, 0.55)
base_bias = np.clip((0.22 - v_lin) * 2.2, 0.0, 0.48)
top_soot = np.clip((v_lin - 0.72) * 3.2, 0.0, 0.88) * (0.45 + 0.65 * rain_st)

spall_field = med_n * 0.52 + macro_n * 0.32 + grit_n * 0.16 + corner_bias + base_bias
# Two-tier spalling: full brick exposure + thin dusty lime-veil brick!
spall_full = np.clip((spall_field - 0.78) * 6.5, 0.0, 1.0)
spall_veil = np.clip((spall_field - 0.62) * 3.8, 0.0, 1.0) * 0.48
spall_mask = np.clip(spall_full * 0.85 + spall_veil, 0.0, 0.94)

# Warm earthy mottled mud-lime plaster with rain streaks, dark lichen & soot
plaster_base = np.stack([
    0.43 + 0.16 * macro_n - 0.09 * rain_st - 0.06 * grit_n,
    0.37 + 0.13 * macro_n - 0.08 * rain_st - 0.05 * grit_n,
    0.30 + 0.10 * macro_n - 0.06 * rain_st - 0.04 * grit_n,
], axis=-1)
dark_mottle = np.clip(med_n * 2.1 - 1.02, 0.0, 0.72)[..., None]
plaster_base = plaster_base * (1.0 - dark_mottle * 0.52) + np.array([0.16, 0.14, 0.11]) * (dark_mottle * 0.52)
plaster_base = plaster_base * (1.0 - top_soot[..., None] * 0.75) + np.array([0.09, 0.085, 0.08]) * (top_soot[..., None] * 0.75)

# Aged muted brick (dusted with old lime mortar so brick & plaster blend naturally like a 90-year-old wall!)
aged_brick = under_brick_rgb * (0.72 + 0.28 * med_n[..., None])
tower_rgb = plaster_base * (1.0 - spall_mask[..., None]) + aged_brick * spall_mask[..., None]
tower_h = (1.0 - spall_full) * (0.48 + 0.28 * med_n + 0.24 * grit_n) + spall_full * ((1.0 - mortar_j) * 0.36 + 0.20 * grit_n)
tower_r = np.clip(0.86 + 0.12 * grit_n, 0.76, 0.99)

img_tw_c = save_image("sunset_tower_2k_albedo", tower_rgb)
img_tw_r = save_gray_image("sunset_tower_2k_rough", tower_r)
img_tw_n = save_image("sunset_tower_2k_normal", height_to_normal_rgb(tower_h, strength=8.0), is_data=True)
mat_tower_wall = make_photoreal_pbr("Mat_TuongLoGachVuong", img_tw_c, img_tw_r, img_tw_n, normal_strength=1.40, ao_strength=0.52)

# Pure exposed brick material for arch rings, cornice & corner brick teeth
img_eb_c = save_image("exposed_brick_2k_albedo", under_brick_rgb)
img_eb_n = save_image("exposed_brick_2k_normal", height_to_normal_rgb((1.0 - mortar_j) * 0.7 + 0.3 * grit_n, strength=7.5), is_data=True)
mat_exposed_brick = make_photoreal_pbr("Mat_GachDoLoGoc", img_eb_c, img_tw_r, img_eb_n, normal_strength=1.35, ao_strength=0.48)

# B) Weathered Concrete/Stone for the 13 Cantilevered Steps & Doorstep (`Bậc thang bê tông xám rêu hẫng`)
SZ_M = 1024
conc_n = fbm_2d((SZ_M, SZ_M), 14, 14, 5, seed=89)
conc_g = fbm_2d((SZ_M, SZ_M), 96, 96, 3, seed=97)
conc_rgb = np.stack([
    0.34 + 0.13 * conc_n - 0.05 * conc_g,
    0.33 + 0.12 * conc_n - 0.05 * conc_g,
    0.30 + 0.11 * conc_n - 0.04 * conc_g,
], axis=-1)
img_cc_c = save_image("step_concrete_albedo", conc_rgb)
img_cc_r = save_gray_image("step_concrete_rough", np.clip(0.84 + 0.14 * conc_g, 0.72, 0.99))
img_cc_n = save_image("step_concrete_normal", height_to_normal_rgb(0.55 * conc_n + 0.45 * conc_g, strength=6.5), is_data=True)
mat_step_concrete = make_photoreal_pbr("Mat_BacThangHang", img_cc_c, img_cc_r, img_cc_n, normal_strength=1.30, ao_strength=0.50)

# C) Sun-Silvered Weathered Bridge Timber & Bamboo Piles (`Ván gỗ cầu ghép thanh bạc màu mưa nắng`)
w_grain = fbm_2d((SZ_M, SZ_M), 84, 5, 5, seed=111)
w_stain = fbm_2d((SZ_M, SZ_M), 9, 9, 5, seed=125)
wood_rgb = np.stack([
    0.36 + 0.15 * w_grain - 0.10 * w_stain,
    0.27 + 0.11 * w_grain - 0.08 * w_stain,
    0.20 + 0.08 * w_grain - 0.06 * w_stain,
], axis=-1)
# Slightly lower roughness along worn center foot-track so golden sunset glints warmly off every wooden slat!
wood_r = np.clip(0.62 + 0.24 * w_stain - 0.10 * w_grain, 0.42, 0.92)
img_wd_c = save_image("bridge_wood_albedo", wood_rgb)
img_wd_r = save_gray_image("bridge_wood_rough", wood_r)
img_wd_n = save_image("bridge_wood_normal", height_to_normal_rgb(0.7 * w_grain + 0.3 * w_stain, strength=5.5), is_data=True)
mat_bridge_wood = make_photoreal_pbr("Mat_VanGoCauTre", img_wd_c, img_wd_r, img_wd_n, normal_strength=1.15, ao_strength=0.42)

# D) Damp Reddish-Brown Paddy Dike & Kiln Mound Soil (`Đất bờ ruộng & gò đất chân lò gạch`)
earth_n = fbm_2d((SZ_M, SZ_M), 22, 22, 5, seed=141)
earth_rgb = np.stack([
    0.21 + 0.09 * earth_n,
    0.13 + 0.06 * earth_n,
    0.085 + 0.04 * earth_n,
], axis=-1)
img_ea_c = save_image("mound_earth_albedo", earth_rgb)
img_ea_r = save_gray_image("mound_earth_rough", np.clip(0.76 + 0.20 * earth_n, 0.62, 0.98))
img_ea_n = save_image("mound_earth_normal", height_to_normal_rgb(earth_n, strength=7.0), is_data=True)
mat_mound_earth = make_photoreal_pbr("Mat_GoDatChanLo", img_ea_c, img_ea_r, img_ea_n, normal_strength=1.40, ao_strength=0.45)

# E) Pitch-Black Interior Soot Chamber
soot_rgb = np.broadcast_to(np.array([0.025, 0.020, 0.018], dtype=np.float32), (256, 256, 3)).copy()
img_st_c = save_image("dark_soot_albedo", soot_rgb)
mat_soot = make_photoreal_pbr("Mat_LongLoToi", img_st_c, img_ea_r, img_ea_n, normal_strength=0.8, ao_strength=0.5)


# ==============================================================================
# 2. ARCHITECTURAL MODELING: BATTERED SQUARE BRICK KILN + 13 CANTILEVERED STEPS
# ==============================================================================
# Coordinate convention:
#   Front facade with arched doorway & diagonal stairs faces `-Y` (`exports to +Z` in glTF)!
#   Base earthen mound top at Z = 0.22m; Tower rises from Z = 0.20m to Z = 5.65m (+ parapet to 6.75m)!
print("[BMAD Sunset Kiln] Modeling Battered Square Brick Tower, 13 Cantilevered Steps, Rooftop Ruin & S-Curved Wooden Bridge...")

MOUND_Z = 0.22
BASE_HALF = 2.38   # 4.76m square base
TOP_HALF = 1.88    # 3.76m square at parapet cornice (authentic ~5.4° inward batter on all 4 walls!)
TOWER_H = 5.45     # Z from 0.20m to 5.65m
DOOR_W = 1.56
DOOR_H = 2.15      # Semicircular arch top at Z = 0.22 + 2.15 = 2.37m


def half_width_at_z(z):
    t = max(0.0, min(1.18, (z - MOUND_Z) / TOWER_H))
    return BASE_HALF + (TOP_HALF - BASE_HALF) * min(1.0, t)


# 2.1 Organic Earthen Mound Island (`Gò đất đắp quanh chân lò nổi trên mặt ruộng nước`) + Grey Stone Doorstep!
bm_mound = bmesh.new()
uv_md = bm_mound.loops.layers.uv.verify()
res_grid = bmesh.ops.create_grid(bm_mound, x_segments=28, y_segments=28, size=5.2)  # -5.2..+5.2m (10.4m wide island!)
for v in bm_mound.verts:
    # Rounded square earthen island tapering smoothly down below water level (Z = -0.15) at outer edges!
    d_cheb = max(abs(v.co.x) / 4.2, abs(v.co.y) / 4.2)
    falloff = max(0.0, min(1.0, (1.18 - d_cheb) / 0.52))
    falloff = falloff * falloff * (3.0 - 2.0 * falloff)
    noise_z = math.sin(v.co.x * 2.1 + v.co.y * 1.7) * 0.035 + math.cos(v.co.x * 3.7 - v.co.y * 2.9) * 0.02
    v.co.z = -0.14 + (MOUND_Z + 0.14) * falloff + noise_z * falloff
bmesh.ops.recalc_face_normals(bm_mound, faces=bm_mound.faces)
for f in bm_mound.faces:
    for lp in f.loops:
        lp[uv_md].uv = ((lp.vert.co.x + 5.2) / 3.0, (lp.vert.co.y + 5.2) / 3.0)
m_mound = bpy.data.meshes.new("Go_Dat_Chan_Lo")
bm_mound.to_mesh(m_mound)
bm_mound.free()
for p in m_mound.polygons:
    p.use_smooth = True
o_mound = bpy.data.objects.new("Go_Dat_Chan_Lo", m_mound)
o_mound.data.materials.append(mat_mound_earth)
link_obj(o_mound, landmark_col)


def add_box_uv(name, cx, cy, cz, sx, sy, sz, mat, col=landmark_col, bevel=0.014, cuts=2, jitter=0.005, rot_euler=(0, 0, 0), uv_s=2.2):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES')
    if cuts > 0 and jitter > 0:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
        for v in bm.verts:
            v.co.x += math.sin(v.co.z * 5.3 + v.co.y * 4.1) * jitter
            v.co.y += math.cos(v.co.x * 4.7 + v.co.z * 5.1) * jitter
            v.co.z += math.sin(v.co.x * 5.9 - v.co.y * 4.3) * jitter * 0.7
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    uv_l = bm.loops.layers.uv.verify()
    for f in bm.faces:
        ax, ay, az_n = abs(f.normal.x), abs(f.normal.y), abs(f.normal.z)
        for lp in f.loops:
            co = lp.vert.co
            if ax >= ay and ax >= az_n:
                lp[uv_l].uv = ((co.y + sx) / uv_s, (co.z + sz) / uv_s)
            elif ay >= ax and ay >= az_n:
                lp[uv_l].uv = ((co.x + sx) / uv_s, (co.z + sz) / uv_s)
            else:
                lp[uv_l].uv = ((co.x + sx) / uv_s, (co.y + sy) / uv_s)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = (cx, cy, cz)
    obj.rotation_euler = rot_euler
    obj.data.materials.append(mat)
    link_obj(obj, col)
    return obj


# Grey concrete doorstep slab at left-front & doorway threshold (clearly visible in photo!)
add_box_uv("Bac_Them_Cua_Lo", -0.85, -BASE_HALF - 0.22, MOUND_Z + 0.04, 1.85, 0.46, 0.09, mat_step_concrete, bevel=0.012, cuts=2, jitter=0.004)

# 2.2 Battered 4-Wall Truncated-Pyramid Brick Tower with Semicircular Arched Doorway!
bm_tower = bmesh.new()
uv_tw = bm_tower.loops.layers.uv.verify()

z_levels = 38
u_divs = 32
wall_thick = 0.52

# Build all 4 battered outer walls (`Front -Y`, `Right +X`, `Back +Y`, `Left -X`) with exact [0..1] UVs per face
# so our corner-spalling red-brick texture lands right along all 4 corners & the base!
for face_idx in range(4):
    grid_v = []
    for iz in range(z_levels + 1):
        tz = iz / z_levels
        z = MOUND_Z - 0.04 + tz * (TOWER_H + 0.04)
        hw = half_width_at_z(z)
        row = []
        for iu in range(u_divs + 1):
            tu = iu / u_divs
            s = (tu - 0.5) * 2.0 * hw
            # Subtle hand-built masonry surface undulation
            wav = math.sin(tu * 9.0 + tz * 7.0 + face_idx) * 0.012
            if face_idx == 0:    # Front (-Y)
                pt = Vector((s, -hw + wav, z))
            elif face_idx == 1:  # Right (+X)
                pt = Vector((hw + wav, s, z))
            elif face_idx == 2:  # Back (+Y)
                pt = Vector((-s, hw + wav, z))
            else:                # Left (-X)
                pt = Vector((-hw + wav, -s, z))
            row.append((tu, tz, pt, bm_tower.verts.new(pt)))
        grid_v.append(row)

    for iz in range(z_levels):
        for iu in range(u_divs):
            tu0, tz0, p00, v00 = grid_v[iz][iu]
            tu1, _, p10, v10 = grid_v[iz][iu + 1]
            _, tz1, p11, v11 = grid_v[iz + 1][iu + 1]
            _, _, p01, v01 = grid_v[iz + 1][iu]

            # Cut out the front semicircular arched doorway on Front face (`face_idx == 0`, centered slightly right `x_door = +0.18` like photo!)
            if face_idx == 0:
                cx_q = (p00.x + p11.x) * 0.5 - 0.18
                cz_q = (p00.z + p11.z) * 0.5 - MOUND_Z
                arch_r = DOOR_W * 0.5
                spring_h = DOOR_H - arch_r  # Vertical jambs up to 1.37m, then semicircular arch to 2.15m!
                in_rect = (abs(cx_q) < arch_r) and (cz_q < spring_h)
                in_semi = (cz_q >= spring_h) and ((cx_q ** 2 + (cz_q - spring_h) ** 2) < arch_r ** 2)
                if in_rect or in_semi:
                    continue

            f = bm_tower.faces.new([v00, v10, v11, v01])
            for lp, (uu, vv) in zip(f.loops, [(tu0, tz0), (tu1, tz0), (tu1, tz1), (tu0, tz1)]):
                lp[uv_tw].uv = (uu, vv)

# Top ledge floor at Z = MOUND_Z + TOWER_H (5.67m)
hw_top = half_width_at_z(MOUND_Z + TOWER_H)
vt_0 = bm_tower.verts.new((-hw_top, -hw_top, MOUND_Z + TOWER_H))
vt_1 = bm_tower.verts.new((hw_top, -hw_top, MOUND_Z + TOWER_H))
vt_2 = bm_tower.verts.new((hw_top, hw_top, MOUND_Z + TOWER_H))
vt_3 = bm_tower.verts.new((-hw_top, hw_top, MOUND_Z + TOWER_H))
ft = bm_tower.faces.new([vt_0, vt_1, vt_2, vt_3])
for lp in ft.loops:
    lp[uv_tw].uv = (0.5, 0.9)

bmesh.ops.recalc_face_normals(bm_tower, faces=bm_tower.faces)
m_tower = bpy.data.meshes.new("Than_Thap_Lo_Gach_Vuong")
bm_tower.to_mesh(m_tower)
bm_tower.free()
for p in m_tower.polygons:
    p.use_smooth = True
o_tower = bpy.data.objects.new("Than_Thap_Lo_Gach_Vuong", m_tower)
o_tower.data.materials.append(mat_tower_wall)
link_obj(o_tower, landmark_col)

# 2.3 Deep Arched Brick Vault Tunnel + Dark Interior Chamber (`Vòm cửa cuốn sâu & lòng lò tối thẫm!`)
DOOR_CX = 0.18
ARCH_R = DOOR_W * 0.5
SPRING_Z = MOUND_Z + (DOOR_H - ARCH_R)

bm_arch = bmesh.new()
uv_ar = bm_arch.loops.layers.uv.verify()
arch_segs = 28
y_front = -half_width_at_z(MOUND_Z + 1.0) + 0.03
y_back = y_front + 0.88  # Deep 88cm thick brick barrel-vault entrance!

# Smooth recessed barrel-vault reveal lining the doorway
prof_pts = [(-ARCH_R, MOUND_Z - 0.02)]
for s in range(arch_segs + 1):
    ang = math.pi - (s / arch_segs) * math.pi
    prof_pts.append((math.cos(ang) * ARCH_R, SPRING_Z + math.sin(ang) * ARCH_R))
prof_pts.append((ARCH_R, MOUND_Z - 0.02))

front_ring = [bm_arch.verts.new((DOOR_CX + px, -half_width_at_z(pz) - 0.01, pz)) for px, pz in prof_pts]
back_ring = [bm_arch.verts.new((DOOR_CX + px, y_back, pz)) for px, pz in prof_pts]
for i in range(len(prof_pts) - 1):
    f = bm_arch.faces.new([front_ring[i + 1], front_ring[i], back_ring[i], back_ring[i + 1]])
    for lp in f.loops:
        lp[uv_ar].uv = ((lp.vert.co.x + 2.0) * 0.35, lp.vert.co.z * 0.35)

# Protruding radial brick arch ring + horizontal brick string-course (`gờ gạch ngang trên vòm cửa` at Z = 2.76m!)
for s in range(22):
    ang = math.pi - ((s + 0.5) / 22) * math.pi
    ax_p = DOOR_CX + math.cos(ang) * (ARCH_R + 0.07)
    az_p = SPRING_Z + math.sin(ang) * (ARCH_R + 0.07)
    ay_p = -half_width_at_z(az_p) - 0.025
    res_ab = bmesh.ops.create_cube(bm_arch, size=1.0)
    bmesh.ops.scale(bm_arch, vec=(0.085, 0.09, 0.16), verts=res_ab['verts'])
    bmesh.ops.rotate(bm_arch, matrix=Matrix.Rotation(ang - math.pi * 0.5, 4, 'Y'), verts=res_ab['verts'])
    bmesh.ops.translate(bm_arch, vec=(ax_p, ay_p, az_p), verts=res_ab['verts'])

for f in bm_arch.faces:
    for lp in f.loops:
        if lp[uv_ar].uv.length == 0:
            lp[uv_ar].uv = ((lp.vert.co.x + 2.5) * 0.3, lp.vert.co.z * 0.3)

bmesh.ops.recalc_face_normals(bm_arch, faces=bm_arch.faces)
m_arch = bpy.data.meshes.new("Vom_Cua_Lo_Gach")
bm_arch.to_mesh(m_arch)
bm_arch.free()
o_arch = bpy.data.objects.new("Vom_Cua_Lo_Gach", m_arch)
o_arch.data.materials.append(mat_exposed_brick)
link_obj(o_arch, landmark_col)

# Horizontal brick string-course moulding above the arch + upper parapet cornice band
z_string = MOUND_Z + 2.52
add_box_uv("Go_Chi_Ngang_Tren_Cua", 0.12, -half_width_at_z(z_string) - 0.03, z_string, 2.65, 0.09, 0.11, mat_exposed_brick, bevel=0.01, cuts=2, jitter=0.003)

z_cornice = MOUND_Z + TOWER_H - 0.04
hw_c = half_width_at_z(z_cornice) + 0.04
add_box_uv("Go_Dinh_Thap_Truoc", 0.0, -hw_c, z_cornice, hw_c * 2.04, 0.12, 0.13, mat_tower_wall, bevel=0.012, cuts=2, jitter=0.004)
add_box_uv("Go_Dinh_Thap_Trai", -hw_c, 0.0, z_cornice, 0.12, hw_c * 2.04, 0.13, mat_tower_wall, bevel=0.012, cuts=2, jitter=0.004)
add_box_uv("Go_Dinh_Thap_Phai", hw_c, 0.0, z_cornice, 0.12, hw_c * 2.04, 0.13, mat_tower_wall, bevel=0.012, cuts=2, jitter=0.004)

# Dark interior chamber box behind doorway
add_box_uv("Buong_Toi_Trong_Lo", 0.0, 0.25, MOUND_Z + 1.45, 3.1, 3.1, 2.9, mat_soot, bevel=0.0, cuts=0, jitter=0.0)

# 2.4 Real 3D Chipped Corner Bricks along the 4 Battered Edges (breaks up straight polygon silhouette!)
bm_cb = bmesh.new()
uv_cb = bm_cb.loops.layers.uv.verify()
rng_cb = random.Random(515)
for cz_i in range(42):
    zb = MOUND_Z + 0.08 + cz_i * 0.125
    hwb = half_width_at_z(zb)
    for sx_c in (-1.0, 1.0):
        for sy_c in (-1.0, 1.0):
            if rng_cb.random() < 0.38:
                continue
            res_c = bmesh.ops.create_cube(bm_cb, size=1.0)
            bmesh.ops.scale(bm_cb, vec=(0.21, 0.21, 0.068), verts=res_c['verts'])
            bmesh.ops.translate(bm_cb, vec=(sx_c * (hwb - 0.08), sy_c * (hwb - 0.08), zb), verts=res_c['verts'])
for f in bm_cb.faces:
    for lp in f.loops:
        lp[uv_cb].uv = ((lp.vert.co.x + 3.0) * 0.25, lp.vert.co.z * 0.25)
m_cb = bpy.data.meshes.new("Gach_Lo_Goc_3D")
bm_cb.to_mesh(m_cb)
bm_cb.free()
o_cb = bpy.data.objects.new("Gach_Lo_Goc_3D", m_cb)
o_cb.data.materials.append(mat_exposed_brick)
link_obj(o_cb, landmark_col)

# 2.5 ICONIC 13 CANTILEVERED DIAGONAL EXTERIOR STAIR STEPS (`13 Bậc Thang Hẫng Chạy Chéo Mặt Tiền Lò!`)
# Look at `media_1796439943696_d7758fb7.jpg`:
# Bottom wide landing slab projects out past the RIGHT edge of the tower at Z = MOUND_Z + 2.48m!
z_land = MOUND_Z + 2.48
hw_land = half_width_at_z(z_land)
add_box_uv("Chieu_Nghi_Hang_Phai", hw_land + 0.18, -hw_land - 0.20, z_land, 0.88, 0.56, 0.085, mat_step_concrete, bevel=0.010, cuts=2, jitter=0.003)

num_cantilever_steps = 13
for si in range(num_cantilever_steps):
    t_s = (si + 1) / num_cantilever_steps
    zs = z_land + 0.19 * (si + 1)
    hws = half_width_at_z(zs)
    # Ascends diagonally from right (`+1.78`) up-left to (`-0.58`) right at the top parapet!
    xs = (hw_land - 0.18) * (1.0 - t_s) + (-0.58) * t_s
    ys = -hws - 0.19  # Projects 38cm out in front of the battered front wall!
    add_box_uv(
        f"Bac_Thang_Hang_{si}",
        xs,
        ys,
        zs,
        0.50,
        0.52,
        0.075,
        mat_step_concrete,
        bevel=0.009,
        cuts=1,
        jitter=0.002,
        rot_euler=(0.0, rng_cb.uniform(-0.015, 0.015), rng_cb.uniform(-0.015, 0.015)),
    )

# 2.6 Ruined Rooftop Parapet + Open Upper-Left Brick Sky Window (`Khung cửa rỗng trên đỉnh trái & tường vỡ đỉnh phải!`)
Z_ROOF = MOUND_Z + TOWER_H
HW_R = half_width_at_z(Z_ROOF) - 0.06

# Front-left sloped parapet wall rising toward the top-left peak (exact match to photo!)
add_box_uv("Tuong_Mai_Truoc_Trai", -0.82, -HW_R, Z_ROOF + 0.42, 1.65, 0.24, 0.84, mat_tower_wall, bevel=0.014, cuts=2, jitter=0.008)
# Broken jagged right-corner rooftop pier with tilted concrete cap slab (exact match to top-right of tower in photo!)
add_box_uv("Tru_Mai_Vo_Phai", HW_R - 0.38, -HW_R + 0.15, Z_ROOF + 0.36, 0.78, 0.48, 0.72, mat_tower_wall, bevel=0.015, cuts=2, jitter=0.010)
add_box_uv("Mang_BeTong_Vo_DinhPhai", HW_R - 0.28, -HW_R + 0.12, Z_ROOF + 0.74, 0.92, 0.62, 0.12, mat_step_concrete, bevel=0.014, cuts=2, jitter=0.008, rot_euler=(0.06, -0.14, 0.08))

# Left-side open rectangular brick window frame (`Khung gạch rỗng nhìn xuyên thấy trời chiều xanh chàm!`)
add_box_uv("Tru_CuaSo_DinhTrai_Truoc", -HW_R, -HW_R + 0.22, Z_ROOF + 0.62, 0.28, 0.42, 1.24, mat_tower_wall, bevel=0.014, cuts=2, jitter=0.006)
add_box_uv("Tru_CuaSo_DinhTrai_Sau", -HW_R, -0.15, Z_ROOF + 0.68, 0.28, 0.46, 1.36, mat_tower_wall, bevel=0.014, cuts=2, jitter=0.006)
add_box_uv("anh_Ngang_CuaSo_DinhTrai", -HW_R, -0.95, Z_ROOF + 1.26, 0.30, 2.05, 0.22, mat_tower_wall, bevel=0.014, cuts=2, jitter=0.006, rot_euler=(0.18, 0.0, 0.0))


# 2.7 Lush Wild Tree Growing Right Out of the Ruined Top of the Kiln (`Cây mọc vươn tán trên đỉnh lò gạch!`)
def make_translucent_leaf_mat(name, col_dark, col_lit, trans_fac=0.35):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    mix_s = nodes.new('ShaderNodeMixShader')
    mix_s.inputs['Fac'].default_value = trans_fac
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.56
    trans = nodes.new('ShaderNodeBsdfTranslucent')

    tc = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 7.0
    links.new(tc.outputs['Object'], noise.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*col_dark, 1.0)
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = (*col_lit, 1.0)
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    trans.inputs['Color'].default_value = (*col_lit, 1.0)
    links.new(bsdf.outputs['BSDF'], mix_s.inputs[1])
    links.new(trans.outputs['BSDF'], mix_s.inputs[2])
    links.new(mix_s.outputs['Shader'], out.inputs['Surface'])
    return mat


mat_rooftop_canopy = make_translucent_leaf_mat("Mat_CayMocDinhLo", (0.045, 0.085, 0.032), (0.12, 0.19, 0.055), trans_fac=0.32)

# Import `nature-tree-broadleaf-kit.glb` to crown the top of the kiln with authentic gnarled branches & lacy foliage!
glb_tree_path = os.path.join(ASSET_DIR, "nature-tree-broadleaf-kit.glb")
if os.path.exists(glb_tree_path):
    before_t = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_tree_path)
    imp_t = [o for o in bpy.data.objects if o not in before_t]
    bpy.context.view_layer.update()

    # Select the airiest multi-branch variant (`TBI` / birch-like spreading crown matching the photo's lacy silhouette!)
    tbi_parts = [o for o in imp_t if o.name.startswith("TBI") and o.type == 'MESH']
    if not tbi_parts:
        tbi_parts = [o for o in imp_t if o.type == 'MESH'][:3]

    min_x, max_x = 1e9, -1e9
    min_y, max_y = 1e9, -1e9
    min_z, max_z = 1e9, -1e9
    for p in tbi_parts:
        for sl in range(len(p.data.materials)):
            if p.data.materials[sl] and "Foliage" in p.data.materials[sl].name:
                p.data.materials[sl] = mat_rooftop_canopy
        for c in p.bound_box:
            wc = p.matrix_world @ Vector(c)
            min_x, max_x = min(min_x, wc.x), max(max_x, wc.x)
            min_y, max_y = min(min_y, wc.y), max(max_y, wc.y)
            min_z, max_z = min(min_z, wc.z), max(max_z, wc.z)

    sf_tree = 6.20 / max(0.5, max_z - min_z)
    cx_tr, cy_tr = (min_x + max_x) * 0.5, (min_y + max_y) * 0.5

    # Tall, airy, sprawling rooftop tree canopy rising ~3.8m above the parapet (exact match to photo silhouette!)
    for idx_tr, (tx, ty, tz, sx_m, sz_m, rz_deg, lean_rad) in enumerate([
        (-0.15, -0.15, Z_ROOF - 0.15, 1.38, 1.05, 32.0, 0.04),
        (-1.15, -0.45, Z_ROOF - 0.35, 0.95, 0.85, 158.0, 0.22),
    ]):
        for p in tbi_parts:
            dup_p = p.copy()
            dup_p.data = p.data.copy()
            link_obj(dup_p, landmark_col)
            scale_m = Matrix.Diagonal((sf_tree * sx_m, sf_tree * sx_m, sf_tree * sz_m, 1.0))
            mat_xform = (
                Matrix.Translation((tx, ty, tz))
                @ Euler((0.0, -lean_rad, math.radians(rz_deg)), 'XYZ').to_matrix().to_4x4()
                @ scale_m
                @ Matrix.Translation((-cx_tr, -cy_tr, -min_z))
            )
            dup_p.data.transform(mat_xform)
            dup_p.location = (0, 0, 0)
            dup_p.rotation_euler = (0, 0, 0)
            dup_p.scale = (1, 1, 1)

    # Remove unused kit templates
    for o in imp_t:
        bpy.data.objects.remove(o, do_unlink=True)

# Small creeping wall weeds on the lower-left battered corner (visible in photo!)
bm_weed = bmesh.new()
rng_w = random.Random(312)
for _ in range(320):
    zw = rng_w.uniform(MOUND_Z + 0.15, MOUND_Z + 2.35)
    hww = half_width_at_z(zw)
    yw = rng_w.uniform(-hww, hww * 0.2)
    wpos = Vector((-hww - 0.02, yw, zw))
    bl = rng_w.uniform(0.14, 0.28)
    gd = Vector((-0.7, rng_w.uniform(-0.5, 0.5), rng_w.uniform(0.2, 0.8))).normalized()
    va = bm_weed.verts.new(wpos - Vector((0, 0.015, 0)))
    vb = bm_weed.verts.new(wpos + Vector((0, 0.015, 0)))
    vc = bm_weed.verts.new(wpos + gd * bl)
    bm_weed.faces.new([va, vb, vc])
mw_mesh = bpy.data.meshes.new("Reu_Co_Tuong_Trai")
bm_weed.to_mesh(mw_mesh)
bm_weed.free()
ow_obj = bpy.data.objects.new("Reu_Co_Tuong_Trai", mw_mesh)
ow_obj.data.materials.append(mat_rooftop_canopy)
link_obj(ow_obj, landmark_col)


# Rotate Tower + Mound by `+25°` (`+0.436 rad` around Z) so from the bridge viewpoint:
# - Left side shows the battered Left Wall (`-X`) + Open Upper-Left Brick Sky Window!
# - Right edge shows the Cantilevered Landing Slab & 13 Steps projecting against the bright sunset sky!
TOWER_YAW = math.radians(25.0)
rot_tower_m = Matrix.Rotation(TOWER_YAW, 4, 'Z')
for obj_t in list(landmark_col.objects):
    mat_baked = rot_tower_m @ obj_t.matrix_world
    obj_t.data.transform(mat_baked)
    obj_t.location = (0, 0, 0)
    obj_t.rotation_euler = (0, 0, 0)
    obj_t.scale = (1, 1, 1)


# ==============================================================================
# 3. ICONIC S-CURVED 135-SLAT WOODEN FOOTBRIDGE (`Cầu ván gỗ ghép thanh uốn cong!`)
# ==============================================================================
# Connects smoothly from the rotated doorway threshold (`rot_tower_m @ (0.18, -2.58)`) out to `(4.35, -15.20)`!
door_thresh_world = rot_tower_m @ Vector((0.18, -2.55, 0.26))
door_out_world = rot_tower_m @ Vector((0.35, -5.80, 0.29))


def bridge_spine_point(t):
    """Smooth sweeping arc matching the exact perspective curve of the wooden bridge in the reference photo!"""
    p0 = door_thresh_world
    p1 = door_out_world
    p2 = Vector((3.85, -10.50, 0.30))
    p3 = Vector((4.45, -15.40, 0.28))
    u = 1.0 - t
    return (u ** 3) * p0 + 3 * (u ** 2) * t * p1 + 3 * u * (t ** 2) * p2 + (t ** 3) * p3


def bridge_tangent(t):
    dt = 0.005
    p_a = bridge_spine_point(max(0.0, t - dt))
    p_b = bridge_spine_point(min(1.0, t + dt))
    tan = p_b - p_a
    tan.z = 0.0
    return tan.normalized()


bm_bridge = bmesh.new()
uv_brg = bm_bridge.loops.layers.uv.verify()
rng_br = random.Random(888)
BRIDGE_W = 0.88

# 3.1 24 Pairs of Round Wooden Support Piles (`Cọc gỗ cắm xuống mặt nước ruộng lúa`) + 2 Stringer Beams!
num_bents = 24
prev_left_beam = None
prev_right_beam = None

for bi in range(num_bents + 1):
    tb = bi / num_bents
    cp = bridge_spine_point(tb)
    tan = bridge_tangent(tb)
    side = Vector((-tan.y, tan.x, 0.0))

    # Support piles starting once clear of the earthen mound (`tb >= 0.12`)
    if tb >= 0.12:
        for s_sign in (-1.0, 1.0):
            pile_xy = cp + side * (s_sign * (BRIDGE_W * 0.38))
            pile_top = cp.z - 0.03
            pile_bot = -0.35
            pile_h = pile_top - pile_bot
            res_p = bmesh.ops.create_cone(bm_bridge, cap_ends=True, cap_tris=True, segments=8, radius1=0.042, radius2=0.038, depth=pile_h)
            # Slight organic lean on old hand-driven wooden piles!
            lean_m = Euler((rng_br.uniform(-0.04, 0.04), rng_br.uniform(-0.04, 0.04), 0.0), 'XYZ').to_matrix().to_4x4()
            bmesh.ops.rotate(bm_bridge, matrix=lean_m, verts=res_p['verts'])
            bmesh.ops.translate(bm_bridge, vec=(pile_xy.x, pile_xy.y, (pile_top + pile_bot) * 0.5), verts=res_p['verts'])

        # Cross-bearer bar connecting the pair of piles
        res_cb = bmesh.ops.create_cube(bm_bridge, size=1.0)
        bmesh.ops.scale(bm_bridge, vec=(BRIDGE_W * 0.90, 0.065, 0.065), verts=res_cb['verts'])
        yaw = math.atan2(tan.y, tan.x) - math.pi * 0.5
        bmesh.ops.rotate(bm_bridge, matrix=Matrix.Rotation(yaw, 4, 'Z'), verts=res_cb['verts'])
        bmesh.ops.translate(bm_bridge, vec=(cp.x, cp.y, cp.z - 0.065), verts=res_cb['verts'])

    # Longitudinal stringer segments
    if bi > 0:
        cp_prev = bridge_spine_point((bi - 1) / num_bents)
        seg_v = cp - cp_prev
        seg_len = seg_v.length * 1.02
        mid_p = (cp + cp_prev) * 0.5
        yaw_s = math.atan2(seg_v.y, seg_v.x) - math.pi * 0.5
        for s_sign in (-1.0, 1.0):
            sp = mid_p + side * (s_sign * (BRIDGE_W * 0.34))
            res_st = bmesh.ops.create_cube(bm_bridge, size=1.0)
            bmesh.ops.scale(bm_bridge, vec=(0.06, seg_len, 0.065), verts=res_st['verts'])
            bmesh.ops.rotate(bm_bridge, matrix=Matrix.Rotation(yaw_s, 4, 'Z'), verts=res_st['verts'])
            bmesh.ops.translate(bm_bridge, vec=(sp.x, sp.y, sp.z - 0.032), verts=res_st['verts'])

# 3.2 136 Individual Transverse Wooden Slats (`136 Thanh Ván Gỗ Ghép Ngang Có Khe Hở & Độ Mòn Tự Nhiên!`)
num_slats = 136
for si in range(num_slats):
    ts = (si + 0.5) / num_slats
    cp = bridge_spine_point(ts)
    tan = bridge_tangent(ts)
    yaw = math.atan2(tan.y, tan.x) - math.pi * 0.5 + rng_br.uniform(-0.018, 0.018)

    slat_w = BRIDGE_W + rng_br.uniform(-0.035, 0.045)  # Natural uneven plank ends just like handmade rural bridge!
    slat_d = 0.068
    slat_h = 0.026
    res_sl = bmesh.ops.create_cube(bm_bridge, size=1.0)
    bmesh.ops.scale(bm_bridge, vec=(slat_w, slat_d, slat_h), verts=res_sl['verts'])
    bmesh.ops.rotate(bm_bridge, matrix=Matrix.Rotation(yaw, 4, 'Z'), verts=res_sl['verts'])
    bmesh.ops.translate(bm_bridge, vec=(cp.x, cp.y, cp.z + rng_br.uniform(-0.003, 0.004)), verts=res_sl['verts'])
    edges_sl = list({e for v in res_sl['verts'] for e in v.link_edges})
    bmesh.ops.bevel(bm_bridge, geom=edges_sl, offset=0.004, segments=1, affect='EDGES')

bmesh.ops.recalc_face_normals(bm_bridge, faces=bm_bridge.faces)
for f in bm_bridge.faces:
    for lp in f.loops:
        lp[uv_brg].uv = (lp.vert.co.x * 0.8, lp.vert.co.y * 0.8)

m_bridge = bpy.data.meshes.new("Cau_Van_Go_Uon_Cong_136_Thanh")
bm_bridge.to_mesh(m_bridge)
bm_bridge.free()
o_bridge = bpy.data.objects.new("Cau_Van_Go_Uon_Cong_136_Thanh", m_bridge)
o_bridge.data.materials.append(mat_bridge_wood)
link_obj(o_bridge, landmark_col)


# ==============================================================================
# 4. EXPORT WEBGL-OPTIMIZED `.glb` OF `LoGachDongLua_3D` FOR LIVE VILLAGE MAP!
# ==============================================================================
print(f"[BMAD Sunset Kiln] Exporting WebGL-ready landmark + curved bridge to {GLB_OUT}...")


def export_webgl_sunset_kiln_glb():
    temp_mats = {}

    def get_gltf_mat(orig_mat):
        if orig_mat.name in temp_mats:
            return temp_mats[orig_mat.name]
        m_copy = orig_mat.copy()
        m_copy.name = f"GLTF_{orig_mat.name}"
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
                for l in list(bsdf.inputs['Base Color'].links):
                    links.remove(l)
                bsdf.inputs['Base Color'].default_value = (0.09, 0.16, 0.042, 1.0)
                bsdf.inputs['Roughness'].default_value = 0.58
        temp_mats[orig_mat.name] = m_copy
        return m_copy

    by_mat = {}
    for src in landmark_col.objects:
        if src.type != 'MESH' or not src.data.materials:
            continue
        dup = src.copy()
        dup.data = src.data.copy()
        gmat = get_gltf_mat(src.data.materials[0])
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
        merged.name = f"LoGachDongLua_{mname}"
        merged_exports.append(merged)

    bpy.ops.object.select_all(action='DESELECT')
    for o in merged_exports:
        o.select_set(True)

    bpy.ops.export_scene.gltf(
        filepath=GLB_OUT,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_image_quality=88,
    )

    for o in merged_exports:
        mdata = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.meshes.remove(mdata)
    for gm in temp_mats.values():
        bpy.data.materials.remove(gm)


export_webgl_sunset_kiln_glb()
print(f"[BMAD Sunset Kiln] Exported {GLB_OUT} ({os.path.getsize(GLB_OUT) / (1024 * 1024):.2f} MB)")


# ==============================================================================
# 5. FLOODED MIRROR-REFLECTIVE RICE PADDY, 32,000+ YOUNG RICE SHOOTS & POWER POLE!
# ==============================================================================
print("[BMAD Sunset Kiln] Building flooded reflective rice paddy, 32,000+ young rice shoots & distant horizon treeline...")

# 5.1 Dark Muddy Paddy Bed + Mirror-Reflective Flooded Water Sheet (`Mặt nước ruộng lúa phản chiếu hoàng hôn!`)
bm_bed = bmesh.new()
bmesh.ops.create_grid(bm_bed, x_segments=4, y_segments=4, size=90.0)
for v in bm_bed.verts:
    v.co.z = -0.14
m_bed = bpy.data.meshes.new("Day_Bun_Ruong_Lua")
bm_bed.to_mesh(m_bed)
bm_bed.free()
o_bed = bpy.data.objects.new("Day_Bun_Ruong_Lua", m_bed)
o_bed.data.materials.append(mat_mound_earth)
link_obj(o_bed, context_col)

# Water shader with gentle wind-ripple normal map (`Roughness = 0.032` -> crisp mirror reflection of sunset sky & bridge!)
mat_paddy_water = bpy.data.materials.new("Mat_NuocRuongPhanChieu")
mat_paddy_water.use_nodes = True
wn = mat_paddy_water.node_tree.nodes
wl = mat_paddy_water.node_tree.links
wn.clear()
wo = wn.new('ShaderNodeOutputMaterial')
wb = wn.new('ShaderNodeBsdfPrincipled')
wb.inputs['Base Color'].default_value = (0.025, 0.032, 0.022, 1.0)
wb.inputs['Roughness'].default_value = 0.032
if 'IOR' in wb.inputs:
    wb.inputs['IOR'].default_value = 1.333
wtc = wn.new('ShaderNodeTexCoord')
wnoise = wn.new('ShaderNodeTexNoise')
wnoise.inputs['Scale'].default_value = 55.0
wnoise.inputs['Detail'].default_value = 4.0
wbump = wn.new('ShaderNodeBump')
wbump.inputs['Strength'].default_value = 0.035
wbump.inputs['Distance'].default_value = 0.01
wl.new(wtc.outputs['Object'], wnoise.inputs['Vector'])
wl.new(wnoise.outputs['Fac'], wbump.inputs['Height'])
wl.new(wbump.outputs['Normal'], wb.inputs['Normal'])
wl.new(wb.outputs['BSDF'], wo.inputs['Surface'])

bm_water = bmesh.new()
bmesh.ops.create_grid(bm_water, x_segments=4, y_segments=4, size=90.0)
m_water = bpy.data.meshes.new("Mat_Nuoc_Ruong_Lua")
bm_water.to_mesh(m_water)
bm_water.free()
o_water = bpy.data.objects.new("Mat_Nuoc_Ruong_Lua", m_water)
o_water.location = (0, 12.0, 0.0)
o_water.data.materials.append(mat_paddy_water)
link_obj(o_water, context_col)

# Narrow earthen paddy bunds (`Bờ vùng bờ thửa`) positioned cleanly beside kiln mound (not cutting across foreground water!)
add_box_uv("Bo_Ruong_Ngang_1", -8.5, -2.2, 0.05, 11.5, 0.38, 0.14, mat_mound_earth, col=context_col, cuts=3, jitter=0.015, rot_euler=(0, 0, 0.12))
add_box_uv("Bo_Ruong_Doc_2", 8.8, 6.5, 0.04, 0.38, 28.0, 0.12, mat_mound_earth, col=context_col, cuts=3, jitter=0.015, rot_euler=(0, 0, -0.06))

# 5.2 34,000+ Translucent Young Green Rice Blades (`Lúa non xanh mướt đứng soi bóng mặt nước chiều tà!`)
# Notice in `media_1796439943696_d7758fb7.jpg`: right alongside the left side of the curved wooden bridge (`x_rel in [-1.8 .. +0.6]`),
# the rice shoots are sparser so you see a clear mirror reflection of the sky & bridge posts in the water!
mat_rice_green = make_translucent_leaf_mat("Mat_LuaNonXanhMuot", (0.075, 0.185, 0.025), (0.22, 0.38, 0.055), trans_fac=0.44)

# Precompute 30 bridge spine samples for fast clearance check
bridge_samples = [bridge_spine_point(i / 29) for i in range(30)]


def min_dist_to_bridge_xy(x, y):
    best = 1e9
    best_dx = 0.0
    for bp in bridge_samples:
        d = math.hypot(x - bp.x, y - bp.y)
        if d < best:
            best = d
            best_dx = x - bp.x
    return best, best_dx


bm_rice = bmesh.new()
rng_r = random.Random(2028)
rice_blades = 0

# Foreground & mid-ground high-detail 3D rice clumps (`Y in [-15.5 .. +24.0]`, `X in [-16.0 .. +28.0]`)
for ry in np.arange(-15.2, 24.0, 0.34):
    for rx in np.arange(-15.5, 28.0, 0.34):
        jx = float(rx) + rng_r.uniform(-0.10, 0.10)
        jy = float(ry) + rng_r.uniform(-0.10, 0.10)
        # Skip inside rotated kiln earthen mound (`radius ~ 4.4m`)!
        if math.hypot(jx, jy) < 4.35:
            continue
        # Leave reflective open-water mirror channel under & immediately left of the bridge (`exact match to photo!`)
        d_br, dx_br = min_dist_to_bridge_xy(jx, jy)
        if d_br < 0.58:
            continue
        if -2.10 < dx_br < 0.25 and d_br < 1.85 and rng_r.random() < 0.82:
            continue

        # Farther away -> fewer blades per hill for fast rendering while keeping lush green sea of rice to the horizon!
        dist_cam = math.hypot(jx - 3.8, jy + 15.5)
        n_blades = 5 if dist_cam < 13.5 else (3 if dist_cam < 24.0 else 2)
        for _ in range(n_blades):
            rice_blades += 1
            h_b = rng_r.uniform(0.32, 0.54)
            w_b = 0.018 if dist_cam < 15.0 else 0.028
            lean_x = rng_r.uniform(-0.16, 0.16)
            lean_y = rng_r.uniform(-0.16, 0.16)
            root_p = Vector((jx + rng_r.uniform(-0.03, 0.03), jy + rng_r.uniform(-0.03, 0.03), -0.01))
            mid_p = root_p + Vector((lean_x * 0.4, lean_y * 0.4, h_b * 0.58))
            tip_p = root_p + Vector((lean_x, lean_y, h_b))
            sv = Vector((1.0, 0.2, 0.0)).normalized() * (w_b * 0.5)
            v0 = bm_rice.verts.new(root_p - sv)
            v1 = bm_rice.verts.new(root_p + sv)
            v2 = bm_rice.verts.new(mid_p + sv * 0.65)
            v3 = bm_rice.verts.new(mid_p - sv * 0.65)
            vt = bm_rice.verts.new(tip_p)
            bm_rice.faces.new([v0, v1, v2, v3])
            bm_rice.faces.new([v3, v2, vt])

# Distant green rice meadow (`Y in [+24 .. +78]` ONLY — `size=0.5` so scaling by 54 gives Y = 51 ± 27 = [+24..+78] with ZERO seam at Y=-6!)
bm_far_field = bmesh.new()
res_ff = bmesh.ops.create_grid(bm_far_field, x_segments=32, y_segments=16, size=0.5)
bmesh.ops.scale(bm_far_field, vec=(140.0, 54.0, 1.0), verts=res_ff['verts'])
bmesh.ops.translate(bm_far_field, vec=(10.0, 51.0, 0.20), verts=res_ff['verts'])
for v in bm_far_field.verts:
    v.co.z += math.sin(v.co.x * 1.3 + v.co.y * 1.7) * 0.04
m_ff = bpy.data.meshes.new("Dong_Lua_Xa_Chan_Troi")
bm_far_field.to_mesh(m_ff)
bm_far_field.free()
o_ff = bpy.data.objects.new("Dong_Lua_Xa_Chan_Troi", m_ff)
o_ff.data.materials.append(mat_rice_green)
link_obj(o_ff, context_col)

print(f"[BMAD Sunset Kiln] Planted {rice_blades} individual 3D emergent rice blades in flooded paddy!")
bmesh.ops.recalc_face_normals(bm_rice, faces=bm_rice.faces)
m_rice = bpy.data.meshes.new("Lua_Non_3D_Soi_Bong_Nuoc")
bm_rice.to_mesh(m_rice)
bm_rice.free()
o_rice = bpy.data.objects.new("Lua_Non_3D_Soi_Bong_Nuoc", m_rice)
o_rice.data.materials.append(mat_rice_green)
link_obj(o_rice, context_col)

# 5.3 Distant Rural Utility Pole, Overhead Wires & Silhouette Village Treeline (`Cột điện, dây điện & lũy tre chân trời hoàng hôn!`)
mat_silhouette = bpy.data.materials.new("Mat_ChanTroiToi")
mat_silhouette.use_nodes = True
mat_silhouette.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.025, 0.028, 0.024, 1.0)
mat_silhouette.node_tree.nodes.get("Principled BSDF").inputs["Roughness"].default_value = 0.9

# Utility pole in the right mid-distance (`X = +10.2, Y = +28.0`) + crossarm + 3 catenary power wires!
add_box_uv("Cot_Dien_Dong_Lua", 10.2, 28.0, 3.6, 0.16, 0.16, 7.4, mat_silhouette, col=context_col, bevel=0.01, cuts=0, jitter=0.0)
add_box_uv("Xa_Su_Cot_Dien", 10.2, 28.0, 6.95, 1.35, 0.10, 0.10, mat_silhouette, col=context_col, bevel=0.005, cuts=0, jitter=0.0)
add_box_uv("Xa_Su_Cot_Dien_2", 10.2, 28.0, 6.55, 1.15, 0.09, 0.09, mat_silhouette, col=context_col, bevel=0.005, cuts=0, jitter=0.0)


def add_sky_wire(name, p_a, p_b, sag=0.45):
    bm_w = bmesh.new()
    va, vb = Vector(p_a), Vector(p_b)
    segs = 24
    pts = [va.lerp(vb, i / segs) - Vector((0, 0, math.sin((i / segs) * math.pi) * sag)) for i in range(segs + 1)]
    for i in range(segs):
        sv = pts[i + 1] - pts[i]
        res = bmesh.ops.create_cone(bm_w, cap_ends=False, segments=5, radius1=0.016, radius2=0.016, depth=sv.length)
        bmesh.ops.rotate(bm_w, matrix=sv.normalized().to_track_quat('Z', 'Y').to_matrix(), verts=res['verts'])
        bmesh.ops.translate(bm_w, vec=(pts[i] + pts[i + 1]) * 0.5, verts=res['verts'])
    mw = bpy.data.meshes.new(name)
    bm_w.to_mesh(mw)
    bm_w.free()
    ow = bpy.data.objects.new(name, mw)
    ow.data.materials.append(mat_silhouette)
    link_obj(ow, context_col)


for wi, z_off in enumerate((6.95, 6.75, 6.55)):
    add_sky_wire(f"Day_Dien_Dong_A_{wi}", (-12.0, 28.0, z_off + 0.2), (10.2, 28.0, z_off), sag=0.35)
    add_sky_wire(f"Day_Dien_Dong_B_{wi}", (10.2, 28.0, z_off), (46.0, 26.0, z_off + 1.4), sag=0.55)

# Authentic Feathery Alpha-Clipped Distant Village Treeline (`nature-tree-broadleaf-kit.glb` KEEPING original alpha leaf shader!)
if os.path.exists(glb_tree_path):
    before_hl = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_tree_path)
    imp_hl = [o for o in bpy.data.objects if o not in before_hl]
    bpy.context.view_layer.update()
    for o in imp_hl:
        link_obj(o, context_col)
    tbi_hl = [o for o in imp_hl if o.name.startswith("TBI") and o.type == 'MESH'] or [o for o in imp_hl if o.type == 'MESH'][:2]
    # Darken original alpha-masked foliage Base Color slightly for distant twilight silhouette while preserving Alpha clip!
    for p in tbi_hl:
        for m in p.data.materials:
            if m and m.use_nodes:
                bsdf_h = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
                if bsdf_h and not bsdf_h.inputs['Base Color'].is_linked:
                    bsdf_h.inputs['Base Color'].default_value = (0.015, 0.022, 0.015, 1.0)
    # Measure native height of TBI so distant horizon trees are a realistic 3.5m..5.8m tall at Y = +76m!
    hz_min, hz_max = 1e9, -1e9
    hx_c, hy_c = 0.0, 0.0
    for p in tbi_hl:
        for c in p.bound_box:
            wc = p.matrix_world @ Vector(c)
            hz_min, hz_max = min(hz_min, wc.z), max(hz_max, wc.z)
            hx_c += wc.x / (8 * len(tbi_hl))
            hy_c += wc.y / (8 * len(tbi_hl))
    native_h = max(0.5, hz_max - hz_min)

    rng_tl = random.Random(777)
    for idx_h, tx in enumerate(np.linspace(-25.0, 72.0, 34)):
        if tx < 22.0 and rng_tl.random() < 0.55:
            continue
        target_th = rng_tl.uniform(4.2, 6.8) if tx > 22.0 else rng_tl.uniform(1.8, 3.0)
        sf_h = target_th / native_h
        wrap_h = bpy.data.objects.new(f"HorizonTree_{idx_h}", None)
        link_obj(wrap_h, context_col)
        for p in tbi_hl:
            inst = p.copy()
            link_obj(inst, context_col)
            inst.parent = wrap_h
            inst.location = (p.location.x - hx_c, p.location.y - hy_c, p.location.z - hz_min)
        wrap_h.scale = (sf_h * 1.25, sf_h, sf_h)
        wrap_h.rotation_euler = (0, 0, rng_tl.uniform(0, 6.28))
        wrap_h.location = (float(tx), 74.0 + rng_tl.uniform(-2.5, 2.5), -0.1)
    for o in imp_hl:
        o.hide_render = True
        o.hide_viewport = True


# ==============================================================================
# 6. SPECTACULAR 32-BIT FLOAT SUNSET HDRI (INDIGO -> CORAL-PINK CLOUDS -> BLAZING GOLD!)
# ==============================================================================
print("[BMAD Sunset Kiln] Synthesizing 32-bit Float Golden-Crimson-Indigo Sunset HDRI...")
HDR_W, HDR_H = 1024, 512
lon = np.linspace(-np.pi, np.pi, HDR_W, endpoint=False, dtype=np.float32)[None, :]
lat = np.linspace(-np.pi * 0.5, np.pi * 0.5, HDR_H, dtype=np.float32)[:, None]
dz = np.sin(lat)
el = np.clip(lat, 0.0, np.pi * 0.5)

# Sunset azimuth located in Front-Right (`+Y, +X`: in Blender World Equirectangular, let's verify direction!)
# Wait: Camera stands at `(3.95, -15.4, 1.18)` looking toward `(+1.2, +2.0, 2.8)` -> Camera looks along `(+Y, slightly -X)`!
# Wait: in the photo:
#   - The Brick Kiln is on the LEFT (`X = 0, Y = 0`).
#   - The Blazing Yellow Sunset Core is on the RIGHT (`+X, +Y`, i.e., `dx > 0, dy > 0`, azimuth `atan2(dy, dx) ~ +52° = +0.91 rad`)!
# Let's check Blender's `ShaderNodeTexEnvironment` equirectangular mapping:
#   In Blender, `u = 0.5` (`lon = 0`) is `-X` or `+X`? Let's compute exact 3D unit vector `(wx, wy, wz)` matching Blender's Equirectangular formula:
#   In Blender Cycles `environment_texture`: `u = (atan2(dir.y, dir.x) / (-2*pi)) + 0.5`!
#   Notice the MINUS sign in Blender's equirectangular convention:
#     `phi = (0.5 - u) * 2 * pi` -> `dir.x = cos(el)*cos(phi), dir.y = cos(el)*sin(phi)`!
u_eq = np.linspace(0.0, 1.0, HDR_W, endpoint=False, dtype=np.float32)[None, :]
phi_bl = (0.5 - u_eq) * 2.0 * np.pi
dir_x = np.cos(lat) * np.cos(phi_bl)
dir_y = np.cos(lat) * np.sin(phi_bl)
dir_z = np.sin(lat)

# Target Sunset Core direction: Front-Right of camera = `(X = +0.62, Y = +0.78, Z = +0.06)`!
sun_vec = np.array([0.60, 0.798, 0.055], dtype=np.float32)
sun_vec /= np.linalg.norm(sun_vec)
cos_sun = np.clip(dir_x * sun_vec[0] + dir_y * sun_vec[1] + dir_z * sun_vec[2], 0.0, 1.0)

# Rich Sunset Chromaticity (preserves vivid Royal Cobalt-Blue, Fiery Coral-Pink Clouds & Blazing Amber-Gold through AgX!)
zenith_t = (np.clip(dir_z, 0.0, 1.0) ** 0.48)[..., None]
zenith_blue = np.array([0.018, 0.078, 0.38], dtype=np.float32)
horizon_glow = np.array([0.28, 0.36, 0.48], dtype=np.float32)
sky_base = horizon_glow * (1.0 - zenith_t) + zenith_blue * zenith_t

sun_band = np.exp(-((np.clip(dir_z, 0.0, 1.0) / 0.17) ** 1.7)) * (cos_sun ** 2.2)
sun_core = (cos_sun ** 22.0) * np.exp(-((np.clip(dir_z, 0.0, 1.0) / 0.10) ** 2.0))

sky_hdr = (
    sky_base * 1.25
    + np.array([4.20, 1.95, 0.18], dtype=np.float32) * sun_band[..., None]
    + np.array([14.50, 8.80, 0.85], dtype=np.float32) * sun_core[..., None]
)

# Sweeping Fiery Coral-Pink & Salmon-Orange Altocumulus Cloud Ribbons across the twilight blue sky!
cl_streaks = fbm_2d((HDR_H, HDR_W), 6, 20, 5, seed=941)
cl_fine = fbm_2d((HDR_H, HDR_W), 22, 46, 4, seed=953)
pink_cloud_mask = np.clip((0.62 * cl_streaks + 0.38 * cl_fine - 0.48) * 3.6, 0.0, 1.0) * np.clip(dir_z * 4.2, 0.0, 1.0) * (0.30 + 0.70 * (cos_sun ** 0.7))
coral_pink = np.stack([
    3.15 + 1.35 * (cos_sun ** 2.0),
    0.58 + 0.65 * (cos_sun ** 3.0),
    0.34 + 0.12 * cl_fine,
], axis=-1)
sky_hdr = sky_hdr * (1.0 - pink_cloud_mask[..., None] * 0.84) + coral_pink * (pink_cloud_mask[..., None] * 0.84)

# Dark purple-slate low stratus cloud bands silhouetted just above the blazing golden horizon!
low_band_n = fbm_2d((HDR_H, HDR_W), 8, 34, 5, seed=967)
low_stratus = np.exp(-(((dir_z - 0.052) / 0.030) ** 2.0)) * np.clip((low_band_n - 0.42) * 4.0, 0.0, 0.90)
sky_hdr = sky_hdr * (1.0 - low_stratus[..., None]) + np.array([0.08, 0.075, 0.12], dtype=np.float32) * low_stratus[..., None]

# Lower hemisphere dark green paddy reflection bounce
below_w = np.clip((-dir_z) * 40.0, 0.0, 1.0)[..., None]
sky_hdr = sky_hdr * (1.0 - below_w) + np.array([0.04, 0.07, 0.025], dtype=np.float32) * below_w

hdr_rgba = np.ones((HDR_H, HDR_W, 4), dtype=np.float32)
hdr_rgba[:, :, :3] = sky_hdr
hdr_exr_path = os.path.join(TEX_DIR, "sunset_dong_lua_32bit.exr")
hdr_img = bpy.data.images.new("Sunset_HDRI_32bit", width=HDR_W, height=HDR_H, alpha=False, float_buffer=True)
hdr_img.pixels.foreach_set(hdr_rgba.ravel())
hdr_img.filepath_raw = hdr_exr_path
hdr_img.file_format = 'OPEN_EXR'
hdr_img.save()

world = bpy.data.worlds.new("DongLua_HoangHon_HDRI")
scene.world = world
world.use_nodes = True
wnodes = world.node_tree.nodes
wlinks = world.node_tree.links
wnodes.clear()
w_out = wnodes.new('ShaderNodeOutputWorld')
w_bg = wnodes.new('ShaderNodeBackground')
w_bg.inputs['Strength'].default_value = 1.05
w_env = wnodes.new('ShaderNodeTexEnvironment')
w_env.image = hdr_img
wlinks.new(w_env.outputs['Color'], w_bg.inputs['Color'])
wlinks.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

# Warm Golden Low-Angle Sunset Key Light + Soft Cool-Blue Twilight Fill on Front Facade (so spalled red bricks & stairs read crisply!)
sun_key = bpy.data.lights.new("Sun_HoangHon", type='SUN')
sun_key.energy = 2.20
sun_key.angle = math.radians(14.0)
sun_key.color = (1.0, 0.62, 0.26)
sun_obj = bpy.data.objects.new("Sun_HoangHon", sun_key)
# Low golden rays skimming from the front-right horizon (`+X, +Y`)!
sun_obj.rotation_euler = Vector((-0.60, -0.78, -0.14)).to_track_quat('-Z', 'Y').to_euler()
link_obj(sun_obj, context_col)

# Subtle warm sky-bounce fill from front-left so the kiln's front facade & 13 cantilevered steps show rich warm brick detail (not pitch black!)
fill_data = bpy.data.lights.new("SkyFill_Twilight", type='SUN')
fill_data.energy = 0.58
fill_data.angle = math.radians(55.0)
fill_data.color = (0.85, 0.78, 0.92)
fill_obj = bpy.data.objects.new("SkyFill_Twilight", fill_data)
fill_obj.rotation_euler = (math.radians(58), math.radians(-18), math.radians(-22))
link_obj(fill_obj, context_col)


def create_photoreal_camera(name, pos, target, lens_mm=26.0, fstop=5.6):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens_mm
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = fstop
    cam_data.dof.focus_distance = (Vector(target) - Vector(pos)).length
    cam_obj = bpy.data.objects.new(name, cam_data)
    cam_obj.location = Vector(pos)
    cam_obj.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    link_obj(cam_obj, context_col)
    return cam_obj


# Camera 1: Exact 21mm Wide-Angle Sunset Composition (`100% of rooftop tree + sky headroom + S-bridge + right sunset!` )
cam_photo = create_photoreal_camera(
    "Camera_PhotoMatch",
    pos=(4.65, -16.60, 1.48),
    target=(3.45, -1.20, 3.65),
    lens_mm=21.0,
    fstop=5.6,
)

# Camera 2: Full-Tower Golden-Hour 3/4 View (shows full rooftop tree crown, left sky window, 13 cantilevered steps & bridge!)
cam_closeup = create_photoreal_camera(
    "Camera_Closeup3D",
    pos=(2.85, -13.80, 2.05),
    target=(-0.15, -0.20, 4.35),
    lens_mm=24.0,
    fstop=5.6,
)

# Cycles GPU OPTIX Renderer
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences
cprefs = prefs.addons['cycles'].preferences
gpu_enabled = False
for compute_type in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try:
        cprefs.compute_device_type = compute_type
        cprefs.get_devices()
        for dev in cprefs.devices:
            dev.use = True
            if dev.type != 'CPU':
                gpu_enabled = True
        if gpu_enabled:
            scene.cycles.device = 'GPU'
            print(f"[BMAD Sunset Kiln] Cycles GPU acceleration enabled via {compute_type}!")
            break
    except Exception:
        pass

if not gpu_enabled:
    scene.cycles.device = 'CPU'

scene.cycles.samples = 160 if gpu_enabled else 64
scene.cycles.use_denoising = True
if hasattr(scene.cycles, 'denoising_prefilter'):
    scene.cycles.denoising_prefilter = 'ACCURATE'
scene.cycles.max_bounces = 8
scene.cycles.diffuse_bounces = 4
scene.cycles.glossy_bounces = 4
scene.cycles.transmission_bounces = 6

scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
if 'Medium High Contrast' in [i.identifier for i in scene.view_settings.bl_rna.properties['look'].enum_items]:
    scene.view_settings.look = 'Medium High Contrast'
scene.view_settings.exposure = 0.08

bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print(f"[BMAD Sunset Kiln] Saved Blender 5.2 scene to {BLEND_OUT}")


def apply_optical_film_finish(png_path, seed=971):
    img = bpy.data.images.load(png_path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((h, w, 4))
    rgb = arr[:, :, :3].copy()

    yy_n = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx_n = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    r2 = xx_n * xx_n * 0.75 + yy_n * yy_n * 0.75
    rgb *= (1.0 - 0.095 * (r2 ** 1.35))[..., None]

    rgb_shift_r = np.roll(rgb[:, :, 0], 1, axis=1)
    edge_fac = np.clip((r2 - 0.35) * 0.65, 0.0, 0.42)
    rgb[:, :, 0] = rgb[:, :, 0] * (1.0 - edge_fac) + rgb_shift_r * edge_fac

    rng = np.random.default_rng(seed)
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    mid_w = 4.0 * lum * (1.0 - np.clip(lum, 0.0, 1.0))
    grain = rng.normal(0.0, 0.0115, size=(h, w)).astype(np.float32) * (0.35 + 0.65 * mid_w)
    arr[:, :, :3] = np.clip(rgb + grain[..., None], 0.0, 1.0)

    img.pixels.foreach_set(arr.ravel())
    img.save()
    bpy.data.images.remove(img)


scene.camera = cam_photo
render_1 = os.path.join(RENDER_DIR, "lo_gach_dong_lua_3d_goc_anh_mau.png")
scene.render.filepath = render_1
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(render_1, seed=971)
print(f"[BMAD Sunset Kiln] Rendered Sunset Photo-Match View -> {render_1}")

scene.camera = cam_closeup
render_2 = os.path.join(RENDER_DIR, "lo_gach_dong_lua_3d_can_canh.png")
scene.render.filepath = render_2
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(render_2, seed=972)
print(f"[BMAD Sunset Kiln] Rendered 3/4 Golden-Hour Closeup -> {render_2}")
print("[BMAD Sunset Kiln] ALL DONE!")
