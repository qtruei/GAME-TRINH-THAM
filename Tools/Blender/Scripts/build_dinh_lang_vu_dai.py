import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix
import numpy as np

# ==============================================================================
# BLENDER 5.2 AWARD-GRADE PHOTOREALISTIC ("REALITY-GRADE") HERITAGE BUILDER:
# ĐÌNH LÀNG VŨ ĐẠI CỔ — CHỒNG DIÊM 2 TẦNG 8 MÁI ĐAO, BẬC ĐÁ CHẠM RỒNG,
# TẢ HỮU NGHI MÔN VÒM GỖ & PHỤC DỰNG 360° ĐẠI ĐÌNH 5 GIAN - HẬU CUNG
#
# Strict Adherence to User Instructions:
#   - 100% Pure Monumental Architecture ONLY (ZERO trees, palms, grass, bushes, UI).
#   - Front Facade matches 1:1 the historical photograph:
#       * 4-Tier Chiseled Bluestone Retaining Terrace (`Nền đá xanh giật 4 cấp rộng 15.2m`)
#       * 13-Step Imperial Bluestone Staircase flanked by Sculpted Dragon Balustrades
#         (`Đôi thành bậc đá rồng chầu: trụ mây xoắn đỉnh bậc, thân rồng uốn sóng, đầu rồng ngậm ngọc`)
#       * 4 Monolithic Bluestone Veranda Pillars on Lotus Pedestals + 2 Brick Corner Pilasters
#       * Double-Tier 8-Curved-Roof `Chồng Diêm` Pavilion w/ 3-Bay Turned-Baluster Clerestory
#         (`Cổ diêm con tiện gỗ`) & Sculpted `Lưỡng Long Chầu Nguyệt` on the main ridge!
#       * Flanking Openwork `Chữ Vạn` Fretwork Screens & Symmetrical 2-Tier `Mái Đao`
#         Arched Side Gates (`Tả Môn & Hữu Môn` w/ weathered arched wooden doors)
#   - Missing/Obscured Rear & Interior Researched & Reconstructed 360° (`Kiểu chữ Công/Đinh`):
#       * 5-Bay `Tòa Đại Đình` + Projecting Sacred `Hậu Cung` w/ curved `đầu đao` roofs
#       * Giant `Gỗ Lim` Ironwood Columns, `Vì Kèo Chồng Rường`, Raised Council Platforms,
#         Ceremonial Drum (`Trống Đình`), and Incense-Smoked Crimson-Gold `Hương Án` Altar!
#
# Coordinate Convention (Blender -> glTF 2.0 / Three.js):
#   Front (Sân Đình) = -Y (glTF +Z) | Rear (Hậu Cung) = +Y (glTF -Z)
#   Left (Tả Môn)    = -X (glTF -X) | Right (Hữu Môn) = +X (glTF +X)
#   Up               = +Z (glTF +Y, Z = 0.0 at Sân Đình brick level)
# ==============================================================================

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
TEX_DIR = os.path.join(PROJECT_ROOT, "blender", "textures_dinhlang")
RENDER_DIR = os.path.join(PROJECT_ROOT, "blender", "renders")
BLEND_OUT = os.path.join(PROJECT_ROOT, "blender", "dinh_lang_vu_dai_co.blend")
GLB_OUT = os.path.join(PROJECT_ROOT, "wwwroot", "models", "dinh_lang_vu_dai_co.glb")

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

dinh_col = bpy.data.collections.new("DinhLangVuDai_3D")
stage_col = bpy.data.collections.new("SanDinh_AnhSang_Render")
scene.collection.children.link(dinh_col)
scene.collection.children.link(stage_col)


def link_obj(obj, col=dinh_col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ==============================================================================
# 1. 2048x2048 PROCEDURAL HERITAGE PBR TEXTURE SUITE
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
        total += amp * value_noise_2d(shape, base_fx * (2 ** o), base_fy * (2 ** o), seed + o * 31)
        norm += amp
        amp *= persistence
    return total / norm


def height_to_normal_rgb(height_map, strength=6.5):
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


def make_photoreal_pbr(name, albedo_img, rough_img, normal_img, normal_strength=1.35, ao_strength=0.48, specular_lvl=0.22):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = specular_lvl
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
        mix_ao.inputs['A'].default_value = (0.04, 0.042, 0.035, 1.0)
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


print("[BMAD Dinh Lang] Synthesizing 2048x2048 Heritage PBR Materials...")
SZ = 2048
yy, xx = np.meshgrid(
    np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32),
    np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32),
    indexing='ij',
)

# ------------------------------------------------------------------------------
# A) CHISELED WEATHERED BLUESTONE (`Đá xanh Thanh Hóa chạm khắc — bậc thềm, thành rồng & cột đá`)
# Captures pale mineral calcium streaks, dark monsoon soot, moss crevices & chisel marks!
# ------------------------------------------------------------------------------
st_macro = fbm_2d((SZ, SZ), 7, 7, 5, persistence=0.56, seed=101)
st_streaks = fbm_2d((SZ, SZ), 26, 5, 5, persistence=0.58, seed=113)
st_pits = fbm_2d((SZ, SZ), 120, 120, 4, seed=127)
chisel = np.sin((xx * 95.0 + yy * 42.0) * np.pi) * 0.5 + 0.5

stone_base = np.stack([
    0.45 + 0.14 * st_macro - 0.06 * st_pits,
    0.47 + 0.14 * st_macro - 0.06 * st_pits,
    0.46 + 0.13 * st_macro - 0.05 * st_pits,
], axis=-1)

# Pale mineral efflorescence (`vệt vôi khoáng trắng xám trên thành đá & cột đá trong ảnh gốc`)
calc_mask = np.clip(st_streaks * 2.1 - 1.06, 0.0, 0.78)[..., None]
stone_rgb = stone_base * (1.0 - calc_mask * 0.55) + np.array([0.74, 0.75, 0.73]) * (calc_mask * 0.55)

# Dark monsoon soot & damp moss patches (`rêu đen cổ kính trên bậc đá 4 cấp`)
soot_st = np.clip((1.0 - st_macro) * 1.95 - 0.72, 0.0, 0.86)[..., None]
stone_rgb = stone_rgb * (1.0 - soot_st * 0.72) + np.array([0.11, 0.115, 0.105]) * (soot_st * 0.72)
moss_st = np.clip(fbm_2d((SZ, SZ), 18, 18, 5, seed=139) * 2.4 - 1.38, 0.0, 0.75)[..., None]
stone_rgb = stone_rgb * (1.0 - moss_st * 0.52) + np.array([0.14, 0.19, 0.09]) * (moss_st * 0.52)

stone_h = 0.48 * st_macro + 0.36 * st_pits + 0.16 * chisel
stone_r = np.clip(0.76 + 0.16 * st_pits + 0.08 * moss_st[:, :, 0] - 0.10 * calc_mask[:, :, 0], 0.54, 0.98)

mat_bluestone = make_photoreal_pbr(
    "Mat_DaXanhThanhHoaCo",
    save_image("dinh_bluestone_albedo", stone_rgb),
    save_gray_image("dinh_bluestone_rough", stone_r),
    save_image("dinh_bluestone_normal", height_to_normal_rgb(stone_h, strength=6.8), is_data=True),
    normal_strength=1.32,
    ao_strength=0.52,
)

# Brighter pale monolithic column bluestone (`Cột hiên đá xanh xám sáng nổi bật trước tiền đường`)
pillar_stone_rgb = np.clip(stone_rgb * 1.24 + 0.05, 0.0, 0.88)
mat_stone_pillar = make_photoreal_pbr(
    "Mat_CotDaXanhSang",
    save_image("dinh_pillarstone_albedo", pillar_stone_rgb),
    save_gray_image("dinh_pillarstone_rough", np.clip(stone_r - 0.08, 0.48, 0.92)),
    save_image("dinh_pillarstone_normal", height_to_normal_rgb(stone_h, strength=5.5), is_data=True),
    normal_strength=1.18,
    ao_strength=0.44,
)

# ------------------------------------------------------------------------------
# B) 300-YEAR MOTTLED LIMEWASHED MASONRY (`Tường vôi cổ Tả/Hữu Môn loang rêu đen & vàng đất`)
# ------------------------------------------------------------------------------
lw_m = fbm_2d((SZ, SZ), 5, 5, 5, persistence=0.56, seed=201)
lw_str = fbm_2d((SZ, SZ), 30, 4, 5, persistence=0.60, seed=213)
lw_f = fbm_2d((SZ, SZ), 44, 22, 4, seed=223)
lw_g = fbm_2d((SZ, SZ), 120, 120, 4, seed=233)

bk_rows, bk_cols = 34.0, 17.0
ry = yy * bk_rows
ri = np.floor(ry).astype(np.int32)
rf = ry - ri
cf = (xx * bk_cols + (ri % 2) * 0.5) % 1.0
mortar_m = np.clip(np.maximum(1.0 - np.minimum(rf, 1.0 - rf) * 16.0, 1.0 - np.minimum(cf, 1.0 - cf) * 9.5), 0.0, 1.0)
btone = value_noise_2d((SZ, SZ), 34, 68, seed=241)
raw_brick = np.stack([
    0.45 + 0.14 * btone - 0.05 * lw_g,
    0.21 + 0.07 * btone - 0.03 * lw_g,
    0.13 + 0.05 * btone - 0.02 * lw_g,
], axis=-1)
raw_brick = raw_brick * (1.0 - mortar_m[..., None] * 0.72) + np.array([0.40, 0.38, 0.34]) * (mortar_m[..., None] * 0.72)

