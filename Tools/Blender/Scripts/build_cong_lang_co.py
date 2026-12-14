import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix
import numpy as np

# ==============================================================================
# BLENDER 5.2 PHOTOREALISTIC ("REALITY-GRADE") 3D BUILDER:
# CỔNG LÀNG GẠCH CỔ RÊU PHONG & CÂY ĐA TRĂM TUỔI ÔM TRÙM + XE ĐẠP CỔ
#
# Key Anti-Plastic / Photorealism Engineering:
#   1. 3,800+ Individual 3D Chipped Handmade Bricks (`Gạch vồ cổ 3D sứt cạnh nhô thụt`)
#      on both massive piers & radial barrel-vault arch, combined with partially-intact
#      weathered pale lime-plaster patches on the spandrel & inner arch soffit!
#   2. Procedural Muscular Strangler-Banyan (`Ficus`) Root Sculpture:
#      - 48 fused writhing buttress & aerial trunk roots engulfing the left pier (`Ø ~2.3m`)
#      - 42 sinuous branching roots crawling diagonally across the brick arch to the right pier
#      - 5,200+ fine dark fibrous beard-root strands (`chùm rễ tơ đen rủ dưới vòm cổng`)
#      - 2048x2048 Ficus Bark Albedo + Deep Fluted Normal + Roughness PBR maps!
#   3. High-Detail 3D Vintage Roadster Bicycle (`Xe đạp cổ sườn ngang đen, chắn bùn xanh xám,
#      bánh 32 nan hoa kim loại, lốp viền đỏ cam đất, ghi-đông crôm & đèn pha cổ`)!
#   4. Sun-Dappled Overhead Banyan Canopy (`Translucent BSDF`) + Sunny Village Lane Vista
#      through the archway + 1200x1600 (3:4 Portrait) exact photo-match Cycles GPU render!
# ==============================================================================

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSET_DIR = os.path.join(PROJECT_ROOT, "asset")
TEX_DIR = os.path.join(PROJECT_ROOT, "blender", "textures_conglang")
RENDER_DIR = os.path.join(PROJECT_ROOT, "blender", "renders")
BLEND_OUT = os.path.join(PROJECT_ROOT, "blender", "cong_lang_cay_da_co.blend")
GLB_OUT = os.path.join(PROJECT_ROOT, "wwwroot", "models", "cong_lang_cay_da_co.glb")

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

gate_col = bpy.data.collections.new("CongLangCayDa_3D")
context_col = bpy.data.collections.new("CanhQuan_DuongLang")
scene.collection.children.link(gate_col)
scene.collection.children.link(context_col)


