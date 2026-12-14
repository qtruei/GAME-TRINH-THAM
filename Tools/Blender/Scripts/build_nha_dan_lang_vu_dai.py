import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix
import numpy as np

# ==============================================================================
# BLENDER 5.2 PHOTOREALISTIC ("REALITY-GRADE") 3D ARCHITECTURAL RECONSTRUCTION:
# BỘ 3 MẪU NHÀ DÂN LÀNG VŨ ĐẠI (ĐẠI HOÀNG 1910–1945) — CHỈ GIỮ KIẾN TRÚC NGÔI NHÀ!
#
# Strict Adherence to User Instructions:
#   - ONLY the pure architectural houses are extracted & reconstructed (100% NO trees,
#     NO bushes, NO sticks, NO straw piles, NO people, NO modern concrete blocks).
#   - Obscured/missing sides, rear walls, courtyard facades, timber trusses, doors,
#     shutters, louvers & walkable interiors are historically researched & rebuilt 360°.
#   - Coordinate System (Blender -> glTF/Three.js):
#       Front Facade = -Y (glTF +Z) | Rear Wall = +Y (glTF -Z)
#       Left Gable   = -X (glTF -X) | Right Gable = +X (glTF +X)
#       Up           = +Z (glTF +Y, Z=0 at ground base)
#
# Output Models (`wwwroot/models/`):
#   1. `nha_vach_dat_mai_ngoi.glb`    — Photo 1: Mud-Straw Cob House w/ Projecting Right Bay
#                                        & Half-Hipped Dutch-Gable Grooved Clay Tile Roof
#   2. `nha_ngoi_gach_chinh_3gian.glb`— Photo 2: Main 3-Bay Whitewashed Lime-Brick House w/
#                                        Stepped `Bít Đốc` Gables, Open Shutter Planks & Doors
#   3. `nha_ngang_bep_gach_co.glb`    — Photo 2: Heavily Weathered Spalled Lime-Brick Side
#                                        Wing / Kitchen House (`Nhà Ngang / Nhà Phụ`)
# ==============================================================================

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX_DIR = os.path.join(PROJECT_ROOT, "blender", "textures_nhadan")
RENDER_DIR = os.path.join(PROJECT_ROOT, "blender", "renders")
BLEND_OUT = os.path.join(PROJECT_ROOT, "blender", "nha_dan_lang_vu_dai.blend")
MODELS_DIR = os.path.join(PROJECT_ROOT, "wwwroot", "models")