# Aged ivory + warm ochre patina (`vệt ố vàng nâu trên bệ tường hoa chữ Vạn trong ảnh gốc!`)
lime_col = np.stack([
    0.76 + 0.10 * lw_m - 0.05 * lw_g,
    0.75 + 0.10 * lw_m - 0.05 * lw_g,
    0.70 + 0.09 * lw_m - 0.04 * lw_g,
], axis=-1)
ochre_stain = np.clip(fbm_2d((SZ, SZ), 9, 9, 4, seed=257) * 2.2 - 1.08, 0.0, 0.75)[..., None]
lime_col = lime_col * (1.0 - ochre_stain * 0.55) + np.array([0.52, 0.40, 0.22]) * (ochre_stain * 0.55)

bot_m = np.clip((0.34 - yy) * 2.8, 0.0, 1.0) * np.clip(lw_m * 1.65 - 0.32, 0.0, 1.0)
top_m = np.clip((yy - 0.68) * 2.9, 0.0, 1.0) * np.clip((lw_m * 0.55 + lw_str * 0.45) * 1.80 - 0.30, 0.0, 1.0)
mid_m = np.clip((lw_m * 0.68 + lw_f * 0.32) * 2.22 - 0.98, 0.0, 0.85)
mold_m = np.clip(bot_m + top_m + mid_m, 0.0, 0.90)[..., None]
lime_aged = lime_col * (1.0 - mold_m) + np.array([0.10, 0.105, 0.095]) * mold_m

spall_z = np.clip((0.26 - yy) * 3.2, 0.0, 1.0)
spall_m = np.clip(((fbm_2d((SZ, SZ), 15, 15, 5, seed=269) * 1.36 + 0.35 * spall_z) - 1.11) * 13.0, 0.0, 1.0)
lime_final = lime_aged * (1.0 - spall_m[..., None]) + raw_brick * spall_m[..., None]
lime_h = (1.0 - spall_m) * 0.45 + spall_m * (1.0 - mortar_m) * 0.18 + 0.28 * lw_g

mat_sacred_lime = make_photoreal_pbr(
    "Mat_TuongVoiCoDinhLang",
    save_image("dinh_lime_albedo", lime_final),
    save_gray_image("dinh_lime_rough", np.clip(0.86 + 0.11 * lw_g, 0.68, 0.99)),
    save_image("dinh_lime_normal", height_to_normal_rgb(lime_h, strength=6.8), is_data=True),
    normal_strength=1.32,
    ao_strength=0.48,
)

# ------------------------------------------------------------------------------
# C) EXPOSED ANCIENT RED BRICK (`Trụ gạch chỉ đầu hồi Tiền Tế & nền gạch bát Đại Đình`)
# ------------------------------------------------------------------------------
bk_weath = np.clip(fbm_2d((SZ, SZ), 11, 11, 5, seed=281) * 2.0 - 0.82, 0.0, 0.80)[..., None]
pilaster_brick = raw_brick * (1.0 - bk_weath * 0.55) + np.array([0.14, 0.13, 0.11]) * (bk_weath * 0.55)
mat_pilaster_brick = make_photoreal_pbr(
    "Mat_GachChiTruCo",
    save_image("dinh_brick_albedo", pilaster_brick),
    save_gray_image("dinh_brick_rough", np.clip(0.82 + 0.14 * lw_g, 0.65, 0.98)),
    save_image("dinh_brick_normal", height_to_normal_rgb((1.0 - mortar_m) * 0.68 + 0.32 * lw_g, strength=6.8), is_data=True),
    normal_strength=1.30,
    ao_strength=0.48,
)

# ------------------------------------------------------------------------------
# D) 200-YEAR FISH-SCALE ROOF TILE ATLAS (`Ngói mũi hài cổ phủ địa y xám bạc & rêu nâu — khớp ảnh!`)
# Notice in the photo: sunlit roof slopes have a rich patchwork of terracotta, burnt umber,
# and silvery-white dry lichen crusts!
# ------------------------------------------------------------------------------
tl_z = fbm_2d((SZ, SZ), 5, 5, 5, seed=301)
tl_s = fbm_2d((SZ, SZ), 14, 14, 6, seed=313)
tl_p = fbm_2d((SZ, SZ), 120, 120, 3, seed=329)
tl_lichen = np.clip(fbm_2d((SZ, SZ), 22, 22, 5, seed=341) * 2.55 - 1.44, 0.0, 0.85)[..., None]

t_warm = np.stack([0.54 + 0.14 * tl_z, 0.25 + 0.08 * tl_z, 0.14 + 0.05 * tl_z], axis=-1)
t_dark = np.stack([0.28 + 0.08 * tl_z, 0.15 + 0.05 * tl_z, 0.10 + 0.04 * tl_z], axis=-1)
t_mix = np.clip(fbm_2d((SZ, SZ), 4, 4, 4, seed=353) * 1.85 - 0.42, 0.0, 1.0)[..., None]
tile_col = t_warm * (1.0 - t_mix) + t_dark * t_mix - 0.05 * tl_p[..., None]

soot_t = np.clip(tl_s * 2.35 - 0.98, 0.0, 0.88)[..., None]
tile_col = tile_col * (1.0 - soot_t) + np.array([0.11, 0.10, 0.09]) * soot_t
# Pale silvery-grey dry lichen patches (`địa y trắng xám trên mái ngói cổ trong ảnh mẫu!`)
tile_col = tile_col * (1.0 - tl_lichen * 0.62) + np.array([0.62, 0.61, 0.57]) * (tl_lichen * 0.62)

mat_dinh_tile = make_photoreal_pbr(
    "Mat_NgoiMuiHaiDinhCo",
    save_image("dinh_tile_albedo", tile_col),
    save_gray_image("dinh_tile_rough", np.clip(0.80 + 0.15 * tl_p, 0.64, 0.98)),
    save_image("dinh_tile_normal", height_to_normal_rgb(0.45 * tl_z + 0.55 * tl_p, strength=6.2), is_data=True),
    normal_strength=1.28,
    ao_strength=0.46,
)

# ------------------------------------------------------------------------------
# E) DARK SEASONED IRONWOOD (`Gỗ lim cổ thụ 200 năm — cột cái, cổ diêm con tiện, vì kèo & cửa vòm`)
# ------------------------------------------------------------------------------
wd_g = fbm_2d((SZ, SZ), 110, 8, 5, persistence=0.60, seed=401)
wd_m = fbm_2d((SZ, SZ), 9, 9, 4, seed=419)
plank_s = np.clip(1.0 - np.abs(np.sin(xx * np.pi * 12.0)) * 18.0, 0.0, 1.0)
lim_rgb = np.stack([
    0.16 + 0.10 * wd_g + 0.04 * wd_m,
    0.115 + 0.07 * wd_g + 0.03 * wd_m,
    0.08 + 0.045 * wd_g + 0.02 * wd_m,
], axis=-1)
# Slight silvery-brown sun patina near bottom (`v < 0.28`) for exterior doors
sun_w = np.clip((0.28 - yy) * 2.2, 0.0, 0.72)[..., None] * wd_m[..., None]
lim_rgb = lim_rgb * (1.0 - sun_w * 0.52) + np.array([0.38, 0.34, 0.29]) * (sun_w * 0.52)
lim_rgb *= (1.0 - plank_s[..., None] * 0.45)

mat_ironwood = make_photoreal_pbr(
    "Mat_GoLimDenTramNam",
    save_image("dinh_limwood_albedo", lim_rgb),
    save_gray_image("dinh_limwood_rough", np.clip(0.66 + 0.20 * wd_g, 0.48, 0.92)),
    save_image("dinh_limwood_normal", height_to_normal_rgb(0.65 * wd_g + 0.35 * wd_m - 0.35 * plank_s, strength=5.5), is_data=True),
    normal_strength=1.18,
    ao_strength=0.46,
    specular_lvl=0.28,
)

# ------------------------------------------------------------------------------
# F) SCULPTED RIDGE DRAGON, `ĐẦU ĐAO` & `CHỮ VẠN` MORTAR-CERAMIC PATINA
# ------------------------------------------------------------------------------
dk_mortar = np.clip(stone_rgb * 0.72, 0.06, 0.65)
mat_sculpted_ridge = make_photoreal_pbr(
    "Mat_VuaXamChamRongDauDao",
    save_image("dinh_ridge_albedo", dk_mortar),
    save_gray_image("dinh_ridge_rough", np.clip(stone_r + 0.06, 0.64, 0.99)),
    save_image("dinh_ridge_normal", height_to_normal_rgb(stone_h, strength=7.2), is_data=True),
    normal_strength=1.35,
    ao_strength=0.55,
)

# ------------------------------------------------------------------------------
# G) ANTIQUE INCENSE-SMOKED CRIMSON & TARNISHED GOLD (`Sơn son thếp vàng cổ nội thất Đại Đình`)
# Rich aged vermilion lacquer mottled with antique gold leaf patina (zero repeating cross artifacts!)
# ------------------------------------------------------------------------------
lac_m = fbm_2d((SZ, SZ), 10, 10, 5, seed=501)
lac_fine = fbm_2d((SZ, SZ), 42, 42, 4, seed=519)
gold_patina = np.clip(lac_m * 2.15 - 1.12, 0.0, 0.68)[..., None]
crimson_col = np.stack([
    0.38 + 0.10 * lac_m - 0.04 * lac_fine,
    0.075 + 0.03 * lac_m,
    0.055 + 0.02 * lac_m,
], axis=-1)
gold_col = np.stack([
    0.58 + 0.12 * lac_fine,
    0.43 + 0.09 * lac_fine,
    0.16 + 0.05 * lac_fine,
], axis=-1)
lacquer_rgb = crimson_col * (1.0 - gold_patina * 0.65) + gold_col * (gold_patina * 0.65)
mat_crimson_gold = make_photoreal_pbr(
    "Mat_SonSonThepVangCo",
    save_image("dinh_lacquer_albedo", lacquer_rgb),
    save_gray_image("dinh_lacquer_rough", np.clip(0.54 + 0.20 * lac_fine - 0.12 * gold_patina[:, :, 0], 0.36, 0.86)),
    save_image("dinh_lacquer_normal", height_to_normal_rgb(0.55 * lac_m + 0.45 * lac_fine, strength=4.5), is_data=True),
    normal_strength=1.05,
    ao_strength=0.45,
    specular_lvl=0.32,
)