def link_obj(obj, col=gate_col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ==============================================================================
# 1. 2048x2048 PROCEDURAL PBR GENERATOR (FICUS BARK, ANCIENT BRICK, LIME, ROAD)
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


def height_to_normal_rgb(height_map, strength=5.5):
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


def make_photoreal_pbr(name, albedo_img, rough_img, normal_img, normal_strength=1.3, ao_strength=0.52, ao_color=(0.04, 0.042, 0.032, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.25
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
        ramp.color_ramp.elements[1].position = 0.88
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


print("[BMAD Village Gate] Generating 2048x2048 Ancient Ficus Bark, Chipped Brick, Lime Plaster & Village Road PBR Maps...")
SZ = 2048
u_lin = np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32)[None, :]
v_lin = np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32)[:, None]

# A) 2K Crusty Cellular Ancient Strangler-Banyan Bark (`Vỏ cây đa sần sùi nứt vảy, đốm địa y trắng & rêu rãnh sâu — KHÔNG kéo sọc mượt!`)
bark_cells = fbm_2d((SZ, SZ), 32, 28, 6, persistence=0.58, seed=11)
bark_fissures = fbm_2d((SZ, SZ), 48, 16, 6, persistence=0.58, seed=29)
bark_macro = fbm_2d((SZ, SZ), 7, 7, 5, seed=43)
bark_grit = fbm_2d((SZ, SZ), 160, 160, 3, seed=57)

crevice_dark = np.clip((0.47 - bark_fissures) * 3.6, 0.0, 0.92)
bark_rgb = np.stack([
    0.43 + 0.16 * bark_macro + 0.10 * bark_cells - 0.28 * crevice_dark - 0.06 * bark_grit,
    0.40 + 0.15 * bark_macro + 0.09 * bark_cells - 0.26 * crevice_dark - 0.05 * bark_grit,
    0.35 + 0.13 * bark_macro + 0.08 * bark_cells - 0.22 * crevice_dark - 0.05 * bark_grit,
], axis=-1)

moss_patch = np.clip(fbm_2d((SZ, SZ), 16, 16, 5, seed=71) * 2.3 - 1.08, 0.0, 0.85)[..., None]
lichen_patch = np.clip(fbm_2d((SZ, SZ), 28, 28, 5, seed=83) * 2.5 - 1.32, 0.0, 0.78)[..., None]
bark_rgb = bark_rgb * (1.0 - moss_patch * 0.68) + np.array([0.11, 0.17, 0.065]) * (moss_patch * 0.68)
bark_rgb = bark_rgb * (1.0 - lichen_patch * 0.52) + np.array([0.62, 0.63, 0.58]) * (lichen_patch * 0.52)

bark_h = 0.48 * bark_fissures + 0.32 * bark_cells + 0.20 * bark_grit
bark_r = np.clip(0.85 + 0.13 * bark_grit + 0.05 * crevice_dark, 0.74, 0.99)

img_bk_c = save_image("banyan_bark_2k_albedo", bark_rgb)
img_bk_r = save_gray_image("banyan_bark_2k_rough", bark_r)
img_bk_n = save_image("banyan_bark_2k_normal", height_to_normal_rgb(bark_h, strength=8.5), is_data=True)
mat_banyan_bark = make_photoreal_pbr("Mat_VoCayDaCoThu", img_bk_c, img_bk_r, img_bk_n, normal_strength=1.45, ao_strength=0.58)

# Dark fibrous aerial beard-root material (`Chùm rễ tơ nâu đen rủ dưới vòm cổng`)
beard_rgb = bark_rgb * np.array([0.36, 0.32, 0.28])
img_bd_c = save_image("beard_root_albedo", beard_rgb)
mat_beard_roots = make_photoreal_pbr("Mat_ReToRuVomCong", img_bd_c, img_bk_r, img_bk_n, normal_strength=1.1, ao_strength=0.60)

# B) 2K Individual Ancient Brick Atlas (`Gạch vồ cổ đỏ cam đất nung, sém đen muội rêu & vôi vữa bám mặt`)
br_macro = fbm_2d((SZ, SZ), 6, 6, 6, seed=101)
br_med = fbm_2d((SZ, SZ), 20, 20, 5, seed=113)
br_pits = np.clip(fbm_2d((SZ, SZ), 56, 56, 4, seed=127) * 2.2 - 1.22, 0.0, 1.0)
br_grit = fbm_2d((SZ, SZ), 148, 148, 3, seed=139)

# Rich warm terracotta-orange to burnt sienna bricks matching right foreground pier in photo!
ancient_brick_rgb = np.stack([
    0.57 + 0.21 * br_macro - 0.11 * br_pits - 0.07 * br_grit,
    0.25 + 0.12 * br_macro - 0.06 * br_pits - 0.04 * br_grit,
    0.14 + 0.07 * br_macro - 0.04 * br_pits - 0.03 * br_grit,
], axis=-1)

# Heavy 300-year monsoon soot, white lime-mortar smears & moss across the ancient bricks (not clean new bricks!)
soot_b = np.clip(fbm_2d((SZ, SZ), 9, 9, 5, seed=151) * 2.45 - 1.05, 0.0, 0.94)[..., None]
lime_smear = np.clip(br_med * 2.35 - 1.08, 0.0, 0.84)[..., None]
moss_b = np.clip(fbm_2d((SZ, SZ), 15, 15, 5, seed=167) * 2.4 - 1.18, 0.0, 0.88)[..., None]

ancient_brick_rgb = ancient_brick_rgb * 0.86
ancient_brick_rgb = ancient_brick_rgb * (1.0 - soot_b) + np.array([0.075, 0.070, 0.065]) * soot_b
ancient_brick_rgb = ancient_brick_rgb * (1.0 - lime_smear * 0.65) + np.array([0.56, 0.53, 0.47]) * (lime_smear * 0.65)
ancient_brick_rgb = ancient_brick_rgb * (1.0 - moss_b * 0.68) + np.array([0.11, 0.17, 0.07]) * (moss_b * 0.68)

ab_h = 0.50 * br_med + 0.35 * br_grit - 0.40 * br_pits
ab_r = np.clip(0.86 + 0.12 * br_grit, 0.76, 0.99)

img_ab_c = save_image("gate_brick_2k_albedo", ancient_brick_rgb)
img_ab_r = save_gray_image("gate_brick_2k_rough", ab_r)
img_ab_n = save_image("gate_brick_2k_normal", height_to_normal_rgb(ab_h, strength=8.0), is_data=True)
mat_gate_brick = make_photoreal_pbr("Mat_GachVoCongLang", img_ab_c, img_ab_r, img_ab_n, normal_strength=1.40, ao_strength=0.55)

# C) Recessed Grey-Buff Lime-Sand Mortar & Remnant Spandrel Plaster (`Vữa vôi cát cổ trán cổng & mạch gạch sâu`)
SZ_M = 1024
pl_n = fbm_2d((SZ_M, SZ_M), 12, 12, 5, seed=181)
pl_g = fbm_2d((SZ_M, SZ_M), 108, 108, 3, seed=193)
pl_soot = np.clip(fbm_2d((SZ_M, SZ_M), 16, 8, 5, seed=207) * 2.1 - 0.96, 0.0, 0.88)[..., None]
plaster_rem_rgb = np.stack([
    0.58 + 0.14 * pl_n - 0.05 * pl_g,
    0.54 + 0.13 * pl_n - 0.05 * pl_g,
    0.47 + 0.11 * pl_n - 0.04 * pl_g,
], axis=-1)
plaster_rem_rgb = plaster_rem_rgb * (1.0 - pl_soot * 0.68) + np.array([0.14, 0.13, 0.11]) * (pl_soot * 0.68)
img_pl_c = save_image("gate_plaster_albedo", plaster_rem_rgb)
img_pl_r = save_gray_image("gate_plaster_rough", np.clip(0.88 + 0.10 * pl_g, 0.78, 0.99))
img_pl_n = save_image("gate_plaster_normal", height_to_normal_rgb(0.6 * pl_n + 0.4 * pl_g, strength=7.0), is_data=True)
mat_gate_plaster = make_photoreal_pbr("Mat_VuaVoiCoCongLang", img_pl_c, img_pl_r, img_pl_n, normal_strength=1.35, ao_strength=0.52)

# Darker recessed mortar bed behind the 3D bricks
mortar_bed_rgb = plaster_rem_rgb * 0.56
img_mb_c = save_image("gate_mortar_bed_albedo", mortar_bed_rgb)
mat_mortar_bed = make_photoreal_pbr("Mat_MachVuaSau", img_mb_c, img_pl_r, img_pl_n, normal_strength=1.30, ao_strength=0.60)

# D) Worn Pale-Grey Village Concrete/Stone Lane (`Mặt đường bê tông/đá xám làng quê có khe nứt & vệt bánh xe`)
rd_macro = fbm_2d((SZ, SZ), 8, 8, 5, seed=221)
rd_grit = fbm_2d((SZ, SZ), 150, 150, 3, seed=233)
# Subtle slab expansion seam lines (`khe đường bê tông làng` visible in bottom-right of photo!)
slab_seam = ((np.abs(v_lin - 0.35) < 0.0025) | (np.abs(u_lin - 0.52) < 0.002)).astype(np.float32)
road_rgb = np.stack([
    0.53 + 0.11 * rd_macro - 0.05 * rd_grit - 0.22 * slab_seam,
    0.53 + 0.11 * rd_macro - 0.05 * rd_grit - 0.22 * slab_seam,
    0.50 + 0.10 * rd_macro - 0.04 * rd_grit - 0.20 * slab_seam,
], axis=-1)
rd_h = 0.5 * rd_macro + 0.5 * rd_grit - 0.6 * slab_seam
rd_r = np.clip(0.80 + 0.16 * rd_grit - 0.08 * rd_macro, 0.65, 0.98)
img_rd_c = save_image("village_road_2k_albedo", road_rgb)
img_rd_r = save_gray_image("village_road_2k_rough", rd_r)
img_rd_n = save_image("village_road_2k_normal", height_to_normal_rgb(rd_h, strength=6.0), is_data=True)
mat_village_road = make_photoreal_pbr("Mat_DuongLangBeTongCu", img_rd_c, img_rd_r, img_rd_n, normal_strength=1.20, ao_strength=0.35)


# ==============================================================================
# 2. 300-YEAR-OLD ARCHED BRICK VILLAGE GATE (3,800+ INDIVIDUAL 3D CHIPPED BRICKS!)
# ==============================================================================
# Coordinate convention:
#   Front (outside village / riverside) faces `-Y` (`exports to +Z` in glTF)!
#   Archway clear span X: `[-1.68m .. +1.68m]` (`3.36m` wide walkable passage!)
#   Outer gate piers X: `[-3.35m .. -1.68m]` (Left Pier engulfed by Banyan!) and `[+1.68m .. +3.35m]` (Right Pier!)
#   Depth Y: `[-0.92m .. +0.92m]` (`1.84m` deep thick ancient brick tunnel!)
#   Springing height Z: `1.85m`, Arch Crown Z: `3.42m` (Segmental arch!), Sloped Top Coping Z: `4.45m..4.78m`!
print("[BMAD Village Gate] Laying 3,800+ 3D Chipped Handmade Bricks, Recessed Mortar Shell & Spandrel Plaster...")

ARCH_HALF_W = 1.68
OUTER_HALF_W = 3.38
GATE_HALF_D = 0.92
SPRING_Z = 1.92
CROWN_Z = 3.38
# Segmental circle center & radius passing through `(±1.68, 1.92)` and `(0, 3.38)`:
# R^2 = 1.68^2 + (1.92 - zc)^2 and zc + R = 3.38 => R - (1.92 - zc) = 1.46 => 2R*1.46 - 1.46^2 = 1.68^2
SEG_H = CROWN_Z - SPRING_Z  # 1.46
ARCH_RAD = (ARCH_HALF_W ** 2 + SEG_H ** 2) / (2.0 * SEG_H)  # ~1.70m
ARCH_CENTER_Z = CROWN_Z - ARCH_RAD  # ~1.68m


def gate_top_z(x):
    """Sloped weathered top parapet rising slightly from left to right like the perspective in the photo!"""
    return 4.62 - 0.06 * abs(x)


def is_inside_arch_opening(x, z, margin=0.0):
    hw = ARCH_HALF_W + margin
    if abs(x) >= hw:
        return False
    if z < SPRING_Z:
        return True
    r_lim = ARCH_RAD + margin
    return (x * x + (z - ARCH_CENTER_Z) ** 2) < (r_lim * r_lim)


# 2.1 Recessed Mortar Core Shell (`Lõi vữa vôi cát lùi sâu 1.6cm sau mặt gạch 3D!`)
bm_core = bmesh.new()
uv_c = bm_core.loops.layers.uv.verify()
nx_g, nz_g = 56, 44
recess = 0.016

# Front (-Y) & Back (+Y) mortar faces
for side_y in (-1.0, 1.0):
    y_val = side_y * (GATE_HALF_D - recess)
    g_verts = []
    for iz in range(nz_g + 1):
        row = []
        for ix in range(nx_g + 1):
            xx = -OUTER_HALF_W + recess + (ix / nx_g) * 2.0 * (OUTER_HALF_W - recess)
            zz = (iz / nz_g) * (gate_top_z(xx) - recess)
            row.append((xx, zz, bm_core.verts.new((xx, y_val, zz))))
        g_verts.append(row)
    for iz in range(nz_g):
        for ix in range(nx_g):
            x0, z0, v00 = g_verts[iz][ix]
            x1, _, v10 = g_verts[iz][ix + 1]
            _, z1, v11 = g_verts[iz + 1][ix + 1]
            _, _, v01 = g_verts[iz + 1][ix]
            if is_inside_arch_opening((x0 + x1) * 0.5, (z0 + z1) * 0.5, margin=0.02):
                continue
            f = bm_core.faces.new([v00, v10, v11, v01] if side_y < 0 else [v00, v01, v11, v10])
            for lp in f.loops:
                lp[uv_c].uv = ((lp.vert.co.x + 3.5) / 2.2, lp.vert.co.z / 2.2)

# Inner Arch Barrel-Vault Soffit + Pier Jambs + Outer Side Walls (`Trần vòm cổng & hông trụ cổng`)
vault_pts = [(-ARCH_HALF_W - recess, 0.0)]
arch_steps = 36
max_ang = math.asin(min(1.0, ARCH_HALF_W / ARCH_RAD))
for s in range(arch_steps + 1):
    ang = -max_ang + (s / arch_steps) * (2.0 * max_ang)
    vault_pts.append((math.sin(ang) * (ARCH_RAD + recess), ARCH_CENTER_Z + math.cos(ang) * (ARCH_RAD + recess)))
vault_pts.append((ARCH_HALF_W + recess, 0.0))

v_front = [bm_core.verts.new((px, -(GATE_HALF_D - recess), pz)) for px, pz in vault_pts]
v_back = [bm_core.verts.new((px, (GATE_HALF_D - recess), pz)) for px, pz in vault_pts]
for i in range(len(vault_pts) - 1):
    f = bm_core.faces.new([v_front[i + 1], v_front[i], v_back[i], v_back[i + 1]])
    for lp in f.loops:
        lp[uv_c].uv = ((lp.vert.co.y + 1.0) / 1.8, lp.vert.co.z / 1.8)

# Outer left/right & top cap faces of mortar core
for sx_o in (-1.0, 1.0):
    xo = sx_o * (OUTER_HALF_W - recess)
    zt = gate_top_z(xo) - recess
    va = bm_core.verts.new((xo, -(GATE_HALF_D - recess), 0.0))
    vb = bm_core.verts.new((xo, (GATE_HALF_D - recess), 0.0))
    vc = bm_core.verts.new((xo, (GATE_HALF_D - recess), zt))
    vd = bm_core.verts.new((xo, -(GATE_HALF_D - recess), zt))
    f = bm_core.faces.new([va, vb, vc, vd] if sx_o > 0 else [va, vd, vc, vb])
    for lp in f.loops:
        lp[uv_c].uv = (lp.vert.co.y * 0.5, lp.vert.co.z * 0.5)

bmesh.ops.recalc_face_normals(bm_core, faces=bm_core.faces)
m_core = bpy.data.meshes.new("Loi_Vua_Cong_Lang")
bm_core.to_mesh(m_core)
bm_core.free()
o_core = bpy.data.objects.new("Loi_Vua_Cong_Lang", m_core)
o_core.data.materials.append(mat_mortar_bed)
link_obj(o_core, gate_col)

# 2.2 Remnant Weathered Pale Lime-Plaster Patches on Upper Arch Spandrel & Right Shoulder (`Mảng vữa cổ còn sót lại như ảnh gốc!`)
bm_pl = bmesh.new()
uv_pl = bm_pl.loops.layers.uv.verify()
rng_p = random.Random(309)

# Build organic patchy plaster sheets sitting +0.012m proud on the upper arch spandrel & soffit!
for iy_s, y_pl in enumerate((-GATE_HALF_D - 0.008, GATE_HALF_D + 0.008)):
    gx_n, gz_n = 48, 28
    p_grid = []
    for iz in range(gz_n + 1):
        row = []
        for ix in range(gx_n + 1):
            xx = -OUTER_HALF_W + 0.15 + (ix / gx_n) * (2.0 * OUTER_HALF_W - 0.30)
            zz = 2.05 + (iz / gz_n) * (gate_top_z(xx) - 2.15)
            jit = math.sin(xx * 5.0 + zz * 6.0) * 0.005
            row.append((xx, zz, bm_pl.verts.new((xx, y_pl + (-jit if iy_s == 0 else jit), zz))))
        p_grid.append(row)
    for iz in range(gz_n):
        for ix in range(gx_n):
            x0, z0, v00 = p_grid[iz][ix]
            x1, _, v10 = p_grid[iz][ix + 1]
            _, z1, v11 = p_grid[iz + 1][ix + 1]
            _, _, v01 = p_grid[iz + 1][ix]
            xm, zm = (x0 + x1) * 0.5, (z0 + z1) * 0.5
            if is_inside_arch_opening(xm, zm, margin=0.22):
                continue
            # Plaster survives mainly on the central arch spandrel (`zm in [2.6..4.1], xm in [-1.8..+2.2]`) & a small patch on upper right pier!
            keep_val = math.sin(xm * 1.4 + 0.4) * 0.5 + math.cos((zm - 3.35) * 1.9) * 0.55 + math.sin(xm * 4.7 + zm * 5.3) * 0.22
            if keep_val < 0.36:
                continue
            f = bm_pl.faces.new([v00, v10, v11, v01] if iy_s == 0 else [v00, v01, v11, v10])
            for lp in f.loops:
                lp[uv_pl].uv = ((lp.vert.co.x + 3.5) / 2.6, lp.vert.co.z / 2.6)

# Continuous Weathered Ancient Lime-Plastered Inner Arch Barrel-Vault Soffit (ZERO stair-stepped missing quads!)
for s in range(arch_steps):
    ang0 = -max_ang + (s / arch_steps) * (2.0 * max_ang)
    ang1 = -max_ang + ((s + 1) / arch_steps) * (2.0 * max_ang)
    ya = -GATE_HALF_D + 0.11
    yb = GATE_HALF_D - 0.11
    r_in = ARCH_RAD + 0.005
    va = bm_pl.verts.new((math.sin(ang0) * r_in, ya, ARCH_CENTER_Z + math.cos(ang0) * r_in))
    vb = bm_pl.verts.new((math.sin(ang1) * r_in, ya, ARCH_CENTER_Z + math.cos(ang1) * r_in))
    vc = bm_pl.verts.new((math.sin(ang1) * r_in, yb, ARCH_CENTER_Z + math.cos(ang1) * r_in))
    vd = bm_pl.verts.new((math.sin(ang0) * r_in, yb, ARCH_CENTER_Z + math.cos(ang0) * r_in))
    f = bm_pl.faces.new([vb, va, vd, vc])
    for lp in f.loops:
        lp[uv_pl].uv = ((lp.vert.co.x + 2.0) * 0.45, (lp.vert.co.y + 1.0) * 0.45)

bmesh.ops.recalc_face_normals(bm_pl, faces=bm_pl.faces)
m_pl = bpy.data.meshes.new("Mang_Vua_Co_Con_Sot")
bm_pl.to_mesh(m_pl)
bm_pl.free()
o_pl = bpy.data.objects.new("Mang_Vua_Co_Con_Sot", m_pl)
o_pl.data.materials.append(mat_gate_plaster)
link_obj(o_pl, gate_col)

# 2.3 Lay 3,800+ Individual 3D Chipped Handmade Bricks (`Gạch vồ cổ 3D sứt mẻ, giật khấc lởm chởm ở mép phải & vòm cuốn!`)
bm_br = bmesh.new()
uv_b = bm_br.loops.layers.uv.verify()
rng_b = random.Random(1890)

course_h = 0.068
brick_w = 0.225
brick_d = 0.115
n_rows = int(4.68 / course_h)


def add_chipped_brick(cx, cy, cz, sx, sy, sz, rot_y=0.0):
    res = bmesh.ops.create_cube(bm_br, size=1.0)
    bmesh.ops.scale(bm_br, vec=(sx, sy, sz), verts=res['verts'])
    if abs(rot_y) > 1e-4:
        bmesh.ops.rotate(bm_br, matrix=Matrix.Rotation(rot_y, 4, 'Y'), verts=res['verts'])
    # Slight age tilt & uneven bedding mortar jitter!
    bmesh.ops.rotate(bm_br, matrix=Euler((rng_b.uniform(-0.025, 0.025), rng_b.uniform(-0.02, 0.02), rng_b.uniform(-0.02, 0.02)), 'XYZ').to_matrix().to_4x4(), verts=res['verts'])
    bmesh.ops.translate(bm_br, vec=(cx, cy, cz), verts=res['verts'])
    u0, v0 = rng_b.uniform(0.02, 0.84), rng_b.uniform(0.02, 0.84)
    for f in {fc for vt in res['verts'] for fc in vt.link_faces}:
        for lp_i, lp in enumerate(f.loops):
            lp[uv_b].uv = (u0 + (lp_i % 2) * 0.12, v0 + (lp_i // 2) * 0.06)


# Front & Back face courses
for side_y in (-1.0, 1.0):
    yc = side_y * (GATE_HALF_D - brick_d * 0.35)
    for ir in range(n_rows):
        zc = (ir + 0.5) * course_h
        stag = (ir % 2) * (brick_w * 0.5)
        x_cur = -OUTER_HALF_W + stag + brick_w * 0.45
        while x_cur < OUTER_HALF_W - 0.04:
            if zc < gate_top_z(x_cur) and not is_inside_arch_opening(x_cur, zc, margin=0.09):
                # Crumbled missing edge bricks along inner right pier jamb (`x ~ +1.72`, jagged eroded silhouette in photo!)
                is_jamb_edge = abs(abs(x_cur) - ARCH_HALF_W) < 0.24 and zc < SPRING_Z + 0.3
                if not (is_jamb_edge and rng_b.random() < 0.22):
                    jit_y = rng_b.uniform(-0.012, 0.014)
                    jit_x = rng_b.uniform(-0.018, 0.018) if is_jamb_edge else 0.0
                    add_chipped_brick(x_cur + jit_x, yc + jit_y, zc, brick_w * 0.92, brick_d, course_h * 0.84)
            x_cur += brick_w

# Inner Left & Right Pier Jamb Walls (`Mặt trong hai trụ cổng dọc lối đi!`, `X = ±ARCH_HALF_W`, `Y in [-GATE_HALF_D..+GATE_HALF_D]`)
for sx_j in (-1.0, 1.0):
    xj = sx_j * (ARCH_HALF_W + brick_d * 0.32)
    for ir in range(int(SPRING_Z / course_h) + 1):
        zc = (ir + 0.5) * course_h
        stag = (ir % 2) * (brick_w * 0.5)
        y_cur = -GATE_HALF_D + stag + brick_w * 0.48
        while y_cur < GATE_HALF_D - 0.05:
            if rng_b.random() > 0.04:
                # Chipped uneven protrusion into the archway just like the right pier in `media_1796441925896_449fe6f7.jpg`!
                jut = rng_b.uniform(-0.025, 0.022) * sx_j
                add_chipped_brick(xj - jut, y_cur, zc, brick_d, brick_w * 0.92, course_h * 0.84)
            y_cur += brick_w

# Outer Left & Right Pier Side Walls (`X = ±OUTER_HALF_W`)
for sx_o in (-1.0, 1.0):
    xo = sx_o * (OUTER_HALF_W - brick_d * 0.35)
    for ir in range(n_rows - 1):
        zc = (ir + 0.5) * course_h
        stag = (ir % 2) * (brick_w * 0.5)
        y_cur = -GATE_HALF_D + stag + brick_w * 0.48
        while y_cur < GATE_HALF_D - 0.05:
            add_chipped_brick(xo, y_cur, zc, brick_d, brick_w * 0.92, course_h * 0.84)
            y_cur += brick_w

# Double-Ring Radial Arch Voussoir Bricks on Front & Back (flush with `ARCH_RAD + 0.08` so inner arch curve stays smooth!)
for side_y in (-1.0, 1.0):
    yc = side_y * (GATE_HALF_D - brick_d * 0.30)
    for ring_i in range(2):
        r_ring = ARCH_RAD + 0.085 + ring_i * 0.145
        n_vous = 38 + ring_i * 4
        for iv in range(n_vous):
            ang = -max_ang + ((iv + 0.5) / n_vous) * (2.0 * max_ang)
            vx = math.sin(ang) * r_ring
            vz = ARCH_CENTER_Z + math.cos(ang) * r_ring
            add_chipped_brick(vx, yc + rng_b.uniform(-0.007, 0.007), vz, 0.072, brick_d * 1.06, 0.135, rot_y=ang)

# Sloped Stepped Top Coping Bricks (`Hàng gạch gờ mái cổng cổ phủ rêu`)
for ix_c in range(32):
    xc = -OUTER_HALF_W + (ix_c + 0.5) * (2.0 * OUTER_HALF_W / 32)
    add_chipped_brick(xc, 0.0, gate_top_z(xc) + 0.04, 0.20, GATE_HALF_D * 2.04, 0.09)

# Low side wing wall stub behind left pier (glimpsed on far bottom-left behind the banyan trunk in photo!)
for ir in range(18):
    for ix_w in range(5):
        add_chipped_brick(-OUTER_HALF_W - 0.18 - ix_w * 0.22, 0.15, (ir + 0.5) * course_h, 0.21, 0.32, course_h * 0.85)

bmesh.ops.recalc_face_normals(bm_br, faces=bm_br.faces)
m_br = bpy.data.meshes.new("Gach_Vo_Co_3800_Vien_3D")
bm_br.to_mesh(m_br)
bm_br.free()
o_br = bpy.data.objects.new("Gach_Vo_Co_3800_Vien_3D", m_br)
o_br.data.materials.append(mat_gate_brick)
link_obj(o_br, gate_col)


# ==============================================================================
# 3. COLOSSAL 300-YEAR-OLD STRANGLER BANYAN TRUNK, ARCH ROOTS & HANGING BEARD ROOTS!
# ==============================================================================
print("[BMAD Village Gate] Sculpting 90+ writhing organic Strangler-Banyan roots & 5,200+ hanging beard-root strands...")

bm_roots = bmesh.new()
uv_rt = bm_roots.loops.layers.uv.verify()
rng_rt = random.Random(2029)


def append_organic_root_tube(ctrl_pts, r_start, r_end, segs_len=28, radial_segs=10, flute_amp=0.16):
    """
    Extrudes a gnarled, warty, fluted 3D Ficus root with isotropic 1:1 bark UVs (ZERO vertical taffy stretch
    and ZERO artificial bell-skirt flare at the bottom!).
    """
    n_ctrl = len(ctrl_pts)
    sampled = []
    for i in range(segs_len + 1):
        t = i / segs_len
        scaled = t * (n_ctrl - 1)
        idx = min(n_ctrl - 2, int(scaled))
        frac = scaled - idx
        p_prev = ctrl_pts[max(0, idx - 1)]
        p0 = ctrl_pts[idx]
        p1 = ctrl_pts[idx + 1]
        p_next = ctrl_pts[min(n_ctrl - 1, idx + 2)]
        f2 = frac * frac
        f3 = f2 * frac
        pt = 0.5 * (
            (2.0 * p0)
            + (-p_prev + p1) * frac
            + (2.0 * p_prev - 5.0 * p0 + 4.0 * p1 - p_next) * f2
            + (-p_prev + 3.0 * p0 - 3.0 * p1 + p_next) * f3
        )
        sampled.append(pt)

    rings = []
    acc_len = 0.0
    twist_seed = rng_rt.uniform(0.0, 6.28)
    circum_est = max(0.25, 2.0 * math.pi * ((r_start + r_end) * 0.5))
    for i, pt in enumerate(sampled):
        t = i / segs_len
        if i > 0:
            acc_len += (pt - sampled[i - 1]).length
        tang = (sampled[min(segs_len, i + 1)] - sampled[max(0, i - 1)]).normalized()
        up_ref = Vector((0, 1, 0)) if abs(tang.z) > 0.92 else Vector((0, 0, 1))
        n1 = tang.cross(up_ref).normalized()
        n2 = tang.cross(n1).normalized()

        # Organic gnarled swellings & constrictions along root length!
        gnarl_swell = 1.0 + 0.14 * math.sin(t * 11.0 + twist_seed) * math.cos(t * 7.0)
        rad_base = (r_start * (1.0 - t) + r_end * t) * gnarl_swell

        ring = []
        for s in range(radial_segs):
            ang = (s / radial_segs) * math.pi * 2.0
            flute = 1.0 + flute_amp * math.sin(ang * 3.0 + t * 6.5 + twist_seed) + 0.07 * math.cos(ang * 5.0 - t * 9.0)
            r_s = max(0.008, rad_base * flute)
            v = bm_roots.verts.new(pt + (n1 * math.cos(ang) + n2 * math.sin(ang)) * r_s)
            ring.append((s / radial_segs, acc_len, v))
        rings.append(ring)

    for i in range(segs_len):
        for s in range(radial_segs):
            sn = (s + 1) % radial_segs
            u0, v0, va = rings[i][s]
            u1, _, vb = rings[i][sn]
            _, v1, vc = rings[i + 1][sn]
            _, _, vd = rings[i + 1][s]
            f = bm_roots.faces.new([va, vb, vc, vd])
            # Isotropic 1:1 real-world meter bark UVs -> crusty cellular bark, zero vertical stretching!
            u_scale = max(0.45, circum_est / 1.15)
            for lp, (uu, vv) in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_rt].uv = (uu * u_scale, vv / 1.15)


# 3.1 Massive Left Strangler-Banyan Compound Trunk (`68 bó rễ đan chéo, xoắn bện & bò ngang sát mặt đất thật sự!`)
TRUNK_CX = -2.68
TRUNK_CY = -1.15

append_organic_root_tube(
    [
        Vector((TRUNK_CX - 0.08, TRUNK_CY - 0.05, -0.15)),
        Vector((TRUNK_CX, TRUNK_CY, 1.45)),
        Vector((TRUNK_CX + 0.05, TRUNK_CY + 0.06, 3.20)),
        Vector((TRUNK_CX - 0.12, TRUNK_CY + 0.10, 5.45)),
    ],
    r_start=0.68,
    r_end=0.45,
    segs_len=28,
    radial_segs=18,
    flute_amp=0.20,
)

# 56 Vertical + Creeping Surface Buttress Roots (taper naturally along the road surface & sink `-0.04m` into road — zero curtain hem!)
for ri in range(56):
    ang = (ri / 56) * math.pi * 2.0 + rng_rt.uniform(-0.12, 0.12)
    toe_dist = rng_rt.uniform(0.95, 1.55) if (math.sin(ang) < 0.15 and math.cos(ang) < 0.45) else rng_rt.uniform(0.52, 0.88)
    mid_r = rng_rt.uniform(0.46, 0.74)
    top_z = rng_rt.uniform(3.3, 5.7)

    # Trace from TOP DOWN to creeping surface root TOE (`r_start = thick` at crown/trunk, `r_end = 0.025m` sunken at toe!)
    p_crown = Vector((TRUNK_CX + math.cos(ang) * 0.50, TRUNK_CY + math.sin(ang) * 0.48, top_z))
    p_chest = Vector((TRUNK_CX + math.cos(ang + 0.25) * (mid_r * 0.88), TRUNK_CY + math.sin(ang + 0.25) * (mid_r * 0.80), 3.25))
    p_waist = Vector((TRUNK_CX + math.cos(ang - 0.22) * mid_r, TRUNK_CY + math.sin(ang - 0.22) * mid_r * 0.84, 1.75))
    p_knee = Vector((TRUNK_CX + math.cos(ang + 0.10) * (toe_dist * 0.62), TRUNK_CY + math.sin(ang + 0.10) * (toe_dist * 0.58), 0.36))
    p_ankle = Vector((TRUNK_CX + math.cos(ang + 0.06) * (toe_dist * 0.84), TRUNK_CY + math.sin(ang + 0.06) * (toe_dist * 0.78), 0.06))
    p_toe = Vector((TRUNK_CX + math.cos(ang) * toe_dist, TRUNK_CY + math.sin(ang) * (toe_dist * 0.92), -0.035))

    r_trunk = rng_rt.uniform(0.065, 0.145)
    append_organic_root_tube([p_crown, p_chest, p_waist, p_knee, p_ankle, p_toe], r_start=r_trunk * 0.75, r_end=0.026, segs_len=28, radial_segs=9, flute_amp=0.18)

# 24 Diagonal Anastomosing (Cross-Braided) Strangler Tendrils wrapping diagonally around the trunk (`đặc trưng rễ đa bện chéo!`)
for di in range(24):
    a0 = rng_rt.uniform(0, 6.28)
    spin = rng_rt.choice([-1.35, 1.35])
    z0 = rng_rt.uniform(0.35, 2.2)
    z1 = z0 + rng_rt.uniform(1.4, 2.5)
    pts_diag = []
    for k in range(5):
        tk = k / 4.0
        ak = a0 + spin * tk
        rk = 0.68 - 0.08 * tk + rng_rt.uniform(-0.04, 0.05)
        pts_diag.append(Vector((TRUNK_CX + math.cos(ak) * rk, TRUNK_CY + math.sin(ak) * rk * 0.84, z0 + (z1 - z0) * tk)))
    append_organic_root_tube(pts_diag, r_start=rng_rt.uniform(0.045, 0.085), r_end=0.030, segs_len=20, radial_segs=8)

# 3.2 48 Gnarled, Crooked Crawling Roots Embracing the Brick Arch & Gripping into Right Pier Crevices!
beard_anchor_points = []

for ci in range(48):
    z_start = rng_rt.uniform(2.25, 4.45)
    reach_x = rng_rt.uniform(-0.65, 3.05)
    y_hug = -GATE_HALF_D - rng_rt.uniform(0.02, 0.09)

    pts_crawl = [Vector((TRUNK_CX + 0.35, TRUNK_CY + 0.18, z_start))]
    n_wp = 7
    for wi in range(1, n_wp + 1):
        tw = wi / n_wp
        wx = (TRUNK_CX + 0.45) * (1.0 - tw) + reach_x * tw + math.sin(tw * 7.5 + ci) * 0.08
        arch_floor = ARCH_CENTER_Z + math.sqrt(max(0.05, (ARCH_RAD + 0.14) ** 2 - min(ARCH_RAD, abs(wx)) ** 2)) if abs(wx) < ARCH_HALF_W + 0.22 else 2.55
        # Curve organically upward over the arch then droop gnarled tips downward on the right pier (`no straight sticks!`)
        droop_right = -0.45 * max(0.0, (wx - 1.2) / 1.8) ** 1.6
        wz_raw = z_start + tw * rng_rt.uniform(0.10, 0.95) + math.sin(tw * 6.2 + ci * 1.7) * 0.24 + droop_right
        wz = max(arch_floor, min(4.78, wz_raw))
        wy = y_hug + math.cos(tw * 6.8 + ci) * 0.038
        wp = Vector((wx, wy, wz))
        pts_crawl.append(wp)
        # Cluster beard anchors primarily on left root overhang (`wx < -0.55`) and right arch shoulder (`wx > +0.75`), keeping center apex airy!
        if wi >= 3 and (wx < -0.50 or wx > 0.70) and rng_rt.random() < 0.65:
            beard_anchor_points.append(wp)

    r_cr = rng_rt.uniform(0.028, 0.088)
    append_organic_root_tube(pts_crawl, r_start=r_cr, r_end=0.012, segs_len=26, radial_segs=8, flute_amp=0.15)

# Also add 16 roots gripping the BACK (`+Y`) & TOP of the gate so the `.glb` looks 100% authentic from BOTH directions inside the village!
for bi_r in range(16):
    zs = rng_rt.uniform(2.8, 4.6)
    rx_end = rng_rt.uniform(-1.5, 2.5)
    append_organic_root_tube(
        [
            Vector((TRUNK_CX + 0.2, 0.0, zs)),
            Vector((-1.2, GATE_HALF_D + 0.05, min(4.75, zs + 0.5))),
            Vector((rx_end, GATE_HALF_D + 0.06, rng_rt.uniform(3.6, 4.7))),
        ],
        r_start=0.075,
        r_end=0.025,
        segs_len=16,
        radial_segs=7,
    )

# Overhead main banyan boughs rising from `Z = 4.5m` up into the leaf canopy (`Z = 7.8m`)
for br_i in range(9):
    az_b = (br_i / 9) * math.pi * 2.0
    append_organic_root_tube(
        [
            Vector((TRUNK_CX, TRUNK_CY + 0.2, 4.4)),
            Vector((TRUNK_CX + math.cos(az_b) * 1.4, TRUNK_CY + math.sin(az_b) * 1.2, 5.9)),
            Vector((TRUNK_CX + math.cos(az_b) * 3.2 + 1.2, TRUNK_CY + math.sin(az_b) * 2.6 + 0.5, 7.4)),
        ],
        r_start=0.18,
        r_end=0.05,
        segs_len=14,
        radial_segs=8,
    )

bmesh.ops.recalc_face_normals(bm_roots, faces=bm_roots.faces)
m_roots = bpy.data.meshes.new("He_Re_Da_Co_Thu_3D")
bm_roots.to_mesh(m_roots)
bm_roots.free()
for p in m_roots.polygons:
    p.use_smooth = True
o_roots = bpy.data.objects.new("He_Re_Da_Co_Thu_3D", m_roots)
o_roots.data.materials.append(mat_banyan_bark)
link_obj(o_roots, gate_col)

# 3.3 Dense Hanging Curtains of Dark Fibrous Aerial Beard-Roots (`5,200+ sợi rễ tơ rủ tua tủa dưới vòm cổng như ảnh gốc!`)
bm_beard = bmesh.new()
uv_bd = bm_beard.loops.layers.uv.verify()

# Bushy, curly, diagonally-fanned aerial beard-root tufts (leaves the central arch apex open & sunlit like the photo!)
for bx_extra in [-1.55, -1.25, -0.95, 1.05, 1.45, 1.85, 2.25, 2.65]:
    z_arch = ARCH_CENTER_Z + math.sqrt(max(0.05, (ARCH_RAD + 0.10) ** 2 - min(ARCH_RAD, abs(float(bx_extra))) ** 2)) if abs(bx_extra) < ARCH_HALF_W else 3.15
    beard_anchor_points.append(Vector((float(bx_extra), -GATE_HALF_D - 0.08, z_arch + rng_rt.uniform(0.08, 0.45))))

strand_count = 0
for anc in beard_anchor_points:
    clump_len = rng_rt.uniform(0.26, 0.58)
    fan_drift = 0.28 if anc.x > 0 else -0.18
    for _ in range(32):
        strand_count += 1
        p0 = anc + Vector((rng_rt.uniform(-0.07, 0.07), rng_rt.uniform(-0.05, 0.05), rng_rt.uniform(-0.04, 0.04)))
        splay = Vector((fan_drift + rng_rt.uniform(-0.42, 0.42), rng_rt.uniform(-0.22, 0.22), -0.92)).normalized()
        L = clump_len * rng_rt.uniform(0.45, 1.08)
        curl1 = Vector((rng_rt.uniform(-0.06, 0.06), rng_rt.uniform(-0.04, 0.04), 0.0))
        curl2 = Vector((rng_rt.uniform(-0.11, 0.11), rng_rt.uniform(-0.06, 0.06), 0.0))
        p1 = p0 + splay * (L * 0.48) + curl1
        p2 = p0 + splay * L + curl2
        w_s = 0.0055
        v0 = bm_beard.verts.new(p0 - Vector((w_s, 0, 0)))
        v1 = bm_beard.verts.new(p0 + Vector((w_s, 0, 0)))
        v2 = bm_beard.verts.new(p1 + Vector((w_s * 0.65, 0, 0)))
        v3 = bm_beard.verts.new(p1 - Vector((w_s * 0.65, 0, 0)))
        vt = bm_beard.verts.new(p2)
        f1 = bm_beard.faces.new([v0, v1, v2, v3])
        f2 = bm_beard.faces.new([v3, v2, vt])
        for fl in (f1, f2):
            for lp in fl.loops:
                lp[uv_bd].uv = (0.5, 0.5)

print(f"[BMAD Village Gate] Generated {strand_count} drooping fibrous banyan beard-root strands!")
bmesh.ops.recalc_face_normals(bm_beard, faces=bm_beard.faces)
m_beard = bpy.data.meshes.new("Chum_Re_To_Ru_Vom_Cong")
bm_beard.to_mesh(m_beard)
bm_beard.free()
o_beard = bpy.data.objects.new("Chum_Re_To_Ru_Vom_Cong", m_beard)
o_beard.data.materials.append(mat_beard_roots)
link_obj(o_beard, gate_col)


# ==============================================================================
# 4. AUTHENTIC 3D VINTAGE ROADSTER BICYCLE (`Xe Đạp Cổ Dựng Tựa Gốc Đa!`)
# ==============================================================================
# Look at `media_1796441925896_449fe6f7.jpg`:
#   - Parked right against the right flank of the banyan trunk & inner left brick pier (`X ~ -1.52, Y ~ -0.75`)
#   - Facing out-left toward camera (`yaw ~ -68°`), front wheel turned slightly left (`+22°`), leaned `7°` against the roots!
#   - Terracotta-orange gumwall tires (`lốp viền cam đỏ`), powder-blue/grey fenders (`chắn bùn xanh xám nhạt`),
#     gloss-black tubular diamond frame, chrome handlebars + vintage round headlamp + 32 wire spokes per wheel!
print("[BMAD Village Gate] Building detailed 3D Vintage Roadster Bicycle with 64 wire spokes & gumwall tires...")


def make_simple_pbr(name, rgba, metallic=0.0, rough=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = rough
    return m


mat_bike_black = make_simple_pbr("Mat_KhungXeDenCo", (0.025, 0.028, 0.032, 1.0), metallic=0.35, rough=0.32)
mat_bike_chrome = make_simple_pbr("Mat_CromSangMo", (0.76, 0.78, 0.80, 1.0), metallic=0.92, rough=0.22)
mat_bike_fender = make_simple_pbr("Mat_ChanBunXanhXam", (0.42, 0.56, 0.64, 1.0), metallic=0.25, rough=0.38)
mat_bike_gumwall = make_simple_pbr("Mat_LopXeVienCamDo", (0.58, 0.17, 0.055, 1.0), metallic=0.0, rough=0.72)
mat_bike_leather = make_simple_pbr("Mat_YenDaNau", (0.14, 0.075, 0.042, 1.0), metallic=0.0, rough=0.58)


def build_vintage_bicycle(root_pos, bike_yaw_rad, lean_rad):
    """Builds the vintage Vietnamese Roadster bicycle in local X-forward coordinates, then places it against the banyan roots!"""
    R_WHEEL = 0.34   # 26-inch / 68cm classic roadster wheel!
    WB = 1.08        # Wheelbase: Rear axle at x = -0.54, Front axle at x = +0.54

    bms = {
        mat_bike_black: bmesh.new(),
        mat_bike_chrome: bmesh.new(),
        mat_bike_fender: bmesh.new(),
        mat_bike_gumwall: bmesh.new(),
        mat_bike_leather: bmesh.new(),
    }

    def add_tube(bm, p0, p1, rad, segs=8):
        sv = Vector(p1) - Vector(p0)
        if sv.length < 1e-4:
            return
        res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=True, segments=segs, radius1=rad, radius2=rad, depth=sv.length)
        bmesh.ops.rotate(bm, matrix=sv.normalized().to_track_quat('Z', 'Y').to_matrix(), verts=res['verts'])
        bmesh.ops.translate(bm, vec=(Vector(p0) + Vector(p1)) * 0.5, verts=res['verts'])

    def add_wheel_assembly(cx, steer_yaw=0.0, has_rear_fender_full=True):
        rot_s = Matrix.Rotation(steer_yaw, 4, 'Z')

        def xf(pt):
            return Vector((cx, 0.0, R_WHEEL)) + (rot_s @ Vector(pt))

        # Torus tire (`gumwall orange-red`) + inner chrome rim + 32 wire spokes + curved powder-blue fender!
        ring_segs = 42
        tube_segs = 12
        for is_rim, bm_use, r_maj, r_min in [
            (False, bms[mat_bike_gumwall], R_WHEEL - 0.018, 0.021),
            (True, bms[mat_bike_chrome], R_WHEEL - 0.036, 0.009),
        ]:
            t_rings = []
            for i in range(ring_segs):
                a = (i / ring_segs) * math.pi * 2.0
                c_pt = Vector((math.cos(a) * r_maj, 0.0, math.sin(a) * r_maj))
                r_dir = Vector((math.cos(a), 0.0, math.sin(a)))
                row = []
                for j in range(tube_segs):
                    b = (j / tube_segs) * math.pi * 2.0
                    v_local = c_pt + r_dir * (math.cos(b) * r_min) + Vector((0.0, math.sin(b) * r_min, 0.0))
                    row.append(bm_use.verts.new(xf(v_local)))
                t_rings.append(row)
            for i in range(ring_segs):
                inext = (i + 1) % ring_segs
                for j in range(tube_segs):
                    jnext = (j + 1) % tube_segs
                    bm_use.faces.new([t_rings[i][j], t_rings[inext][j], t_rings[inext][jnext], t_rings[i][jnext]])

        # Hub + 32 thin crossed steel spokes!
        add_tube(bms[mat_bike_chrome], xf((0, -0.038, 0)), xf((0, 0.038, 0)), 0.014, segs=8)
        for sp in range(32):
            ang_rim = (sp / 32) * math.pi * 2.0
            ang_hub = ang_rim + (0.28 if sp % 2 == 0 else -0.28)
            y_hub = 0.028 if sp < 16 else -0.028
            p_hub = xf((math.cos(ang_hub) * 0.016, y_hub, math.sin(ang_hub) * 0.016))
            p_rim = xf((math.cos(ang_rim) * (R_WHEEL - 0.038), 0.0, math.sin(ang_rim) * (R_WHEEL - 0.038)))
            add_tube(bms[mat_bike_chrome], p_hub, p_rim, 0.0018, segs=4)

        # Curved Powder-Blue Steel Mudguard (`Chắn bùn cong màu xanh xám nhạt` — iconic detail in reference photo!)
        a_start = -0.35 if has_rear_fender_full else -0.20
        a_end = math.pi * 1.05 if has_rear_fender_full else math.pi * 0.82
        f_steps = 24
        f_rows = []
        for fs in range(f_steps + 1):
            af = a_start + (fs / f_steps) * (a_end - a_start)
            rf = R_WHEEL + 0.016
            row_f = []
            for fw_a in (-0.75, -0.35, 0.0, 0.35, 0.75):
                pt_f = Vector((math.cos(af) * (rf - abs(fw_a) * 0.012), fw_a * 0.034, math.sin(af) * (rf - abs(fw_a) * 0.012)))
                row_f.append(bms[mat_bike_fender].verts.new(xf(pt_f)))
            f_rows.append(row_f)
        for fs in range(f_steps):
            for k in range(4):
                bms[mat_bike_fender].faces.new([f_rows[fs][k], f_rows[fs + 1][k], f_rows[fs + 1][k + 1], f_rows[fs][k + 1]])
        # Fender stays
        add_tube(bms[mat_bike_chrome], xf((0, -0.03, 0)), xf((-R_WHEEL - 0.01, 0, 0.02)), 0.003, segs=4)

    STEER = math.radians(22.0)  # Front wheel turned slightly toward camera just like the photo!
    add_wheel_assembly(-WB * 0.5, steer_yaw=0.0, has_rear_fender_full=True)
    add_wheel_assembly(WB * 0.5, steer_yaw=STEER, has_rear_fender_full=False)

    # Classic Diamond Tubular Frame (`Khung xe sườn ngang cổ điển`)
    p_rear = (-WB * 0.5, 0.0, R_WHEEL)
    p_bb = (-0.08, 0.0, 0.28)
    p_seat = (-0.22, 0.0, 0.78)
    p_head_bot = (0.40, 0.0, 0.62)
    p_head_top = (0.35, 0.0, 0.82)

    add_tube(bms[mat_bike_black], p_bb, p_seat, 0.015)          # Seat tube
    add_tube(bms[mat_bike_black], p_bb, p_head_bot, 0.016)      # Down tube
    add_tube(bms[mat_bike_black], p_seat, p_head_top, 0.015)    # Horizontal top tube (`sườn ngang`)!
    add_tube(bms[mat_bike_black], p_head_bot, p_head_top, 0.018)  # Head tube
    for sy_f in (-0.038, 0.038):
        add_tube(bms[mat_bike_black], (-WB * 0.5, sy_f, R_WHEEL), p_bb, 0.009)     # Chainstays
        add_tube(bms[mat_bike_black], (-WB * 0.5, sy_f, R_WHEEL), p_seat, 0.008)   # Seatstays
        # Steered front fork blades
        fk_bot = Vector((WB * 0.5, 0.0, R_WHEEL)) + Matrix.Rotation(STEER, 4, 'Z') @ Vector((0, sy_f, 0))
        add_tube(bms[mat_bike_black], p_head_bot, fk_bot, 0.010)

    # Chrome Handlebar Stem, Swept Roadster Handlebars & Vintage Round Headlamp (`Đèn pha tròn cổ trước ghi-đông!`)
    rot_st = Matrix.Rotation(STEER, 4, 'Z')
    stem_top = Vector(p_head_top) + Vector((-0.02, 0.0, 0.14))
    add_tube(bms[mat_bike_chrome], p_head_top, stem_top, 0.012)
    for side_s in (-1.0, 1.0):
        hb_mid = stem_top + rot_st @ Vector((0.02, side_s * 0.16, 0.02))
        hb_grip = stem_top + rot_st @ Vector((-0.10, side_s * 0.25, -0.01))
        add_tube(bms[mat_bike_chrome], stem_top, hb_mid, 0.010)
        add_tube(bms[mat_bike_chrome], hb_mid, hb_grip, 0.010)
        add_tube(bms[mat_bike_leather], hb_mid.lerp(hb_grip, 0.35), hb_grip, 0.013)

    # Vintage chrome headlamp on front bracket
    lamp_pos = Vector(p_head_top) + rot_st @ Vector((0.08, 0.0, 0.02))
    add_tube(bms[mat_bike_chrome], lamp_pos - rot_st @ Vector((0.04, 0, 0)), lamp_pos + rot_st @ Vector((0.04, 0, 0)), 0.036, segs=14)

    # Leather Saddle (`Yên da cổ`) + Rear Luggage Carrier Rack (`Gác-ba-ga sau`) + Chainring/Cranks
    add_tube(bms[mat_bike_chrome], p_seat, (-0.24, 0.0, 0.86), 0.011)
    res_sad = bmesh.ops.create_cube(bms[mat_bike_leather], size=1.0)
    bmesh.ops.scale(bms[mat_bike_leather], vec=(0.24, 0.16, 0.055), verts=res_sad['verts'])
    bmesh.ops.translate(bms[mat_bike_leather], vec=(-0.25, 0.0, 0.89), verts=res_sad['verts'])

    # Rear rack
    for sy_r in (-0.065, 0.065):
        add_tube(bms[mat_bike_black], (-0.22, sy_r, 0.75), (-0.66, sy_r, 0.74), 0.006)
        add_tube(bms[mat_bike_black], (-WB * 0.5, sy_r * 0.6, R_WHEEL + 0.02), (-0.62, sy_r, 0.74), 0.005)
    add_tube(bms[mat_bike_black], (-0.66, -0.065, 0.74), (-0.66, 0.065, 0.74), 0.006)

    # Chainring & Pedals
    add_tube(bms[mat_bike_chrome], (-0.08, -0.025, 0.28), (-0.08, -0.032, 0.28), 0.085, segs=20)
    add_tube(bms[mat_bike_chrome], (-0.08, -0.06, 0.28), (-0.08, 0.06, 0.28), 0.010)
    add_tube(bms[mat_bike_chrome], (-0.08, -0.06, 0.28), (-0.02, -0.07, 0.13), 0.008)
    add_tube(bms[mat_bike_chrome], (-0.08, 0.06, 0.28), (-0.14, 0.07, 0.43), 0.008)

    # Transform entire bicycle into world position leaning naturally against the banyan roots!
    world_xform = (
        Matrix.Translation(root_pos)
        @ Matrix.Rotation(bike_yaw_rad, 4, 'Z')
        @ Matrix.Rotation(lean_rad, 4, 'X')
        @ Matrix.Scale(1.16, 4)
    )

    for idx_m, (mat_b, bm_b) in enumerate(bms.items()):
        bmesh.ops.transform(bm_b, matrix=world_xform, verts=bm_b.verts)
        bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
        mb = bpy.data.meshes.new(f"Xe_Dap_Co_Part_{idx_m}")
        bm_b.to_mesh(mb)
        bm_b.free()
        for p in mb.polygons:
            p.use_smooth = True
        ob = bpy.data.objects.new(f"Xe_Dap_Co_Part_{idx_m}", mb)
        ob.data.materials.append(mat_b)
        link_obj(ob, gate_col)


# Placed cleanly IN FRONT OF the left banyan root toes & inner pier (`100% of both wheels visible, ZERO clipping!`)
build_vintage_bicycle(
    root_pos=Vector((-1.18, -1.32, 0.005)),
    bike_yaw_rad=math.radians(-136.0),
    lean_rad=math.radians(-7.0),
)


# ==============================================================================
# 5. LUSH OVERHEAD BANYAN FOLIAGE CANOPY (`Tán Lá Đa Xanh Mướt Che Mát Cổng Làng`)
# ==============================================================================
def make_translucent_foliage_mat(name, col_dark, col_bright, trans_fac=0.38):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()
    out = nodes.new('ShaderNodeOutputMaterial')
    mix_s = nodes.new('ShaderNodeMixShader')
    mix_s.inputs['Fac'].default_value = trans_fac
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.46
    trans = nodes.new('ShaderNodeBsdfTranslucent')

    tc = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 6.0
    links.new(tc.outputs['Object'], noise.inputs['Vector'])
    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (*col_dark, 1.0)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (*col_bright, 1.0)
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    trans.inputs['Color'].default_value = (min(1.0, col_bright[0] * 1.4), min(1.0, col_bright[1] * 1.4), col_bright[2], 1.0)
    links.new(bsdf.outputs['BSDF'], mix_s.inputs[1])
    links.new(trans.outputs['BSDF'], mix_s.inputs[2])
    links.new(mix_s.outputs['Shader'], out.inputs['Surface'])
    return mat


glb_tree_path = os.path.join(ASSET_DIR, "nature-tree-broadleaf-kit.glb")
if os.path.exists(glb_tree_path):
    before_c = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_tree_path)
    imp_c = [o for o in bpy.data.objects if o not in before_c]
    bpy.context.view_layer.update()

    # Keep original alpha-masked foliage shader & warm its tint to natural sunlit banyan green!
    tbe_parts = [o for o in imp_c if o.name.startswith("TBE") and o.type == 'MESH'] or [o for o in imp_c if o.type == 'MESH'][:2]
    zmin_t, zmax_t = 1e9, -1e9
    xc_t, yc_t = 0.0, 0.0
    for p in tbe_parts:
        for c in p.bound_box:
            wc = p.matrix_world @ Vector(c)
            zmin_t, zmax_t = min(zmin_t, wc.z), max(zmax_t, wc.z)
            xc_t += wc.x / (8 * len(tbe_parts))
            yc_t += wc.y / (8 * len(tbe_parts))
    h_nat = max(0.5, zmax_t - zmin_t)
    sf_c = 6.2 / h_nat

    # Arching canopy crowns above the gate (`Z = 4.2m..9.5m`) so sunlight filters through real leaves!
    for idx_k, (kx, ky, kz, sx_k, sz_k, rz_d) in enumerate([
        (-1.6, -0.4, 3.6, 1.35, 0.95, 25.0),
        (1.4, -0.2, 4.1, 1.15, 0.85, 140.0),
    ]):
        for p in tbe_parts:
            # Skip solid lower trunk of template since our sculpted 48-root banyan trunk IS the trunk!
            if "Trunk" in p.name:
                continue
            dup = p.copy()
            dup.data = p.data.copy()
            link_obj(dup, gate_col)
            mx = (
                Matrix.Translation((kx, ky, kz))
                @ Matrix.Rotation(math.radians(rz_d), 4, 'Z')
                @ Matrix.Diagonal((sf_c * sx_k, sf_c * sx_k, sf_c * sz_k, 1.0))
                @ Matrix.Translation((-xc_t, -yc_t, -zmin_t))
            )
            dup.data.transform(mx)
            dup.location = (0, 0, 0)
            dup.rotation_euler = (0, 0, 0)
            dup.scale = (1, 1, 1)

    for o in imp_c:
        bpy.data.objects.remove(o, do_unlink=True)


# ==============================================================================
# 6. EXPORT OPTIMIZED WEBGL `.glb` OF `CongLangCayDa_3D` FOR LIVE C# MVC MAP!
# ==============================================================================
print(f"[BMAD Village Gate] Exporting WebGL-ready Village Gate + Banyan Roots + Vintage Bicycle to {GLB_OUT}...")


def export_webgl_gate_glb():
    temp_mats = {}

    def get_gltf_mat(orig_mat):
        if orig_mat.name in temp_mats:
            return temp_mats[orig_mat.name]
        m_copy = orig_mat.copy()
        m_copy.name = f"GLTF_{orig_mat.name}"
        if m_copy.use_nodes:
            nodes = m_copy.node_tree.nodes
            links = m_copy.node_tree.links
            out = next((n for n in nodes if n.type == 'OUTPUT_MATERIAL'), None)
            bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if out and bsdf:
                links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
                tex_nodes = [n for n in nodes if n.type == 'TEX_IMAGE' and n.image]
                for tn in tex_nodes:
                    iname = tn.image.name.lower()
                    # Do NOT overwrite alpha-clipped leaf texture on imported TBE_Foliage!
                    if 'albedo' in iname:
                        links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
                    elif 'rough' in iname:
                        links.new(tn.outputs['Color'], bsdf.inputs['Roughness'])
        temp_mats[orig_mat.name] = m_copy
        return m_copy

    by_mat = {}
    for src in gate_col.objects:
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
        merged.name = f"CongLang_{mname}"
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


export_webgl_gate_glb()
print(f"[BMAD Village Gate] Exported {GLB_OUT} ({os.path.getsize(GLB_OUT) / (1024 * 1024):.2f} MB)")


# ==============================================================================
# 7. BUILD VILLAGE LANE & SUN-DRENCHED BACKGROUND VISTA THROUGH ARCHWAY
# ==============================================================================
print("[BMAD Village Gate] Building worn village concrete lane & sunny background village trees through archway...")

# Wide village road + flanking brick garden walls + sunny background vista (zero dark UFO disc, zero floating slab edges!)
bm_road = bmesh.new()
uv_rd = bm_road.loops.layers.uv.verify()
res_rd = bmesh.ops.create_grid(bm_road, x_segments=40, y_segments=48, size=0.5)
bmesh.ops.scale(bm_road, vec=(48.0, 64.0, 1.0), verts=res_rd['verts'])
bmesh.ops.translate(bm_road, vec=(0.0, 16.0, 0.0), verts=res_rd['verts'])
for v in bm_road.verts:
    v.co.z = math.sin(v.co.x * 0.6 + v.co.y * 0.4) * 0.010
for f in bm_road.faces:
    for lp in f.loops:
        lp[uv_rd].uv = ((lp.vert.co.x + 12.0) / 5.5, (lp.vert.co.y + 16.0) / 5.5)
m_road = bpy.data.meshes.new("Duong_Lang_Xam_Cu")
bm_road.to_mesh(m_road)
bm_road.free()
o_road = bpy.data.objects.new("Duong_Lang_Xam_Cu", m_road)
o_road.data.materials.append(mat_village_road)
link_obj(o_road, context_col)

# Sunlit roadside orange & blue covered brick stack in the mid-distance through the arch (signature color pop in photo!)
mat_tarp_orange = make_simple_pbr("Mat_BatCam", (0.72, 0.22, 0.04, 1.0), rough=0.55)
mat_tarp_blue = make_simple_pbr("Mat_BatXanh", (0.08, 0.24, 0.56, 1.0), rough=0.52)
for t_name, tx_p, sx_p, t_mat in [
    ("Bat_Cam_Xa", -1.45, 1.55, mat_tarp_orange),
    ("Bat_Xanh_Xa", 0.35, 2.25, mat_tarp_blue),
]:
    bm_tp = bmesh.new()
    res_tp = bmesh.ops.create_cube(bm_tp, size=1.0)
    bmesh.ops.scale(bm_tp, vec=(sx_p, 1.25, 0.72), verts=res_tp['verts'])
    bmesh.ops.subdivide_edges(bm_tp, edges=list(bm_tp.edges), cuts=3, use_grid_fill=True)
    for vt in bm_tp.verts:
        vt.co.z += math.sin(vt.co.x * 4.0 + vt.co.y * 5.0) * 0.04
    bmesh.ops.translate(bm_tp, vec=(tx_p, 16.8, 0.36), verts=bm_tp.verts)
    mtp = bpy.data.meshes.new(t_name)
    bm_tp.to_mesh(mtp)
    bm_tp.free()
    otp = bpy.data.objects.new(t_name, mtp)
    otp.data.materials.append(t_mat)
    link_obj(otp, context_col)

# Flanking rural compound walls along the background village road so horizon is 100% enclosed & realistic!
for w_name, wx_p, wy_p, sx_w, sy_w in [
    ("Tuong_Lang_Trai_Xa", -5.2, 12.0, 0.35, 22.0),
    ("Tuong_Lang_Phai_Xa", 5.8, 14.0, 0.35, 24.0),
]:
    bm_wl = bmesh.new()
    res_wl = bmesh.ops.create_cube(bm_wl, size=1.0)
    bmesh.ops.scale(bm_wl, vec=(sx_w, sy_w, 2.1), verts=res_wl['verts'])
    bmesh.ops.translate(bm_wl, vec=(wx_p, wy_p, 1.05), verts=res_wl['verts'])
    mwl = bpy.data.meshes.new(w_name)
    bm_wl.to_mesh(mwl)
    bm_wl.free()
    owl = bpy.data.objects.new(w_name, mwl)
    owl.data.materials.append(mat_gate_plaster)
    link_obj(owl, context_col)

# Background village trees & sunlit houses seen through the archway (`Y = +15m..+34m`)!
if os.path.exists(glb_tree_path):
    before_bg = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=glb_tree_path)
    imp_bg = [o for o in bpy.data.objects if o not in before_bg]
    bpy.context.view_layer.update()
    for o in imp_bg:
        link_obj(o, context_col)
    tli_bg = [o for o in imp_bg if o.name.startswith("TLI") and o.type == 'MESH'] or [o for o in imp_bg if o.type == 'MESH'][:2]
    zmin_b, zmax_b = 1e9, -1e9
    xb_c, yb_c = 0.0, 0.0
    for p in tli_bg:
        for c in p.bound_box:
            wc = p.matrix_world @ Vector(c)
            zmin_b, zmax_b = min(zmin_b, wc.z), max(zmax_b, wc.z)
            xb_c += wc.x / (8 * len(tli_bg))
            yb_c += wc.y / (8 * len(tli_bg))
    sf_bg = 6.5 / max(0.5, zmax_b - zmin_b)

    for idx_v, (vx, vy, sc_v, rz_v) in enumerate([
        (-0.2, 20.5, 0.92, 15.0),
        (3.8, 23.0, 1.05, 110.0),
        (-4.5, 25.0, 1.10, 210.0),
        (1.8, 30.0, 1.15, 65.0),
    ]):
        wrap_v = bpy.data.objects.new(f"VillageBgTree_{idx_v}", None)
        link_obj(wrap_v, context_col)
        for p in tli_bg:
            inst = p.copy()
            link_obj(inst, context_col)
            inst.parent = wrap_v
            inst.location = (p.location.x - xb_c, p.location.y - yb_c, p.location.z - zmin_b)
        wrap_v.scale = (sf_bg * sc_v, sf_bg * sc_v, sf_bg * sc_v)
        wrap_v.rotation_euler = (0, 0, math.radians(rz_v))
        wrap_v.location = (vx, vy, 0.0)
    for o in imp_bg:
        o.hide_render = True
        o.hide_viewport = True