GLB_MUD_HOUSE = os.path.join(MODELS_DIR, "nha_vach_dat_mai_ngoi.glb")
GLB_MAIN_BRICK = os.path.join(MODELS_DIR, "nha_ngoi_gach_chinh_3gian.glb")
GLB_SIDE_WING = os.path.join(MODELS_DIR, "nha_ngang_bep_gach_co.glb")

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(MODELS_DIR, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

col_mud = bpy.data.collections.new("Nha_1_VachDatMaiNgoi")
col_main = bpy.data.collections.new("Nha_2_NgoiGachChinh3Gian")
col_wing = bpy.data.collections.new("Nha_3_NhaNgangBepGachCo")
col_stage = bpy.data.collections.new("SanNen_AnhSang_Render")
for c in (col_mud, col_main, col_wing, col_stage):
    scene.collection.children.link(c)


def link_obj(obj, col):
    for existing in list(obj.users_collection):
        existing.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ==============================================================================
# 1. 2048x2048 PROCEDURAL REALITY-GRADE PBR TEXTURE SUITE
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


def fbm_2d(shape, base_fx, base_fy, octaves=5, persistence=0.55, seed=1):
    total = np.zeros(shape, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for o in range(octaves):
        total += amp * value_noise_2d(shape, base_fx * (2 ** o), base_fy * (2 ** o), seed + o * 29)
        norm += amp
        amp *= persistence
    return total / norm


def height_to_normal_rgb(height_map, strength=6.0):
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


def make_photoreal_pbr(name, albedo_img, rough_img, normal_img, normal_strength=1.35, ao_strength=0.46, ao_color=(0.045, 0.042, 0.034, 1.0)):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.22
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tc = nodes.new('ShaderNodeTexCoord')
    tex_c = nodes.new('ShaderNodeTexImage')
    tex_c.image = albedo_img
    links.new(tc.outputs['UV'], tex_c.inputs['Vector'])

    if ao_strength > 0.001:
        ao = nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 4
        ao.inputs['Distance'].default_value = 0.42
        links.new(tex_c.outputs['Color'], ao.inputs['Color'])

        ramp = nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.15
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
    links.new(tc.outputs['UV'], tex_n.inputs['Vector'])
    nrm = nodes.new('ShaderNodeNormalMap')
    nrm.inputs['Strength'].default_value = normal_strength
    links.new(tex_n.outputs['Color'], nrm.inputs['Color'])
    links.new(nrm.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


print("[BMAD Village Houses] Synthesizing 2048x2048 Reality-Grade PBR Materials...")
SZ = 2048
yy, xx = np.meshgrid(
    np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32),
    np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32),
    indexing='ij',
)

# ------------------------------------------------------------------------------
# A) MUD-STRAW COB WALL (`Vách đất trình tường trộn rơm trấu — khớp Ảnh 1`)
# Granular porous sandy clay + chopped golden straw flecks + soft basal dampness (ZERO contour rings!)
# ------------------------------------------------------------------------------
mud_macro = fbm_2d((SZ, SZ), 6, 6, 5, persistence=0.52, seed=101)
mud_med = fbm_2d((SZ, SZ), 24, 24, 4, persistence=0.55, seed=107)
mud_grit = fbm_2d((SZ, SZ), 128, 128, 4, persistence=0.58, seed=113)
mud_pits = np.clip(value_noise_2d((SZ, SZ), 160, 160, seed=119) * 2.6 - 1.85, 0.0, 1.0)
straw_h = np.clip(value_noise_2d((SZ, SZ), 26, 240, seed=127) * 2.5 - 1.66, 0.0, 1.0)
straw_v = np.clip(value_noise_2d((SZ, SZ), 230, 28, seed=139) * 2.5 - 1.68, 0.0, 1.0)
straw_d = np.clip(value_noise_2d((SZ, SZ), 130, 130, seed=149) * 2.6 - 1.78, 0.0, 1.0)
straw_mask = np.clip(straw_h + straw_v + straw_d * 0.65, 0.0, 1.0)

# Sun-baked sandy-ochre rammed earth matching Photo 1 (`#bfa476` .. `#9e8053`)
mud_rgb = np.stack([
    0.56 + 0.12 * mud_macro + 0.06 * mud_med - 0.09 * mud_grit - 0.10 * mud_pits,
    0.45 + 0.10 * mud_macro + 0.05 * mud_med - 0.07 * mud_grit - 0.08 * mud_pits,
    0.28 + 0.07 * mud_macro + 0.03 * mud_med - 0.05 * mud_grit - 0.05 * mud_pits,
], axis=-1)

# Embedded dry golden straw chaff fibers
mud_rgb = mud_rgb * (1.0 - straw_mask[..., None] * 0.52) + np.array([0.76, 0.66, 0.40]) * (straw_mask[..., None] * 0.52)

# Basal damp splash skirt (`v < 0.22` bottom 45cm — warm rusty sienna earth splash just like Photo 1!)
basal_Splash = np.clip((0.23 + 0.07 * (mud_macro - 0.5) - yy) * 6.2, 0.0, 1.0)[..., None]
damp_mud_col = np.stack([
    0.37 + 0.08 * mud_med - 0.05 * mud_grit,
    0.25 + 0.06 * mud_med - 0.04 * mud_grit,
    0.14 + 0.04 * mud_med - 0.03 * mud_grit,
], axis=-1)
mud_rgb = mud_rgb * (1.0 - basal_Splash * 0.84) + damp_mud_col * (basal_Splash * 0.84)

# Soft under-eave shadow weathering near top (`v > 0.86`)
eave_damp = np.clip((yy - 0.85 + 0.04 * mud_macro) * 5.5, 0.0, 0.55)[..., None]
mud_rgb *= (1.0 - eave_damp * 0.30)

mud_height = 0.35 * mud_macro + 0.35 * mud_med + 0.45 * mud_grit + 0.22 * straw_mask - 0.38 * mud_pits
mud_rough = np.clip(0.91 + 0.08 * mud_grit - 0.05 * straw_mask, 0.78, 0.995)

mat_mud_wall = make_photoreal_pbr(
    "Mat_VachDatRomCo",
    save_image("nhadan_mud_albedo", mud_rgb),
    save_gray_image("nhadan_mud_rough", mud_rough),
    save_image("nhadan_mud_normal", height_to_normal_rgb(mud_height, strength=8.5), is_data=True),
    normal_strength=1.50,
    ao_strength=0.45,
)

# Mud-coated earthen plinth material for Model 1 (`Nền đất nện chân vách đất đúng Ảnh 1!`)
mat_earthen_plinth = make_photoreal_pbr(
    "Mat_NenDatNenCo",
    save_image("nhadan_earthplinth_albedo", damp_mud_col * 0.92),
    save_gray_image("nhadan_earthplinth_rough", np.clip(mud_rough + 0.03, 0.82, 0.995)),
    save_image("nhadan_earthplinth_normal", height_to_normal_rgb(mud_height, strength=7.0), is_data=True),
    normal_strength=1.35,
    ao_strength=0.50,
)

# ------------------------------------------------------------------------------
# B) WHITEWASHED LIME-BRICK WALL WITH VERTICAL MONSOON MILDEW & SUBTLE SPALLING (`Ảnh 2`)
# Zero contour loops! Crisp chalky ivory limewash + vertical rain-wash mildew + small corner brick chips!
# ------------------------------------------------------------------------------
lw_macro = fbm_2d((SZ, SZ), 5, 5, 5, persistence=0.55, seed=201)
lw_streaks = fbm_2d((SZ, SZ), 32, 4, 5, persistence=0.60, seed=213)
lw_fine_mildew = fbm_2d((SZ, SZ), 48, 24, 4, persistence=0.58, seed=219)
lw_grit = fbm_2d((SZ, SZ), 120, 120, 4, seed=227)

# Brick bond underneath spalled pockets
bk_rows = 34.0
bk_cols = 17.0
ry = yy * bk_rows
ri = np.floor(ry).astype(np.int32)
rf = ry - ri
cx_b = xx * bk_cols + (ri % 2) * 0.5
cf = cx_b - np.floor(cx_b)
mortar_mask = np.clip(
    np.maximum(1.0 - np.minimum(rf, 1.0 - rf) * 16.0, 1.0 - np.minimum(cf, 1.0 - cf) * 9.5),
    0.0, 1.0
)
brick_tone = value_noise_2d((SZ, SZ), 34, 68, seed=251)
sub_brick = np.stack([
    0.42 + 0.14 * brick_tone - 0.06 * lw_grit,
    0.19 + 0.07 * brick_tone - 0.04 * lw_grit,
    0.12 + 0.05 * brick_tone - 0.03 * lw_grit,
], axis=-1)
sub_brick = sub_brick * (1.0 - mortar_mask[..., None] * 0.72) + np.array([0.38, 0.36, 0.32]) * (mortar_mask[..., None] * 0.72)

# Chalky aged ivory-white limewash (`vôi trắng ngà Bắc Bộ`)
lime_white = np.stack([
    0.79 + 0.10 * lw_macro - 0.05 * lw_grit,
    0.78 + 0.10 * lw_macro - 0.05 * lw_grit,
    0.73 + 0.09 * lw_macro - 0.04 * lw_grit,
], axis=-1)

# Realistic vertical rain-streak mildew & basal damp soot (`rêu mốc đen chảy dọc & ẩm chân tường y hệt Ảnh 2`)
bot_mold = np.clip((0.30 - yy) * 3.1, 0.0, 1.0) * np.clip(lw_macro * 1.55 + lw_fine_mildew * 0.55 - 0.42, 0.0, 1.0)
top_mold = np.clip((yy - 0.70) * 3.2, 0.0, 1.0) * np.clip(lw_streaks * 1.75 - 0.32, 0.0, 1.0)
mid_streaks = np.clip((lw_streaks * 0.62 + lw_fine_mildew * 0.38) * 2.25 - 1.02, 0.0, 0.85)
mold_mask = np.clip(bot_mold + top_mold + mid_streaks, 0.0, 0.90)[..., None]

mold_col = np.stack([
    0.10 + 0.06 * lw_fine_mildew,
    0.105 + 0.06 * lw_fine_mildew,
    0.092 + 0.05 * lw_fine_mildew,
], axis=-1)
lime_weathered = lime_white * (1.0 - mold_mask) + mold_col * mold_mask

# Small, crisp angular plaster chips concentrated near damp base (`v < 0.24`, only ~4% total wall area!)
spall_zone = np.clip((0.24 - yy) * 3.5, 0.0, 1.0)
spall_noise = fbm_2d((SZ, SZ), 16, 16, 5, seed=263)
spall_mask = np.clip((spall_noise * 1.35 + 0.34 * spall_zone) - 1.12, 0.0, 1.0)
spall_mask = np.clip((spall_mask - 0.02) * 14.0, 0.0, 1.0)

wall_2_rgb = lime_weathered * (1.0 - spall_mask[..., None]) + sub_brick * spall_mask[..., None]
wall_2_h = (1.0 - spall_mask) * 0.46 + spall_mask * (1.0 - mortar_mask) * 0.18 + 0.28 * lw_grit
wall_2_r = np.clip(0.86 + 0.11 * lw_grit + 0.05 * spall_mask - 0.10 * top_mold, 0.66, 0.99)

mat_lime_brick_main = make_photoreal_pbr(
    "Mat_TuongVoiTrangReuDen",
    save_image("nhadan_limewall_albedo", wall_2_rgb),
    save_gray_image("nhadan_limewall_rough", wall_2_r),
    save_image("nhadan_limewall_normal", height_to_normal_rgb(wall_2_h, strength=6.8), is_data=True),
    normal_strength=1.28,
    ao_strength=0.44,
)

# Heavily mildew-stained whitewash variant for Model 3 (`Nhà Ngang / Bếp` in Photo 2 foreground — dark moss & small basal chips!)
heavy_mold_mask = np.clip(mold_mask * 1.32 + 0.22 * np.clip((0.48 - yy) * 2.1, 0.0, 1.0)[..., None] * lw_streaks[..., None], 0.0, 0.93)
spall_wing = np.clip((fbm_2d((SZ, SZ), 15, 15, 5, seed=277) * 1.38 + 0.38 * np.clip((0.28 - yy) * 3.0, 0.0, 1.0)) - 1.09, 0.0, 1.0)
spall_wing = np.clip((spall_wing - 0.02) * 13.0, 0.0, 1.0)
wall_3_rgb = (lime_white * 0.92 * (1.0 - heavy_mold_mask) + mold_col * 0.88 * heavy_mold_mask)
wall_3_rgb = wall_3_rgb * (1.0 - spall_wing[..., None]) + sub_brick * spall_wing[..., None]
moss_tint = (np.clip((0.34 - yy) * 3.0, 0.0, 1.0) * np.clip(lw_fine_mildew * 1.8 - 0.58, 0.0, 1.0))[..., None]
wall_3_rgb = wall_3_rgb * (1.0 - moss_tint * 0.58) + np.array([0.11, 0.155, 0.075]) * (moss_tint * 0.58)
wall_3_h = (1.0 - spall_wing) * 0.44 + spall_wing * (1.0 - mortar_mask) * 0.20 + 0.30 * lw_grit

mat_lime_brick_wing = make_photoreal_pbr(
    "Mat_TuongVoiNhaNgangCo",
    save_image("nhadan_wingwall_albedo", wall_3_rgb),
    save_gray_image("nhadan_wingwall_rough", np.clip(wall_2_r + 0.04, 0.68, 0.99)),
    save_image("nhadan_wingwall_normal", height_to_normal_rgb(wall_3_h, strength=7.2), is_data=True),
    normal_strength=1.35,
    ao_strength=0.48,
)

# ------------------------------------------------------------------------------
# C) MULTI-TONE GROOVED CLAY ROOF TILE ATLAS (`Ngói móc / ngói ta nung già xen bồ hóng — Ảnh 1 & 2`)
# 4 distinct firing/weathering regions across the 2K atlas so adjacent tiles vary naturally!
# ------------------------------------------------------------------------------
tl_zone = fbm_2d((SZ, SZ), 5, 5, 5, persistence=0.56, seed=301)
tl_soot = fbm_2d((SZ, SZ), 12, 12, 6, persistence=0.58, seed=313)
tl_pores = fbm_2d((SZ, SZ), 120, 120, 3, seed=329)
tl_ribs = np.sin(xx * np.pi * 36.0) * 0.5 + 0.5  # crisp longitudinal water-channel ribs on grooved tiles!

# Blend between warm ochre-terracotta, deep russet-brown, and dark soot-stained antique tiles!
warm_clay = np.stack([0.56 + 0.14 * tl_zone, 0.27 + 0.09 * tl_zone, 0.14 + 0.05 * tl_zone], axis=-1)
russet_clay = np.stack([0.36 + 0.10 * tl_zone, 0.17 + 0.06 * tl_zone, 0.10 + 0.04 * tl_zone], axis=-1)
russet_mix = np.clip(fbm_2d((SZ, SZ), 4, 4, 4, seed=337) * 1.8 - 0.42, 0.0, 1.0)[..., None]
tile_terracotta = warm_clay * (1.0 - russet_mix) + russet_clay * russet_mix - 0.05 * tl_pores[..., None]

soot_patina = np.clip(tl_soot * 2.45 - 0.96, 0.0, 0.92)[..., None]
tile_rgb = tile_terracotta * (1.0 - soot_patina) + np.array([0.11, 0.095, 0.084]) * soot_patina
moss_fleck = np.clip(fbm_2d((SZ, SZ), 24, 24, 4, seed=347) * 2.6 - 1.50, 0.0, 0.80)[..., None]
tile_rgb = tile_rgb * (1.0 - moss_fleck * 0.58) + np.array([0.17, 0.20, 0.095]) * (moss_fleck * 0.58)

tile_h = 0.46 * tl_ribs + 0.28 * tl_zone + 0.26 * tl_pores
tile_r = np.clip(0.80 + 0.14 * tl_pores + 0.06 * soot_patina[:, :, 0], 0.64, 0.99)

mat_clay_tile = make_photoreal_pbr(
    "Mat_NgoiTaCoReuPhong",
    save_image("nhadan_tile_albedo", tile_rgb),
    save_gray_image("nhadan_tile_rough", tile_r),
    save_image("nhadan_tile_normal", height_to_normal_rgb(tile_h, strength=6.8), is_data=True),
    normal_strength=1.32,
    ao_strength=0.48,
)

# ------------------------------------------------------------------------------
# D) WEATHERED GREY-BLACK LIME MORTAR (`Bờ nóc, bờ chảy, bệ cửa sổ vữa xám rêu`)
# ------------------------------------------------------------------------------
mt_macro = fbm_2d((SZ, SZ), 10, 10, 5, seed=401)
mt_grit = fbm_2d((SZ, SZ), 96, 96, 4, seed=419)
mt_soot = np.clip(mt_macro * 2.1 - 0.58, 0.0, 0.88)[..., None]
mortar_rgb = np.stack([
    0.42 + 0.13 * mt_macro - 0.06 * mt_grit,
    0.41 + 0.13 * mt_macro - 0.06 * mt_grit,
    0.38 + 0.12 * mt_macro - 0.05 * mt_grit,
], axis=-1)
mortar_rgb = mortar_rgb * (1.0 - mt_soot * 0.76) + np.array([0.10, 0.105, 0.095]) * (mt_soot * 0.76)
mat_weathered_mortar = make_photoreal_pbr(
    "Mat_VuaBoNocXamReu",
    save_image("nhadan_mortar_albedo", mortar_rgb),
    save_gray_image("nhadan_mortar_rough", np.clip(0.86 + 0.12 * mt_grit, 0.72, 0.99)),
    save_image("nhadan_mortar_normal", height_to_normal_rgb(0.55 * mt_macro + 0.45 * mt_grit, strength=6.8), is_data=True),
    normal_strength=1.32,
    ao_strength=0.52,
)

# ------------------------------------------------------------------------------
# E) ANCIENT WEATHERED BRICK PLINTH & FLOOR (`Gạch vồ nền thềm sẫm rêu bụi thời gian`)
# ------------------------------------------------------------------------------
bk_soot = np.clip(fbm_2d((SZ, SZ), 12, 12, 5, seed=451) * 2.1 - 0.75, 0.0, 0.82)[..., None]
aged_brick_rgb = sub_brick * (0.72 + 0.22 * lw_macro[..., None])
aged_brick_rgb = aged_brick_rgb * (1.0 - bk_soot * 0.65) + np.array([0.12, 0.115, 0.095]) * (bk_soot * 0.65)
mat_old_brick = make_photoreal_pbr(
    "Mat_GachVoNenThem",
    save_image("nhadan_brick_albedo", aged_brick_rgb),
    save_gray_image("nhadan_brick_rough", np.clip(0.84 + 0.13 * lw_grit, 0.68, 0.99)),
    save_image("nhadan_brick_normal", height_to_normal_rgb((1.0 - mortar_mask) * 0.65 + 0.35 * lw_grit, strength=6.8), is_data=True),
    normal_strength=1.32,
    ao_strength=0.50,
)

# ------------------------------------------------------------------------------
# F) WEATHERED PLANK TIMBER (`Gỗ ván ghép mộc bạc nắng mưa cho cửa pano Ảnh 1 & cửa sổ Ảnh 2`)
# Includes vertical plank seams + sun-bleached chalky grey base + dark hand-worn grain!
# ------------------------------------------------------------------------------
wd_grain = fbm_2d((SZ, SZ), 110, 8, 5, persistence=0.60, seed=501)
wd_macro = fbm_2d((SZ, SZ), 9, 9, 4, seed=517)
plank_seams = np.clip(1.0 - np.abs(np.sin(xx * np.pi * 14.0)) * 18.0, 0.0, 1.0)
wd_bleach = np.clip((0.36 - yy) * 2.4, 0.0, 0.88)[..., None] * np.clip(wd_macro[..., None] * 1.4, 0.25, 1.0)
wd_dirt = np.clip(fbm_2d((SZ, SZ), 16, 16, 4, seed=529) * 2.0 - 0.88, 0.0, 0.72)[..., None]
wood_rgb = np.stack([
    0.25 + 0.13 * wd_grain + 0.05 * wd_macro,
    0.18 + 0.09 * wd_grain + 0.04 * wd_macro,
    0.12 + 0.06 * wd_grain + 0.03 * wd_macro,
], axis=-1)
wood_rgb = wood_rgb * (1.0 - wd_dirt * 0.52) + np.array([0.09, 0.075, 0.06]) * (wd_dirt * 0.52)
wood_rgb = wood_rgb * (1.0 - wd_bleach * 0.64) + np.array([0.50, 0.48, 0.45]) * (wd_bleach * 0.64)
wood_rgb *= (1.0 - plank_seams[..., None] * 0.58)
wood_h = 0.62 * wd_grain + 0.28 * wd_macro - 0.45 * plank_seams
wood_r = np.clip(0.80 + 0.16 * wd_grain, 0.62, 0.98)

mat_rustic_wood = make_photoreal_pbr(
    "Mat_GoMocBacMau",
    save_image("nhadan_wood_albedo", wood_rgb),
    save_gray_image("nhadan_wood_rough", wood_r),
    save_image("nhadan_wood_normal", height_to_normal_rgb(wood_h, strength=5.5), is_data=True),
    normal_strength=1.20,
    ao_strength=0.45,
)

# ------------------------------------------------------------------------------
# G) WOVEN SPLIT-BAMBOO LATH & CHÕNG TRE (`Phên tre cốt vách đất & chõng tre`)
# ------------------------------------------------------------------------------
bm_u = np.sin(xx * np.pi * 44.0) * 0.5 + 0.5
bm_v = np.sin(yy * np.pi * 44.0) * 0.5 + 0.5
checker = ((np.floor(xx * 22.0) + np.floor(yy * 22.0)) % 2 == 0).astype(np.float32)
weave_h = checker * bm_u + (1.0 - checker) * bm_v
bm_tone = fbm_2d((SZ, SZ), 16, 16, 4, seed=601)
bamboo_rgb = np.stack([
    0.44 + 0.14 * weave_h - 0.10 * bm_tone,
    0.34 + 0.11 * weave_h - 0.08 * bm_tone,
    0.19 + 0.07 * weave_h - 0.05 * bm_tone,
], axis=-1)

mat_woven_bamboo = make_photoreal_pbr(
    "Mat_PhenTreCotVach",
    save_image("nhadan_bamboo_albedo", bamboo_rgb),
    save_gray_image("nhadan_bamboo_rough", np.clip(0.76 + 0.16 * (1.0 - weave_h), 0.58, 0.95)),
    save_image("nhadan_bamboo_normal", height_to_normal_rgb(weave_h * 0.75 + 0.25 * bm_tone, strength=6.5), is_data=True),
    normal_strength=1.25,
    ao_strength=0.45,
)


# ==============================================================================
# 2. GEOMETRY HELPERS (ISOTROPIC WALL UVs, ORGANIC DISPLACEMENT, 3D ROOF TILES)
# ==============================================================================
def assign_wall_uvs(bm, z_min=0.18, wall_h=2.35, uv_scale_x=0.28):
    """Maps vertical Z [z_min..z_min+wall_h] -> UV.y [0.02..0.98] so basal dampness/spalling sits cleanly at wall bottom!"""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for loop in f.loops:
            co = loop.vert.co
            if abs(n.z) > 0.75:
                u = co.x * uv_scale_x
                v = co.y * uv_scale_x
            elif abs(n.y) >= abs(n.x):
                u = co.x * uv_scale_x
                v = np.clip((co.z - z_min) / max(0.3, wall_h), 0.02, 0.98)
            else:
                u = co.y * uv_scale_x
                v = np.clip((co.z - z_min) / max(0.3, wall_h), 0.02, 0.98)
            loop[uv_layer].uv = (float(u), float(v))


def assign_box_uvs(bm, scale=0.45):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                loop[uv_layer].uv = (co.x * scale, co.y * scale)
            elif ay >= ax:
                loop[uv_layer].uv = (co.x * scale, co.z * scale)
            else:
                loop[uv_layer].uv = (co.y * scale, co.z * scale)


def create_organic_wall_segment(name, col, mat, p_min, p_max, z_base=0.18, wall_h=2.35, wobble=0.012, cuts=5, seed=1):
    """Builds a subdivided masonry/mud wall block with subtle hand-plastered surface undulation & height-graded UVs."""
    bm = bmesh.new()
    sx = p_max[0] - p_min[0]
    sy = p_max[1] - p_min[1]
    sz = p_max[2] - p_min[2]
    cx = 0.5 * (p_min[0] + p_max[0])
    cy = 0.5 * (p_min[1] + p_max[1])
    cz = 0.5 * (p_min[2] + p_max[2])

    res = bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=res['verts'])
    bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=res['verts'])
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)

    rng = random.Random(seed)
    for v in bm.verts:
        # Keep bottom footing flat on plinth, add organic hand-troweled mud/plaster wave above
        h_fac = min(1.0, max(0.0, (v.co.z - z_base) / 0.25))
        n_val = math.sin(v.co.x * 3.7 + seed) * math.cos(v.co.z * 4.3 - seed * 0.5) + (rng.random() - 0.5) * 0.65
        if sx >= sy:
            v.co.y += n_val * wobble * h_fac
        else:
            v.co.x += n_val * wobble * h_fac

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    assign_wall_uvs(bm, z_min=z_base, wall_h=wall_h)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def add_box_part(bm, sx, sy, sz, cx, cy, cz, rot_euler=(0.0, 0.0, 0.0), bevel_w=0.0):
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