# ==============================================================================
# 2. MASTER ARCHITECTURAL GEOMETRY HELPERS
# ==============================================================================
def assign_box_uvs(bm, scale=0.42):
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


def assign_wall_uvs(bm, z_min=1.20, wall_h=2.80, uv_scale_x=0.26):
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        for lp in f.loops:
            co = lp.vert.co
            if abs(n.z) > 0.75:
                lp[uv_layer].uv = (co.x * uv_scale_x, co.y * uv_scale_x)
            elif abs(n.y) >= abs(n.x):
                lp[uv_layer].uv = (co.x * uv_scale_x, float(np.clip((co.z - z_min) / max(0.3, wall_h), 0.02, 0.98)))
            else:
                lp[uv_layer].uv = (co.y * uv_scale_x, float(np.clip((co.z - z_min) / max(0.3, wall_h), 0.02, 0.98)))


def add_box(bm, sx, sy, sz, cx, cy, cz, rot_euler=(0.0, 0.0, 0.0), bevel_w=0.0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=verts)
    if any(abs(a) > 1e-5 for a in rot_euler):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot_euler, 'XYZ').to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=verts)
    if bevel_w > 1e-5:
        vset = set(verts)
        edges = [e for e in bm.edges if e.verts[0] in vset and e.verts[1] in vset]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel_w, segments=1, affect='EDGES')


def add_cyl(bm, r_bot, r_top, h, segs, cx, cy, cz, rot_euler=(0.0, 0.0, 0.0)):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r_bot, radius2=r_top, depth=h)
    verts = res['verts']
    if any(abs(a) > 1e-5 for a in rot_euler):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot_euler, 'XYZ').to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=(cx, cy, cz), verts=verts)


def finish_obj(bm, name, mat, col=dinh_col, uv_scale=0.42, is_wall=False, z_min=1.20, wall_h=2.80):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if is_wall:
        assign_wall_uvs(bm, z_min=z_min, wall_h=wall_h, uv_scale_x=uv_scale)
    else:
        assign_box_uvs(bm, scale=uv_scale)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat)
    return link_obj(obj, col)


def build_curved_4hip_roof_with_3d_tiles_and_daudao(
    prefix,
    cx, cy,
    eave_half_x, eave_half_y, z_eave,
    top_half_x, top_half_y, z_top,
    blade_lift=0.88, blade_reach=0.92, blade_thick=0.12,
    tile_courses=12, tile_w=0.22,
    is_closed_ridge=True,
    seed=101
):
    """
    Constructs a majestic Northern Vietnamese concave-curved 4-hipped roof (`Mái đao 4 mái cong vút`):
      1. Concave-curved dark wood underlayment deck + corner flare (`tầu mái & bẩy góc`)
      2. Thousands of individual 3D `ngói mũi hài` fish-scale tiles following the concave curve & corner lift!
      3. 4 Sculpted Sweeping Upturned Sword-Blade `Đầu Đao` Corners + Hip Ribs (`Bờ dải`) + Ridge (`Bờ nóc`)!
    """
    def roof_pt(s_side_x, s_side_y, u, v):
        """
        Parametric surface for a 4-hipped concave curved roof!
        `v` in [0..1] from eave (`0`) to ridge/neck (`1`); `u` in [-1..+1] across slope width.
        """
        hx = eave_half_x * (1.0 - v) + top_half_x * v
        hy = eave_half_y * (1.0 - v) + top_half_y * v
        # Concave catenary sag (`võng lòng thuyền Bắc Bộ`)
        z_base = z_eave + (z_top - z_eave) * (v ** 1.24)
        # Corner upturned flare near `|u| -> 1` and `v -> 0` (`nâng góc tầu đao`)
        corner_fac = (abs(u) ** 2.6) * ((1.0 - v) ** 1.55)
        z_flare = corner_fac * (blade_lift * 0.36)
        if abs(s_side_y) > 0.5:
            return Vector((cx + u * hx, cy + s_side_y * hy, z_base + z_flare))
        else:
            return Vector((cx + s_side_x * hx, cy + u * hy, z_base + z_flare))

    # 1. Dark Timber Roof Deck + Perimeter Fascia (`Tầu mái gỗ lim`)
    bm_dk = bmesh.new()
    nu, nv = 14, 8
    for (sx_f, sy_f, flip_n) in [(0, -1, False), (0, 1, True), (-1, 0, True), (1, 0, False)]:
        grid_v = []
        for iv in range(nv + 1):
            row = []
            vf = iv / nv
            for iu in range(nu + 1):
                uf = -1.0 + 2.0 * (iu / nu)
                p = roof_pt(sx_f, sy_f, uf, vf)
                row.append(bm_dk.verts.new((p.x, p.y, p.z - 0.03)))
            grid_v.append(row)
        for iv in range(nv):
            for iu in range(nu):
                v00, v10 = grid_v[iv][iu], grid_v[iv][iu + 1]
                v11, v01 = grid_v[iv + 1][iu + 1], grid_v[iv + 1][iu]
                try:
                    bm_dk.faces.new((v00, v10, v11, v01) if not flip_n else (v10, v00, v01, v11))
                except ValueError:
                    pass
    finish_obj(bm_dk, f"{prefix}_VanLotMai", mat_ironwood, uv_scale=0.35)

    # 2. Individual 3D Fish-Scale `Ngói Mũi Hài` Tiles across all 4 curved slopes!
    bm_tl = bmesh.new()
    uv_tl = bm_tl.loops.layers.uv.verify()
    rng = random.Random(seed)

    for (sx_f, sy_f) in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
        for ic in range(tile_courses):
            vf = (ic + 0.42) / tile_courses
            vf_lo = max(0.0, (ic - 0.15) / tile_courses)
            vf_hi = min(1.0, (ic + 0.95) / tile_courses)
            p_left = roof_pt(sx_f, sy_f, -0.985, vf)
            p_right = roof_pt(sx_f, sy_f, 0.985, vf)
            span = (p_right - p_left).length
            if span < tile_w * 0.7:
                continue
            ncols = max(1, int(round(span / tile_w)))
            du = 1.97 / ncols
            stagger_u = ((ic % 2) - 0.5) * du * 0.35

            for k in range(ncols):
                uf = -0.985 + (k + 0.5) * du + stagger_u
                if abs(uf) > 0.985:
                    continue
                p_c = roof_pt(sx_f, sy_f, uf, vf)
                p_up = roof_pt(sx_f, sy_f, uf, vf_hi)
                p_dn = roof_pt(sx_f, sy_f, uf, vf_lo)
                p_u1 = roof_pt(sx_f, sy_f, min(1.0, uf + 0.04), vf)
                p_u0 = roof_pt(sx_f, sy_f, max(-1.0, uf - 0.04), vf)

                t_across = (p_u1 - p_u0).normalized()
                t_slope = (p_up - p_dn).normalized()
                n_surf = t_across.cross(t_slope).normalized()
                if n_surf.z < 0:
                    n_surf = -n_surf

                t_len = (p_up - p_dn).length * 1.08
                tw_actual = (span / ncols) * 0.94

                # Authentic `Ngói mũi hài` rounded-tip tapered shingle (`6-vert pentagon extruded thin`)!
                hw = tw_actual * 0.5
                hl = t_len * 0.5
                tip = hl + tw_actual * 0.24
                thk = 0.013

                # Slight imbricated kick so tiles shingle naturally along the curved roof
                s_vec = (t_slope - n_surf * 0.045).normalized()
                n_vec = n_surf

                local_2d = [
                    (-hw, hl),
                    (hw, hl),
                    (hw * 0.94, -hl * 0.55),
                    (0.0, -tip),
                    (-hw * 0.94, -hl * 0.55),
                ]
                center_w = p_c + n_vec * (0.015 + rng.uniform(-0.003, 0.004))
                top_ring = []
                bot_ring = []
                for lx_i, ly_i in local_2d:
                    wp = center_w + t_across * lx_i + s_vec * ly_i
                    top_ring.append(bm_tl.verts.new(wp + n_vec * (thk * 0.5)))
                    bot_ring.append(bm_tl.verts.new(wp - n_vec * (thk * 0.5)))

                u0, v0 = rng.uniform(0.03, 0.80), rng.uniform(0.03, 0.80)
                try:
                    f_top = bm_tl.faces.new(top_ring)
                    for li_k, lp in enumerate(f_top.loops):
                        lp[uv_tl].uv = (u0 + local_2d[li_k][0] * 0.45, v0 + local_2d[li_k][1] * 0.45)
                    bm_tl.faces.new(list(reversed(bot_ring)))
                    for si in range(len(top_ring)):
                        sj = (si + 1) % len(top_ring)
                        fs = bm_tl.faces.new((top_ring[si], top_ring[sj], bot_ring[sj], bot_ring[si]))
                        for lp in fs.loops:
                            lp[uv_tl].uv = (u0 + 0.05, v0 + 0.05)
                except ValueError:
                    pass

    finish_obj(bm_tl, f"{prefix}_NgoiMuiHai3D", mat_dinh_tile, uv_scale=0.5)

    # 3. Sculpted Sweeping `Đầu Đao` Corner Blades (`4 Đầu đao uốn cong vút + Bờ dải + Bờ nóc`)!
    bm_dd = bmesh.new()
    for sx_c in (-1.0, 1.0):
        for sy_c in (-1.0, 1.0):
            # Hip rib (`Bờ dải góc mái`) from neck/ridge corner `(top_half_x, top_half_y, z_top)` down to eave corner
            p_top_c = roof_pt(0, sy_c, sx_c, 1.0)
            p_eave_c = roof_pt(0, sy_c, sx_c, 0.0)
            hip_segs = 8
            for hs in range(hip_segs):
                t0_h = hs / hip_segs
                t1_h = (hs + 1) / hip_segs
                pa = roof_pt(0, sy_c, sx_c, t0_h)
                pb = roof_pt(0, sy_c, sx_c, t1_h)
                pm = 0.5 * (pa + pb) + Vector((0, 0, 0.06))
                seg_v = pb - pa
                yaw_h = math.atan2(seg_v.y, seg_v.x)
                pitch_h = -math.atan2(seg_v.z, math.hypot(seg_v.x, seg_v.y))
                add_box(bm_dd, seg_v.length * 1.06, blade_thick * 0.95, 0.11, pm.x, pm.y, pm.z, rot_euler=(0, pitch_h, yaw_h), bevel_w=0.015)

            # Broad, Regal Crescent-Tail `Đầu Đao` Sweeping Smoothly from Eave Corner!
            dir_out = Vector((sx_c * 0.74, sy_c * 0.68, 0.0)).normalized()
            yaw_d = math.atan2(dir_out.y, dir_out.x)
            blade_segs = 10
            prev_pt = p_eave_c + Vector((0, 0, 0.02))
            for bs in range(1, blade_segs + 1):
                tb = bs / blade_segs
                reach_cur = blade_reach * (tb - 0.18 * (tb ** 3.0))
                lift_cur = blade_lift * (tb ** 1.70)
                cur_pt = p_eave_c + dir_out * reach_cur + Vector((0, 0, 0.02 + lift_cur))
                sv = cur_pt - prev_pt
                sm = 0.5 * (prev_pt + cur_pt)
                pitch_b = -math.atan2(sv.z, math.hypot(sv.x, sv.y))
                w_taper = 1.38 - 0.72 * tb
                h_taper = 1.0 - 0.52 * tb
                add_box(
                    bm_dd,
                    sv.length * 1.18,
                    blade_thick * w_taper,
                    0.24 * h_taper + 0.04,
                    sm.x, sm.y, sm.z,
                    rot_euler=(0.0, pitch_b, yaw_d),
                    bevel_w=0.014,
                )
                prev_pt = cur_pt

            # Curled Tip Volute & Inner `Con Kìm / Guột Mây` Finial on `Đầu Đao`!
            add_cyl(bm_dd, 0.065, 0.065, blade_thick * 0.72, 10, prev_pt.x - dir_out.x * 0.04, prev_pt.y - dir_out.y * 0.04, prev_pt.z + 0.03, rot_euler=(math.pi * 0.5, 0, yaw_d))
            p_scroll = p_eave_c + dir_out * (blade_reach * 0.30) + Vector((0, 0, blade_lift * 0.22 + 0.14))
            add_cyl(bm_dd, 0.095, 0.095, blade_thick * 0.90, 12, p_scroll.x, p_scroll.y, p_scroll.z, rot_euler=(math.pi * 0.5, 0, yaw_d))

    if is_closed_ridge and top_half_x > 0.15:
        # Molded Tiered Ridge Beam (`Bờ nóc đắp gờ hoa chanh`)
        add_box(bm_dd, top_half_x * 2.06, 0.24, 0.18, cx, cy, z_top + 0.07, bevel_w=0.02)
        add_box(bm_dd, top_half_x * 2.10, 0.30, 0.07, cx, cy, z_top + 0.17, bevel_w=0.015)

    finish_obj(bm_dd, f"{prefix}_DauDaoVaBoNoc", mat_sculpted_ridge, uv_scale=0.55)