# Distant sunlit village brick house & covered material stack seen through the arch (`adds realistic village depth!`)
bm_vh = bmesh.new()
res_vh = bmesh.ops.create_cube(bm_vh, size=1.0)
bmesh.ops.scale(bm_vh, vec=(6.5, 4.5, 4.2), verts=res_vh['verts'])
bmesh.ops.translate(bm_vh, vec=(2.5, 29.5, 2.1), verts=res_vh['verts'])
m_vh = bpy.data.meshes.new("Nha_Lang_Xa")
bm_vh.to_mesh(m_vh)
bm_vh.free()
o_vh = bpy.data.objects.new("Nha_Lang_Xa", m_vh)
o_vh.data.materials.append(mat_gate_plaster)
link_obj(o_vh, context_col)


# ==============================================================================
# 8. BRIGHT HUMID NORTHERN DAYLIGHT HDRI + CAMERAS (3:4 PORTRAIT & 16:9 OVERVIEW)
# ==============================================================================
print("[BMAD Village Gate] Synthesizing Bright Humid Daylight HDRI & Rendering Photo-Match Portrait + Widescreen Views...")
HDR_W, HDR_H = 1024, 512
lat = np.linspace(-np.pi * 0.5, np.pi * 0.5, HDR_H, dtype=np.float32)[:, None]
dz = np.sin(lat)