def finish_bmesh_obj(bm, name, col, mat, uv_scale=0.5):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    assign_box_uvs(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def populate_pitched_3d_tiles(
    name, col, mat,
    y_eave, z_eave, y_ridge, z_ridge,
    x_left_fn, x_right_fn,
    tile_w=0.205, tile_len=0.285, tile_thick=0.013,
    courses=12, seed=42
):
    """Generates hundreds of low-profile interlocking 3D grooved clay tiles (`ngói móc / ngói ta 3D`)!"""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()
    rng = random.Random(seed)

    dy = y_ridge - y_eave
    dz = z_ridge - z_eave
    slope_len = math.hypot(dy, dz)
    pitch_angle = math.atan2(dz, abs(dy))
    sign_y = 1.0 if dy >= 0 else -1.0

    u_up = Vector((0.0, dy / slope_len, dz / slope_len))
    n_out = Vector((0.0, -sign_y * math.sin(pitch_angle), math.cos(pitch_angle)))

    for c_idx in range(courses):
        t0 = c_idx / courses
        t_mid = (c_idx + 0.48) / courses
        xl = x_left_fn(t_mid)
        xr = x_right_fn(t_mid)
        span_x = xr - xl
        if span_x < tile_w * 0.60:
            continue
        n_cols = max(1, int(round(span_x / tile_w)))
        actual_tw = span_x / n_cols
        stagger = (c_idx % 2) * (actual_tw * 0.08)

        # Gentle imbricated overlap (`+2.2 deg` slight kick so tiles shingle cleanly without thick stair-stepping!)
        base_pt = Vector((0.0, y_eave, z_eave)) + u_up * (t0 * slope_len + tile_len * 0.44) + n_out * 0.012

        for k in range(n_cols):
            tx = xl + (k + 0.5) * actual_tw + (stagger if k < n_cols - 1 else 0.0)
            if tx - actual_tw * 0.46 < xl - 0.05 or tx + actual_tw * 0.46 > xr + 0.05:
                continue

            res = bmesh.ops.create_cube(bm, size=1.0)
            t_verts = res['verts']
            bmesh.ops.scale(bm, vec=(actual_tw * 0.965, tile_len * 1.08, tile_thick), verts=t_verts)

            tilt_x = (pitch_angle - math.radians(2.4)) * (-sign_y) + math.radians(rng.uniform(-1.3, 1.3))
            roll_y = math.radians(rng.uniform(-1.2, 1.2))
            yaw_z = math.radians(rng.uniform(-0.8, 0.8))
            rmat = Euler((tilt_x, roll_y, yaw_z), 'XYZ').to_matrix()
            bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=rmat, verts=t_verts)

            pos = Vector((tx, base_pt.y, base_pt.z)) + n_out * rng.uniform(-0.003, 0.005)
            bmesh.ops.translate(bm, vec=pos, verts=t_verts)

            u0 = rng.uniform(0.02, 0.82)
            v0 = rng.uniform(0.02, 0.82)
            vset = set(t_verts)
            for f in bm.faces:
                if f.verts[0] in vset:
                    for lp_i, lp in enumerate(f.loops):
                        lp[uv_layer].uv = (
                            u0 + (0.14 if lp_i in (1, 2) else 0.0),
                            v0 + (0.16 if lp_i in (2, 3) else 0.0),
                        )

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


# ==============================================================================
# 3. BUILD MODEL 1: `nha_vach_dat_mai_ngoi.glb` (FROM PHOTO 1 — 360° RECONSTRUCTED)
#    - Pure Mud-Straw Cob House (`Vách đất trộn rơm`)
#    - Stepped Forward Right Bay (`Buồng lồi phải`) w/ Wooden-Barred Window & Lime Sill
#    - Recessed Left/Center Bay w/ 3-Panel Weathered Wooden Door (Hinged for Walkability!)
#    - Half-Hipped / Dutch-Gable Grooved Clay Tile Roof (`Mái ngói cổ hồi tam giác hở chái`)
#    - Reconstructed Side/Rear Walls w/ Bamboo-Lath Patches, Propped Awning Window & Interior
# ==============================================================================
print("[BMAD Village Houses] Building Model 1: Nha Vach Dat Mai Ngoi (Photo 1 — 360° Reconstructed)...")

# 3A. Compacted Damp Rammed-Earth Plinth (`Z = 0..0.14`, matching Photo 1 mud-to-earth base!)
bm_p1 = bmesh.new()
add_box_part(bm_p1, 3.66, 4.26, 0.14, -1.25, 0.10, 0.07, bevel_w=0.025)   # Left + Center earthen plinth
add_box_part(bm_p1, 2.64, 4.64, 0.14, 1.80, -0.09, 0.07, bevel_w=0.025)   # Projecting right room earthen plinth
add_box_part(bm_p1, 1.26, 0.34, 0.10, -0.38, -2.08, 0.05, bevel_w=0.02)   # Low worn threshold step!
finish_bmesh_obj(bm_p1, "M1_NenDatBoViaGach", col_mud, mat_earthen_plinth, uv_scale=0.55)

# 3B. Stepped Mud-Straw Cob Walls (`Z = 0.18 .. 2.42`, thickness `0.26m`)
# Front Left Wall (`X: -3.02 .. -0.96`, `Y = -1.92`)
create_organic_wall_segment("M1_VachTien_Trai", col_mud, mat_mud_wall, (-3.02, -2.05, 0.18), (-0.96, -1.79, 2.42), wobble=0.014, seed=11)
# Front Door Lintel (`X: -0.96 .. +0.20`, `Z = 2.08 .. 2.42`) — leaves `1.16m × 1.90m` clear walkable doorway!
create_organic_wall_segment("M1_VachTien_LanhToCua", col_mud, mat_mud_wall, (-0.98, -2.05, 2.08), (0.22, -1.79, 2.42), wobble=0.010, cuts=3, seed=12)
# Front Narrow Pier + Step-Forward Return Wall (`X: +0.20 .. +0.62`, stepping forward from `Y=-1.92` to `Y=-2.30`)
create_organic_wall_segment("M1_VachTien_Giua", col_mud, mat_mud_wall, (0.20, -2.05, 0.18), (0.62, -1.79, 2.42), wobble=0.012, cuts=3, seed=13)
create_organic_wall_segment("M1_VachBuongLoi_Canh", col_mud, mat_mud_wall, (0.48, -2.36, 0.18), (0.74, -1.80, 2.42), wobble=0.011, cuts=3, seed=14)

# Projecting Right Room Front Wall (`X: +0.52 .. +3.02`, `Y = -2.30`) with recessed Window (`X: +1.34..+2.24, Z: 0.98..1.66`)!
create_organic_wall_segment("M1_BuongPhai_DuoiCuaSo", col_mud, mat_mud_wall, (0.52, -2.43, 0.18), (3.02, -2.17, 0.98), wobble=0.014, cuts=4, seed=15)
create_organic_wall_segment("M1_BuongPhai_TrenCuaSo", col_mud, mat_mud_wall, (0.52, -2.43, 1.66), (3.02, -2.17, 2.42), wobble=0.012, cuts=4, seed=16)
create_organic_wall_segment("M1_BuongPhai_TraiCuaSo", col_mud, mat_mud_wall, (0.52, -2.43, 0.96), (1.35, -2.17, 1.68), wobble=0.012, cuts=3, seed=17)
create_organic_wall_segment("M1_BuongPhai_PhaiCuaSo", col_mud, mat_mud_wall, (2.23, -2.43, 0.96), (3.02, -2.17, 1.68), wobble=0.012, cuts=3, seed=18)

# Pale Weathered Lime-Mortar Window Sill (`Bệ cửa sổ vữa vôi xám trắng đúng Ảnh 1`)!
bm_sill1 = bmesh.new()
add_box_part(bm_sill1, 1.02, 0.32, 0.075, 1.79, -2.32, 0.97, bevel_w=0.012)
finish_bmesh_obj(bm_sill1, "M1_BeCuaSoVuaVoi", col_mud, mat_weathered_mortar, uv_scale=0.7)