# ==============================================================================
# 3. BUILD 4-TIER CHISELED BLUESTONE TERRACE & 13-STEP DRAGON STAIRCASE!
# ==============================================================================
print("[BMAD Dinh Lang] Sculpting 4-Tier Bluestone Terrace & 13-Step Imperial Dragon Staircase...")

bm_terr = bmesh.new()
# 4 Grand Stepped Front Retaining Terraces (`X: -7.60 .. +7.60`, split cleanly around center 3.36m staircase!)
# Tier heights: `0.30, 0.60, 0.90, 1.20m` (total platform height = `1.20m`!)
tier_specs = [
    # (z_bot, z_top, y_front, y_back)
    (0.00, 0.30, -7.60, -6.72),
    (0.30, 0.60, -6.72, -5.86),
    (0.60, 0.90, -5.86, -5.02),
    (0.90, 1.20, -5.02, -4.20),
]
for t_idx, (zb, zt, yf, yb) in enumerate(tier_specs):
    th = zt - zb
    td = yb - yf
    yc = 0.5 * (yf + yb)
    zc = 0.5 * (zb + zt)
    # Left & Right wing terraces carved into individual `1.15m` chiseled stone blocks (`mạch đá tảng thật`)!
    for s_side in (-1.0, 1.0):
        x_inner = 1.68
        x_outer = 7.60 - t_idx * 0.08
        n_blocks = 5
        bw = (x_outer - x_inner) / n_blocks
        for bi in range(n_blocks):
            xb = s_side * (x_inner + (bi + 0.5) * bw)
            add_box(bm_terr, bw - 0.004, td + 0.04, th, xb, yc, zc, bevel_w=0.008)

# Main Upper Sacred Bluestone Platform (`Z = 0.00 .. 1.20m`, `Y = -4.22 .. +8.40m`, `X = -7.40 .. +7.40m`)
add_box(bm_terr, 14.80, 9.80, 1.20, 0.0, 0.68, 0.60, bevel_w=0.025)
# Rear Sanctum (`Hậu Cung`) Stone Plinth Extension (`Y = +5.58 .. +8.35m`, `X = -2.45 .. +2.45m`)
add_box(bm_terr, 4.90, 2.85, 1.26, 0.0, 6.95, 0.63, bevel_w=0.025)

# 13 Chiseled Bluestone Ceremonial Steps (`Bậc thềm đá xanh rộng 2.92m` from `Y = -7.92, Z = 0` to `Y = -4.22, Z = 1.20`)!
n_steps = 13
step_rise = 1.20 / n_steps
step_run = (7.92 - 4.22) / n_steps
for si in range(n_steps):
    sz_top = (si + 1) * step_rise
    sy_front = -7.92 + si * step_run
    add_box(
        bm_terr,
        2.94,
        step_run + 0.08,
        sz_top,
        0.0,
        sy_front + (step_run + 0.08) * 0.5,
        sz_top * 0.5,
        bevel_w=0.014,
    )
finish_obj(bm_terr, "Dinh_NenDa4CapVa13BacThem", mat_bluestone, uv_scale=0.38)

# Sculpted Twin Bluestone Dragon Balustrades (`Đôi Thành Bậc Đá Chạm Rồng Chầu` at `X = ±1.60`)!
bm_drag = bmesh.new()
for sx_d in (-1.60, 1.60):
    # Sloped Stone Cheek Wall (`Thành bậc đá nghiêng`)
    slope_len = math.hypot(7.95 - 4.25, 1.20)
    slope_ang = math.atan2(1.20, 7.95 - 4.25)
    add_box(bm_drag, 0.24, slope_len + 0.25, 0.42, sx_d, -6.10, 0.72, rot_euler=(slope_ang, 0, 0), bevel_w=0.018)

    # Top Scrolling Cloud Post (`Trụ mây cuộn tròn đỉnh bậc` at `Y = -4.28, Z = 1.20 .. 1.94` — exact photo match!)
    add_box(bm_drag, 0.30, 0.36, 0.44, sx_d, -4.28, 1.42, bevel_w=0.02)
    add_cyl(bm_drag, 0.21, 0.21, 0.26, 14, sx_d, -4.32, 1.74, rot_euler=(0, math.pi * 0.5, 0))
    add_cyl(bm_drag, 0.12, 0.12, 0.30, 10, sx_d, -4.32, 1.76, rot_euler=(0, math.pi * 0.5, 0))

    # Undulating Sculpted Dragon Body + Dorsal Crest Fins (`Thân rồng uốn sóng dọc sống thành bậc`)!
    n_dseg = 16
    for di in range(n_dseg):
        td0 = di / n_dseg
        td1 = (di + 1) / n_dseg
        tm = 0.5 * (td0 + td1)
        yd = -4.48 - tm * 3.38
        zd = 1.56 - tm * 1.18 + math.sin(tm * math.pi * 3.5) * 0.065
        xd = sx_d + math.sin(tm * math.pi * 3.0) * 0.028 * (1.0 if sx_d > 0 else -1.0)
        r_seg = 0.125 * (1.0 - 0.18 * tm)
        add_cyl(bm_drag, r_seg, r_seg * 0.96, 0.27, 10, xd, yd, zd, rot_euler=(math.pi * 0.5 + slope_ang, 0, 0))
        # Sculpted dorsal fin scale (`Vây lưng rồng đá`)
        add_box(bm_drag, 0.05, 0.12, 0.11, xd, yd, zd + r_seg * 0.85, rot_euler=(slope_ang + 0.3, 0, 0), bevel_w=0.008)

    # Sculpted Stone Dragon Head Ngậm Ngọc at Stair Foot (`Đầu rồng đá chầu uy nghi ở chân bậc Y = -8.16`)!
    add_box(bm_drag, 0.40, 0.62, 0.16, sx_d, -8.14, 0.08, bevel_w=0.02)          # Lotus foot pedestal
    add_box(bm_drag, 0.34, 0.46, 0.28, sx_d, -8.06, 0.29, bevel_w=0.025)         # Cranium & jaw base
    add_box(bm_drag, 0.28, 0.34, 0.14, sx_d, -8.30, 0.38, rot_euler=(-0.22, 0, 0), bevel_w=0.02)  # Upturned upper snout
    add_box(bm_drag, 0.24, 0.28, 0.09, sx_d, -8.26, 0.20, rot_euler=(0.15, 0, 0), bevel_w=0.015)  # Open lower jaw
    add_cyl(bm_drag, 0.075, 0.075, 0.14, 10, sx_d, -8.26, 0.29, rot_euler=(0, math.pi * 0.5, 0))  # Sacred pearl in mouth!
    # Swept-back Dragon Horns & Flowing Stone Mane (`Sừng & bờm rồng đá bay ngược`)
    for s_h in (-0.09, 0.09):
        add_box(bm_drag, 0.06, 0.34, 0.07, sx_d + s_h, -7.94, 0.48, rot_euler=(0.38, 0, s_h * 1.5), bevel_w=0.01)