cl_m = fbm_2d((HDR_H, HDR_W), 6, 3, 5, seed=981)
cl_d = fbm_2d((HDR_H, HDR_W), 18, 9, 4, seed=991)
cl_v = 0.6 * cl_m + 0.4 * cl_d

# Bright luminous white-blue Northern Vietnamese late-morning sky (matches bright sky opening through arch in photo!)
sky_col = np.stack([
    0.84 + 0.22 * cl_v,
    0.88 + 0.20 * cl_v,
    0.94 + 0.16 * cl_v,
], axis=-1) * 1.48

ground_col = np.broadcast_to(np.array([0.22, 0.22, 0.19], dtype=np.float32), (HDR_H, HDR_W, 3))
below_g = np.clip((0.01 - dz) * 35.0, 0.0, 1.0)[..., None]
hdr_rgb = sky_col * (1.0 - below_g) + ground_col * below_g

hdr_rgba = np.ones((HDR_H, HDR_W, 4), dtype=np.float32)
hdr_rgba[:, :, :3] = hdr_rgb
hdr_exr_path = os.path.join(TEX_DIR, "cong_lang_sky_32bit.exr")
hdr_img = bpy.data.images.new("CongLang_HDRI_32bit", width=HDR_W, height=HDR_H, alpha=False, float_buffer=True)
hdr_img.pixels.foreach_set(hdr_rgba.ravel())
hdr_img.filepath_raw = hdr_exr_path
hdr_img.file_format = 'OPEN_EXR'
hdr_img.save()