# Left Side Wall (`X = -3.02`, `Y: -2.05 .. +2.15`) w/ high ventilation louver cutout (`Y: -0.35..+0.35, Z: 1.76..2.14`)
create_organic_wall_segment("M1_TuongHoiTrai_Duoi", col_mud, mat_mud_wall, (-3.05, -2.05, 0.18), (-2.79, 2.15, 1.76), wobble=0.014, seed=21)
create_organic_wall_segment("M1_TuongHoiTrai_Tren", col_mud, mat_mud_wall, (-3.05, -2.05, 2.14), (-2.79, 2.15, 2.42), wobble=0.011, cuts=3, seed=22)
create_organic_wall_segment("M1_TuongHoiTrai_TruocO", col_mud, mat_mud_wall, (-3.05, -2.05, 1.74), (-2.79, -0.34, 2.16), wobble=0.011, cuts=3, seed=23)
create_organic_wall_segment("M1_TuongHoiTrai_SauO", col_mud, mat_mud_wall, (-3.05, 0.34, 1.74), (-2.79, 2.15, 2.16), wobble=0.011, cuts=3, seed=24)

# Right Side Wall (`X = +3.02`, `Y: -2.43 .. +2.15`) w/ high ventilation louver
create_organic_wall_segment("M1_TuongHoiPhai_Duoi", col_mud, mat_mud_wall, (2.76, -2.43, 0.18), (3.02, 2.15, 1.76), wobble=0.014, seed=25)
create_organic_wall_segment("M1_TuongHoiPhai_Tren", col_mud, mat_mud_wall, (2.76, -2.43, 2.14), (3.02, 2.15, 2.42), wobble=0.011, cuts=3, seed=26)
create_organic_wall_segment("M1_TuongHoiPhai_TruocO", col_mud, mat_mud_wall, (2.76, -2.43, 1.74), (3.02, -0.45, 2.16), wobble=0.011, cuts=3, seed=27)
create_organic_wall_segment("M1_TuongHoiPhai_SauO", col_mud, mat_mud_wall, (2.76, 0.25, 1.74), (3.02, 2.15, 2.16), wobble=0.011, cuts=3, seed=28)

# Rear Wall (`Y = +2.02`, `X: -3.02 .. +3.02`) w/ Reconstructed Rear Awning Window (`X: -1.95..-1.15, Z: 1.08..1.68`)!
create_organic_wall_segment("M1_TuongHau_Duoi", col_mud, mat_mud_wall, (-3.02, 1.89, 0.18), (3.02, 2.15, 1.08), wobble=0.014, seed=31)
create_organic_wall_segment("M1_TuongHau_Tren", col_mud, mat_mud_wall, (-3.02, 1.89, 1.68), (3.02, 2.15, 2.42), wobble=0.012, seed=32)
create_organic_wall_segment("M1_TuongHau_TraiCua", col_mud, mat_mud_wall, (-3.02, 1.89, 1.06), (-1.94, 2.15, 1.70), wobble=0.012, cuts=3, seed=33)
create_organic_wall_segment("M1_TuongHau_PhaiCua", col_mud, mat_mud_wall, (-1.16, 1.89, 1.06), (3.02, 2.15, 1.70), wobble=0.013, cuts=4, seed=34)

# Authentic Spalled Mud Patches Exposing Inner Woven Split-Bamboo Lath (`Phên tre cốt vách`) + Interior Chõng Tre!
bm_bam1 = bmesh.new()
add_box_part(bm_bam1, 0.025, 0.68, 0.44, -3.045, 1.15, 0.56)   # Left gable exposed bamboo core patch
add_box_part(bm_bam1, 0.025, 0.58, 0.38, 3.015, 1.25, 0.52)    # Right gable exposed bamboo core patch
# Interior Woven Bamboo Bed (`Chõng tre Bắc Bộ` at `X = -1.92, Y = +0.75`)
add_box_part(bm_bam1, 1.72, 1.08, 0.055, -1.92, 0.75, 0.54, bevel_w=0.01)
for lx_b in (-2.68, -1.16):
    for ly_b in (0.28, 1.22):
        add_box_part(bm_bam1, 0.065, 0.065, 0.36, lx_b, ly_b, 0.36)
finish_bmesh_obj(bm_bam1, "M1_PhenTreVaChongTre", col_mud, mat_woven_bamboo, uv_scale=0.85)

# 3C. Timber Door Frame, Window Bars, Rear Propped Awning Shutter & Interior Roof Trusses (`Gỗ xoan mộc`)
bm_wd1 = bmesh.new()
# Door jambs & lintel (`X: -0.96..+0.20, Y = -1.92`)
add_box_part(bm_wd1, 0.085, 0.28, 1.92, -0.93, -1.92, 1.14, bevel_w=0.008)
add_box_part(bm_wd1, 0.085, 0.28, 1.92, 0.17, -1.92, 1.14, bevel_w=0.008)
add_box_part(bm_wd1, 1.24, 0.29, 0.09, -0.38, -1.92, 2.06, bevel_w=0.008)
add_box_part(bm_wd1, 1.18, 0.22, 0.055, -0.38, -1.92, 0.205, bevel_w=0.006)  # Low wooden threshold

# Front Right Window Frame + 6 Vertical & 2 Horizontal Bars (`Chấn song cửa sổ đúng Ảnh 1`)!
add_box_part(bm_wd1, 0.92, 0.24, 0.055, 1.79, -2.30, 1.65)
add_box_part(bm_wd1, 0.055, 0.24, 0.68, 1.36, -2.30, 1.32)
add_box_part(bm_wd1, 0.055, 0.24, 0.68, 2.22, -2.30, 1.32)
for bx_w in np.linspace(1.48, 2.10, 6):
    add_box_part(bm_wd1, 0.022, 0.022, 0.64, float(bx_w), -2.31, 1.32)
for bz_w in (1.18, 1.46):
    add_box_part(bm_wd1, 0.84, 0.020, 0.020, 1.79, -2.33, bz_w)

# Side Gable Louver Bars (`Ô thoáng đầu hồi trái & phải`)
for by_l in np.linspace(-0.26, 0.26, 5):
    add_box_part(bm_wd1, 0.024, 0.024, 0.38, -2.92, float(by_l), 1.95)
    add_box_part(bm_wd1, 0.024, 0.024, 0.38, 2.89, float(by_l) - 0.10, 1.95)

# Rear Awning Window (`Cửa sổ chống gỗ phía sau — phục dựng Bắc Bộ`)
add_box_part(bm_wd1, 0.84, 0.24, 0.05, -1.55, 2.02, 1.67)
add_box_part(bm_wd1, 0.84, 0.24, 0.05, -1.55, 2.02, 1.09)
for bx_rw in np.linspace(-1.84, -1.26, 5):
    add_box_part(bm_wd1, 0.022, 0.022, 0.56, float(bx_rw), 2.02, 1.38)
# Propped top-hinged wooden board shutter (`cánh cửa chống nghiêng 38°`) + bamboo prop stick
add_box_part(bm_wd1, 0.82, 0.035, 0.58, -1.55, 2.24, 1.46, rot_euler=(math.radians(-38), 0, 0), bevel_w=0.005)
add_box_part(bm_wd1, 0.024, 0.024, 0.46, -1.22, 2.22, 1.24, rot_euler=(math.radians(42), 0, 0))

# Exposed Eave Rafter Tails & Interior Timber Roof Frame (`Vì kèo gỗ xoan & hoành rui`)
for rx_t in np.linspace(-3.15, 3.15, 15):
    add_box_part(bm_wd1, 0.045, 0.55, 0.045, float(rx_t), -2.35, 2.38, rot_euler=(math.radians(31), 0, 0))
    add_box_part(bm_wd1, 0.045, 0.55, 0.045, float(rx_t), 2.28, 2.38, rot_euler=(math.radians(-31), 0, 0))
for tx_f in (-1.55, 0.55):
    add_box_part(bm_wd1, 0.11, 3.85, 0.13, tx_f, 0.05, 2.44)  # Tie beams (`Câu đầu`)
    add_box_part(bm_wd1, 0.10, 0.10, 1.25, tx_f, 0.05, 3.12)  # King post (`Trụ trốn`)
for py_p in (-1.45, -0.55, 0.65, 1.55):
    z_p = 2.65 + (1.0 - abs(py_p) / 2.2) * 0.92
    span_p = 5.60 if abs(py_p) > 1.0 else 4.25  # Keep upper purlins strictly inside recessed Dutch gables!
    add_box_part(bm_wd1, span_p, 0.08, 0.08, 0.0, py_p, z_p)    # Purlins (`Hoành mái`)
finish_bmesh_obj(bm_wd1, "M1_KhungGoCuaSoViKeo", col_mud, mat_rustic_wood, uv_scale=0.65)

# Separate Pivoted 3-Panel Rustic Wooden Door (`Cửa gỗ pano 3 ô mộc mạc y hệt Ảnh 1`)!
# Origin placed at left hinge `(-0.88, -1.86, 0.22)` so we can render Photo 1 closed/ajar AND export swung open `84°`!
bm_door1 = bmesh.new()
dw1, dh1 = 1.02, 1.84
# Outer stiles & rails (`Khung cánh cửa`)
add_box_part(bm_door1, 0.075, 0.045, dh1, 0.04, 0.0, dh1 * 0.5, bevel_w=0.005)
add_box_part(bm_door1, 0.075, 0.045, dh1, dw1 - 0.04, 0.0, dh1 * 0.5, bevel_w=0.005)
for rz_d in (0.045, 0.62, 1.22, dh1 - 0.045):
    add_box_part(bm_door1, dw1 - 0.12, 0.045, 0.075, dw1 * 0.5, 0.0, rz_d, bevel_w=0.005)
# 3 Recessed Wood Panels (`3 ô pano ván gỗ bạc màu ở đáy y hệt Ảnh 1`)
for pz_lo, pz_hi in [(0.08, 0.58), (0.66, 1.18), (1.26, dh1 - 0.08)]:
    add_box_part(bm_door1, dw1 - 0.14, 0.022, pz_hi - pz_lo, dw1 * 0.5, 0.0, 0.5 * (pz_lo + pz_hi))
door1_obj = finish_bmesh_obj(bm_door1, "M1_CanhCuaGoPano3O", col_mud, mat_rustic_wood, uv_scale=0.55)
# Re-map UVs on bottom panel specifically so `v < 0.25` catches the pale sun-bleached wood region matching Photo 1!
uv_d1 = door1_obj.data.uv_layers.active.data
for poly in door1_obj.data.polygons:
    for li in poly.loop_indices:
        vi = door1_obj.data.loops[li].vertex_index
        vco = door1_obj.data.vertices[vi].co
        uv_d1[li].uv = (vco.x * 0.65, np.clip(vco.z / 1.85, 0.03, 0.97))
door1_obj.location = (-0.88, -1.86, 0.22)
# Swung inward `84°` by default so doorway is 100% walkable in game! (Temporarily set to `-6°` during Photo 1 render!)
door1_obj.rotation_euler = (0.0, 0.0, math.radians(84.0))

# Interior Rustic Brick Hearth (`Bếp kiềng gạch đất nung` at right rear `X = +1.95, Y = +1.15`)
bm_h1 = bmesh.new()
add_box_part(bm_h1, 0.92, 0.78, 0.14, 1.95, 1.15, 0.25, bevel_w=0.015)
add_box_part(bm_h1, 0.14, 0.52, 0.22, 1.62, 1.15, 0.40, bevel_w=0.01)
add_box_part(bm_h1, 0.14, 0.52, 0.22, 2.28, 1.15, 0.40, bevel_w=0.01)
finish_bmesh_obj(bm_h1, "M1_BepGachNoiThat", col_mud, mat_old_brick, uv_scale=0.8)

# 3D. Half-Hipped / Dutch-Gable Roof (`Mái ngói chái bít đốc tam giác nửa trên — khớp 1:1 Ảnh 1!`)
# Eaves at `Y = -2.82 / +2.68, Z = 2.24`, Ridge at `Y = -0.07, Z = 3.92`, Hip transition at `t = 0.42` (`Z = 2.95`)!
def m1_x_left(t):
    # Lower 42% flares from `-3.56` inward to `-2.38`, upper 58% runs along recessed triangular Dutch gable `-2.38` -> `-2.22`
    if t <= 0.42:
        return -3.56 + (t / 0.42) * 1.18
    return -2.38 + ((t - 0.42) / 0.58) * 0.16