finish_obj(bm_drag, "Dinh_ThanhBacRongDaChau", mat_bluestone, uv_scale=0.55)

# Terracotta `Gạch Bát` Ceremonial Floor across `Tiền Tế` & `Đại Đình` (`Z = 1.20..1.23`)
bm_flr = bmesh.new()
add_box(bm_flr, 9.20, 9.60, 0.04, 0.0, 0.70, 1.21)
add_box(bm_flr, 4.40, 2.60, 0.05, 0.0, 6.90, 1.27)
finish_obj(bm_flr, "Dinh_NenGachBatDaiDinh", mat_pilaster_brick, uv_scale=0.45)


# ==============================================================================
# 4. BUILD `TIỀN TẾ CHỒNG DIÊM 2 TẦNG 8 MÁI ĐAO` + `LƯỠNG LONG CHẦU NGUYỆT`!
# ==============================================================================
print("[BMAD Dinh Lang] Building Tien Te Chong Diem 2 Tang 8 Mai Dao & Luong Long Chau Nguyet...")

# 4A. 4 Monolithic Pale Bluestone Front Veranda Pillars (`Cột hiên đá xanh nguyên khối` at `Y = -3.88`)
bm_spil = bmesh.new()
front_pillar_xs = [-3.35, -1.18, 1.18, 3.35]
for px in front_pillar_xs:
    # Carved Lotus Stone Base (`Chân tảng đá chạm cánh sen cổ bồng`)
    add_box(bm_spil, 0.54, 0.54, 0.14, px, -3.88, 1.27, bevel_w=0.02)
    add_cyl(bm_spil, 0.26, 0.21, 0.16, 8, px, -3.88, 1.42)
    # Monolithic Chamfered Square Stone Shaft (`Thân cột đá xanh nguyên khối cao 2.42m`)
    add_box(bm_spil, 0.31, 0.31, 2.42, px, -3.88, 2.71, bevel_w=0.035)
    # Molded Stone Capital (`Đấu kê đầu cột đá`)
    add_box(bm_spil, 0.42, 0.42, 0.14, px, -3.88, 3.98, bevel_w=0.02)
finish_obj(bm_spil, "Dinh_CotHienDaXanhNguyenKhoi", mat_stone_pillar, uv_scale=0.45)

# 4B. 2 Outer Weathered Red-Brick Corner Pilasters (`Trụ gạch chỉ cổ đầu hồi Tiền Tế` at `X = ±4.38, Y = -3.92`)
bm_bpil = bmesh.new()
for sx_p in (-4.38, 4.38):
    add_box(bm_bpil, 0.56, 0.56, 0.22, sx_p, -3.92, 1.31, bevel_w=0.015)
    add_box(bm_bpil, 0.46, 0.46, 2.52, sx_p, -3.92, 2.68, bevel_w=0.015)
    add_box(bm_bpil, 0.58, 0.58, 0.18, sx_p, -3.92, 4.02, bevel_w=0.015)
finish_obj(bm_bpil, "Dinh_TruGachChiDauHoi", mat_pilaster_brick, uv_scale=0.52)

# Short Limewashed Cheek Walls behind Brick Pilasters (`X = ±4.38, Y = -3.92 .. -1.65`)
bm_tw = bmesh.new()
for sx_w in (-4.38, 4.38):
    add_box(bm_tw, 0.30, 2.35, 2.78, sx_w, -2.75, 2.59, bevel_w=0.01)
finish_obj(bm_tw, "Dinh_TuongNachTienTe", mat_sacred_lime, is_wall=True, z_min=1.20, wall_h=2.80)

# 4C. `Tiền Tế` Inner Ironwood Colonnade, Carved Eave Brackets (`Bẩy hiên`), Side `Cửa Bức Bàn`
#     & Upper `Cổ Diêm` 3-Bay Turned Wooden Baluster Clerestory!
bm_tt_wood = bmesh.new()
# Inner row of 6 massive `Gỗ Lim` columns (`Y = -2.05` & `Y = -0.55`) — Center 3 bays wide open (`|X| < 2.25` -> `2.12m` center bay!)
for ry_p in (-2.15, -0.45):
    for px in [-3.35, -1.18, 1.18, 3.35]:
        add_cyl(bm_tt_wood, 0.19, 0.175, 3.55, 14, px, ry_p, 3.00)
# Stone lotus bases for inner columns (added to bluestone mesh below)
bm_in_bases = bmesh.new()
for ry_p in (-2.15, -0.45):
    for px in [-3.35, -1.18, 1.18, 3.35]:
        add_cyl(bm_in_bases, 0.25, 0.20, 0.16, 10, px, ry_p, 1.28)
finish_obj(bm_in_bases, "Dinh_ChanTangDaCotTrong", mat_bluestone, uv_scale=0.5)

# Eave Purlin Beam & Slanted `Kẻ Hiên` Brackets above Stone Pillars
add_box(bm_tt_wood, 8.95, 0.18, 0.20, 0.0, -3.88, 4.12, bevel_w=0.01)
for px in front_pillar_xs:
    add_box(bm_tt_wood, 0.15, 1.45, 0.22, px, -3.45, 4.15, rot_euler=(math.radians(22), 0, 0), bevel_w=0.01)

# Outer Side-Bay `Cửa Bức Bàn` & Barred Windows (`|X| = 3.35 .. 4.30` at `Y = -2.15`), keeping 3 center bays open!
for s_sd in (-1.0, 1.0):
    add_box(bm_tt_wood, 0.96, 0.08, 2.55, s_sd * 3.86, -2.15, 2.48, bevel_w=0.008)
    for bz_p in (1.85, 2.65):
        add_box(bm_tt_wood, 0.88, 0.12, 0.07, s_sd * 3.86, -2.15, bz_p)

# Upper 3-Bay Clerestory Neck (`Cổ Diêm Chấn Song Con Tiện Gỗ` at `Z = 4.92 .. 5.76`, `Y_front = -2.88`, `X: -3.38..+3.38`)!
# Front, Rear, Left & Right Clerestory Frames + 38 Turned Wooden Balusters (`Con tiện gỗ đều tăm tắp như ảnh gốc!`)
for cy_cd in (-2.86, -1.14):
    add_box(bm_tt_wood, 6.86, 0.16, 0.14, 0.0, cy_cd, 4.96, bevel_w=0.008)
    add_box(bm_tt_wood, 6.86, 0.18, 0.16, 0.0, cy_cd, 5.72, bevel_w=0.008)
    for px_c in [-3.35, -1.18, 1.18, 3.35]:
        add_box(bm_tt_wood, 0.18, 0.18, 0.78, px_c, cy_cd, 5.34, bevel_w=0.008)
    # Turned wooden balusters across all 3 clerestory bays!
    for bay_x0, bay_x1, n_bal in [(-3.18, -1.35, 11), (-1.00, 1.00, 13), (1.35, 3.18, 11)]:
        for bx_i in np.linspace(bay_x0, bay_x1, n_bal):
            add_cyl(bm_tt_wood, 0.026, 0.022, 0.64, 8, float(bx_i), cy_cd, 5.34)
            add_cyl(bm_tt_wood, 0.038, 0.038, 0.14, 8, float(bx_i), cy_cd, 5.34)  # Turned belly bead!

for cx_cd in (-3.35, 3.35):
    add_box(bm_tt_wood, 0.16, 1.82, 0.14, cx_cd, -2.00, 4.96)
    add_box(bm_tt_wood, 0.16, 1.82, 0.16, cx_cd, -2.00, 5.72)
    for by_i in np.linspace(-2.68, -1.32, 8):
        add_cyl(bm_tt_wood, 0.025, 0.025, 0.64, 8, cx_cd, float(by_i), 5.34)
finish_obj(bm_tt_wood, "Dinh_KhungGoTienTeVaCoDiem", mat_ironwood, uv_scale=0.52)

# 4D. Lower Tier & Upper Tier Curved `Chồng Diêm` 8-Blade Roofs (`2 Tầng 8 Mái Đao Cong Vút`)!
build_curved_4hip_roof_with_3d_tiles_and_daudao(
    prefix="Dinh_TienTe_MaiDuoi",
    cx=0.0, cy=-2.00,
    eave_half_x=4.88, eave_half_y=2.66, z_eave=3.98,
    top_half_x=3.42, top_half_y=0.92, z_top=4.96,
    blade_lift=0.60, blade_reach=0.80, blade_thick=0.14,
    tile_courses=10, tile_w=0.21,
    is_closed_ridge=False,
    seed=401,
)

build_curved_4hip_roof_with_3d_tiles_and_daudao(
    prefix="Dinh_TienTe_MaiTren",
    cx=0.0, cy=-2.00,
    eave_half_x=4.15, eave_half_y=1.68, z_eave=5.62,
    top_half_x=2.45, top_half_y=0.08, z_top=6.96,
    blade_lift=0.58, blade_reach=0.76, blade_thick=0.13,
    tile_courses=10, tile_w=0.20,
    is_closed_ridge=True,
    seed=402,
)