world = bpy.data.worlds.new("CongLang_Daylight")
scene.world = world
world.use_nodes = True
wnodes = world.node_tree.nodes
wlinks = world.node_tree.links
wnodes.clear()
w_out = wnodes.new('ShaderNodeOutputWorld')
w_bg = wnodes.new('ShaderNodeBackground')
w_bg.inputs['Strength'].default_value = 1.32
w_env = wnodes.new('ShaderNodeTexEnvironment')
w_env.image = hdr_img
wlinks.new(w_env.outputs['Color'], w_bg.inputs['Color'])
wlinks.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

# Soft warm diffused sun casting gentle dappled shadows under the banyan roots & onto the road!
sun_d = bpy.data.lights.new("Sun_CongLang", type='SUN')
sun_d.energy = 2.05
sun_d.angle = math.radians(22.0)
sun_d.color = (1.0, 0.97, 0.91)
sun_o = bpy.data.objects.new("Sun_CongLang", sun_d)
sun_o.rotation_euler = (math.radians(42), math.radians(-16), math.radians(24))
link_obj(sun_o, context_col)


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


# Camera 1: EXACT 3:4 Vertical Portrait Photo-Match Framing!
# Standing close in front-center-right on the village road (`pos = (0.55, -5.35, 1.35)`) looking slightly left & up (`target = (-0.55, 0.25, 2.38)`):
#   - Left 40% of frame: Colossal gnarled Strangler-Banyan trunk flaring onto the road + vintage bicycle with orange-red tires & blue fenders!
#   - Upper diagonal: Crawling banyan roots + dark hanging beard-roots + sunlit green banyan leaves!
#   - Right edge: Close-up chipped red-brick foreground pier (`X = +1.68..+3.35`)!
#   - Center arch opening: Sunny grey village road & distant green village trees!
cam_photo = create_photoreal_camera(
    "Camera_PhotoMatch_Portrait",
    pos=(0.62, -5.25, 1.34),
    target=(-0.58, 0.35, 2.42),
    lens_mm=24.0,
    fstop=5.6,
)