def m1_x_right(t):
    if t <= 0.42:
        return 3.56 - (t / 0.42) * 1.18
    return 2.38 - ((t - 0.42) / 0.58) * 0.16


# Dark timber roof underlayment deck (prevents any sky light leak between 3D tiles!)
bm_dk1 = bmesh.new()
for y_ev, sgn in [(-2.78, -1.0), (2.64, 1.0)]:
    v_bl = bm_dk1.verts.new((-3.50, y_ev, 2.21))
    v_br = bm_dk1.verts.new((3.50, y_ev, 2.21))
    v_ml = bm_dk1.verts.new((-2.36, y_ev * 0.56, 2.92))
    v_mr = bm_dk1.verts.new((2.36, y_ev * 0.56, 2.92))
    v_tl = bm_dk1.verts.new((-2.22, -0.07, 3.87))
    v_tr = bm_dk1.verts.new((2.22, -0.07, 3.87))
    bm_dk1.faces.new((v_bl, v_br, v_mr, v_ml) if sgn < 0 else (v_br, v_bl, v_ml, v_mr))
    bm_dk1.faces.new((v_ml, v_mr, v_tr, v_tl) if sgn < 0 else (v_mr, v_ml, v_tl, v_tr))
# Side lower hip skirts (`Mái chái che hai đầu hồi vách đất`)
for sx_s in (-1.0, 1.0):
    ve1 = bm_dk1.verts.new((sx_s * 3.50, -2.78, 2.21))
    ve2 = bm_dk1.verts.new((sx_s * 3.50, 2.64, 2.21))
    vm1 = bm_dk1.verts.new((sx_s * 2.36, -1.56, 2.92))
    vm2 = bm_dk1.verts.new((sx_s * 2.36, 1.48, 2.92))
    bm_dk1.faces.new((ve2, ve1, vm1, vm2) if sx_s < 0 else (ve1, ve2, vm2, vm1))
# Recessed Upper Triangular Dutch Gables (`Đầu hồi tam giác bít đốc phía trên mái chái — đúng Ảnh 1!`)
for sx_g in (-1.0, 1.0):
    vg1 = bm_dk1.verts.new((sx_g * 2.32, -1.56, 2.90))
    vg2 = bm_dk1.verts.new((sx_g * 2.32, 1.48, 2.90))
    vg3 = bm_dk1.verts.new((sx_g * 2.20, -0.07, 3.88))
    bm_dk1.faces.new((vg2, vg1, vg3) if sx_g < 0 else (vg1, vg2, vg3))
finish_bmesh_obj(bm_dk1, "M1_VanLotMaiToi", col_mud, mat_rustic_wood, uv_scale=0.5)

# Populate 3D Grooved Clay Tiles on Front, Rear, and Both Side Hip Skirts!
populate_pitched_3d_tiles(
    "M1_Ngoi3D_MaiTruoc", col_mud, mat_clay_tile,
    y_eave=-2.82, z_eave=2.24, y_ridge=-0.07, z_ridge=3.92,
    x_left_fn=m1_x_left, x_right_fn=m1_x_right,
    tile_w=0.20, tile_len=0.29, courses=13, seed=101,
)
populate_pitched_3d_tiles(
    "M1_Ngoi3D_MaiSau", col_mud, mat_clay_tile,
    y_eave=2.68, z_eave=2.24, y_ridge=-0.07, z_ridge=3.92,
    x_left_fn=m1_x_left, x_right_fn=m1_x_right,
    tile_w=0.20, tile_len=0.29, courses=13, seed=102,
)

# Side Hip Skirt 3D Tiles (`Mái chái đầu hồi trái & phải` — properly pitched outward!)
bm_hip_tiles = bmesh.new()
uv_ht = bm_hip_tiles.loops.layers.uv.verify()
rng_ht = random.Random(105)
for sx_s in (-1.0, 1.0):
    for c_i in range(6):
        t_h = c_i / 5.5
        x_cur = sx_s * (3.48 - t_h * 1.12)
        z_cur = 2.24 + t_h * 0.68
        y_lo = -2.74 + t_h * 1.16
        y_hi = 2.60 - t_h * 1.10
        n_c = max(2, int((y_hi - y_lo) / 0.20))
        dy_c = (y_hi - y_lo) / n_c
        for k in range(n_c):
            yc = y_lo + (k + 0.5) * dy_c
            res_t = bmesh.ops.create_cube(bm_hip_tiles, size=1.0)
            bmesh.ops.scale(bm_hip_tiles, vec=(0.28, dy_c * 0.96, 0.013), verts=res_t['verts'])
            rmat_t = Euler((0.0, -sx_s * math.radians(29.0), 0.0), 'XYZ').to_matrix()
            bmesh.ops.rotate(bm_hip_tiles, cent=(0, 0, 0), matrix=rmat_t, verts=res_t['verts'])
            bmesh.ops.translate(bm_hip_tiles, vec=(x_cur, yc, z_cur + 0.018), verts=res_t['verts'])
            u0, v0 = rng_ht.uniform(0.03, 0.82), rng_ht.uniform(0.03, 0.82)
            vset_t = set(res_t['verts'])
            for f in bm_hip_tiles.faces:
                if f.verts[0] in vset_t:
                    for li_t, lp in enumerate(f.loops):
                        lp[uv_ht].uv = (u0 + (0.12 if li_t in (1, 2) else 0.0), v0 + (0.14 if li_t in (2, 3) else 0.0))
finish_bmesh_obj(bm_hip_tiles, "M1_Ngoi3D_HaiMaiChai", col_mud, mat_clay_tile, uv_scale=0.6)

# Mortar Ridge Cap, Dutch-Gable Triangular Verge Trim & Hip Ribs (`Bờ nóc & gờ vữa hồi tam giác đúng Ảnh 1!`)
bm_mt1 = bmesh.new()
add_box_part(bm_mt1, 4.58, 0.22, 0.14, 0.0, -0.07, 3.96, bevel_w=0.025)  # Main ridge beam (`Bờ nóc`)
for sx_g in (-1.0, 1.0):
    # Dutch-gable triangular mortar verges (`Gờ vữa xám viền đầu hồi tam giác thấy rõ bên trái mái Ảnh 1!`)
    add_box_part(bm_mt1, 0.13, 1.82, 0.11, sx_g * 2.30, -0.82, 3.44, rot_euler=(math.radians(33), 0, 0), bevel_w=0.015)
    add_box_part(bm_mt1, 0.13, 1.80, 0.11, sx_g * 2.30, 0.70, 3.44, rot_euler=(math.radians(-33), 0, 0), bevel_w=0.015)
    # Hip ribs (`Bờ dải mái chái`)
    add_box_part(bm_mt1, 1.48, 0.13, 0.09, sx_g * 2.94, -2.18, 2.60, rot_euler=(0, sx_g * math.radians(28), math.radians(-44 * sx_g)), bevel_w=0.015)
    add_box_part(bm_mt1, 1.48, 0.13, 0.09, sx_g * 2.94, 2.06, 2.60, rot_euler=(0, sx_g * math.radians(28), math.radians(44 * sx_g)), bevel_w=0.015)
finish_bmesh_obj(bm_mt1, "M1_BoNocVaGoHoiTamGiac", col_mud, mat_weathered_mortar, uv_scale=0.6)


# ==============================================================================
# 4. BUILD MODEL 2: `nha_ngoi_gach_chinh_3gian.glb` (FROM PHOTO 2 MAIN HOUSES — 360°)
#    - 3-Bay Whitewashed Lime-Brick Main House (`6.80m × 4.36m`)
#    - Raised Stepped `Bít Đốc` Gable Walls w/ Monsoon Mold & Spalled Red Bricks
#    - Recessed 3-Bay Brick-Pilaster Veranda, Open Center `Cửa Bức Bàn` (`1.44m` walkable!)
#    - Flanking Open Two-Leaf Solid Wooden Board Shutters (`Cửa sổ ván gỗ 2 cánh mở y hệt Ảnh 2!`)
#    - Interior `Phản Gỗ`, `Bàn Viết Gỗ Lim`, `Vì Kèo Truyền Thống` & Brick Tile Floor
# ==============================================================================
print("[BMAD Village Houses] Building Model 2: Nha Ngoi Gach Chinh 3 Gian (Photo 2 — 360° Reconstructed)...")

def build_stepped_gable_wall(name, col, mat_wall, mat_coping, x_pos, half_depth=2.18, z_base=0.22, z_eave=2.68, z_peak=4.22, thick=0.26, seed=51):
    """Builds a classic Northern `Tường Hồi Bít Đốc` rising above the tile roof with stepped mortar verge copings!"""
    bm_w = bmesh.new()
    # Lower rectangular wall + upper triangular gable merged seamlessly
    y_segs = 12
    ys = np.linspace(-half_depth, half_depth, y_segs + 1)
    rng = random.Random(seed)

    for i in range(y_segs):
        y0, y1 = float(ys[i]), float(ys[i + 1])
        ym = 0.5 * (y0 + y1)
        # Roof line height + 0.18m `bít đốc` parapet projection above tiles!
        zt = z_eave + (1.0 - abs(ym) / half_depth) * (z_peak - z_eave) + 0.18
        add_box_part(bm_w, thick, (y1 - y0) * 1.005, zt - z_base, x_pos, ym, 0.5 * (z_base + zt))

    bmesh.ops.subdivide_edges(bm_w, edges=list(bm_w.edges), cuts=2, use_grid_fill=True)
    for v in bm_w.verts:
        if v.co.z > z_base + 0.15:
            v.co.x += (math.sin(v.co.y * 3.8 + seed) * math.cos(v.co.z * 3.5) + (rng.random() - 0.5) * 0.4) * 0.008
    bmesh.ops.recalc_face_normals(bm_w, faces=bm_w.faces)
    assign_wall_uvs(bm_w, z_min=z_base, wall_h=z_peak - z_base)
    mw = bpy.data.meshes.new(name)
    bm_w.to_mesh(mw)
    bm_w.free()
    ow = bpy.data.objects.new(name, mw)
    ow.data.materials.append(mat_wall)
    link_obj(ow, col)

    # Stepped Mortar Gable Verge Coping (`Bờ chảy giật cấp đầu hồi bít đốc`)
    bm_c = bmesh.new()
    slope_a = math.atan2(z_peak - z_eave, half_depth)
    s_len = math.hypot(half_depth, z_peak - z_eave) + 0.18
    add_box_part(bm_c, thick + 0.08, s_len, 0.12, x_pos, -half_depth * 0.5, 0.5 * (z_eave + z_peak) + 0.20, rot_euler=(slope_a, 0, 0), bevel_w=0.015)
    add_box_part(bm_c, thick + 0.08, s_len, 0.12, x_pos, half_depth * 0.5, 0.5 * (z_eave + z_peak) + 0.20, rot_euler=(-slope_a, 0, 0), bevel_w=0.015)
    # Stepped eave-corner blocks (`Đấu giật cấp đầu bờ chảy`)
    for sy_e in (-1.0, 1.0):
        add_box_part(bm_c, thick + 0.10, 0.34, 0.24, x_pos, sy_e * (half_depth + 0.06), z_eave + 0.18, bevel_w=0.015)
    finish_bmesh_obj(bm_c, f"{name}_BoChay", col, mat_coping, uv_scale=0.6)


# 4A. Terracotta Brick Plinth, Two Front Courtyard Steps & Interior Brick Tile Floor (`Z = 0..0.24`)
bm_p2 = bmesh.new()
add_box_part(bm_p2, 6.96, 4.54, 0.24, 0.0, 0.0, 0.12, bevel_w=0.02)
add_box_part(bm_p2, 2.25, 0.36, 0.13, 0.0, -2.42, 0.065, bevel_w=0.015)  # Front entrance brick step!
finish_bmesh_obj(bm_p2, "M2_NenGachBatVaBacThem", col_main, mat_old_brick, uv_scale=0.52)