# 4E. Sculpted `Lưỡng Long Chầu Nguyệt` (Two Openwork Sinuous Dragons Flanking Sacred Flaming Pearl) on Upper Ridge!
bm_ll = bmesh.new()
rz_base = 7.18
ry_c = -2.00
# Sculpted Cloud-Lotus Base + Concentric Sacred Pearl (`Mặt Nguyệt Hỏa Châu` at `X = 0`)
add_box(bm_ll, 0.48, 0.18, 0.12, 0.0, ry_c, rz_base + 0.05, bevel_w=0.015)
add_cyl(bm_ll, 0.21, 0.21, 0.07, 18, 0.0, ry_c, rz_base + 0.29, rot_euler=(math.pi * 0.5, 0, 0))
add_cyl(bm_ll, 0.12, 0.12, 0.10, 14, 0.0, ry_c, rz_base + 0.29, rot_euler=(math.pi * 0.5, 0, 0))
# Sculpted Sinuous Cloud-Flame Finial Halo (`Vầng mây lửa chụm đỉnh nhọn uyển chuyển như ảnh gốc!`)
for fi, (fx_o, fz_o, f_sc, f_ang) in enumerate([
    (0.0, 0.55, 0.18, 0.0),
    (-0.14, 0.46, 0.14, -0.35),
    (0.14, 0.46, 0.14, 0.35),
    (-0.24, 0.32, 0.12, -0.65),
    (0.24, 0.32, 0.12, 0.65),
]):
    add_cyl(bm_ll, f_sc * 0.42, 0.012, f_sc * 1.45, 8, fx_o, ry_c, rz_base + fz_o, rot_euler=(0, f_ang, 0))

# Left & Right Continuous S-Wave Openwork Ridge Dragons (`Đôi rồng uốn 3 khúc mây chầu mặt nguyệt`)!
for s_dr in (-1.0, 1.0):
    # Reared Dragon Head, Snout & Mane (`|X| = 0.46..0.64`)
    add_cyl(bm_ll, 0.10, 0.075, 0.24, 10, s_dr * 0.54, ry_c, rz_base + 0.26, rot_euler=(0, -s_dr * 0.95, 0))
    add_box(bm_ll, 0.18, 0.09, 0.065, s_dr * 0.40, ry_c, rz_base + 0.33, rot_euler=(0, s_dr * 0.28, 0), bevel_w=0.01)
    add_box(bm_ll, 0.15, 0.08, 0.05, s_dr * 0.41, ry_c, rz_base + 0.23, rot_euler=(0, -s_dr * 0.20, 0), bevel_w=0.008)
    # 22 Continuous Overlapping Body Segments + Dorsal Crest Scales (`Uốn lượn mềm mại liên tục!`)
    prev_dp = Vector((s_dr * 0.58, ry_c, rz_base + 0.24))
    for si_d in range(1, 23):
        td = si_d / 22.0
        dx_p = s_dr * (0.58 + td * 1.62)
        dz_p = rz_base + 0.15 + math.sin(td * math.pi * 3.2) * 0.11 * (1.0 - 0.25 * td) + 0.08 * (1.0 - td)
        cur_dp = Vector((dx_p, ry_c, dz_p))
        seg_d = cur_dp - prev_dp
        mid_d = 0.5 * (prev_dp + cur_dp)
        pitch_d = math.atan2(seg_d.x, seg_d.z)
        r_body = 0.072 * (1.0 - 0.38 * td)
        add_cyl(bm_ll, r_body, r_body * 0.95, seg_d.length * 1.28, 10, mid_d.x, mid_d.y, mid_d.z, rot_euler=(0, pitch_d, 0))
        if si_d % 2 == 1:
            add_box(bm_ll, 0.055, 0.035, 0.08, mid_d.x, ry_c, mid_d.z + r_body * 0.95, bevel_w=0.006)
        if si_d in (5, 12, 19):
            add_box(bm_ll, 0.055, 0.08, max(0.06, dz_p - rz_base), dx_p, ry_c, 0.5 * (rz_base + dz_p))
        prev_dp = cur_dp
    # Ridge-end `Con Kìm` curled cloud tail (`|X| = 2.38`)
    add_cyl(bm_ll, 0.11, 0.04, 0.34, 10, s_dr * 2.36, ry_c, rz_base + 0.22, rot_euler=(0, s_dr * 0.42, 0))
    add_cyl(bm_ll, 0.075, 0.075, 0.12, 10, s_dr * 2.44, ry_c, rz_base + 0.36, rot_euler=(math.pi * 0.5, 0, 0))
finish_obj(bm_ll, "Dinh_LuongLongChauNguyet", mat_sculpted_ridge, uv_scale=0.65)


# ==============================================================================
# 5. FLANKING `CHỮ VẠN` LATTICE SCREENS & 2-TIER `MÁI ĐAO` ARCHED SIDE GATES (`TẢ / HỮU MÔN`)
# ==============================================================================
print("[BMAD Dinh Lang] Building Flanking Chu Van Lattice Screens & 2-Tier Arched Side Gates (Ta/Huu Mon)...")

for s_gate, g_tag in [(-1.0, "TaMon"), (1.0, "HuuMon")]:
    # 5A. Connecting `Chữ Vạn` Openwork Lattice Wall (`X = ±5.18`, `Y = -3.88`, `Z = 1.20..3.48`)
    bm_lw = bmesh.new()
    xc_l = s_gate * 5.18
    # Lower dado wall (`Z = 1.20..2.12`), upper cornice (`Z = 3.12..3.52`), side stiles
    add_box(bm_lw, 1.32, 0.30, 0.92, xc_l, -3.88, 1.66, bevel_w=0.012)
    add_box(bm_lw, 1.38, 0.36, 0.36, xc_l, -3.88, 3.30, bevel_w=0.015)
    add_box(bm_lw, 0.22, 0.30, 1.04, xc_l - 0.55, -3.88, 2.62)
    add_box(bm_lw, 0.22, 0.30, 1.04, xc_l + 0.55, -3.88, 2.62)

    # Side Gate Arched Masonry Pavilion (`Tả Môn / Hữu Môn` at `X = ±6.52`, `Y = -3.88`, ZERO coplanar Z-fighting!)
    xc_g = s_gate * 6.52
    # Left & Right Gate Piers (`Z = 1.20 .. 2.84`, stopping cleanly below the upper spandrel!)
    add_box(bm_lw, 0.38, 0.60, 1.64, xc_g - 0.59, -3.88, 2.02, bevel_w=0.012)
    add_box(bm_lw, 0.38, 0.60, 1.64, xc_g + 0.59, -3.88, 2.02, bevel_w=0.012)
    # Arch Spandrel Cheeks (`Z = 2.44 .. 2.84` outside the R=0.40m arch) & Solid Upper Frieze (`Z = 2.84 .. 3.66`)
    add_box(bm_lw, 1.56, 0.60, 0.82, xc_g, -3.88, 3.25, bevel_w=0.014)
    # Recessed Rectangular Plaque Frame Molding (`proud `sy = 0.66` so zero Z-fighting!`)
    add_box(bm_lw, 1.06, 0.67, 0.055, xc_g, -3.88, 3.48)
    add_box(bm_lw, 1.06, 0.67, 0.055, xc_g, -3.88, 3.06)
    add_box(bm_lw, 0.055, 0.67, 0.44, xc_g - 0.50, -3.88, 3.27)
    add_box(bm_lw, 0.055, 0.67, 0.44, xc_g + 0.50, -3.88, 3.27)
    # Courtyard Wing Enclosing Wall (`starts cleanly at `Y = -3.52` behind the gate pier!`)
    add_box(bm_lw, 0.28, 8.95, 2.38, s_gate * 6.95, 0.96, 2.39, bevel_w=0.012)
    finish_obj(bm_lw, f"Dinh_{g_tag}_TuongVoiCo", mat_sacred_lime, is_wall=True, z_min=1.20, wall_h=2.60)

    # 5B. Intricate 3D `Chữ Vạn / Hoa Gió` Fretwork Bars + Proud Stone Arch Ring (`zero overlap!`)
    bm_fr = bmesh.new()
    for ai in range(9):
        ang = math.pi * (ai + 0.5) / 9.0
        ax = xc_g + math.cos(ang) * 0.44
        az = 2.42 + math.sin(ang) * 0.44
        add_box(bm_fr, 0.16, 0.66, 0.14, ax, -3.88, az, rot_euler=(0, ang - math.pi * 0.5, 0), bevel_w=0.008)
    for gz in np.linspace(2.24, 3.00, 5):
        add_box(bm_fr, 0.90, 0.08, 0.036, xc_l, -3.88, float(gz))
    for gx_f in np.linspace(xc_l - 0.36, xc_l + 0.36, 5):
        add_box(bm_fr, 0.036, 0.08, 0.92, float(gx_f), -3.88, 2.62)
    for ox in (-0.18, 0.18):
        for oz in (-0.19, 0.19):
            add_box(bm_fr, 0.18, 0.10, 0.048, xc_l + ox, -3.88, 2.62 + oz)
            add_box(bm_fr, 0.048, 0.10, 0.18, xc_l + ox, -3.88, 2.62 + oz)
    finish_obj(bm_fr, f"Dinh_{g_tag}_OThongPhongChuVan", mat_sculpted_ridge, uv_scale=0.8)

    # 5C. Weathered Two-Leaf Arched Wooden Plank Door (`clean vertical planks cut to arch curve, zero Z-fighting!`)
    bm_gd = bmesh.new()
    for p_idx, px_off in enumerate(np.linspace(-0.35, 0.35, 6)):
        arch_h = 1.22 + math.sqrt(max(0.0, 0.41 * 0.41 - px_off * px_off))
        add_box(bm_gd, 0.128, 0.06, arch_h, xc_g + float(px_off), -3.88, 1.20 + arch_h * 0.5, bevel_w=0.004)
    finish_obj(bm_gd, f"Dinh_{g_tag}_CuaGoVom", mat_ironwood, uv_scale=0.55)

    # 5D. Miniature 2-Tier `Chồng Diêm Mái Đao` Pavilion Roof atop `Tả/Hữu Môn` (`Z = 3.66 .. 5.08`)!
    build_curved_4hip_roof_with_3d_tiles_and_daudao(
        prefix=f"Dinh_{g_tag}_MaiDuoi",
        cx=xc_g, cy=-3.88,
        eave_half_x=1.18, eave_half_y=0.78, z_eave=3.64,
        top_half_x=0.72, top_half_y=0.36, z_top=4.12,
        blade_lift=0.34, blade_reach=0.42, blade_thick=0.085,
        tile_courses=5, tile_w=0.18,
        is_closed_ridge=False,
        seed=500 + (1 if s_gate < 0 else 2),
    )
    bm_gn = bmesh.new()
    add_box(bm_gn, 1.32, 0.64, 0.36, xc_g, -3.88, 4.26, bevel_w=0.01)
    finish_obj(bm_gn, f"Dinh_{g_tag}_CoDiem", mat_sacred_lime, is_wall=True, z_min=4.05, wall_h=0.45)

    build_curved_4hip_roof_with_3d_tiles_and_daudao(
        prefix=f"Dinh_{g_tag}_MaiTren",
        cx=xc_g, cy=-3.88,
        eave_half_x=0.98, eave_half_y=0.62, z_eave=4.42,
        top_half_x=0.52, top_half_y=0.06, z_top=5.04,
        blade_lift=0.32, blade_reach=0.40, blade_thick=0.08,
        tile_courses=5, tile_w=0.17,
        is_closed_ridge=True,
        seed=510 + (1 if s_gate < 0 else 2),
    )