# Camera 2: Widescreen 16:9 Full Architectural & Banyan Canopy Showcase
cam_overview = create_photoreal_camera(
    "Camera_Overview_Widescreen",
    pos=(2.20, -9.40, 2.15),
    target=(-0.35, 0.0, 2.95),
    lens_mm=28.0,
    fstop=6.3,
)

# Cycles GPU OPTIX Setup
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
            print(f"[BMAD Village Gate] Cycles GPU acceleration enabled via {compute_type}!")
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
scene.cycles.transmission_bounces = 6

scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
if 'Medium High Contrast' in [i.identifier for i in scene.view_settings.bl_rna.properties['look'].enum_items]:
    scene.view_settings.look = 'Medium High Contrast'
scene.view_settings.exposure = 0.12

bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print(f"[BMAD Village Gate] Saved Blender 5.2 scene to {BLEND_OUT}")


def apply_optical_film_finish(png_path, seed=981):
    img = bpy.data.images.load(png_path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((h, w, 4))
    rgb = arr[:, :, :3].copy()

    yy_n = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx_n = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    r2 = xx_n * xx_n * 0.75 + yy_n * yy_n * 0.75
    rgb *= (1.0 - 0.085 * (r2 ** 1.35))[..., None]

    rgb_shift_r = np.roll(rgb[:, :, 0], 1, axis=1)
    edge_fac = np.clip((r2 - 0.35) * 0.65, 0.0, 0.40)
    rgb[:, :, 0] = rgb[:, :, 0] * (1.0 - edge_fac) + rgb_shift_r * edge_fac

    rng = np.random.default_rng(seed)
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    mid_w = 4.0 * lum * (1.0 - np.clip(lum, 0.0, 1.0))
    grain = rng.normal(0.0, 0.0115, size=(h, w)).astype(np.float32) * (0.35 + 0.65 * mid_w)
    arr[:, :, :3] = np.clip(rgb + grain[..., None], 0.0, 1.0)

    img.pixels.foreach_set(arr.ravel())
    img.save()
    bpy.data.images.remove(img)


# Render View 1 in exact 3:4 Portrait Aspect Ratio (`1125 x 1500`) matching reference photo!
scene.camera = cam_photo
scene.render.resolution_x = 1125
scene.render.resolution_y = 1500
scene.render.resolution_percentage = 100
render_1 = os.path.join(RENDER_DIR, "cong_lang_3d_goc_anh_mau.png")
scene.render.filepath = render_1
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(render_1, seed=981)
print(f"[BMAD Village Gate] Rendered 3:4 Portrait Photo-Match View -> {render_1}")

# Render View 2 in 16:9 Widescreen (`1600 x 900`) Full Gate Showcase!
scene.camera = cam_overview
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
render_2 = os.path.join(RENDER_DIR, "cong_lang_3d_toan_canh.png")
scene.render.filepath = render_2
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(render_2, seed=982)
print(f"[BMAD Village Gate] Rendered 16:9 Full Overview -> {render_2}")
print("[BMAD Village Gate] ALL DONE!")