# 4B. Left & Right `Bít Đốc` Stepped Gable Walls (`X = ±3.32`)
build_stepped_gable_wall("M2_TuongHoiBitDoc_Trai", col_main, mat_lime_brick_main, mat_weathered_mortar, x_pos=-3.32, half_depth=2.18, z_base=0.24, z_eave=2.66, z_peak=4.18, seed=61)
build_stepped_gable_wall("M2_TuongHoiBitDoc_Phai", col_main, mat_lime_brick_main, mat_weathered_mortar, x_pos=3.32, half_depth=2.18, z_base=0.24, z_eave=2.66, z_peak=4.18, seed=62)

# 4C. Rear Alley Wall (`Y = +2.05`, matching Photo 2 mottled limewash + 2 diamond ventilation rosettes!)
create_organic_wall_segment("M2_TuongHau_Duoi", col_main, mat_lime_brick_main, (-3.22, 1.92, 0.24), (3.22, 2.18, 1.96), z_base=0.24, wall_h=2.44, wobble=0.010, seed=63)
create_organic_wall_segment("M2_TuongHau_Tren", col_main, mat_lime_brick_main, (-3.22, 1.92, 2.26), (3.22, 2.18, 2.68), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=3, seed=64)
# Segments around 2 rear ventilation slots at `X = ±1.85, Z = 1.96..2.26`
create_organic_wall_segment("M2_TuongHau_GiuaO", col_main, mat_lime_brick_main, (-1.66, 1.92, 1.94), (1.66, 2.18, 2.28), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=3, seed=65)
create_organic_wall_segment("M2_TuongHau_BienTraiO", col_main, mat_lime_brick_main, (-3.22, 1.92, 1.94), (-2.04, 2.18, 2.28), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=2, seed=66)
create_organic_wall_segment("M2_TuongHau_BienPhaiO", col_main, mat_lime_brick_main, (2.04, 1.92, 1.94), (3.22, 2.18, 2.28), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=2, seed=67)

# 4D. Recessed Front 3-Bay Wall (`Y = -1.62`, leaving a `0.56m` Front Porch / Hiên w/ 2 Brick Veranda Pillars at `Y = -2.12`!)
# Center Open Doorway (`X: -0.72 .. +0.72`, `1.44m` wide × `2.02m` tall — completely walkable!)
create_organic_wall_segment("M2_MatTien_LanhToGiua", col_main, mat_lime_brick_main, (-0.82, -1.75, 2.26), (0.82, -1.50, 2.68), z_base=0.24, wall_h=2.44, wobble=0.007, cuts=3, seed=71)

# Left & Right Bay Front Walls w/ Symmetrical Shuttered Windows (`X_win = ±2.10`, width `0.86m`, `Z: 1.06..1.86`)!
for s_side, tag_s in [(-1.0, "Trai"), (1.0, "Phai")]:
    x_in = s_side * 0.72
    x_w1 = s_side * 1.67
    x_w2 = s_side * 2.53
    x_out = s_side * 3.22
    create_organic_wall_segment(f"M2_MatTien_Duoi_{tag_s}", col_main, mat_lime_brick_main, (min(x_in, x_out), -1.75, 0.24), (max(x_in, x_out), -1.50, 1.06), z_base=0.24, wall_h=2.44, wobble=0.009, cuts=4, seed=72)
    create_organic_wall_segment(f"M2_MatTien_Tren_{tag_s}", col_main, mat_lime_brick_main, (min(x_in, x_out), -1.75, 1.86), (max(x_in, x_out), -1.50, 2.68), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=4, seed=73)
    create_organic_wall_segment(f"M2_MatTien_CotTrong_{tag_s}", col_main, mat_lime_brick_main, (min(x_in, x_w1), -1.75, 1.04), (max(x_in, x_w1), -1.50, 1.88), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=3, seed=74)
    create_organic_wall_segment(f"M2_MatTien_CotNgoai_{tag_s}", col_main, mat_lime_brick_main, (min(x_w2, x_out), -1.75, 1.04), (max(x_w2, x_out), -1.50, 1.88), z_base=0.24, wall_h=2.44, wobble=0.008, cuts=3, seed=75)

# Front Porch Limewashed Brick Pillars (`Cột hiên gạch vôi cổ` at `X = ±1.02, Y = -2.06`)
for s_px, ptag in [(-1.02, "Trai"), (1.02, "Phai")]:
    create_organic_wall_segment(f"M2_CotHienGach_{ptag}", col_main, mat_lime_brick_main, (s_px - 0.14, -2.20, 0.24), (s_px + 0.14, -1.92, 2.58), z_base=0.24, wall_h=2.34, wobble=0.006, cuts=3, seed=78)

# Mortar Sills & Rear Ventilation Lattice Bricks
bm_ms2 = bmesh.new()
for sx_w in (-2.10, 2.10):
    add_box_part(bm_ms2, 0.96, 0.30, 0.065, sx_w, -1.64, 1.05, bevel_w=0.01)
for sx_v in (-1.85, 1.85):
    add_box_part(bm_ms2, 0.04, 0.22, 0.28, sx_v - 0.09, 2.05, 2.11)
    add_box_part(bm_ms2, 0.04, 0.22, 0.28, sx_v + 0.09, 2.05, 2.11)
    add_box_part(bm_ms2, 0.34, 0.22, 0.04, sx_v, 2.05, 2.11)
finish_bmesh_obj(bm_ms2, "M2_BeCuaSoVaOThoang", col_main, mat_weathered_mortar, uv_scale=0.7)

# 4E. Open Two-Leaf Wooden Plank Shutters (`Cửa sổ 2 cánh ván gỗ mộc mở ra hai bên y hệt Ảnh 2!`),
#     Open `Cửa Bức Bàn`, Interior `Phản Gỗ`, `Bàn Viết Gỗ` & Traditional Timber Trusses!
bm_wd2 = bmesh.new()
# Center `Cửa Bức Bàn` Frame + 2 Inner Leaves Swung Open Inward `86°` (leaves `1.36m` clear walkthrough!)
add_box_part(bm_wd2, 0.09, 0.26, 2.04, -0.71, -1.62, 1.26, bevel_w=0.008)
add_box_part(bm_wd2, 0.09, 0.26, 2.04, 0.71, -1.62, 1.26, bevel_w=0.008)
add_box_part(bm_wd2, 1.56, 0.28, 0.10, 0.0, -1.62, 2.24, bevel_w=0.008)
for s_d in (-1.0, 1.0):
    add_box_part(bm_wd2, 0.045, 0.66, 1.96, s_d * 0.65, -1.22, 1.22, bevel_w=0.005)
    for rz_bb in (0.72, 1.32):
        add_box_part(bm_wd2, 0.065, 0.62, 0.06, s_d * 0.65, -1.22, rz_bb)

# Left & Right Windows (`X = ±2.10`) w/ Vertical Timber Bars + Two-Leaf Solid Plank Shutters Swung Wide Open!
for sx_w in (-2.10, 2.10):
    add_box_part(bm_wd2, 0.90, 0.25, 0.06, sx_w, -1.62, 1.85)
    add_box_part(bm_wd2, 0.06, 0.25, 0.80, sx_w - 0.42, -1.62, 1.46)
    add_box_part(bm_wd2, 0.06, 0.25, 0.80, sx_w + 0.42, -1.62, 1.46)
    for bx_bar in np.linspace(sx_w - 0.30, sx_w + 0.30, 6):
        add_box_part(bm_wd2, 0.022, 0.022, 0.76, float(bx_bar), -1.62, 1.46)
    # Left & Right Solid Board Shutter Leaves (`0.41m` wide so both clear the porch pillars & gable walls cleanly!)
    add_box_part(bm_wd2, 0.41, 0.038, 0.77, sx_w - 0.65, -1.78, 1.46, rot_euler=(0, 0, math.radians(6)), bevel_w=0.004)
    add_box_part(bm_wd2, 0.41, 0.038, 0.77, sx_w + 0.65, -1.78, 1.46, rot_euler=(0, 0, math.radians(-6)), bevel_w=0.004)
    for bz_bt in (1.22, 1.70):
        add_box_part(bm_wd2, 0.38, 0.055, 0.045, sx_w - 0.65, -1.79, bz_bt, rot_euler=(0, 0, math.radians(6)))
        add_box_part(bm_wd2, 0.38, 0.055, 0.045, sx_w + 0.65, -1.79, bz_bt, rot_euler=(0, 0, math.radians(-6)))

# Veranda Beam (`Xà hiên`), Rafters & Traditional `Vì Kèo Gỗ Lim`
add_box_part(bm_wd2, 6.42, 0.13, 0.14, 0.0, -2.06, 2.58, bevel_w=0.008)
for tx_m in (-1.06, 1.06):
    add_box_part(bm_wd2, 0.13, 4.10, 0.15, tx_m, 0.0, 2.66)     # Main tie beams (`Câu đầu`)
    add_box_part(bm_wd2, 0.12, 0.12, 1.38, tx_m, 0.0, 3.38)     # King posts
for py_m in (-1.85, -1.05, -0.35, 0.35, 1.05, 1.85):
    z_pm = 2.66 + (1.0 - abs(py_m) / 2.18) * 1.42
    add_box_part(bm_wd2, 6.46, 0.09, 0.09, 0.0, py_m, z_pm)     # Purlins (`Hoành`)
for rx_m in np.linspace(-3.12, 3.12, 19):
    add_box_part(bm_wd2, 0.045, 2.52, 0.035, float(rx_m), -1.16, 3.36, rot_euler=(math.radians(34.5), 0, 0))
    add_box_part(bm_wd2, 0.045, 2.52, 0.035, float(rx_m), 1.16, 3.36, rot_euler=(math.radians(-34.5), 0, 0))

# Interior `Phản Gỗ` (Left bay `X = -2.08, Y = +0.55`) & `Bàn Gỗ / Án Thư` (Right bay `X = +2.10, Y = +0.75`)
add_box_part(bm_wd2, 1.86, 1.28, 0.065, -2.08, 0.55, 0.66, bevel_w=0.008)
for lx_p in (-2.85, -1.32):
    for ly_p in (0.02, 1.08):
        add_box_part(bm_wd2, 0.085, 0.085, 0.42, lx_p, ly_p, 0.44)
add_box_part(bm_wd2, 1.38, 0.72, 0.055, 2.10, 0.75, 0.98, bevel_w=0.008)
for lx_d in (1.48, 2.72):
    for ly_d in (0.45, 1.05):
        add_box_part(bm_wd2, 0.07, 0.07, 0.72, lx_d, ly_d, 0.60)
finish_bmesh_obj(bm_wd2, "M2_CuaBucBanCuaSoPhanGo", col_main, mat_rustic_wood, uv_scale=0.58)

# 4F. Roof Underlayment + 1,450+ Individual 3D Clay Roof Tiles Nestled Between `Bít Đốc` Gables!
bm_dk2 = bmesh.new()
for y_ev, sgn in [(-2.46, -1.0), (2.44, 1.0)]:
    v1 = bm_dk2.verts.new((-3.20, y_ev, 2.50))
    v2 = bm_dk2.verts.new((3.20, y_ev, 2.50))
    v3 = bm_dk2.verts.new((3.20, 0.0, 4.14))
    v4 = bm_dk2.verts.new((-3.20, 0.0, 4.14))
    bm_dk2.faces.new((v1, v2, v3, v4) if sgn < 0 else (v2, v1, v4, v3))
finish_bmesh_obj(bm_dk2, "M2_VanLotMai", col_main, mat_rustic_wood, uv_scale=0.5)

populate_pitched_3d_tiles(
    "M2_Ngoi3D_MaiTruoc", col_main, mat_clay_tile,
    y_eave=-2.50, z_eave=2.53, y_ridge=0.0, z_ridge=4.18,
    x_left_fn=lambda t: -3.18, x_right_fn=lambda t: 3.18,
    tile_w=0.20, tile_len=0.28, courses=13, seed=201,
)
populate_pitched_3d_tiles(
    "M2_Ngoi3D_MaiSau", col_main, mat_clay_tile,
    y_eave=2.48, z_eave=2.53, y_ridge=0.0, z_ridge=4.18,
    x_left_fn=lambda t: -3.18, x_right_fn=lambda t: 3.18,
    tile_w=0.20, tile_len=0.28, courses=13, seed=202,
)