# ==============================================================================
# 6. 360° HISTORICAL RECONSTRUCTION: 5-BAY `ĐẠI ĐÌNH` (`Y = -0.35..+5.55`) & `HẬU CUNG` (`Y = +5.55..+8.25`)
#    Walkable Grand Sacred Hall w/ Giant `Gỗ Lim` Pillars, Council Platforms, Drum & Altar!
# ==============================================================================
print("[BMAD Dinh Lang] Reconstructing 360° 5-Bay Dai Dinh, Sacred Hau Cung & Ceremonial Interior...")

# 6A. `Đại Đình` Side & Rear Limewashed Masonry Walls (`X = ±5.35`, `Y = -0.35..+5.55`, leaving `Hậu Cung` entrance in rear center!)
bm_dd_wall = bmesh.new()
# Left & Right `Đại Đình` Side Walls w/ Shuttered Window Openings (`Y: +1.65..+3.35, Z: 2.25..3.25`)
for sx_dw in (-5.35, 5.35):
    add_box(bm_dd_wall, 0.32, 5.95, 1.06, sx_dw, 2.60, 1.73, bevel_w=0.012)  # Below window
    add_box(bm_dd_wall, 0.32, 5.95, 0.92, sx_dw, 2.60, 3.71, bevel_w=0.012)  # Above window
    add_box(bm_dd_wall, 0.32, 2.02, 1.02, sx_dw, 0.64, 2.75)                 # Front side pier
    add_box(bm_dd_wall, 0.32, 2.22, 1.02, sx_dw, 4.46, 2.75)                 # Rear side pier

# Front Cheek Walls closing gap between `Tiền Tế` (`±4.38`) and `Đại Đình` (`±5.35`) at `Y = -0.35`
for sx_fc in (-4.88, 4.88):
    add_box(bm_dd_wall, 1.15, 0.32, 2.95, sx_fc, -0.35, 2.68, bevel_w=0.012)

# Rear `Đại Đình` Wall (`Y = +5.45`), flanking the `Hậu Cung` Sanctuary Arch (`|X| = 2.05 .. 5.50`)
for sx_rw in (-3.78, 3.78):
    add_box(bm_dd_wall, 3.45, 0.32, 2.98, sx_rw, 5.45, 2.69, bevel_w=0.012)

# Sacred Rear `Hậu Cung` Enclosed Walls (`X = ±2.18, Y = +5.45..+8.15`, Rear Wall `Y = +8.15`)
add_box(bm_dd_wall, 0.32, 2.75, 2.86, -2.18, 6.80, 2.68, bevel_w=0.012)
add_box(bm_dd_wall, 0.32, 2.75, 2.86, 2.18, 6.80, 2.68, bevel_w=0.012)
add_box(bm_dd_wall, 4.68, 0.34, 2.86, 0.0, 8.15, 2.68, bevel_w=0.012)
finish_obj(bm_dd_wall, "Dinh_TuongDaiDinhVaHauCung", mat_sacred_lime, is_wall=True, z_min=1.20, wall_h=3.00)

# 6B. `Đại Đình` Giant `Gỗ Lim` Columns, `Vì Kèo Chồng Rường`, Side Window Bars/Shutters & Raised Council Platforms!
bm_dd_wood = bmesh.new()
bm_dd_bases = bmesh.new()

# 4 rows of massive interior columns (`X = -3.55, -1.55, +1.55, +3.55` across `Y = +1.45, +3.65`)
# All trusses & purlins strictly contained inside the `Đại Đình` roof volume (ZERO exterior roof protrusion!)
for yd_col in (1.45, 3.65):
    for xd_col in (-3.55, -1.55, 1.55, 3.55):
        r_c = 0.22 if abs(xd_col) < 2.0 else 0.18
        h_c = 3.55 if abs(xd_col) < 2.0 else 2.85
        add_cyl(bm_dd_wood, r_c, r_c * 0.92, h_c, 16, xd_col, yd_col, 1.25 + h_c * 0.5)
        add_cyl(bm_dd_bases, r_c + 0.07, r_c + 0.02, 0.18, 10, xd_col, yd_col, 1.29)

# Transverse `Câu Đầu` Tie Beams running front-to-back (`Y = 1.35..3.75`) safely inside roof vault!
for xd_tr in (-3.55, -1.55, 1.55, 3.55):
    z_tr = 4.65 if abs(xd_tr) < 2.0 else 3.98
    add_box(bm_dd_wood, 0.18, 2.55, 0.22, xd_tr, 2.55, z_tr, bevel_w=0.01)

# Longitudinal Purlins (`Hoành Đại Đình`, strictly inside hipped roof envelope!)
for xp_d, span_y_p, zp_d in [
    (-3.2, 3.60, 4.18),
    (-1.6, 2.60, 4.88),
    (0.0, 2.10, 5.55),
    (1.6, 2.60, 4.88),
    (3.2, 3.60, 4.18),
]:
    add_box(bm_dd_wood, 7.20, 0.11, 0.11, 0.0, 2.55 + xp_d * 0.35, zp_d)

# Raised Wooden Village Council Platforms (`Sàn gỗ đình làng hai gian bên` at `X = ±3.45, Y = +2.55, Z = 1.56`)!
for sx_pl in (-3.45, 3.45):
    add_box(bm_dd_wood, 2.85, 4.10, 0.08, sx_pl, 2.55, 1.56, bevel_w=0.01)
    add_box(bm_dd_wood, 2.80, 4.02, 0.30, sx_pl, 2.55, 1.37)

# Side Window Wooden Bars & Open Shutters (`X = ±5.35, Y = +1.65..+3.35`)
for sx_win in (-5.35, 5.35):
    for wy_b in np.linspace(1.82, 3.18, 7):
        add_cyl(bm_dd_wood, 0.018, 0.018, 0.98, 6, sx_win, float(wy_b), 2.75)
    sgn_w = -1.0 if sx_win < 0 else 1.0
    add_box(bm_dd_wood, 0.045, 0.82, 0.96, sx_win + sgn_w * 0.19, 1.22, 2.75, bevel_w=0.005)
    add_box(bm_dd_wood, 0.045, 0.82, 0.96, sx_win + sgn_w * 0.19, 3.88, 2.75, bevel_w=0.005)

# Sacred `Hậu Cung` Carved Sanctuary Doors (`Cửa cấm Hậu Cung` at `Y = +5.45, X: -1.85..+1.85`)
add_box(bm_dd_wood, 3.90, 0.22, 0.18, 0.0, 5.45, 3.85, bevel_w=0.01)
for xd_hc in (-1.35, -0.45, 0.45, 1.35):
    add_box(bm_dd_wood, 0.86, 0.06, 2.52, xd_hc, 5.45, 2.52, bevel_w=0.008)

finish_obj(bm_dd_wood, "Dinh_CotGoLimViKeoSanDinh", mat_ironwood, uv_scale=0.45)
finish_obj(bm_dd_bases, "Dinh_ChanTangDaDaiDinh", mat_bluestone, uv_scale=0.5)

# 6C. Interior Antique Crimson & Tarnished Gold Sacred Furnishings (`Hoành Phi`, `Hương Án` & `Trống Cái Đình Làng`)!
bm_sac = bmesh.new()
# Overhead `Hoành Phi` Plaque (`X = 0, Y = +3.58, Z = 4.35`, tilted slightly forward toward visitors!)
add_box(bm_sac, 2.85, 0.12, 0.88, 0.0, 3.55, 4.32, rot_euler=(math.radians(14), 0, 0), bevel_w=0.015)
# Carved `Hương Án` Ceremonial Altar (`X = 0, Y = +4.55, Z = 1.23 .. 2.38`)
add_box(bm_sac, 2.28, 1.06, 0.12, 0.0, 4.55, 2.32, bevel_w=0.015)
add_box(bm_sac, 2.08, 0.88, 0.82, 0.0, 4.55, 1.85, bevel_w=0.015)
for lx_a in (-0.98, 0.98):
    for ly_a in (4.12, 4.98):
        add_box(bm_sac, 0.14, 0.14, 1.05, lx_a, ly_a, 1.75, bevel_w=0.01)
# Incense Urn (`Đỉnh thờ`) + Pair of Candlesticks (`Đôi chân nến`) on `Hương Án`
add_cyl(bm_sac, 0.18, 0.22, 0.36, 12, 0.0, 4.55, 2.58)
add_cyl(bm_sac, 0.14, 0.04, 0.18, 10, 0.0, 4.55, 2.85)
for cx_cn in (-0.68, 0.68):
    add_cyl(bm_sac, 0.11, 0.04, 0.48, 10, cx_cn, 4.55, 2.62)