bm_rg2 = bmesh.new()
add_box_part(bm_rg2, 6.52, 0.24, 0.16, 0.0, 0.0, 4.23, bevel_w=0.025)
finish_bmesh_obj(bm_rg2, "M2_BoNocVuaCo", col_main, mat_weathered_mortar, uv_scale=0.55)


# ==============================================================================
# 5. BUILD MODEL 3: `nha_ngang_bep_gach_co.glb` (FROM PHOTO 2 FOREGROUND — 360°)
#    - Heavily Weathered Spalled Lime-Brick Auxiliary Wing / Kitchen (`5.40m × 3.72m`)
#    - Matches Foreground House in Photo 2: Mottled Black-Stained Whitewash + Exposed Brick
#    - Reconstructed Courtyard Facade: Open Walkable Doorway (`1.24m`), Shuttered Window,
#      Cross-Brick Kitchen Smoke Louvers (`Tường hoa gạch thông khói bếp`) & Interior Hearth!
# ==============================================================================
print("[BMAD Village Houses] Building Model 3: Nha Ngang Bep Gach Co (Photo 2 Foreground — 360° Reconstructed)...")

# 5A. Old Brick Plinth (`Z = 0..0.20`)
bm_p3 = bmesh.new()
add_box_part(bm_p3, 5.56, 3.88, 0.20, 0.0, 0.0, 0.10, bevel_w=0.02)
add_box_part(bm_p3, 1.65, 0.34, 0.11, -0.25, -2.08, 0.055, bevel_w=0.015)
finish_bmesh_obj(bm_p3, "M3_NenGachNhaNgang", col_wing, mat_old_brick, uv_scale=0.55)

# 5B. Heavily Weathered `Bít Đốc` Stepped Gable Walls (`X = ±2.62`)
build_stepped_gable_wall("M3_TuongHoi_Trai", col_wing, mat_lime_brick_wing, mat_weathered_mortar, x_pos=-2.62, half_depth=1.86, z_base=0.20, z_eave=2.42, z_peak=3.74, seed=81)
build_stepped_gable_wall("M3_TuongHoi_Phai", col_wing, mat_lime_brick_wing, mat_weathered_mortar, x_pos=2.62, half_depth=1.86, z_base=0.20, z_eave=2.42, z_peak=3.74, seed=82)

# 5C. Rear Lane Wall (`Y = +1.74` — matches heavily mold-stained foreground house wall in Photo 2!)
create_organic_wall_segment("M3_TuongHau_NhaNgang", col_wing, mat_lime_brick_wing, (-2.52, 1.61, 0.20), (2.52, 1.87, 2.44), z_base=0.20, wall_h=2.24, wobble=0.012, seed=83)

# 5D. Reconstructed Courtyard Front Wall (`Y = -1.72`):
#     - Left Kitchen Bay (`X: -2.52 .. -0.88`) w/ Brick Louver Smoke Grill (`X: -2.05..-1.35, Z: 1.38..1.92`)
#     - Center Open Walkable Doorway (`X: -0.88 .. +0.36`, `1.24m` clear width × `1.92m` height!)
#     - Right Storage/Side Room (`X: +0.36 .. +2.52`) w/ Wooden Barred & Shuttered Window (`X: +1.08..+1.88, Z: 1.02..1.74`)
create_organic_wall_segment("M3_MatTien_BepDuoi", col_wing, mat_lime_brick_wing, (-2.52, -1.85, 0.20), (-0.88, -1.59, 1.38), z_base=0.20, wall_h=2.24, wobble=0.011, cuts=3, seed=84)
create_organic_wall_segment("M3_MatTien_BepTren", col_wing, mat_lime_brick_wing, (-2.52, -1.85, 1.92), (-0.88, -1.59, 2.44), z_base=0.20, wall_h=2.24, wobble=0.010, cuts=3, seed=85)
create_organic_wall_segment("M3_MatTien_BepTraiO", col_wing, mat_lime_brick_wing, (-2.52, -1.85, 1.36), (-2.04, -1.59, 1.94), z_base=0.20, wall_h=2.24, wobble=0.010, cuts=2, seed=86)
create_organic_wall_segment("M3_MatTien_BepPhaiO", col_wing, mat_lime_brick_wing, (-1.36, -1.85, 1.36), (-0.88, -1.59, 1.94), z_base=0.20, wall_h=2.24, wobble=0.010, cuts=2, seed=87)

create_organic_wall_segment("M3_MatTien_LanhToCua", col_wing, mat_lime_brick_wing, (-0.92, -1.85, 2.12), (0.40, -1.59, 2.44), z_base=0.20, wall_h=2.24, wobble=0.009, cuts=3, seed=88)

create_organic_wall_segment("M3_MatTien_PhaiDuoi", col_wing, mat_lime_brick_wing, (0.36, -1.85, 0.20), (2.52, -1.59, 1.02), z_base=0.20, wall_h=2.24, wobble=0.011, cuts=3, seed=89)
create_organic_wall_segment("M3_MatTien_PhaiTren", col_wing, mat_lime_brick_wing, (0.36, -1.85, 1.74), (2.52, -1.59, 2.44), z_base=0.20, wall_h=2.24, wobble=0.010, cuts=3, seed=90)
create_organic_wall_segment("M3_MatTien_PhaiCotTrong", col_wing, mat_lime_brick_wing, (0.36, -1.85, 1.00), (1.09, -1.59, 1.76), z_base=0.20, wall_h=2.24, wobble=0.010, cuts=2, seed=91)
create_organic_wall_segment("M3_MatTien_PhaiCotNgoai", col_wing, mat_lime_brick_wing, (1.87, -1.85, 1.00), (2.52, -1.59, 1.76), z_base=0.20, wall_h=2.24, wobble=0.010, cuts=2, seed=92)

# Brick Kitchen Smoke Louver Grill (`Ô gạch xếp chữ thập thoát khói bếp Bắc Bộ`) + Interior Brick Stove
bm_bk3 = bmesh.new()
for lx_g in (-1.92, -1.70, -1.48):
    add_box_part(bm_bk3, 0.055, 0.22, 0.54, lx_g, -1.72, 1.65)
for lz_g in (1.52, 1.78):
    add_box_part(bm_bk3, 0.70, 0.22, 0.055, -1.70, -1.72, lz_g)
# Interior Brick Kitchen Stove (`Bếp lò gạch cổ` at `X = -1.78, Y = +0.85`)
add_box_part(bm_bk3, 1.12, 0.86, 0.38, -1.78, 0.85, 0.39, bevel_w=0.015)
add_box_part(bm_bk3, 0.42, 0.48, 0.28, -2.05, 0.92, 0.70, bevel_w=0.01)
finish_bmesh_obj(bm_bk3, "M3_TuongHoaVaBepLoGach", col_wing, mat_old_brick, uv_scale=0.75)

# Timber Door, Open Shutter Window, Firewood Stack, Wooden Storage Bed & Roof Trusses
bm_wd3 = bmesh.new()
add_box_part(bm_wd3, 0.08, 0.27, 1.94, -0.85, -1.72, 1.17, bevel_w=0.006)
add_box_part(bm_wd3, 0.08, 0.27, 1.94, 0.33, -1.72, 1.17, bevel_w=0.006)
add_box_part(bm_wd3, 1.30, 0.28, 0.09, -0.26, -1.72, 2.10, bevel_w=0.006)
# Plank door leaf swung inward `84°` (`X = -0.78, Y: -1.65..-0.65`)
add_box_part(bm_wd3, 0.042, 1.02, 1.86, -0.78, -1.15, 1.14, bevel_w=0.005)
# Right Window Frame + Bars + Single Open Plank Shutter
add_box_part(bm_wd3, 0.84, 0.26, 0.055, 1.48, -1.72, 1.73)
add_box_part(bm_wd3, 0.88, 0.28, 0.055, 1.48, -1.73, 1.01)
for bx_w3 in np.linspace(1.18, 1.78, 5):
    add_box_part(bm_wd3, 0.022, 0.022, 0.70, float(bx_w3), -1.72, 1.37)
add_box_part(bm_wd3, 0.40, 0.036, 0.70, 0.86, -1.87, 1.37, rot_euler=(0, 0, math.radians(7)), bevel_w=0.004)
add_box_part(bm_wd3, 0.40, 0.036, 0.70, 2.10, -1.87, 1.37, rot_euler=(0, 0, math.radians(-7)), bevel_w=0.004)

# Interior Wooden Storage Platform (`Chõng / Phản gỗ nhà ngang` at `X = +1.55, Y = +0.65`)
add_box_part(bm_wd3, 1.56, 1.12, 0.055, 1.55, 0.65, 0.58, bevel_w=0.006)
for lx_w3 in (0.86, 2.24):
    for ly_w3 in (0.18, 1.12):
        add_box_part(bm_wd3, 0.075, 0.075, 0.38, lx_w3, ly_w3, 0.39)

# Roof Rafters & Purlins
for py_w3 in (-1.55, -0.80, 0.0, 0.80, 1.55):
    z_pw3 = 2.40 + (1.0 - abs(py_w3) / 1.86) * 1.24
    add_box_part(bm_wd3, 5.10, 0.08, 0.08, 0.0, py_w3, z_pw3)
for rx_w3 in np.linspace(-2.42, 2.42, 15):
    add_box_part(bm_wd3, 0.042, 2.18, 0.035, float(rx_w3), -1.02, 3.02, rot_euler=(math.radians(34), 0, 0))
    add_box_part(bm_wd3, 0.042, 2.18, 0.035, float(rx_w3), 1.02, 3.02, rot_euler=(math.radians(-34), 0, 0))
finish_bmesh_obj(bm_wd3, "M3_CuaGoKhungMaiNhaNgang", col_wing, mat_rustic_wood, uv_scale=0.6)

# 5E. Roof Deck + 1,050+ Individual 3D Deeply Weathered Clay Roof Tiles (`Mái ngói nhà ngang Ảnh 2`)
bm_dk3 = bmesh.new()
for y_ev, sgn in [(-2.14, -1.0), (2.12, 1.0)]:
    v1 = bm_dk3.verts.new((-2.50, y_ev, 2.28))
    v2 = bm_dk3.verts.new((2.50, y_ev, 2.28))
    v3 = bm_dk3.verts.new((2.50, 0.0, 3.70))
    v4 = bm_dk3.verts.new((-2.50, 0.0, 3.70))
    bm_dk3.faces.new((v1, v2, v3, v4) if sgn < 0 else (v2, v1, v4, v3))
finish_bmesh_obj(bm_dk3, "M3_VanLotMai", col_wing, mat_rustic_wood, uv_scale=0.5)

populate_pitched_3d_tiles(
    "M3_Ngoi3D_MaiTruoc", col_wing, mat_clay_tile,
    y_eave=-2.18, z_eave=2.31, y_ridge=0.0, z_ridge=3.74,
    x_left_fn=lambda t: -2.48, x_right_fn=lambda t: 2.48,
    tile_w=0.195, tile_len=0.275, courses=12, seed=301,
)
populate_pitched_3d_tiles(
    "M3_Ngoi3D_MaiSau", col_wing, mat_clay_tile,
    y_eave=2.16, z_eave=2.31, y_ridge=0.0, z_ridge=3.74,
    x_left_fn=lambda t: -2.48, x_right_fn=lambda t: 2.48,
    tile_w=0.195, tile_len=0.275, courses=12, seed=302,
)

bm_rg3 = bmesh.new()
add_box_part(bm_rg3, 5.12, 0.22, 0.15, 0.0, 0.0, 3.79, bevel_w=0.022)
finish_bmesh_obj(bm_rg3, "M3_BoNocNhaNgang", col_wing, mat_weathered_mortar, uv_scale=0.58)


# ==============================================================================
# 6. EXPORT ALL 3 PURE ARCHITECTURAL `.GLB` MODELS FOR WEBGL THREE.JS (`wwwroot/models/`)
# ==============================================================================
def export_collection_to_glb(target_col, glb_filepath, prefix):
    temp_mats = {}

    def get_gltf_mat(orig_mat):
        if orig_mat.name in temp_mats:
            return temp_mats[orig_mat.name]
        m_copy = orig_mat.copy()
        m_copy.name = f"GLTF_{prefix}_{orig_mat.name}"
        if m_copy.use_nodes:
            nodes = m_copy.node_tree.nodes
            links = m_copy.node_tree.links
            out = next((n for n in nodes if n.type == 'OUTPUT_MATERIAL'), None)
            bsdf = next((n for n in nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if out and bsdf:
                links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
                for tn in [n for n in nodes if n.type == 'TEX_IMAGE' and n.image]:
                    iname = tn.image.name.lower()
                    if 'albedo' in iname:
                        links.new(tn.outputs['Color'], bsdf.inputs['Base Color'])
                    elif 'rough' in iname:
                        links.new(tn.outputs['Color'], bsdf.inputs['Roughness'])
        temp_mats[orig_mat.name] = m_copy
        return m_copy

    by_mat = {}
    for src in target_col.objects:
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
        export_image_quality=88,
    )

    for o in merged_exports:
        mdata = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.meshes.remove(mdata)
    for gm in temp_mats.values():
        bpy.data.materials.remove(gm)

    mb_size = os.path.getsize(glb_filepath) / (1024 * 1024)
    print(f"[BMAD Village Houses] Exported {glb_filepath} ({mb_size:.2f} MB)")


# Ensure Model 1 door is swung open `84°` inward when exporting WebGL `.glb` so every house is walkable!
door1_obj.rotation_euler = (0.0, 0.0, math.radians(84.0))
export_collection_to_glb(col_mud, GLB_MUD_HOUSE, "NhaVachDat")
export_collection_to_glb(col_main, GLB_MAIN_BRICK, "NhaGachChinh")
export_collection_to_glb(col_wing, GLB_SIDE_WING, "NhaNgangBep")


# ==============================================================================
# 7. CLEAN ARCHITECTURAL SHOWCASE RENDERS (CYCLES GPU OPTIX + AGX + FILM GRAIN)
#    Strictly ZERO trees, ZERO grass, ZERO sticks, ZERO straw, ZERO people!
#    Only a clean neutral packed-earth ground plane for natural bounce light & shadow!
# ==============================================================================
print("[BMAD Village Houses] Setting up Crisp Daylight HDRI & Rendering Pure House Reconstructions...")

# Clean neutral packed earth / courtyard shadow-receiving ground pad (NOT in .glb!)
grd_noise = fbm_2d((512, 512), 14, 14, 4, seed=901)
grd_rgb = np.stack([
    0.34 + 0.06 * grd_noise,
    0.31 + 0.05 * grd_noise,
    0.26 + 0.05 * grd_noise,
], axis=-1)
mat_stage_ground = make_photoreal_pbr(
    "Mat_SanNenTrungTinh",
    save_image("nhadan_stage_albedo", grd_rgb),
    save_gray_image("nhadan_stage_rough", np.full((512, 512), 0.92, dtype=np.float32)),
    save_image("nhadan_stage_normal", height_to_normal_rgb(grd_noise, strength=3.0), is_data=True),
    normal_strength=0.65,
    ao_strength=0.0,
)
bm_stg = bmesh.new()
res_stg = bmesh.ops.create_grid(bm_stg, x_segments=8, y_segments=8, size=45.0)
finish_bmesh_obj(bm_stg, "SanNen_ShadowPad", col_stage, mat_stage_ground, uv_scale=0.18)

# Natural Northern Vietnamese Clear Daylight Sky 32-bit HDRI
HDR_W, HDR_H = 1024, 512
lat = np.linspace(-np.pi * 0.5, np.pi * 0.5, HDR_H, dtype=np.float32)[:, None]
dz = np.sin(lat)
cl_v = 0.6 * fbm_2d((HDR_H, HDR_W), 6, 3, 5, seed=911) + 0.4 * fbm_2d((HDR_H, HDR_W), 18, 9, 4, seed=923)
horizon_glow = np.exp(-np.clip(dz, 0.0, 1.0) * 4.2)
sky_col = np.stack([
    0.52 + 0.34 * cl_v + 0.26 * horizon_glow,
    0.66 + 0.26 * cl_v + 0.22 * horizon_glow,
    0.88 + 0.14 * cl_v + 0.10 * horizon_glow,
], axis=-1) * 1.22
ground_bounce = np.broadcast_to(np.array([0.26, 0.23, 0.18], dtype=np.float32), (HDR_H, HDR_W, 3))
below_g = np.clip((0.01 - dz) * 35.0, 0.0, 1.0)[..., None]
hdr_rgba = np.ones((HDR_H, HDR_W, 4), dtype=np.float32)
hdr_rgba[:, :, :3] = sky_col * (1.0 - below_g) + ground_bounce * below_g

hdr_path = os.path.join(TEX_DIR, "nhadan_daylight_32bit.exr")
hdr_img = bpy.data.images.new("NhaDan_HDRI", width=HDR_W, height=HDR_H, alpha=False, float_buffer=True)
hdr_img.pixels.foreach_set(hdr_rgba.ravel())
hdr_img.filepath_raw = hdr_path
hdr_img.file_format = 'OPEN_EXR'
hdr_img.save()

world = bpy.data.worlds.new("World_NhaDan")
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links
wn.clear()
w_out = wn.new('ShaderNodeOutputWorld')
w_bg = wn.new('ShaderNodeBackground')
w_bg.inputs['Strength'].default_value = 0.95
w_env = wn.new('ShaderNodeTexEnvironment')
w_env.image = hdr_img
wl.new(w_env.outputs['Color'], w_bg.inputs['Color'])
wl.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

sun_d = bpy.data.lights.new("Sun_NhaDan", type='SUN')
sun_d.energy = 3.6
sun_d.angle = math.radians(6.5)  # Crisp natural eave shadow matching Photo 1 & Photo 2!
sun_d.color = (1.0, 0.96, 0.89)
sun_o = bpy.data.objects.new("Sun_NhaDan", sun_d)
sun_o.rotation_euler = (math.radians(46), math.radians(-22), math.radians(28))
link_obj(sun_o, col_stage)


def make_cam(name, pos, target, lens=32.0):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = 7.1
    cd.dof.focus_distance = (Vector(target) - Vector(pos)).length
    co = bpy.data.objects.new(name, cd)
    co.location = Vector(pos)
    co.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    return link_obj(co, col_stage)


def apply_optical_film_finish(png_path, seed=701):
    img = bpy.data.images.load(png_path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((h, w, 4))
    rgb = arr[:, :, :3].copy()

    yy_n = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx_n = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    r2 = xx_n * xx_n * 0.7 + yy_n * yy_n * 0.7
    rgb *= (1.0 - 0.07 * (r2 ** 1.35))[..., None]

    rng = np.random.default_rng(seed)
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    grain = rng.normal(0.0, 0.010, size=(h, w)).astype(np.float32) * (0.35 + 0.65 * 4.0 * lum * (1.0 - np.clip(lum, 0.0, 1.0)))
    arr[:, :, :3] = np.clip(rgb + grain[..., None], 0.0, 1.0)
    img.pixels.foreach_set(arr.ravel())
    img.save()
    bpy.data.images.remove(img)


# Cycles GPU OPTIX Setup
scene.render.engine = 'CYCLES'
cprefs = bpy.context.preferences.addons['cycles'].preferences
gpu_enabled = False
for ctype in ('OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
    try:
        cprefs.compute_device_type = ctype
        cprefs.get_devices()
        for dev in cprefs.devices:
            dev.use = True
            if dev.type != 'CPU':
                gpu_enabled = True
        if gpu_enabled:
            scene.cycles.device = 'GPU'
            print(f"[BMAD Village Houses] Cycles GPU enabled via {ctype}!")
            break
    except Exception:
        pass
if not gpu_enabled:
    scene.cycles.device = 'CPU'

scene.cycles.samples = 144 if gpu_enabled else 64
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
if 'Medium High Contrast' in [i.identifier for i in scene.view_settings.bl_rna.properties['look'].enum_items]:
    scene.view_settings.look = 'Medium High Contrast'
scene.view_settings.exposure = 0.08
scene.render.resolution_x = 1600
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100

# Render 1: Model 1 (`Nhà Vách Đất Mái Ngói Cổ` — Photo 1 angle, door slightly ajar `12°` to show exact 3-panel door!)
col_mud.hide_render = False
col_main.hide_render = True
col_wing.hide_render = True
door1_obj.rotation_euler = (0.0, 0.0, math.radians(12.0))
cam_m1_front = make_cam("Cam_M1_PhotoMatch", pos=(-1.65, -8.35, 1.62), target=(0.15, 0.0, 1.88), lens=32.0)
scene.camera = cam_m1_front
r_m1 = os.path.join(RENDER_DIR, "nha_dan_1_vach_dat_mai_ngoi.png")
scene.render.filepath = r_m1
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_m1, seed=701)
door1_obj.rotation_euler = (0.0, 0.0, math.radians(84.0))

# Render 2: Model 1 Rear & Gable 360° Reconstruction Proof (`Mặt sau cửa sổ chống & cốt phên tre`)
cam_m1_rear = make_cam("Cam_M1_Rear360", pos=(-5.85, 6.90, 2.05), target=(-0.15, 0.0, 1.82), lens=30.0)
scene.camera = cam_m1_rear
r_m1_back = os.path.join(RENDER_DIR, "nha_dan_1_phuc_dung_mat_sau.png")
scene.render.filepath = r_m1_back
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_m1_back, seed=702)

# Render 3: Model 2 (`Nhà Chính 3 Gian Gạch Vôi Bít Đốc & Cửa Sổ Ván Gỗ` — Photo 2 Main House Reconstruction!)
col_mud.hide_render = True
col_main.hide_render = False
col_wing.hide_render = True
cam_m2 = make_cam("Cam_M2_MainBrick", pos=(-5.20, -8.25, 2.25), target=(0.0, 0.0, 2.02), lens=31.0)
scene.camera = cam_m2
r_m2 = os.path.join(RENDER_DIR, "nha_dan_2_gach_voi_3_gian.png")
scene.render.filepath = r_m2
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_m2, seed=703)

# Render 4: Traditional Courtyard Ensemble (`Nhà Chính 3 Gian + Nhà Ngang Bếp Gạch Cổ` side-by-side in L-layout, pure houses only!)
col_main.hide_render = False
col_wing.hide_render = False
# Offset `col_wing` objects temporarily to courtyard L-wing position `(+5.6, -4.4)` rotated `90°` for ensemble showcase, then restore & save `.blend`!
wing_piv = bpy.data.objects.new("Wing_Showcase_Pivot", None)
link_obj(wing_piv, col_stage)
for o in list(col_wing.objects):
    if o.parent is None:
        o.parent = wing_piv
wing_piv.location = (5.45, -4.55, 0.0)
wing_piv.rotation_euler = (0.0, 0.0, math.radians(-90.0))
bpy.context.view_layer.update()

cam_ensemble = make_cam("Cam_M2_M3_Ensemble", pos=(-6.40, -11.20, 4.35), target=(1.55, -1.65, 1.85), lens=29.0)
scene.camera = cam_ensemble
r_ens = os.path.join(RENDER_DIR, "nha_dan_3_to_hop_nha_ngang_gach_co.png")
scene.render.filepath = r_ens
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_ens, seed=704)

# Arrange all 3 pure houses side-by-side cleanly in `.blend` (`X = -8.5, 0.0, +8.0`) for inspection!
for o in list(col_wing.objects):
    if o.parent == wing_piv:
        o.parent = None
bpy.data.objects.remove(wing_piv, do_unlink=True)
col_mud.hide_render = False
for o in col_mud.objects:
    if o.parent is None:
        o.location.x -= 8.5
for o in col_wing.objects:
    if o.parent is None:
        o.location.x += 8.2

bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print(f"[BMAD Village Houses] Saved Blender 5.2 master file -> {BLEND_OUT}")
print("[BMAD Village Houses] ALL 3 REALITY-GRADE VILLAGE HOUSES BUILT, EXPORTED & RENDERED!")