# Ceremonial Village Drum (`Trống Cái Đình Làng Vũ Đại` at `X = +2.35, Y = +0.85, Z = 2.15`)!
add_cyl(bm_sac, 0.48, 0.54, 1.08, 18, 2.35, 0.85, 2.28, rot_euler=(math.pi * 0.5, 0, math.radians(-18)))
add_box(bm_sac, 0.88, 1.16, 0.08, 2.35, 0.85, 1.66, rot_euler=(0, 0, math.radians(-18)))
for dx_s in (-0.36, 0.36):
    for dy_s in (-0.46, 0.46):
        add_box(bm_sac, 0.08, 0.08, 0.52, 2.35 + dx_s, 0.85 + dy_s, 1.84)
finish_obj(bm_sac, "Dinh_HuongAnHoanhPhiTrongCai", mat_crimson_gold, uv_scale=0.45)

# 6D. Grand Curved Roofs over `5-Bay Đại Đình` (`Z = 3.98 .. 6.52`) & `Hậu Cung` (`Z = 3.88 .. 5.45`)!
build_curved_4hip_roof_with_3d_tiles_and_daudao(
    prefix="Dinh_DaiBai5Gian",
    cx=0.0, cy=2.60,
    eave_half_x=6.12, eave_half_y=3.52, z_eave=3.96,
    top_half_x=3.85, top_half_y=0.08, z_top=6.48,
    blade_lift=0.62, blade_reach=0.82, blade_thick=0.15,
    tile_courses=13, tile_w=0.22,
    is_closed_ridge=True,
    seed=601,
)

build_curved_4hip_roof_with_3d_tiles_and_daudao(
    prefix="Dinh_HauCung",
    cx=0.0, cy=6.85,
    eave_half_x=2.82, eave_half_y=1.82, z_eave=3.86,
    top_half_x=0.08, top_half_y=0.82, z_top=5.38,
    blade_lift=0.46, blade_reach=0.60, blade_thick=0.12,
    tile_courses=8, tile_w=0.20,
    is_closed_ridge=True,
    seed=602,
)


# ==============================================================================
# 7. EXPORT PURE MONUMENTAL `.GLB` FOR THREE.JS (`wwwroot/models/dinh_lang_vu_dai_co.glb`)
# ==============================================================================
def export_dinh_glb():
    temp_mats = {}

    def get_gltf_mat(orig_mat):
        if orig_mat.name in temp_mats:
            return temp_mats[orig_mat.name]
        m_copy = orig_mat.copy()
        m_copy.name = f"GLTF_Dinh_{orig_mat.name}"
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
    for src in dinh_col.objects:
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
        merged.name = f"DinhLangVuDai_{mname}"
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

    print(f"[BMAD Dinh Lang] Exported {GLB_OUT} ({os.path.getsize(GLB_OUT) / (1024 * 1024):.2f} MB)")


export_dinh_glb()


# ==============================================================================
# 8. CYCLES 2K GPU OPTIX HERITAGE RENDERS (PHOTO-MATCH ANGLE + 360° AERIAL/REAR)
# ==============================================================================
print("[BMAD Dinh Lang] Setting up Natural Overcast-Sunlit Heritage HDRI & Rendering 2K Showcase Views...")

# Clean neutral courtyard shadow-receiving ground pad (NOT exported in `.glb`!)
grd_n = fbm_2d((512, 512), 16, 16, 4, seed=901)
grd_rgb = np.stack([0.36 + 0.06 * grd_n, 0.33 + 0.05 * grd_n, 0.28 + 0.05 * grd_n], axis=-1)
mat_pad = make_photoreal_pbr(
    "Mat_SanDinhTrungTinh",
    save_image("dinh_pad_albedo", grd_rgb),
    save_gray_image("dinh_pad_rough", np.full((512, 512), 0.90, dtype=np.float32)),
    save_image("dinh_pad_normal", height_to_normal_rgb(grd_n, strength=3.0), is_data=True),
    normal_strength=0.65,
    ao_strength=0.0,
)
bm_pad = bmesh.new()
bmesh.ops.create_grid(bm_pad, x_segments=8, y_segments=8, size=60.0)
finish_obj(bm_pad, "SanDinh_ShadowPad", mat_pad, col=stage_col, uv_scale=0.15)

# Luminous Northern Vietnamese Overcast-Bright Sky 32-bit HDRI (matches crisp bright sky & rich shadow detail in reference photo!)
HDR_W, HDR_H = 1024, 512
lat = np.linspace(-np.pi * 0.5, np.pi * 0.5, HDR_H, dtype=np.float32)[:, None]
dz = np.sin(lat)
cl_v = 0.6 * fbm_2d((HDR_H, HDR_W), 6, 3, 5, seed=911) + 0.4 * fbm_2d((HDR_H, HDR_W), 18, 9, 4, seed=929)
sky_c = np.stack([
    0.78 + 0.22 * cl_v,
    0.83 + 0.19 * cl_v,
    0.91 + 0.14 * cl_v,
], axis=-1) * 1.32
gnd_c = np.broadcast_to(np.array([0.24, 0.22, 0.19], dtype=np.float32), (HDR_H, HDR_W, 3))
below = np.clip((0.01 - dz) * 35.0, 0.0, 1.0)[..., None]
hdr_rgba = np.ones((HDR_H, HDR_W, 4), dtype=np.float32)
hdr_rgba[:, :, :3] = sky_c * (1.0 - below) + gnd_c * below

hdr_exr = os.path.join(TEX_DIR, "dinh_lang_sky_32bit.exr")
hdr_img = bpy.data.images.new("DinhLang_HDRI", width=HDR_W, height=HDR_H, alpha=False, float_buffer=True)
hdr_img.pixels.foreach_set(hdr_rgba.ravel())
hdr_img.filepath_raw = hdr_exr
hdr_img.file_format = 'OPEN_EXR'
hdr_img.save()

world = bpy.data.worlds.new("World_DinhLang")
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links
wn.clear()
w_out = wn.new('ShaderNodeOutputWorld')
w_bg = wn.new('ShaderNodeBackground')
w_bg.inputs['Strength'].default_value = 1.05
w_env = wn.new('ShaderNodeTexEnvironment')
w_env.image = hdr_img
wl.new(w_env.outputs['Color'], w_bg.inputs['Color'])
wl.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

sun_d = bpy.data.lights.new("Sun_DinhLang", type='SUN')
sun_d.energy = 2.9
sun_d.angle = math.radians(14.0)  # Soft luminous humid Northern daylight matching reference photo!
sun_d.color = (1.0, 0.96, 0.90)
sun_o = bpy.data.objects.new("Sun_DinhLang", sun_d)
sun_o.rotation_euler = (math.radians(48), math.radians(-18), math.radians(26))
link_obj(sun_o, stage_col)


def make_cam(name, pos, target, lens=28.0):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = 7.1
    cd.dof.focus_distance = (Vector(target) - Vector(pos)).length
    co = bpy.data.objects.new(name, cd)
    co.location = Vector(pos)
    co.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    return link_obj(co, stage_col)


def apply_optical_film_finish(png_path, seed=801):
    img = bpy.data.images.load(png_path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((h, w, 4))
    rgb = arr[:, :, :3].copy()

    yy_n = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx_n = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    r2 = xx_n * xx_n * 0.7 + yy_n * yy_n * 0.7
    rgb *= (1.0 - 0.075 * (r2 ** 1.35))[..., None]

    rng = np.random.default_rng(seed)
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    grain = rng.normal(0.0, 0.0105, size=(h, w)).astype(np.float32) * (0.35 + 0.65 * 4.0 * lum * (1.0 - np.clip(lum, 0.0, 1.0)))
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
            print(f"[BMAD Dinh Lang] Cycles GPU enabled via {ctype}!")
            break
    except Exception:
        pass
if not gpu_enabled:
    scene.cycles.device = 'CPU'

scene.cycles.samples = 160 if gpu_enabled else 64
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Filmic'
if 'Medium High Contrast' in [i.identifier for i in scene.view_settings.bl_rna.properties['look'].enum_items]:
    scene.view_settings.look = 'Medium High Contrast'
scene.view_settings.exposure = 0.08

scene.render.resolution_x = 1600
scene.render.resolution_y = 1040
scene.render.resolution_percentage = 100

bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print(f"[BMAD Dinh Lang] Saved Blender 5.2 master file -> {BLEND_OUT}")

# View 1: EXACT Low-Angle Photo-Match Perspective (`Góc thấp từ phải chếch trái ngước lên nền 4 cấp, thành bậc rồng & chồng diêm 8 mái`)!
cam_photo = make_cam("Cam_Dinh_PhotoMatch", pos=(4.85, -15.60, 1.38), target=(-0.35, -2.50, 3.55), lens=26.0)
scene.camera = cam_photo
r_photo = os.path.join(RENDER_DIR, "dinh_lang_3d_goc_anh_mau.png")
scene.render.filepath = r_photo
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_photo, seed=801)

# View 2: 360° Full Architectural Reconstruction Bird's-Eye 3/4 View (`Tiền Tế Chồng Diêm + Tả/Hữu Môn + Đại Đình 5 Gian + Hậu Cung`)!
cam_full360 = make_cam("Cam_Dinh_ToanCanh360", pos=(-12.40, -14.80, 7.60), target=(0.0, 0.85, 2.85), lens=27.0)
scene.camera = cam_full360
r_360 = os.path.join(RENDER_DIR, "dinh_lang_3d_toan_canh_phuc_dung.png")
scene.render.filepath = r_360
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_360, seed=802)

# View 3: Rear-Side 360° Proof (`Hậu Cung + Đại Đình 5 Gian + Tường Nách`)!
cam_rear = make_cam("Cam_Dinh_HauCung360", pos=(10.80, 13.80, 4.85), target=(0.0, 2.80, 3.00), lens=28.0)
scene.camera = cam_rear
r_rear = os.path.join(RENDER_DIR, "dinh_lang_3d_mat_sau_hau_cung.png")
scene.render.filepath = r_rear
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(r_rear, seed=803)

print("[BMAD Dinh Lang] ALL HERITAGE RENDERS & GLB EXPORT COMPLETED!")
