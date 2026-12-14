import math
import os
import random
import bpy
import bmesh
from mathutils import Vector, Euler, Matrix
import numpy as np

# ==============================================================================
# BLENDER 5.2 PHOTOREALISTIC ("REALITY-GRADE") 3D BUILDER:
# NHÀ BÁ KIẾN ĐẠI HOÀNG (LÝ NHÂN, HÀ NAM — XÂY NĂM 1910)
#
# Key Anti-Plastic / Photorealism Upgrades:
#   1. 2,300+ Individual 3D Curved Fish-Scale Roof Tiles (`Ngói mũi hài 3D rời từng viên`)
#      + 3D semicircular ridge cap tiles (`Ngói bò úp nóc`) with organic age jitter & UV variation.
#   2. Subdivided & Edge-Chipped 115-Year-Old Masonry + Lathe-Turned Vase Balusters (`Con tiện bầu`)
#      + Recessed Moulded "Thượng Song Hạ Bản" Doors with Turned Round Spindles.
#   3. 2048x2048 Multi-Channel PBR Maps: Albedo + Sobel Tangent-Space Normal Map + Roughness Map
#      + Spalled Lime Plaster exposing aged handmade red bricks + Cycles Ambient Occlusion Moss Dirt.
#   4. Kiln-Dripped Phù Lãng Stoneware Shader (potter's wheel rings + glossy-to-matte unglazed foot).
#   5. Subsurface + Translucent BSDF Banana Leaves (vein normal map, wind-torn dry brown fronds,
#      no green plastic base pad) + True 4-Petal Crimson Ixora Blossoms (`Hoa mẫu đơn 4 cánh thật`).
#   6. 32-bit Float HDRI Overcast Northern Delta Sky Dome + Physical 35mm DOF (f/5.6) + Film Grain.
# ==============================================================================

PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ASSET_DIR = os.path.join(PROJECT_ROOT, "asset")
TEX_DIR = os.path.join(PROJECT_ROOT, "blender", "textures")
RENDER_DIR = os.path.join(PROJECT_ROOT, "blender", "renders")
GLB_OUT = os.path.join(PROJECT_ROOT, "wwwroot", "models", "nha_ba_kien_dai_hoang.glb")
BLEND_OUT = os.path.join(PROJECT_ROOT, "blender", "nha_ba_kien_dai_hoang.blend")

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(RENDER_DIR, exist_ok=True)
os.makedirs(os.path.dirname(GLB_OUT), exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1.0

house_col = bpy.data.collections.new("NhaBaKien_3D")
context_col = bpy.data.collections.new("CanhQuan_SanVuon")
scene.collection.children.link(house_col)
scene.collection.children.link(context_col)


def link_obj(obj, col=house_col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    return obj


# ==============================================================================
# 1. HIGH-RES 2K PROCEDURAL PBR + TANGENT NORMAL + ROUGHNESS GENERATOR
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
    # Quintic Perlin smootherstep to eliminate boxy linear interpolation artifacts!
    yf = yf * yf * yf * (yf * (yf * 6.0 - 15.0) + 10.0)
    xf = xf * xf * xf * (xf * (xf * 6.0 - 15.0) + 10.0)

    g00 = grid_pad[yi[:, None], xi[None, :]]
    g10 = grid_pad[yi[:, None], xi[None, :] + 1]
    g01 = grid_pad[yi[:, None] + 1, xi[None, :]]
    g11 = grid_pad[yi[:, None] + 1, xi[None, :] + 1]

    nx0 = g00 * (1.0 - xf[None, :]) + g10 * xf[None, :]
    nx1 = g01 * (1.0 - xf[None, :]) + g11 * xf[None, :]
    return nx0 * (1.0 - yf[:, None]) + nx1 * yf[:, None]


def fbm_2d(shape, base_fx, base_fy, octaves=6, persistence=0.52, seed=1):
    total = np.zeros(shape, dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for o in range(octaves):
        total += amp * value_noise_2d(shape, base_fx * (2 ** o), base_fy * (2 ** o), seed + o * 29)
        norm += amp
        amp *= persistence
    return total / norm


def height_to_normal_rgb(height_map, strength=3.5):
    """Converts a [0..1] float32 heightfield into an OpenGL Tangent-Space Normal Map."""
    h = height_map.astype(np.float32)
    dzdx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dzdy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx = -dzdx
    ny = -dzdy
    nz = np.ones_like(h)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([
        (nx * inv_len) * 0.5 + 0.5,
        (ny * inv_len) * 0.5 + 0.5,
        (nz * inv_len) * 0.5 + 0.5,
    ], axis=-1)
    return np.clip(rgb, 0.0, 1.0)


def save_image(name, rgb_array, is_data=False):
    h, w, c = rgb_array.shape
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


def make_photoreal_pbr(
    name,
    albedo_img,
    rough_img,
    normal_img,
    normal_strength=1.0,
    uv_scale=(1.0, 1.0),
    ao_dirt_strength=0.42,
    ao_dirt_color=(0.055, 0.062, 0.048, 1.0),
    coat=0.0,
):
    """
    Creates a glTF-compatible Principled BSDF PBR material AND wires an Ambient Occlusion
    crevice-moss/soot darkening node for Cycles photorealism!
    """
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    tex_coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (uv_scale[0], uv_scale[1], 1.0)
    links.new(tex_coord.outputs['UV'], mapping.inputs['Vector'])

    tex_c = nodes.new('ShaderNodeTexImage')
    tex_c.image = albedo_img
    links.new(mapping.outputs['Vector'], tex_c.inputs['Vector'])

    # Ambient Occlusion crevice moss/grime darkening (eliminates sterile CG intersections!)
    if ao_dirt_strength > 0.001:
        ao = nodes.new('ShaderNodeAmbientOcclusion')
        ao.samples = 4
        ao.inputs['Distance'].default_value = 0.48
        links.new(tex_c.outputs['Color'], ao.inputs['Color'])

        ramp = nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.15
        ramp.color_ramp.elements[0].color = (0.0, 0.0, 0.0, 1.0)
        ramp.color_ramp.elements[1].position = 0.82
        ramp.color_ramp.elements[1].color = (1.0, 1.0, 1.0, 1.0)
        links.new(ao.outputs['AO'], ramp.inputs['Fac'])

        mix_ao = nodes.new('ShaderNodeMix')
        mix_ao.data_type = 'RGBA'
        mix_ao.inputs['A'].default_value = ao_dirt_color
        links.new(tex_c.outputs['Color'], mix_ao.inputs['B'])
        # Blend factor: where AO is 1 -> keep original albedo; where AO is 0 -> darken toward damp moss!
        math_lerp = nodes.new('ShaderNodeMapRange')
        math_lerp.inputs['To Min'].default_value = 1.0 - ao_dirt_strength
        math_lerp.inputs['To Max'].default_value = 1.0
        links.new(ramp.outputs['Color'], math_lerp.inputs['Value'])
        links.new(math_lerp.outputs['Result'], mix_ao.inputs['Factor'])
        links.new(mix_ao.outputs['Result'], bsdf.inputs['Base Color'])
    else:
        links.new(tex_c.outputs['Color'], bsdf.inputs['Base Color'])

    tex_r = nodes.new('ShaderNodeTexImage')
    tex_r.image = rough_img
    links.new(mapping.outputs['Vector'], tex_r.inputs['Vector'])
    links.new(tex_r.outputs['Color'], bsdf.inputs['Roughness'])

    tex_n = nodes.new('ShaderNodeTexImage')
    tex_n.image = normal_img
    nmap = nodes.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value = normal_strength
    links.new(mapping.outputs['Vector'], tex_n.inputs['Vector'])
    links.new(tex_n.outputs['Color'], nmap.inputs['Color'])
    links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = coat
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.35
    return mat


print("[BMAD Photoreal] Generating 2048x2048 Physically-Based Albedo + Normal + Roughness Maps...")
SZ = 2048
u_lin = np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32)[None, :]
v_lin = np.linspace(0.0, 1.0, SZ, endpoint=False, dtype=np.float32)[:, None]

# ------------------------------------------------------------------------------
# A) 115-Year-Old Spalled Lime-Plaster Wall (`Tường vôi rêu đen bong tróc lộ gạch cổ`)
# ------------------------------------------------------------------------------
macro_w = fbm_2d((SZ, SZ), 5, 5, 6, persistence=0.55, seed=11)
crust_w = fbm_2d((SZ, SZ), 18, 16, 6, persistence=0.58, seed=27)
rain_w = fbm_2d((SZ, SZ), 46, 6, 5, persistence=0.55, seed=43)
sand_grit = fbm_2d((SZ, SZ), 140, 140, 3, persistence=0.5, seed=59)
micro_cracks = 1.0 - np.clip(np.abs(fbm_2d((SZ, SZ), 24, 24, 5, seed=73) - 0.5) * 28.0, 0.0, 1.0)

# Underlying handmade old red brick pattern (revealed only where damp plaster spalled off!)
bk_rows = 34.0
bk_cols = 14.0
bk_ri = np.floor(v_lin * bk_rows)
bk_rf = (v_lin * bk_rows) - bk_ri
bk_cv = u_lin * bk_cols + (bk_ri % 2.0) * 0.5
bk_cf = bk_cv - np.floor(bk_cv)
bk_mortar = ((bk_rf < 0.16) | (bk_cf < 0.08)).astype(np.float32)
sub_brick_rgb = np.stack([
    0.42 + 0.10 * crust_w - 0.16 * bk_mortar,
    0.21 + 0.06 * crust_w - 0.04 * bk_mortar,
    0.15 + 0.04 * crust_w - 0.02 * bk_mortar,
], axis=-1)

# Sharp-edged plaster spalling patches near damp base & scattered weathered spots!
spall_driver = crust_w * 0.65 + macro_w * 0.35 + np.clip((0.24 - v_lin) * 1.4, 0.0, 0.35)
spall_mask = np.clip((spall_driver - 0.77) * 18.0, 0.0, 1.0)  # Crisp chipped boundary!

# Chalky off-white/grey lime wash with sharp soot drips, black-olive mold & green damp moss
lime_base = np.stack([
    0.69 + 0.13 * macro_w - 0.05 * sand_grit,
    0.70 + 0.12 * macro_w - 0.05 * sand_grit,
    0.69 + 0.12 * macro_w - 0.04 * sand_grit,
], axis=-1)

bot_damp = np.clip((0.46 - v_lin) * 2.3, 0.0, 1.0) * np.clip(crust_w * 1.65 - 0.22, 0.0, 1.0)
top_runoff = np.clip((v_lin - 0.66) * 3.0, 0.0, 1.0) * np.clip(rain_w * 1.75 - 0.25, 0.0, 1.0)
mid_mold = np.clip((crust_w * 0.55 + rain_w * 0.45) * 2.35 - 0.96, 0.0, 0.92)
black_soot_mask = np.clip(bot_damp + top_runoff + mid_mold, 0.0, 0.95)[..., None]

soot_rgb = np.stack([
    0.075 + 0.05 * crust_w,
    0.082 + 0.05 * crust_w,
    0.074 + 0.04 * crust_w,
], axis=-1)
plaster_surface = lime_base * (1.0 - black_soot_mask) + soot_rgb * black_soot_mask

green_algae = (np.clip((0.32 - v_lin) * 3.2, 0.0, 1.0) * np.clip(crust_w * 1.9 - 0.62, 0.0, 1.0))[..., None]
plaster_surface = plaster_surface * (1.0 - green_algae * 0.68) + np.array([0.11, 0.17, 0.075]) * (green_algae * 0.68)
plaster_surface *= (1.0 - micro_cracks[..., None] * 0.45)

# Combine spalled brick pockets with lime plaster surface
plaster_final_rgb = plaster_surface * (1.0 - spall_mask[..., None]) + sub_brick_rgb * spall_mask[..., None]

# Height map: plaster stands +0.35 above recessed spalled bricks, pitted with sand grit & hairline cracks!
plaster_height = (
    (1.0 - spall_mask) * 0.42
    + spall_mask * (1.0 - bk_mortar) * 0.16
    + 0.28 * crust_w
    + 0.22 * sand_grit
    - 0.25 * micro_cracks
)
plaster_rough = np.clip(0.84 + 0.14 * sand_grit + 0.08 * spall_mask - 0.16 * top_runoff, 0.58, 0.99)

img_plaster_c = save_image("plaster_2k_albedo", plaster_final_rgb)
img_plaster_r = save_gray_image("plaster_2k_rough", plaster_rough)
img_plaster_n = save_image("plaster_2k_normal", height_to_normal_rgb(plaster_height, strength=6.5), is_data=True)
mat_plaster = make_photoreal_pbr("Mat_TuongVoiReuMoc", img_plaster_c, img_plaster_r, img_plaster_n, normal_strength=1.25, ao_dirt_strength=0.48)

# ------------------------------------------------------------------------------
# B) Weathered Chiseled Stone & Mossy Mortar (`Bệ thềm đá xanh/vữa cổ & lan can con tiện`)
# ------------------------------------------------------------------------------
st_macro = fbm_2d((SZ, SZ), 10, 10, 6, persistence=0.56, seed=81)
st_pits = fbm_2d((SZ, SZ), 96, 96, 4, persistence=0.55, seed=97)
st_moss = np.clip(fbm_2d((SZ, SZ), 16, 16, 5, seed=109) * 2.1 - 0.85, 0.0, 0.90)
st_soot = np.clip(st_macro * 2.0 - 0.68, 0.0, 0.88)

stone_rgb = np.stack([
    0.36 + 0.13 * st_macro - 0.06 * st_pits,
    0.37 + 0.13 * st_macro - 0.06 * st_pits,
    0.35 + 0.12 * st_macro - 0.05 * st_pits,
], axis=-1)
stone_rgb = stone_rgb * (1.0 - st_soot[..., None]) + np.array([0.09, 0.095, 0.088]) * st_soot[..., None]
stone_rgb = stone_rgb * (1.0 - st_moss[..., None] * 0.65) + np.array([0.11, 0.16, 0.08]) * (st_moss[..., None] * 0.65)
stone_h = 0.55 * st_macro + 0.45 * st_pits
stone_r = np.clip(0.76 + 0.20 * st_pits + 0.10 * st_moss - 0.14 * st_soot, 0.52, 0.98)

img_stone_c = save_image("stone_2k_albedo", stone_rgb)
img_stone_r = save_gray_image("stone_2k_rough", stone_r)
img_stone_n = save_image("stone_2k_normal", height_to_normal_rgb(stone_h, strength=7.0), is_data=True)
mat_mossy_stone = make_photoreal_pbr("Mat_BeDaReuXam", img_stone_c, img_stone_r, img_stone_n, normal_strength=1.35, ao_dirt_strength=0.55)

# ------------------------------------------------------------------------------
# C) 2K Individual Terracotta Roof Tile Atlas (`Chất cảm đất nung thô, rêu mốc & bồ hóng trên từng viên ngói`)
# ------------------------------------------------------------------------------
# Instead of repeating grids, this 2K atlas holds rich handmade clay firing zones, black lichen crusts,
# green moss colonies, and sandy terracotta pores — each 3D tile samples a unique random patch!
clay_zone = fbm_2d((SZ, SZ), 6, 6, 5, persistence=0.55, seed=121)
lichen_colony = fbm_2d((SZ, SZ), 18, 18, 6, persistence=0.58, seed=137)
clay_pores = fbm_2d((SZ, SZ), 128, 128, 3, persistence=0.55, seed=149)
brush_grooves = fbm_2d((SZ, SZ), 12, 96, 3, seed=163)

# Terracotta firing spectrum: from warm brick-ochre to deep kiln-roasted reddish-umbrage
clay_rgb = np.stack([
    0.44 + 0.20 * clay_zone - 0.06 * clay_pores,
    0.18 + 0.10 * clay_zone - 0.03 * clay_pores,
    0.10 + 0.05 * clay_zone - 0.02 * clay_pores,
], axis=-1)

black_lichen = np.clip(lichen_colony * 2.35 - 0.98, 0.0, 0.94)[..., None]
olive_moss = np.clip(fbm_2d((SZ, SZ), 24, 24, 5, seed=177) * 2.5 - 1.28, 0.0, 0.85)[..., None]
clay_rgb = clay_rgb * (1.0 - black_lichen) + np.array([0.075, 0.070, 0.065]) * black_lichen
clay_rgb = clay_rgb * (1.0 - olive_moss * 0.75) + np.array([0.13, 0.17, 0.08]) * (olive_moss * 0.75)

tile_h = 0.45 * lichen_colony + 0.35 * clay_pores + 0.20 * brush_grooves
tile_r = np.clip(0.80 + 0.16 * clay_pores + 0.08 * black_lichen[..., 0], 0.65, 0.99)

img_tile_c = save_image("tile_atlas_2k_albedo", clay_rgb)
img_tile_r = save_gray_image("tile_atlas_2k_rough", tile_r)
img_tile_n = save_image("tile_atlas_2k_normal", height_to_normal_rgb(tile_h, strength=6.0), is_data=True)
mat_roof_tile = make_photoreal_pbr("Mat_NgoiMuiHai3D", img_tile_c, img_tile_r, img_tile_n, normal_strength=1.20, ao_dirt_strength=0.52)

# ------------------------------------------------------------------------------
# D) Aged Sun-Bleached Ironwood (`Gỗ lim bạc màu nứt thớ cửa bức bàn`) & Dark Oiled Pillar (`Cột cái lim đen`)
# ------------------------------------------------------------------------------
wood_fibers = fbm_2d((SZ, SZ), 96, 6, 5, persistence=0.55, seed=191)
wood_knots = fbm_2d((SZ, SZ), 14, 4, 4, seed=205)
wood_weather = fbm_2d((SZ, SZ), 9, 9, 5, seed=219)
# Rain splash darkening near bottom of doors (`vệt ẩm thẫm màu chân cánh cửa`)
bottom_splash = np.clip((0.22 - v_lin) * 3.4, 0.0, 1.0) * (0.5 + 0.6 * wood_weather)

door_rgb = np.stack([
    0.49 + 0.13 * wood_fibers - 0.11 * wood_weather - 0.05 * wood_knots,
    0.47 + 0.12 * wood_fibers - 0.11 * wood_weather - 0.05 * wood_knots,
    0.44 + 0.11 * wood_fibers - 0.10 * wood_weather - 0.04 * wood_knots,
], axis=-1)
door_rgb *= (1.0 - bottom_splash[..., None] * 0.42)
wood_h = 0.65 * wood_fibers + 0.35 * wood_knots
wood_r = np.clip(0.76 + 0.18 * wood_weather - 0.10 * wood_fibers, 0.58, 0.96)

img_wood_c = save_image("wood_2k_albedo", door_rgb)
img_wood_r = save_gray_image("wood_2k_rough", wood_r)
img_wood_n = save_image("wood_2k_normal", height_to_normal_rgb(wood_h, strength=5.2), is_data=True)
mat_weathered_wood = make_photoreal_pbr("Mat_GoLimBacMau", img_wood_c, img_wood_r, img_wood_n, normal_strength=1.10, ao_dirt_strength=0.38)

pillar_rgb = np.stack([
    0.085 + 0.045 * wood_fibers,
    0.055 + 0.030 * wood_fibers,
    0.038 + 0.020 * wood_fibers,
], axis=-1)
pillar_r = np.clip(0.42 + 0.22 * wood_weather - 0.08 * wood_fibers, 0.28, 0.72)
img_pillar_c = save_image("pillar_2k_albedo", pillar_rgb)
img_pillar_r = save_gray_image("pillar_2k_rough", pillar_r)
mat_dark_ironwood = make_photoreal_pbr("Mat_CotLimDen", img_pillar_c, img_pillar_r, img_wood_n, normal_strength=0.75, ao_dirt_strength=0.35)

# ------------------------------------------------------------------------------
# E) Authentic Herringbone Worn Bát Tràng Brick Yard (`Sân gạch chỉ lát xương cá mòn vẹt, mạch rêu sâu`)
# ------------------------------------------------------------------------------
yy, xx = np.meshgrid(np.linspace(0, 18, SZ, endpoint=False), np.linspace(0, 18, SZ, endpoint=False), indexing='ij')
u45 = (xx + yy) * 1.25
v45 = (xx - yy) * 1.25
zig = (np.floor(u45) + np.floor(v45)) % 2.0
b_long = np.where(zig < 0.5, u45 * 0.5, v45 * 0.5)
b_short = np.where(zig < 0.5, v45, u45)
id_long = np.floor(b_long)
id_short = np.floor(b_short)
f_long = b_long - id_long
f_short = b_short - id_short

# Rounded worn brick edges (not razor-sharp lines!)
edge_dist = np.minimum(np.minimum(f_long, 1.0 - f_long) * 2.0, np.minimum(f_short, 1.0 - f_short))
mortar_mask = np.clip((0.13 - edge_dist) * 16.0, 0.0, 1.0)
brick_pillow = np.clip(edge_dist * 3.8, 0.0, 1.0) ** 0.45

# Per-brick individual firing tint hash!
brick_hash = np.sin(id_long * 12.9898 + id_short * 78.233 + zig * 37.719) * 43758.5453
brick_var = (brick_hash - np.floor(brick_hash)).astype(np.float32)

yard_wear = fbm_2d((SZ, SZ), 9, 9, 5, seed=241)
yard_grit = fbm_2d((SZ, SZ), 120, 120, 3, seed=257)
yard_moss = np.clip(fbm_2d((SZ, SZ), 12, 12, 5, seed=271) * 2.2 - 1.02, 0.0, 0.85)

b_col = np.stack([
    0.49 + 0.16 * brick_var - 0.11 * yard_wear - 0.05 * yard_grit,
    0.26 + 0.09 * brick_var - 0.06 * yard_wear - 0.03 * yard_grit,
    0.19 + 0.06 * brick_var - 0.04 * yard_wear - 0.02 * yard_grit,
], axis=-1)
# Occasional dark over-fired clinker bricks (`gạch già lửa tím sẫm`)
clinker = (brick_var > 0.90).astype(np.float32)[..., None]
b_col = b_col * (1.0 - clinker * 0.48) + np.array([0.20, 0.13, 0.11]) * (clinker * 0.48)

m_col = np.stack([
    0.17 - 0.05 * yard_moss,
    0.18 + 0.04 * yard_moss,
    0.14 - 0.03 * yard_moss,
], axis=-1)
yard_rgb = b_col * (1.0 - mortar_mask[..., None]) + m_col * mortar_mask[..., None]
yard_rgb = yard_rgb * (1.0 - yard_moss[..., None] * 0.45) + np.array([0.13, 0.18, 0.09]) * (yard_moss[..., None] * 0.45)

yard_h = (1.0 - mortar_mask) * (0.65 * brick_pillow + 0.15 * brick_var) + 0.25 * yard_grit
yard_r = np.clip(0.72 + 0.22 * mortar_mask + 0.16 * yard_grit - 0.18 * yard_wear, 0.48, 0.98)

img_yard_c = save_image("yard_brick_2k_albedo", yard_rgb)
img_yard_r = save_gray_image("yard_brick_2k_rough", yard_r)
img_yard_n = save_image("yard_brick_2k_normal", height_to_normal_rgb(yard_h, strength=7.5), is_data=True)
mat_courtyard_brick = make_photoreal_pbr("Mat_SanGachXuongCa", img_yard_c, img_yard_r, img_yard_n, normal_strength=1.35, uv_scale=(2.2, 2.2), ao_dirt_strength=0.35)

# ------------------------------------------------------------------------------
# F) Authentic Kiln-Dripped Phù Lãng Stoneware (`Men da lươn chảy loang + vòng tiện bàn xoay + chân mộc`)
# ------------------------------------------------------------------------------
# UV on jar: U = around circumference (0..1), V = height from bottom (0) to lip (1)!
SZ_J = 1024
uj = np.linspace(0.0, 1.0, SZ_J, endpoint=False, dtype=np.float32)[None, :]
vj = np.linspace(0.0, 1.0, SZ_J, endpoint=False, dtype=np.float32)[:, None]

wheel_rings = np.sin(vj * 190.0 + fbm_2d((SZ_J, SZ_J), 4, 24, 3, seed=301) * 4.0) * 0.5 + 0.5
glaze_drips = fbm_2d((SZ_J, SZ_J), 18, 3, 5, seed=313)
pinholes = fbm_2d((SZ_J, SZ_J), 96, 96, 3, seed=329)

# Glaze covers from V = 0.14 + irregular drip fingers up to lip; bottom foot is unglazed rough brown clay!
glaze_line = 0.13 + 0.11 * glaze_drips
is_glazed = np.clip((vj - glaze_line) * 22.0, 0.0, 1.0)
# Thick pooling amber-chestnut glaze on shoulder (V ~ 0.62..0.82)
shoulder_pool = np.exp(-((vj - 0.70) ** 2) / 0.035) * (0.5 + 0.7 * glaze_drips)

unglazed_clay = np.stack([
    0.22 + 0.05 * pinholes,
    0.13 + 0.03 * pinholes,
    0.09 + 0.02 * pinholes,
], axis=-1)
eel_glaze = np.stack([
    0.085 + 0.095 * shoulder_pool - 0.02 * wheel_rings,
    0.036 + 0.042 * shoulder_pool - 0.01 * wheel_rings,
    0.016 + 0.016 * shoulder_pool,
], axis=-1)

jar_rgb = unglazed_clay * (1.0 - is_glazed[..., None]) + eel_glaze * is_glazed[..., None]
# Damp green-grey waterline dust right at the base (V < 0.08)
base_dust = np.clip((0.09 - vj) * 14.0, 0.0, 0.75)[..., None]
jar_rgb = jar_rgb * (1.0 - base_dust) + np.array([0.16, 0.17, 0.13]) * base_dust

jar_h = 0.45 * wheel_rings + 0.30 * is_glazed + 0.25 * pinholes
# Critical anti-plastic secret: Roughness varies organically from 0.14 on glaze pools to 0.42 on weathered glaze & 0.88 on unglazed foot!
jar_r = (1.0 - is_glazed) * 0.88 + is_glazed * np.clip(0.22 + 0.20 * pinholes - 0.10 * shoulder_pool + 0.12 * (1.0 - glaze_drips), 0.13, 0.52)

img_jar_c = save_image("phulang_jar_albedo", jar_rgb)
img_jar_r = save_gray_image("phulang_jar_rough", jar_r)
img_jar_n = save_image("phulang_jar_normal", height_to_normal_rgb(jar_h, strength=3.8), is_data=True)
mat_phulang = make_photoreal_pbr("Mat_ChumSanhPhuLang", img_jar_c, img_jar_r, img_jar_n, normal_strength=0.85, ao_dirt_strength=0.30, coat=0.35)


# ==============================================================================
# 2. WEATHERED ARCHITECTURAL GEOMETRY HELPERS
# ==============================================================================
def apply_triplanar_uv(obj, cube_size=3.4):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    uv_layer = bm.loops.layers.uv.verify()
    rot_mat = obj.matrix_world.to_3x3()
    for face in bm.faces:
        wn = (rot_mat @ face.normal).normalized()
        ax, ay, az = abs(wn.x), abs(wn.y), abs(wn.z)
        for loop in face.loops:
            co = obj.matrix_world @ loop.vert.co
            if ax >= ay and ax >= az:
                u, v = co.y / cube_size, co.z / cube_size
            elif ay >= ax and ay >= az:
                u, v = co.x / cube_size, co.z / cube_size
            else:
                u, v = co.x / cube_size, co.y / cube_size
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(obj.data)
    bm.free()


def organic_jitter_vec(co, amp=0.008):
    """Deterministic 3D spatial organic mortar-unevenness jitter so walls & stone steps aren't laser-flat."""
    jx = math.sin(co.x * 5.7 + co.y * 3.1 + co.z * 4.3) * amp
    jy = math.cos(co.x * 4.1 + co.y * 6.3 + co.z * 2.9) * amp
    jz = math.sin(co.x * 3.9 - co.y * 5.2 + co.z * 5.1) * amp * 0.75
    return Vector((jx, jy, jz))


def add_weathered_box(name, cx, cy, cz, sx, sy, sz, mat, col=house_col, bevel=0.014, cuts=2, jitter=0.004, rot_euler=(0, 0, 0), uv_size=3.4):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES')
    if cuts > 0 and jitter > 0:
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=cuts, use_grid_fill=True)
        for v in bm.verts:
            v.co += organic_jitter_vec(v.co + Vector((cx, cy, cz)), amp=jitter)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()

    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = (cx, cy, cz)
    obj.rotation_euler = rot_euler
    obj.data.materials.append(mat)
    link_obj(obj, col)
    bpy.context.view_layer.update()
    apply_triplanar_uv(obj, cube_size=uv_size)
    return obj


def add_lathe_object(name, profile_rz, cx, cy, cz, segs, mat, col=house_col, uv_cylinder=False):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    max_z = max(z for _, z in profile_rz) or 1.0
    for r, z in profile_rz:
        ring = []
        for s in range(segs):
            ang = (s / segs) * math.pi * 2.0
            ring.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
        rings.append(ring)
    for ri in range(len(rings) - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            bm.faces.new([rings[ri][s], rings[ri][sn], rings[ri + 1][sn], rings[ri + 1][s]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    uv_layer = bm.loops.layers.uv.verify()
    if uv_cylinder:
        for face in bm.faces:
            for loop in face.loops:
                co = loop.vert.co
                ang = (math.atan2(co.y, co.x) / (2.0 * math.pi)) % 1.0
                loop[uv_layer].uv = (ang, np.clip(co.z / max_z, 0.0, 1.0))

    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.location = (cx, cy, cz)
    obj.data.materials.append(mat)
    link_obj(obj, col)
    bpy.context.view_layer.update()
    if not uv_cylinder:
        apply_triplanar_uv(obj, cube_size=1.6)
    return obj


# ==============================================================================
# 3. 1:1 ARCHITECTURAL ASSEMBLY OF NHÀ BÁ KIẾN (3 GIAN 2 DĨ, 1910)
# ==============================================================================
print("[BMAD Photoreal] Building weathered 1:1 masonry, turned balusters, lattice doors & 2,300+ 3D roof tiles...")

PLINTH_H = 0.36

# 3.1 Raised Stone/Brick Plinth & Foot-Worn Front Step (`Bậc thềm đá mòn lõm 100 năm`)
add_weathered_box("Nen_Chinh", 0.0, -0.05, PLINTH_H * 0.5, 9.50, 5.72, PLINTH_H, mat_mossy_stone, bevel=0.022, cuts=3, jitter=0.006, uv_size=2.2)
step_obj = add_weathered_box("Bac_Them_Truoc", -0.95, -3.04, 0.09, 6.95, 0.33, 0.18, mat_mossy_stone, bevel=0.018, cuts=4, jitter=0.005, uv_size=2.0)
for side in (-1, 1):
    add_weathered_box(f"Chan_De_Hoi_{side}", side * 4.58, -2.92, 0.12, 0.58, 0.56, 0.24, mat_mossy_stone, bevel=0.016, cuts=2, jitter=0.005, uv_size=1.8)

add_weathered_box("San_Trong_Nha", 0.0, -0.05, PLINTH_H + 0.012, 8.80, 5.38, 0.025, mat_courtyard_brick, bevel=0.004, cuts=0, jitter=0.0, uv_size=3.2)
add_weathered_box("Tuong_Hau", 0.0, 2.58, PLINTH_H + 1.18, 8.88, 0.28, 2.36, mat_plaster, bevel=0.016, cuts=3, jitter=0.006, uv_size=4.2)

# 3.2 Stepped Gable End Walls with Subdivided Organic Lime-Mortar Waviness (`2 Tường hồi bít đốc giật cấp`)
gable_profile_yz = [
    (-2.90, 0.0),
    (2.76, 0.0),
    (2.76, 2.98),
    (2.26, 2.98),
    (2.26, 3.30),
    (0.18, 4.66),
    (-1.88, 3.36),
    (-2.34, 3.36),
    (-2.34, 2.96),
    (-2.90, 2.96),
]


def build_weathered_gable_wall(name, center_x, thickness=0.33):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    v_left = [bm.verts.new((center_x - thickness * 0.5, y, z)) for (y, z) in gable_profile_yz]
    v_right = [bm.verts.new((center_x + thickness * 0.5, y, z)) for (y, z) in gable_profile_yz]
    bm.faces.new(v_left)
    bm.faces.new(list(reversed(v_right)))
    n = len(gable_profile_yz)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new([v_left[i], v_left[j], v_right[j], v_right[i]])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.018, segments=2, affect='EDGES')
    # Triangulate/poke & subdivide slightly so hand-troweled lime wall catches grazing sky reflections naturally!
    bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=2, use_grid_fill=False)
    for v in bm.verts:
        if v.co.z > 0.05:
            v.co += organic_jitter_vec(v.co, amp=0.007)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        ax, ay, az = abs(face.normal.x), abs(face.normal.y), abs(face.normal.z)
        for loop in face.loops:
            co = loop.vert.co
            if ax >= ay and ax >= az:
                u, v = (co.y + 3.0) / 5.8, np.clip(co.z / 4.72, 0.0, 1.0)
            elif ay >= ax and ay >= az:
                u, v = (co.x + 5.0) / 5.8, np.clip(co.z / 4.72, 0.0, 1.0)
            else:
                u, v = (co.x + 5.0) / 5.8, (co.y + 3.0) / 5.8
            loop[uv_layer].uv = (u, v)

    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True

    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_plaster)
    link_obj(obj, house_col)
    return obj


build_weathered_gable_wall("Tuong_Hoi_Trai", -4.56, 0.33)
build_weathered_gable_wall("Tuong_Hoi_Phai", 4.56, 0.33)
for side_x in (-4.56, 4.56):
    add_weathered_box(f"Go_Dau_Hoi_{side_x}", side_x, -2.62, 2.98, 0.39, 0.62, 0.075, mat_mossy_stone, bevel=0.01, cuts=2, jitter=0.004, uv_size=1.8)

# 3.3 REAL 3D INDIVIDUAL OVERLAPPING FISH-SCALE ROOF TILES (`2,300+ Viên Ngói Mũi Hài 3D Rời Từng Viên!`)
RIDGE_Y = 0.18
RIDGE_Z = 4.50
FRONT_EAVE_Y = -2.97
FRONT_EAVE_Z = 2.36
BACK_EAVE_Y = 2.86
BACK_EAVE_Z = 2.55
ROOF_SPAN_X = 8.78

# Dark wooden batten under-deck (`Mặt rui mè gỗ tối màu bên dưới ngói để khe hở giữa các viên ngói tối sâu thật!`)
def build_dark_underdeck(name, y_top, z_top, y_bot, z_bot, sag=-0.055):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    steps = 10
    rows = []
    for i in range(steps + 1):
        t = i / steps
        y = y_top + (y_bot - y_top) * t
        z = z_top + (z_bot - z_top) * t + math.sin(t * math.pi) * sag - 0.032
        rows.append((
            bm.verts.new((-ROOF_SPAN_X * 0.5, y, z)),
            bm.verts.new((ROOF_SPAN_X * 0.5, y, z)),
        ))
    for i in range(steps):
        bm.faces.new([rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]])
    res = bmesh.ops.extrude_face_region(bm, geom=list(bm.faces))
    ext_v = [e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=(0, 0, -0.05), verts=ext_v)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_dark_ironwood)
    link_obj(obj, house_col)
    apply_triplanar_uv(obj, 2.5)


build_dark_underdeck("RuiMe_Truoc", RIDGE_Y, RIDGE_Z, FRONT_EAVE_Y, FRONT_EAVE_Z, sag=-0.055)
build_dark_underdeck("RuiMe_Sau", RIDGE_Y, RIDGE_Z, BACK_EAVE_Y, BACK_EAVE_Z, sag=-0.045)


def build_real_3d_fishscale_roof(name, y_top, z_top, y_bot, z_bot, sag=-0.055, courses=28, cols_per_row=44, seed=500):
    """
    Generates `courses * cols_per_row` genuine 3D fish-scale tiles (`ngói mũi hài 3D`) in a single fast bmesh!
    Each tile has a rounded pointed `mũi hài` front lip, thickness, slight concave dish,
    organic 100-year settling tilt/jitter, and unique random UV patch on the 2K terracotta/lichen atlas!
    """
    rng = random.Random(seed)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.verify()

    dy_total = y_bot - y_top
    dz_total = z_bot - z_top
    slope_len = math.hypot(dy_total, dz_total)
    # Unit tangent pointing DOWN the roof slope (from ridge toward eave)
    down_dir = Vector((0.0, dy_total, dz_total)).normalized()
    # Unit normal pointing UP/OUT from the roof slope
    if dy_total < 0:
        # Front roof: down_dir has -Y, -Z -> normal is (0, -dz, +dy) -> (-Y, +Z)!
        out_norm = Vector((0.0, dz_total, -dy_total)).normalized()
        if out_norm.z < 0:
            out_norm = -out_norm
    else:
        out_norm = Vector((0.0, -dz_total, dy_total)).normalized()
        if out_norm.z < 0:
            out_norm = -out_norm
    right_dir = Vector((1.0, 0.0, 0.0))

    tile_w = (ROOF_SPAN_X / cols_per_row) * 1.04
    course_step = slope_len / courses
    tile_len = course_step * 1.48  # Generous overlap like real `ngói mũi hài`!
    tile_thick = 0.015

    # Local 3D fish-scale tile template (8 perimeter points: rectangular tail -> curved pointed `mũi hài` tip!)
    # Local coords: lx in [-0.5..0.5]*tile_w, ls in [0 (upper tail) .. 1 (lower tip)]*tile_len
    local_top_pts = [
        (-0.48, 0.00, 0.000),
        (0.48, 0.00, 0.000),
        (0.50, 0.65, 0.003),
        (0.36, 0.88, 0.006),
        (0.00, 1.00, 0.010),   # Curved upturned `mũi hài` tip!
        (-0.36, 0.88, 0.006),
        (-0.50, 0.65, 0.003),
    ]

    # Build from eave (iy = courses-1) UP to ridge (iy = 0), tilting each upper course slightly over the lower course!
    for iy in range(courses):
        t = (iy + 0.15) / courses
        # Rafter sag wave along X as well as down slope!
        y_row = y_top + dy_total * t
        z_row = z_top + dz_total * t + math.sin(t * math.pi) * sag
        stagger = (iy % 2) * 0.5

        for ix in range(-1, cols_per_row + 1):
            cx = -ROOF_SPAN_X * 0.5 + (ix + stagger + 0.5) * (ROOF_SPAN_X / cols_per_row)
            if cx - tile_w * 0.45 < -ROOF_SPAN_X * 0.505 or cx + tile_w * 0.45 > ROOF_SPAN_X * 0.505:
                continue

            # Subtle organic age-wave across rafters + per-tile settling jitter!
            rafter_wave = math.sin(cx * 1.65 + t * 4.2) * 0.010
            jit_z = rng.uniform(-0.004, 0.005) + rafter_wave
            jit_pitch = rng.uniform(-0.028, 0.028) - 0.055  # Tile overlaps onto row below!
            jit_roll = rng.uniform(-0.024, 0.024)

            origin = Vector((cx, y_row, z_row)) + out_norm * (0.016 + jit_z)
            # Perturbed local basis for this individual tile
            t_down = (down_dir + out_norm * jit_pitch).normalized()
            t_right = (right_dir + out_norm * jit_roll).normalized()
            t_norm = t_right.cross(t_down).normalized()
            if t_norm.z < 0:
                t_norm = -t_norm

            # Random UV patch in the 2K clay/lichen atlas (extra moss bias near eave & right banana shade!)
            u_off = rng.uniform(0.0, 0.82)
            v_off = rng.uniform(0.0, 0.82)

            top_verts = []
            bot_verts = []
            uv_coords = []
            for px, ps, pz in local_top_pts:
                world_top = origin + t_right * (px * tile_w) + t_down * (ps * tile_len) + t_norm * pz
                world_bot = world_top - t_norm * tile_thick
                top_verts.append(bm.verts.new(world_top))
                bot_verts.append(bm.verts.new(world_bot))
                uv_coords.append((u_off + (px + 0.5) * 0.14, v_off + ps * 0.14))

            f_top = bm.faces.new(top_verts)
            for li, loop in enumerate(f_top.loops):
                loop[uv_layer].uv = uv_coords[li]

            # Front visible lip rim faces (`gờ dày mũi ngói đón nắng & đổ bóng thật!`)
            n_pts = len(top_verts)
            for k in range(1, n_pts - 1):
                kn = (k + 1) % n_pts
                f_rim = bm.faces.new([top_verts[k], top_verts[kn], bot_verts[kn], bot_verts[k]])
                for loop in f_rim.loops:
                    loop[uv_layer].uv = (u_off + 0.05, v_off + 0.05)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    obj.data.materials.append(mat_roof_tile)
    link_obj(obj, house_col)
    return obj


build_real_3d_fishscale_roof("Mai_Ngoi_3D_Truoc", RIDGE_Y, RIDGE_Z, FRONT_EAVE_Y, FRONT_EAVE_Z, sag=-0.058, courses=28, cols_per_row=44, seed=501)
build_real_3d_fishscale_roof("Mai_Ngoi_3D_Sau", RIDGE_Y, RIDGE_Z, BACK_EAVE_Y, BACK_EAVE_Z, sag=-0.048, courses=24, cols_per_row=40, seed=607)

# 3.4 Ridge Beam (`Bờ nóc vữa cổ`), 38 Semicircular Ridge Cap Tiles (`Ngói bò úp nóc 3D`) & 3 Stepped Finials (`3 Đấu Nóc`)
add_weathered_box("Bo_Noc", 0.0, RIDGE_Y, RIDGE_Z + 0.09, 8.92, 0.25, 0.20, mat_mossy_stone, bevel=0.018, cuts=4, jitter=0.005, uv_size=2.2)

# 38 Individual 3D arched ridge cap tiles (`Ngói bò nóc`) straddling the ridge!
bm_ridge_tiles = bmesh.new()
uv_rt = bm_ridge_tiles.loops.layers.uv.verify()
num_rt = 38
rt_span = 8.50
for ri in range(num_rt):
    rx = -rt_span * 0.5 + (ri + 0.5) * (rt_span / num_rt)
    res_c = bmesh.ops.create_cone(bm_ridge_tiles, cap_ends=True, cap_tris=True, segments=10, radius1=0.145, radius2=0.140, depth=(rt_span / num_rt) * 0.92)
    rot_y = Matrix.Rotation(math.radians(90.0), 4, 'Y')
    bmesh.ops.rotate(bm_ridge_tiles, matrix=rot_y, verts=res_c['verts'])
    bmesh.ops.translate(bm_ridge_tiles, vec=(rx, RIDGE_Y, RIDGE_Z + 0.17 + math.sin(rx * 1.4) * 0.005), verts=res_c['verts'])
for f in bm_ridge_tiles.faces:
    for l in f.loops:
        l[uv_rt].uv = ((l.vert.co.x + 5.0) * 0.18, (l.vert.co.y + 1.0) * 0.25)
m_rt = bpy.data.meshes.new("Ngoi_Bo_Noc_3D")
bm_ridge_tiles.to_mesh(m_rt)
bm_ridge_tiles.free()
o_rt = bpy.data.objects.new("Ngoi_Bo_Noc_3D", m_rt)
o_rt.data.materials.append(mat_mossy_stone)
link_obj(o_rt, house_col)


def build_ridge_finial(name, fx):
    add_weathered_box(f"{name}_Base", fx, RIDGE_Y, RIDGE_Z + 0.26, 0.45, 0.42, 0.14, mat_plaster, bevel=0.012, cuts=2, jitter=0.004, uv_size=1.8)
    add_weathered_box(f"{name}_Neck", fx, RIDGE_Y, RIDGE_Z + 0.39, 0.30, 0.28, 0.14, mat_plaster, bevel=0.010, cuts=2, jitter=0.003, uv_size=1.8)
    add_weathered_box(f"{name}_Cornice", fx, RIDGE_Y, RIDGE_Z + 0.50, 0.52, 0.48, 0.08, mat_mossy_stone, bevel=0.012, cuts=2, jitter=0.004, uv_size=1.8)
    add_weathered_box(f"{name}_Cap", fx, RIDGE_Y, RIDGE_Z + 0.57, 0.34, 0.32, 0.07, mat_plaster, bevel=0.010, cuts=2, jitter=0.003, uv_size=1.8)


build_ridge_finial("Dau_Noc_Trai", -4.46)
build_ridge_finial("Dau_Noc_Giua", 0.0)
build_ridge_finial("Dau_Noc_Phai", 4.46)

# Carved Wooden Eave Fascia (`Diềm gỗ chạm răng cưa cổ dưới mái hiên`)
bm_fascia = bmesh.new()
num_teeth = 58
tooth_w = ROOF_SPAN_X / num_teeth
for i in range(num_teeth):
    tx = -ROOF_SPAN_X * 0.5 + (i + 0.5) * tooth_w
    res_t = bmesh.ops.create_cube(bm_fascia, size=1.0)
    bmesh.ops.scale(bm_fascia, vec=(tooth_w * 0.72, 0.024, tooth_w * 0.72), verts=res_t['verts'])
    bmesh.ops.rotate(bm_fascia, matrix=Matrix.Rotation(math.radians(45.0), 4, 'Y'), verts=res_t['verts'])
    bmesh.ops.translate(bm_fascia, vec=(tx, FRONT_EAVE_Y + 0.06, FRONT_EAVE_Z - 0.075), verts=res_t['verts'])
m_fascia = bpy.data.meshes.new("Diem_Go_RangCua")
bm_fascia.to_mesh(m_fascia)
bm_fascia.free()
o_fascia = bpy.data.objects.new("Diem_Go_RangCua", m_fascia)
o_fascia.data.materials.append(mat_weathered_wood)
link_obj(o_fascia, house_col)
apply_triplanar_uv(o_fascia, 1.8)

# 3.5 Timber Frame (`Hệ cột lim tròn bóng mờ, đố cửa & bẩy hiên chạm vát dưới mái`)
bay_posts_x = [-4.34, -3.05, -1.02, 1.02, 3.05, 4.34]
DOOR_LINE_Y = -2.22

for idx, px in enumerate(bay_posts_x):
    add_weathered_box(f"Cot_Cua_{idx}", px, DOOR_LINE_Y, PLINTH_H + 1.08, 0.11, 0.12, 2.16, mat_dark_ironwood, bevel=0.008, cuts=1, jitter=0.001, uv_size=1.8)
    add_weathered_box(
        f"Bay_Hien_{idx}",
        px,
        (DOOR_LINE_Y + FRONT_EAVE_Y) * 0.5 + 0.06,
        PLINTH_H + 1.94,
        0.09,
        0.78,
        0.13,
        mat_dark_ironwood,
        bevel=0.008,
        cuts=1,
        jitter=0.001,
        rot_euler=(0.52, 0, 0),
        uv_size=1.6,
    )
    # Slightly entasis-tapered round interior `Cột cái` ironwood pillars!
    pillar_prof = [(0.165, 0.0), (0.175, 1.15), (0.160, 2.35), (0.145, 3.12)]
    add_lathe_object(f"Cot_Cai_Truoc_{idx}", pillar_prof, px, -0.65, PLINTH_H, 22, mat_dark_ironwood)
    add_lathe_object(f"Cot_Cai_Sau_{idx}", pillar_prof, px, 1.05, PLINTH_H, 22, mat_dark_ironwood)

add_weathered_box("Xa_Tren_Cua", 0.0, DOOR_LINE_Y, PLINTH_H + 2.14, 8.80, 0.12, 0.13, mat_dark_ironwood, bevel=0.008, cuts=1, jitter=0.001)
add_weathered_box("Xa_Doi_Mai", 0.0, FRONT_EAVE_Y + 0.18, FRONT_EAVE_Z - 0.08, 8.80, 0.10, 0.10, mat_dark_ironwood, bevel=0.006, cuts=1, jitter=0.001)
add_weathered_box("Nguong_Cua_Go", 0.0, DOOR_LINE_Y, PLINTH_H + 0.07, 8.80, 0.13, 0.13, mat_weathered_wood, bevel=0.008, cuts=2, jitter=0.002)
add_weathered_box("Sap_Go_Gian_Giua", 0.0, 0.25, PLINTH_H + 0.28, 2.05, 1.40, 0.48, mat_dark_ironwood, bevel=0.012, cuts=1, jitter=0.001)
add_weathered_box("Ban_Tho_Gia_Tien", 0.0, 1.75, PLINTH_H + 0.65, 2.20, 0.90, 1.22, mat_dark_ironwood, bevel=0.012, cuts=1, jitter=0.001)


# 3.6 High-Detail "Thượng Song Hạ Bản" Wooden Doors (Turned Round Spindles + Recessed Raised Moulding!)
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
    res = bmesh.ops.create_cone(bm_all_doors, cap_ends=True, cap_tris=True, segments=10, radius1=rad, radius2=rad * 0.94, depth=height)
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

    # Vertical Stiles
    for sx_local in (sign * stile_w * 0.5, sign * (leaf_w - stile_w * 0.5)):
        append_door_box(sx_local, 0.0, z_bot + leaf_h * 0.5, stile_w, thick, leaf_h, hinge_x, hinge_y, open_angle_rad, bevel=0.004)

    # Horizontal Rails (Bottom, Lower-Mid, Waist, Upper-Neck, Top)
    for r_z, r_h in [(0.05, 0.10), (0.46, 0.055), (0.91, 0.080), (leaf_h - 0.16, 0.045), (leaf_h - 0.045, 0.09)]:
        append_door_box(cx_local, 0.0, z_bot + r_z, leaf_w - stile_w * 1.5, thick * 0.92, r_h, hinge_x, hinge_y, open_angle_rad, bevel=0.004)

    # Recessed Lower Wainscot Backing + Raised Centre Chamfered Panel (`Huỳnh ván hạ bản dập nổi thật!`)
    append_door_box(cx_local, 0.0, z_bot + 0.48, leaf_w - stile_w * 1.7, 0.016, 0.78, hinge_x, hinge_y, open_angle_rad, bevel=0.001)
    for pz in (0.26, 0.68):
        append_door_box(cx_local, 0.0, z_bot + pz, leaf_w - stile_w * 2.45, 0.028, 0.30, hinge_x, hinge_y, open_angle_rad, bevel=0.006)

    # Upper Turned Round Wooden Spindles (`Chấn song tiện tròn` — 9 slender spindles per leaf!)
    spindle_count = 9
    inner_span = leaf_w - stile_w * 2.0
    spindle_h = (leaf_h - 0.18) - 0.95
    spindle_cz = z_bot + 0.95 + spindle_h * 0.5
    for s_idx in range(spindle_count):
        frac = (s_idx + 0.5) / spindle_count
        lx = sign * (stile_w + frac * inner_span)
        append_door_spindle(lx, 0.0, spindle_cz, 0.0095, spindle_h, hinge_x, hinge_y, open_angle_rad)


DOOR_H = 1.94
build_lattice_door_leaf(-4.27, DOOR_LINE_Y, 0.58, DOOR_H, open_angle_rad=0.02)
build_lattice_door_leaf(-3.12, DOOR_LINE_Y, 0.55, DOOR_H, open_angle_rad=-1.35, hinge_on_right=True)

b1_w = (2.98 - 1.09) / 4.0
build_lattice_door_leaf(-2.98, DOOR_LINE_Y, b1_w, DOOR_H, open_angle_rad=0.0)
build_lattice_door_leaf(-2.98 + b1_w, DOOR_LINE_Y + 0.012, b1_w, DOOR_H, open_angle_rad=0.025)
build_lattice_door_leaf(-1.09 - b1_w, DOOR_LINE_Y + 0.012, b1_w, DOOR_H, open_angle_rad=-0.02, hinge_on_right=True)
build_lattice_door_leaf(-1.09, DOOR_LINE_Y, b1_w, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

b2_w = 1.90 / 4.0
build_lattice_door_leaf(-0.95, DOOR_LINE_Y, b2_w, DOOR_H, open_angle_rad=0.0)
build_lattice_door_leaf(-0.95 + b2_w, DOOR_LINE_Y, b2_w, DOOR_H, open_angle_rad=0.04)
build_lattice_door_leaf(0.95, DOOR_LINE_Y, b2_w, DOOR_H, open_angle_rad=1.48, hinge_on_right=True)

b3_w = (2.98 - 1.09) / 4.0
build_lattice_door_leaf(1.09, DOOR_LINE_Y, b3_w, DOOR_H, open_angle_rad=-1.45)
build_lattice_door_leaf(2.98 - b3_w, DOOR_LINE_Y, b3_w, DOOR_H, open_angle_rad=-0.08, hinge_on_right=True)
build_lattice_door_leaf(2.98, DOOR_LINE_Y, b3_w, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

build_lattice_door_leaf(3.12, DOOR_LINE_Y, 0.56, DOOR_H, open_angle_rad=0.0)
build_lattice_door_leaf(4.27, DOOR_LINE_Y, 0.56, DOOR_H, open_angle_rad=0.0, hinge_on_right=True)

bmesh.ops.recalc_face_normals(bm_all_doors, faces=bm_all_doors.faces)
m_doors = bpy.data.meshes.new("He_Cua_Buc_Ban_GoLim")
bm_all_doors.to_mesh(m_doors)
bm_all_doors.free()
o_doors = bpy.data.objects.new("He_Cua_Buc_Ban_GoLim", m_doors)
o_doors.data.materials.append(mat_weathered_wood)
link_obj(o_doors, house_col)
# Map door Z from threshold (0) to top (1) so bottom rain-splash darkening lands right at the bottom of the doors!
bm_duv = bmesh.new()
bm_duv.from_mesh(o_doors.data)
uv_d = bm_duv.loops.layers.uv.verify()
for f in bm_duv.faces:
    ax, ay, az = abs(f.normal.x), abs(f.normal.y), abs(f.normal.z)
    for l in f.loops:
        co = l.vert.co
        vz = np.clip((co.z - (PLINTH_H + 0.13)) / DOOR_H, 0.02, 0.98)
        ux = (co.x + 4.5) / 2.2 if ay >= ax else (co.y + 2.5) / 2.2
        l[uv_d].uv = (ux, vz)
bm_duv.to_mesh(o_doors.data)
bm_duv.free()

# 3.7 Authentic Lathe-Turned Vase Balustrade at Right Porch End (`Lan can con tiện bầu tiện tròn rêu mốc`)
BAL_Y = -2.86
BAL_X_MIN = 2.48
BAL_X_MAX = 4.46
add_weathered_box("LanCan_De", (BAL_X_MIN + BAL_X_MAX) * 0.5, BAL_Y, PLINTH_H + 0.06, BAL_X_MAX - BAL_X_MIN, 0.19, 0.12, mat_mossy_stone, bevel=0.012, cuts=2, jitter=0.004, uv_size=1.6)
add_weathered_box("LanCan_TayVin", (BAL_X_MIN + BAL_X_MAX) * 0.5, BAL_Y, PLINTH_H + 0.49, BAL_X_MAX - BAL_X_MIN + 0.06, 0.22, 0.085, mat_mossy_stone, bevel=0.014, cuts=3, jitter=0.004, uv_size=1.6)
add_weathered_box("LanCan_TruDau", BAL_X_MIN, BAL_Y, PLINTH_H + 0.28, 0.23, 0.23, 0.57, mat_mossy_stone, bevel=0.014, cuts=2, jitter=0.004, uv_size=1.6)

# Classical French-colonial / 1910 Đại Hoàng turned vase baluster profile (`Con tiện bầu rượu`)
baluster_profile = [
    (0.056, 0.00),
    (0.056, 0.04),
    (0.036, 0.07),
    (0.058, 0.14),  # Belly swell!
    (0.048, 0.20),
    (0.028, 0.25),  # Narrow neck!
    (0.044, 0.29),
    (0.054, 0.33),
]
for bi in range(7):
    bx = BAL_X_MIN + 0.25 + bi * 0.255
    add_lathe_object(f"ConTien_Bau_{bi}", baluster_profile, bx, BAL_Y, PLINTH_H + 0.12, 16, mat_mossy_stone)

# 3.8 Lathe-Spun Phù Lãng Stoneware Jar with Cylindrical UV for Glaze Drips & Unglazed Foot!
jar_profile = [
    (0.00, 0.00),
    (0.20, 0.00),
    (0.27, 0.10),
    (0.35, 0.28),
    (0.39, 0.48),
    (0.35, 0.66),
    (0.21, 0.78),
    (0.255, 0.83),
    (0.235, 0.855),
    (0.190, 0.78),
    (0.00, 0.74),
]
add_lathe_object("Chum_Sanh_Hien", jar_profile, -2.35, -3.42, 0.0, 36, mat_phulang, col=house_col, uv_cylinder=True)


# ==============================================================================
# 4. EXPORT CLEAN, CONSOLIDATED GAME-READY `.glb` OF NHÀ BÁ KIẾN
# ==============================================================================
print(f"[BMAD Photoreal] Exporting game-ready 3D model (with 2,300+ 3D roof tiles!) to {GLB_OUT}...")
for o in bpy.data.objects:
    o.select_set(o.name in house_col.objects)

bpy.ops.export_scene.gltf(
    filepath=GLB_OUT,
    export_format='GLB',
    use_selection=True,
    export_apply=True,
    export_materials='EXPORT',
)


# ==============================================================================
# 5. PHOTOREALISTIC GARDEN DIORAMA: TRANSLUCENT BANANA GROVE, DRY LEAVES,
#    TRUE 4-PETAL RED IXORA SHRUB & OVERHEAD RURAL POWER WIRES!
# ==============================================================================
print("[BMAD Photoreal] Building photorealistic garden soil bed, translucent banana leaves & 4-petal red ixora...")

# Subdivided Herringbone Brick Courtyard with slight natural rainwater drainage undulation
yard_obj = add_weathered_box("San_Gach_Truoc_Nha", 0.5, -5.8, -0.04, 24.0, 16.5, 0.08, mat_courtyard_brick, col=context_col, bevel=0.004, cuts=6, jitter=0.004, uv_size=3.2)

# Foreground-left weathered mossy brick courtyard rail + 2nd Phù Lãng Jar + Old Rainwater Cistern
add_weathered_box("Tuong_San_Thap_Trai", 3.25, -8.35, 0.24, 0.22, 3.40, 0.48, mat_mossy_stone, col=context_col, bevel=0.016, cuts=3, jitter=0.005, rot_euler=(0, 0, 0.56), uv_size=1.8)
add_weathered_box("TayVin_San_Trai", 3.25, -8.35, 0.50, 0.26, 3.46, 0.075, mat_mossy_stone, col=context_col, bevel=0.014, cuts=3, jitter=0.004, rot_euler=(0, 0, 0.56), uv_size=1.8)
add_lathe_object("Chum_Sanh_SanTrai", [(r * 0.90, z * 0.90) for r, z in jar_profile], 1.95, -7.55, 0.0, 32, mat_phulang, col=context_col, uv_cylinder=True)
add_weathered_box("Be_Nuoc_Cu_Trai", -5.35, -4.65, 0.42, 1.15, 0.95, 0.84, mat_mossy_stone, col=context_col, bevel=0.018, cuts=2, jitter=0.005, uv_size=2.0)

# Neighbor house & old brick gate wall in far-left background (eliminates empty CG horizon!)
add_weathered_box("Nha_HangXom_Xa", -8.9, 1.4, 1.35, 3.8, 3.6, 2.7, mat_plaster, col=context_col, bevel=0.015, cuts=2, jitter=0.005, uv_size=4.0)
add_weathered_box("Mai_HangXom_Xa", -8.9, 1.4, 2.82, 4.1, 3.9, 0.25, mat_mossy_stone, col=context_col, bevel=0.015, cuts=1, jitter=0.003, uv_size=2.5)

# Damp Dark Humus Soil Bed flush with a weathered brick curb + lush weeds (`Bồn đất ven tường hồi có vỉa gạch cổ`)
soil_n = fbm_2d((512, 512), 28, 28, 5, seed=401)
soil_rgb = np.stack([
    0.13 + 0.06 * soil_n,
    0.10 + 0.05 * soil_n,
    0.07 + 0.03 * soil_n,
], axis=-1)
img_soil_c = save_image("damp_soil_albedo", soil_rgb)
img_soil_r = save_gray_image("damp_soil_rough", np.clip(0.80 + 0.16 * soil_n, 0.68, 0.98))
img_soil_n = save_image("damp_soil_normal", height_to_normal_rgb(soil_n, strength=6.0), is_data=True)
mat_damp_soil = make_photoreal_pbr("Mat_DatAmVuon", img_soil_c, img_soil_r, img_soil_n, normal_strength=1.4, uv_scale=(3.0, 3.0))
add_weathered_box("Luon_Dat_Ben_Hoi", 6.55, -2.85, 0.008, 3.60, 7.60, 0.025, mat_damp_soil, col=context_col, bevel=0.01, cuts=5, jitter=0.008, uv_size=2.0)
# Old mossy brick border edging along soil bed
for bi_c in range(14):
    add_weathered_box(f"Via_Gach_Vuon_{bi_c}", 4.76, -6.2 + bi_c * 0.48, 0.03, 0.12, 0.44, 0.07, mat_mossy_stone, col=context_col, bevel=0.012, cuts=1, jitter=0.004, rot_euler=(0, 0, math.sin(bi_c) * 0.05))

# Parallel Leaf-Vein Normal + Weathering Texture for Natural Non-Plastic Banana Fronds!
SZ_L = 512
ul = np.linspace(0, 1, SZ_L)[None, :]
vl = np.linspace(0, 1, SZ_L)[:, None]
leaf_ribs = np.sin(vl * 220.0) * 0.5 + 0.5
leaf_spot = fbm_2d((SZ_L, SZ_L), 14, 14, 5, seed=419)
img_leaf_n = save_image("banana_vein_normal", height_to_normal_rgb(0.65 * leaf_ribs + 0.35 * leaf_spot, strength=3.2), is_data=True)
img_leaf_r = save_gray_image("banana_vein_rough", np.clip(0.42 + 0.28 * leaf_spot + 0.08 * leaf_ribs, 0.32, 0.78))


def upgrade_foliage_material_to_photoreal(mat, base_rgb, brown_blotch_rgb, translucency_fac=0.30):
    """Replaces flat cartoon GLB foliage shaders with veined, blotched, physically-translucent chlorophyll shaders!"""
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    mix_shader = nodes.new('ShaderNodeMixShader')
    mix_shader.inputs['Fac'].default_value = translucency_fac
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    trans = nodes.new('ShaderNodeBsdfTranslucent')

    tc = nodes.new('ShaderNodeTexCoord')
    noise = nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 7.5
    noise.inputs['Detail'].default_value = 6.0
    noise.inputs['Roughness'].default_value = 0.65
    links.new(tc.outputs['Object'], noise.inputs['Vector'])

    ramp = nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.32
    ramp.color_ramp.elements[0].color = (*base_rgb, 1.0)
    ramp.color_ramp.elements[1].position = 0.76
    ramp.color_ramp.elements[1].color = (*brown_blotch_rgb, 1.0)
    links.new(noise.outputs['Fac'], ramp.inputs['Fac'])

    links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
    # Warm sunlit yellow-green backlit transmission!
    trans.inputs['Color'].default_value = (
        min(1.0, base_rgb[0] * 1.55 + 0.08),
        min(1.0, base_rgb[1] * 1.45 + 0.06),
        base_rgb[2] * 0.85,
        1.0,
    )

    tex_r = nodes.new('ShaderNodeTexImage')
    tex_r.image = img_leaf_r
    links.new(tc.outputs['UV'], tex_r.inputs['Vector'])
    links.new(tex_r.outputs['Color'], bsdf.inputs['Roughness'])

    tex_n = nodes.new('ShaderNodeTexImage')
    tex_n.image = img_leaf_n
    nmap = nodes.new('ShaderNodeNormalMap')
    nmap.inputs['Strength'].default_value = 0.85
    links.new(tc.outputs['UV'], tex_n.inputs['Vector'])
    links.new(tex_n.outputs['Color'], nmap.inputs['Color'])
    links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    links.new(nmap.outputs['Normal'], trans.inputs['Normal'])

    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.28

    links.new(bsdf.outputs['BSDF'], mix_shader.inputs[1])
    links.new(trans.outputs['BSDF'], mix_shader.inputs[2])
    links.new(mix_shader.outputs['Shader'], out.inputs['Surface'])


def import_and_upgrade_glb(filename, target_pos, target_height, rot_z_deg=0.0):
    glb_path = os.path.join(ASSET_DIR, filename)
    if not os.path.exists(glb_path):
        return None
    before = set(bpy.data.objects)
    try:
        bpy.ops.import_scene.gltf(filepath=glb_path)
    except Exception as exc:
        print(f"[BMAD Photoreal] Skipping {filename}: {exc}")
        return None
    imported = [o for o in bpy.data.objects if o not in before]
    if not imported:
        return None

    # Remove cartoon flat GroundMound / Cube helper meshes from banana_clump.glb!
    kept = []
    for o in imported:
        if any(bad in o.name for bad in ("GroundMound", "GrassTufts", "Cube")):
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        link_obj(o, context_col)
        kept.append(o)

        # Upgrade banana materials from neon-plastic green to natural weathered Northern Delta chlorophyll!
        if o.type == 'MESH':
            for m in o.data.materials:
                if not m:
                    continue
                if "LeafFresh" in m.name or "LeafUpright" in m.name:
                    upgrade_foliage_material_to_photoreal(m, (0.095, 0.205, 0.042), (0.19, 0.22, 0.055), translucency_fac=0.32)
                elif "LeafYellow" in m.name:
                    upgrade_foliage_material_to_photoreal(m, (0.36, 0.29, 0.065), (0.26, 0.16, 0.055), translucency_fac=0.26)
                elif "LeafDry" in m.name or "Trunk" in m.name:
                    upgrade_foliage_material_to_photoreal(m, (0.20, 0.145, 0.095), (0.11, 0.08, 0.055), translucency_fac=0.05)
                elif "Foliage" in m.name:
                    upgrade_foliage_material_to_photoreal(m, (0.075, 0.155, 0.038), (0.13, 0.17, 0.045), translucency_fac=0.25)

    bpy.context.view_layer.update()
    min_z, max_z = 1e9, -1e9
    min_x, max_x = 1e9, -1e9
    min_y, max_y = 1e9, -1e9
    for o in kept:
        if o.type == 'MESH':
            for corner in o.bound_box:
                wc = o.matrix_world @ Vector(corner)
                min_z = min(min_z, wc.z)
                max_z = max(max_z, wc.z)
                min_x = min(min_x, wc.x)
                max_x = max(max_x, wc.x)
                min_y = min(min_y, wc.y)
                max_y = max(max_y, wc.y)

    cur_h = max(0.05, max_z - min_z)
    sf = target_height / cur_h
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    parent_empty = bpy.data.objects.new(f"Wrap_{filename}", None)
    link_obj(parent_empty, context_col)
    for o in kept:
        if o.parent is None or o.parent not in kept:
            o.parent = parent_empty
            o.location.x -= cx
            o.location.y -= cy
            o.location.z -= min_z

    parent_empty.scale = (sf, sf, sf)
    parent_empty.rotation_euler = (0, 0, math.radians(rot_z_deg))
    parent_empty.location = target_pos
    return parent_empty


# HIGH-POLY PROCEDURAL WIND-SHREDDED BANANA GROVE (`Chuối tiêu Bắc Bộ lá nhọn thuôn dài, xé thùy gió tự nhiên & tàu khô rũ!`)
# Replaces low-poly rectangular `banana_clump.glb` leaves that had square scissor-cut tips!
mat_banana_fresh = bpy.data.materials.new("Mat_LaChuoiTuoiThat")
upgrade_foliage_material_to_photoreal(mat_banana_fresh, (0.105, 0.235, 0.042), (0.20, 0.24, 0.055), translucency_fac=0.38)

mat_banana_aging = bpy.data.materials.new("Mat_LaChuoiGiaVang")
upgrade_foliage_material_to_photoreal(mat_banana_aging, (0.38, 0.31, 0.065), (0.24, 0.15, 0.05), translucency_fac=0.30)

mat_banana_dead = bpy.data.materials.new("Mat_TauChuoiKhoHeo")
upgrade_foliage_material_to_photoreal(mat_banana_dead, (0.24, 0.175, 0.115), (0.12, 0.085, 0.055), translucency_fac=0.06)

mat_banana_stem = bpy.data.materials.new("Mat_ThanChuoiBe")
upgrade_foliage_material_to_photoreal(mat_banana_stem, (0.18, 0.21, 0.085), (0.19, 0.13, 0.075), translucency_fac=0.05)


def build_hyperreal_banana_plant(name, bx, by, height=3.6, lean_x=-0.06, lean_y=-0.04, seed=101):
    """
    Builds a botanical Musa paradisiaca banana plant with:
    - Layered pseudostem sheaths (`thân chuối nhiều lớp bẹ ôm tròn`)
    - Graceful 3D petiole & central midrib (`sống lá chuối cong vút`)
    - Tapered elliptical lamina split into natural wind-torn feather lobes (`lá chuối xé rách tự nhiên theo gân ngang!`)
    - Hanging dead brown dried fronds (`tàu chuối khô rũ dọc thân`)!
    """
    rng = random.Random(seed)
    bm_trunk = bmesh.new()
    bm_fresh = bmesh.new()
    bm_aging = bmesh.new()
    bm_dead = bmesh.new()

    uv_f = bm_fresh.loops.layers.uv.verify()
    uv_a = bm_aging.loops.layers.uv.verify()
    uv_d = bm_dead.loops.layers.uv.verify()

    crown_h = height * 0.62
    # Curved layered pseudostem
    segs_t = 12
    rings_t = []
    for i in range(segs_t + 1):
        t = i / segs_t
        r = (0.135 * (1.0 - 0.34 * t)) * (height / 3.6)
        cx_t = bx + lean_x * (t ** 1.5) * crown_h
        cy_t = by + lean_y * (t ** 1.5) * crown_h
        cz_t = t * crown_h
        ring = []
        for s in range(16):
            ang = (s / 16) * math.pi * 2.0
            # Subtle overlapping leaf-sheath flutes around trunk
            flute = 1.0 + 0.04 * math.sin(ang * 5.0 + t * 3.0)
            ring.append(bm_trunk.verts.new((cx_t + math.cos(ang) * r * flute, cy_t + math.sin(ang) * r * flute, cz_t)))
        rings_t.append(ring)
    for i in range(segs_t):
        for s in range(16):
            sn = (s + 1) % 16
            bm_trunk.faces.new([rings_t[i][s], rings_t[i][sn], rings_t[i + 1][sn], rings_t[i + 1][s]])

    crown_pos = Vector((bx + lean_x * crown_h, by + lean_y * crown_h, crown_h - 0.08))

    # Build 9 living arched wind-split fronds + 4 hanging dead crumpled brown fronds!
    total_fronds = 13
    for fi in range(total_fronds):
        is_dead = fi < 4
        is_aging = (4 <= fi < 6)
        bm_target = bm_dead if is_dead else (bm_aging if is_aging else bm_fresh)
        uv_target = uv_d if is_dead else (uv_a if is_aging else uv_f)

        if is_dead:
            yaw = rng.uniform(0, math.pi * 2.0)
            elev = rng.uniform(-1.15, -0.55)  # Hangs down against trunk / roof!
            frond_len = height * rng.uniform(0.38, 0.52)
            max_w = frond_len * 0.22
            droop_strength = 0.55
            start_pos = crown_pos - Vector((0, 0, rng.uniform(0.08, 0.42)))
        else:
            yaw = ((fi - 4) / (total_fronds - 4)) * math.pi * 2.0 + rng.uniform(-0.28, 0.28)
            elev = rng.uniform(0.32, 0.98)
            frond_len = height * rng.uniform(0.52, 0.78)
            max_w = frond_len * 0.25
            droop_strength = rng.uniform(0.36, 0.54)
            start_pos = crown_pos + Vector((0, 0, rng.uniform(-0.05, 0.12)))

        dir_h = Vector((math.cos(yaw), math.sin(yaw), 0.0))
        side_h = Vector((-math.sin(yaw), math.cos(yaw), 0.0))

        # Spine curve with petiole (first 16% narrow stalk) -> broad tapered leaf blade -> pointed tip!
        spine_steps = 26
        spine_pts = []
        for s in range(spine_steps + 1):
            t = s / spine_steps
            fwd = frond_len * (t * math.cos(elev) + 0.12 * (t ** 2))
            z_arc = frond_len * (t * math.sin(elev) - droop_strength * (t ** 2.15))
            lateral_sway = math.sin(t * 3.5 + fi) * 0.045 * t
            pt = start_pos + dir_h * fwd + side_h * lateral_sway + Vector((0.0, 0.0, z_arc))
            spine_pts.append(pt)

        # Thinned central midrib stalk (`sống tàu lá chuối`)
        for s in range(spine_steps - 1):
            p0, p1 = spine_pts[s], spine_pts[s + 1]
            r_mid = max(0.003, 0.020 * (1.0 - (s / spine_steps) * 0.88))
            sv = p1 - p0
            res_m = bmesh.ops.create_cone(bm_trunk if not is_dead else bm_dead, cap_ends=False, segments=5, radius1=r_mid, radius2=r_mid * 0.9, depth=sv.length)
            bmesh.ops.rotate(bm_trunk if not is_dead else bm_dead, matrix=sv.normalized().to_track_quat('Z', 'Y').to_matrix(), verts=res_m['verts'])
            bmesh.ops.translate(bm_trunk if not is_dead else bm_dead, vec=(p0 + p1) * 0.5, verts=res_m['verts'])

        # Split leaf blade into natural wind-torn ribbon lobes (`xé thùy lá chuối tự nhiên — KHÔNG kết nối ngang qua vết rách!`)
        # Blade starts at s = 3 (after petiole) and tapers smoothly to a pointed apex at s = spine_steps!
        for side_sign in (-1.0, 1.0):
            s = 3
            while s < spine_steps:
                # Each wind-torn lobe spans 2 to 5 segments along the midrib!
                lobe_span = rng.randint(2, 5)
                s_end = min(spine_steps, s + lobe_span)
                lobe_flutter_z = rng.uniform(-0.035, 0.035)
                lobe_curl = rng.uniform(0.06, 0.16)

                prev_inner = None
                prev_mid = None
                prev_outer = None
                for k in range(s, s_end + 1):
                    tk = (k - 3) / (spine_steps - 3)  # 0 at blade base -> 1 at pointed apex!
                    # True botanical banana silhouette: rounded base, broad middle, smooth pointed tip (`0.0` at apex!)
                    envelope = math.sin(min(1.0, tk) * math.pi) ** 0.72 * (1.0 - 0.18 * tk)
                    w_k = max_w * 0.5 * envelope
                    # Slight V-gap right at the wind-tear boundary so sunlight shines through real slits in the leaf!
                    if k == s and s > 3:
                        w_k *= 0.92

                    sp = spine_pts[k]
                    tang = (spine_pts[min(spine_steps, k + 1)] - spine_pts[max(0, k - 1)]).normalized()
                    # Vein runs diagonally forward-outward at ~70° from midrib just like real Musa veins!
                    vein_dir = (side_h * side_sign * 0.94 + tang * 0.34).normalized()

                    v_in = bm_target.verts.new(sp + Vector((0, 0, 0.004)))
                    v_md = bm_target.verts.new(sp + vein_dir * (w_k * 0.55) + Vector((0, 0, w_k * 0.08 + lobe_flutter_z * 0.5)))
                    v_out = bm_target.verts.new(sp + vein_dir * w_k + Vector((0, 0, -w_k * lobe_curl + lobe_flutter_z)))

                    if prev_inner is not None and w_k > 0.002:
                        f1 = bm_target.faces.new([prev_inner, v_in, v_md, prev_mid])
                        f2 = bm_target.faces.new([prev_mid, v_md, v_out, prev_outer])
                        for fl, u_vals in ((f1, (0.0, 0.5)), (f2, (0.5, 1.0))):
                            for lp_i, lp in enumerate(fl.loops):
                                lp[uv_target].uv = (u_vals[lp_i // 2], tk)

                    prev_inner, prev_mid, prev_outer = v_in, v_md, v_out
                s = s_end  # Next lobe starts cleanly with a real wind-split gap between lobes!

    for suf, bm_p, mat_p in [
        ("Trunk", bm_trunk, mat_banana_stem),
        ("Fresh", bm_fresh, mat_banana_fresh),
        ("Aging", bm_aging, mat_banana_aging),
        ("Dead", bm_dead, mat_banana_dead),
    ]:
        bmesh.ops.recalc_face_normals(bm_p, faces=bm_p.faces)
        mp = bpy.data.meshes.new(f"{name}_{suf}")
        bm_p.to_mesh(mp)
        bm_p.free()
        for p in mp.polygons:
            p.use_smooth = True
        op = bpy.data.objects.new(f"{name}_{suf}", mp)
        op.data.materials.append(mat_p)
        link_obj(op, context_col)


# Cluster of 3 natural multi-height banana plants right beside the mottled right gable wall (exact match to reference photo!)
build_hyperreal_banana_plant("Chuoi_Chinh_1", 5.65, -2.05, height=4.45, lean_x=-0.08, lean_y=-0.06, seed=101)
build_hyperreal_banana_plant("Chuoi_Con_2", 5.08, -3.15, height=2.68, lean_x=-0.05, lean_y=-0.09, seed=202)
build_hyperreal_banana_plant("Chuoi_Sau_3", 6.35, -1.15, height=4.10, lean_x=0.05, lean_y=-0.04, seed=303)

# True 4-Petal Crimson-Vermilion Ixora Shrub (`Khóm hoa mẫu đơn đỏ 4 cánh thật` — ZERO toy spheres!)
mat_ixora_stem = make_photoreal_pbr("Mat_CanhMauDon", img_pillar_c, img_wood_r, img_wood_n, normal_strength=1.0, ao_dirt_strength=0.3)
mat_ixora_leaf = bpy.data.materials.new("Mat_LaMauDonThat")
upgrade_foliage_material_to_photoreal(mat_ixora_leaf, (0.048, 0.135, 0.024), (0.11, 0.15, 0.032), translucency_fac=0.22)

mat_ixora_crimson = bpy.data.materials.new("Mat_HoaMauDonDoThat")
upgrade_foliage_material_to_photoreal(mat_ixora_crimson, (0.68, 0.095, 0.018), (0.82, 0.22, 0.035), translucency_fac=0.28)


def build_photoreal_ixora_bush(name, root_x, root_y, bush_h=1.58, seed=77):
    rng = random.Random(seed)
    bm_stem = bmesh.new()
    bm_leaf = bmesh.new()
    bm_flower = bmesh.new()

    num_stems = 42
    for si in range(num_stems):
        az = (si / num_stems) * math.pi * 2.0 + rng.uniform(-0.35, 0.35)
        spread = rng.uniform(0.12, 0.88)
        top_h = bush_h * rng.uniform(0.32, 1.05)

        # Gnarly curved branching stem (bends outward naturally instead of straight vertical sticks!)
        pts = [
            Vector((root_x + math.cos(az) * 0.08, root_y + math.sin(az) * 0.08, 0.02)),
            Vector((root_x + math.cos(az + 0.25) * spread * 0.62, root_y + math.sin(az + 0.25) * spread * 0.62, top_h * 0.48)),
            Vector((root_x + math.cos(az) * spread, root_y + math.sin(az) * spread, top_h)),
        ]
        for pi in range(len(pts) - 1):
            p0, p1 = pts[pi], pts[pi + 1]
            seg_vec = p1 - p0
            res = bmesh.ops.create_cone(bm_stem, cap_ends=True, cap_tris=True, segments=5, radius1=0.009, radius2=0.005, depth=seg_vec.length)
            rot = seg_vec.normalized().to_track_quat('Z', 'Y').to_matrix()
            bmesh.ops.rotate(bm_stem, matrix=rot, verts=res['verts'])
            bmesh.ops.translate(bm_stem, vec=(p0 + p1) * 0.5, verts=res['verts'])

        steps = 11
        for st in range(1, steps + 1):
            t = st / steps
            pos = ((1 - t) ** 2) * pts[0] + 2 * (1 - t) * t * pts[1] + (t ** 2) * pts[2]
            for w_idx in range(4):
                l_ang = az + w_idx * (math.pi * 0.5) + st * 0.95 + rng.uniform(-0.22, 0.22)
                pitch = rng.uniform(-0.08, 0.58)
                llen = rng.uniform(0.12, 0.185)
                lw = llen * 0.40
                dir_xy = Vector((math.cos(l_ang), math.sin(l_ang), 0.0))
                side_xy = Vector((-math.sin(l_ang), math.cos(l_ang), 0.0))
                up_v = Vector((0.0, 0.0, 1.0))

                v_base = bm_leaf.verts.new(pos)
                v_mid = bm_leaf.verts.new(pos + dir_xy * (llen * 0.52) + up_v * (llen * math.sin(pitch) * 0.55))
                v_l = bm_leaf.verts.new(pos + dir_xy * (llen * 0.48) + side_xy * lw + up_v * (llen * math.sin(pitch) * 0.68))
                v_r = bm_leaf.verts.new(pos + dir_xy * (llen * 0.48) - side_xy * lw + up_v * (llen * math.sin(pitch) * 0.68))
                v_tip = bm_leaf.verts.new(pos + dir_xy * llen + up_v * (llen * math.sin(pitch) * 0.72 - 0.015))
                bm_leaf.faces.new([v_base, v_l, v_tip, v_mid])
                bm_leaf.faces.new([v_base, v_mid, v_tip, v_r])

        # Rich Blooming Spherical Umbels of 28 4-Petal Crimson-Red Ixora Florets!
        if si % 2 == 0:
            umbel_center = pts[2] + Vector((0.0, 0.0, 0.025))
            for fi in range(28):
                th = rng.uniform(0, math.pi * 2.0)
                ph = rng.uniform(0.0, 1.35)
                r_umb = 0.082
                fl_dir = Vector((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph)))
                fl_pos = umbel_center + fl_dir * rng.uniform(0.040, r_umb)
                rot_fl = fl_dir.to_track_quat('Z', 'Y').to_matrix()
                for cross_ang in (0.0, math.pi * 0.5):
                    p_len = 0.021
                    p_w = 0.0072
                    ca, sa = math.cos(cross_ang), math.sin(cross_ang)
                    vp0 = bm_flower.verts.new(fl_pos + rot_fl @ Vector((ca * p_len, sa * p_len, -0.002)))
                    vp1 = bm_flower.verts.new(fl_pos + rot_fl @ Vector((-sa * p_w, ca * p_w, 0.002)))
                    vp2 = bm_flower.verts.new(fl_pos + rot_fl @ Vector((-ca * p_len, -sa * p_len, -0.002)))
                    vp3 = bm_flower.verts.new(fl_pos + rot_fl @ Vector((sa * p_w, -ca * p_w, 0.002)))
                    bm_flower.faces.new([vp0, vp1, vp2, vp3])

    for suffix, bm_part, mat_part in [
        ("Stems", bm_stem, mat_ixora_stem),
        ("Leaves", bm_leaf, mat_ixora_leaf),
        ("Flowers", bm_flower, mat_ixora_crimson),
    ]:
        bmesh.ops.recalc_face_normals(bm_part, faces=bm_part.faces)
        m = bpy.data.meshes.new(f"{name}_{suffix}")
        bm_part.to_mesh(m)
        bm_part.free()
        o = bpy.data.objects.new(f"{name}_{suffix}", m)
        o.data.materials.append(mat_part)
        link_obj(o, context_col)


build_photoreal_ixora_bush("Bui_MauDon_1", 6.48, -5.85, bush_h=1.52, seed=77)
build_photoreal_ixora_bush("Bui_MauDon_2", 6.12, -4.62, bush_h=1.78, seed=91)

# Background rural trees on both left & right horizons so there is zero empty horizon band!
import_and_upgrade_glb("nature-tree-broadleaf-kit.glb", (-7.2, 3.8, 0.0), target_height=6.2, rot_z_deg=35.0)
import_and_upgrade_glb("nature-bamboo-kit.glb", (-9.6, -1.8, 0.0), target_height=5.8, rot_z_deg=15.0)
import_and_upgrade_glb("nature-tree-broadleaf-kit.glb", (8.8, 4.5, 0.0), target_height=6.8, rot_z_deg=120.0)
import_and_upgrade_glb("nature-bamboo-kit.glb", (10.5, 1.2, 0.0), target_height=6.2, rot_z_deg=75.0)

# Two Subtle Overhead Rural Power Wires (`2 sợi dây điện mảnh vắt chéo bầu trời như ảnh gốc!`)
mat_wire = bpy.data.materials.new("Mat_DayDien")
mat_wire.use_nodes = True
mat_wire.node_tree.nodes.get("Principled BSDF").inputs["Base Color"].default_value = (0.06, 0.06, 0.065, 1.0)


def build_catenary_wire(name, p_start, p_end, sag=0.35):
    bm_w = bmesh.new()
    p0, p1 = Vector(p_start), Vector(p_end)
    segs = 20
    pts = [p0.lerp(p1, i / segs) - Vector((0, 0, math.sin((i / segs) * math.pi) * sag)) for i in range(segs + 1)]
    for i in range(segs):
        sv = pts[i + 1] - pts[i]
        res = bmesh.ops.create_cone(bm_w, cap_ends=False, segments=6, radius1=0.006, radius2=0.006, depth=sv.length)
        bmesh.ops.rotate(bm_w, matrix=sv.normalized().to_track_quat('Z', 'Y').to_matrix(), verts=res['verts'])
        bmesh.ops.translate(bm_w, vec=(pts[i] + pts[i + 1]) * 0.5, verts=res['verts'])
    mw = bpy.data.meshes.new(name)
    bm_w.to_mesh(mw)
    bm_w.free()
    ow = bpy.data.objects.new(name, mw)
    ow.data.materials.append(mat_wire)
    link_obj(ow, context_col)


build_catenary_wire("Day_Dien_1", (-4.5, -6.5, 6.35), (8.2, 1.2, 5.15), sag=0.28)
build_catenary_wire("Day_Dien_2", (-5.2, -5.8, 6.55), (8.0, 2.0, 5.35), sag=0.32)


# ==============================================================================
# 6. TRUE 32-BIT FLOAT HDRI EQUIRECTANGULAR SKY DOME + 35MM OPTICAL DOF CAMERA
# ==============================================================================
print("[BMAD Photoreal] Synthesizing 32-bit Float HDRI Overcast Northern Delta Sky Dome...")
HDR_W, HDR_H = 1024, 512
lon = np.linspace(-np.pi, np.pi, HDR_W, endpoint=False, dtype=np.float32)[None, :]
lat = np.linspace(-np.pi * 0.5, np.pi * 0.5, HDR_H, dtype=np.float32)[:, None]

dx = np.cos(lat) * np.cos(lon)
dy = np.cos(lat) * np.sin(lon)
dz = np.sin(lat)

# Sun direction in upper front-left sky (soft overcast cloud glow matching photo!)
sun_az = math.radians(-115.0)
sun_el = math.radians(48.0)
sx_d = math.cos(sun_el) * math.cos(sun_az)
sy_d = math.cos(sun_el) * math.sin(sun_az)
sz_d = math.sin(sun_el)
cos_sun = np.clip(dx * sx_d + dy * sy_d + dz * sz_d, 0.0, 1.0)

clouds_macro = fbm_2d((HDR_H, HDR_W), 6, 3, 5, seed=701)
clouds_wisps = fbm_2d((HDR_H, HDR_W), 18, 9, 4, seed=719)
cloud_density = 0.55 * clouds_macro + 0.45 * clouds_wisps

# Upper sky: natural Hà Nam humid overcast silver-blue sky + bright diffused cloud break around sun!
horizon_haze = np.exp(-np.clip(dz, 0.0, 1.0) * 3.8)
sky_blue = np.stack([
    0.58 + 0.30 * horizon_haze,
    0.68 + 0.22 * horizon_haze,
    0.84 + 0.10 * horizon_haze,
], axis=-1)
cloud_lit = np.stack([
    0.92 + 0.18 * cloud_density,
    0.94 + 0.17 * cloud_density,
    0.97 + 0.15 * cloud_density,
], axis=-1)

hdr_sky = (sky_blue * (1.0 - cloud_density[..., None] * 0.78) + cloud_lit * (cloud_density[..., None] * 0.78)) * 1.45
# Diffused HDR sun patch behind thin stratus clouds (luminance up to ~16 -> realistic soft natural shadows!)
sun_lobe = (cos_sun ** 28.0) * 14.5 + (cos_sun ** 5.0) * 1.65
hdr_sky += np.stack([sun_lobe * 1.06, sun_lobe * 0.99, sun_lobe * 0.90], axis=-1)

# Lower hemisphere + treeline (`dz < 0.04`): warm brick/earth + dark rural green tree horizon so reflections & GI bounce are 100% realistic!
tree_line = 0.045 + 0.035 * fbm_2d((HDR_H, HDR_W), 32, 4, 3, seed=733)
below_trees = np.clip((tree_line - dz) * 28.0, 0.0, 1.0)[..., None]
ground_bounce = np.where(
    (dz < -0.05)[..., None],
    np.broadcast_to(np.array([0.22, 0.14, 0.10], dtype=np.float32), (HDR_H, HDR_W, 3)),  # Warm terracotta courtyard bounce
    np.broadcast_to(np.array([0.10, 0.15, 0.08], dtype=np.float32), (HDR_H, HDR_W, 3)),  # Dark village treeline horizon
)
hdr_rgb = hdr_sky * (1.0 - below_trees) + ground_bounce * below_trees

hdr_rgba = np.ones((HDR_H, HDR_W, 4), dtype=np.float32)
hdr_rgba[:, :, :3] = hdr_rgb
hdr_exr_path = os.path.join(TEX_DIR, "dai_hoang_sky_32bit.exr")
hdr_img = bpy.data.images.new("DaiHoang_HDRI_32bit", width=HDR_W, height=HDR_H, alpha=False, float_buffer=True)
hdr_img.pixels.foreach_set(hdr_rgba.ravel())
hdr_img.filepath_raw = hdr_exr_path
hdr_img.file_format = 'OPEN_EXR'
hdr_img.save()

world = bpy.data.worlds.new("LangDaiHoang_Photoreal_HDRI")
scene.world = world
world.use_nodes = True
wnodes = world.node_tree.nodes
wlinks = world.node_tree.links
wnodes.clear()

w_out = wnodes.new('ShaderNodeOutputWorld')
w_bg = wnodes.new('ShaderNodeBackground')
w_bg.inputs['Strength'].default_value = 1.48
w_env = wnodes.new('ShaderNodeTexEnvironment')
w_env.image = hdr_img
wlinks.new(w_env.outputs['Color'], w_bg.inputs['Color'])
wlinks.new(w_bg.outputs['Background'], w_out.inputs['Surface'])

# Soft cloud-diffused physical daylight Sun (creates crisp natural micro-shadows across every 3D roof tile & leaf!)
sun_data = bpy.data.lights.new("Sun_DaiHoang_Daylight", type='SUN')
sun_data.energy = 1.85
sun_data.angle = math.radians(20.0)  # Soft overcast sky sun penumbra matching documentary photo!
sun_data.color = (1.0, 0.98, 0.94)
sun_obj = bpy.data.objects.new("Sun_DaiHoang_Daylight", sun_data)
sun_obj.rotation_euler = (math.radians(46), math.radians(14), math.radians(26))
link_obj(sun_obj, context_col)


def create_photoreal_camera(name, pos, target, lens_mm=31.0, fstop=5.6):
    cam_data = bpy.data.cameras.new(name)
    cam_data.lens = lens_mm
    cam_data.sensor_width = 36.0
    cam_data.dof.use_dof = True
    cam_data.dof.aperture_fstop = fstop
    cam_data.dof.focus_distance = (Vector(target) - Vector(pos)).length

    cam_obj = bpy.data.objects.new(name, cam_data)
    cam_obj.location = Vector(pos)
    direction = Vector(target) - Vector(pos)
    cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    link_obj(cam_obj, context_col)
    return cam_obj


cam_photo = create_photoreal_camera(
    "Camera_PhotoMatch",
    pos=(7.55, -9.65, 1.44),
    target=(1.05, -1.65, 1.96),
    lens_mm=31.0,
    fstop=5.6,
)

cam_overview = create_photoreal_camera(
    "Camera_Overview3D",
    pos=(-6.90, -9.80, 3.85),
    target=(0.35, -0.95, 1.95),
    lens_mm=33.0,
    fstop=8.0,
)

# Configure High-Quality Cycles GPU OPTIX Renderer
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
            print(f"[BMAD Photoreal] Cycles GPU acceleration enabled via {compute_type}!")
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
scene.view_settings.exposure = 0.22

bpy.ops.wm.save_as_mainfile(filepath=BLEND_OUT)
print(f"[BMAD Photoreal] Saved Blender 5.2 scene to {BLEND_OUT}")


def apply_optical_film_finish(png_path, seed=909):
    """
    Applies subtle real-camera optical finishing to remove denoiser 'plastic smoothness':
    - Micro chromatic dispersion near frame corners (0.8px)
    - Natural 35mm lens peripheral vignette (8%)
    - Subtle ISO-200 luminance film grain (sigma = 0.011) so micro-surfaces read like a real DSLR photograph!
    """
    img = bpy.data.images.load(png_path)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((h, w, 4))
    rgb = arr[:, :, :3].copy()

    # 1) Subtle radial optical vignette
    yy_n = np.linspace(-1.0, 1.0, h, dtype=np.float32)[:, None]
    xx_n = np.linspace(-1.0, 1.0, w, dtype=np.float32)[None, :]
    r2 = xx_n * xx_n * 0.75 + yy_n * yy_n * 0.75
    vignette = 1.0 - 0.11 * (r2 ** 1.35)
    rgb *= vignette[..., None]

    # 2) Subtle lateral chromatic micro-fringing at outer 20% corners
    rgb_shift_r = np.roll(rgb[:, :, 0], 1, axis=1)
    edge_fac = np.clip((r2 - 0.35) * 0.65, 0.0, 0.45)
    rgb[:, :, 0] = rgb[:, :, 0] * (1.0 - edge_fac) + rgb_shift_r * edge_fac

    # 3) Organic ISO-200 luminance micro-grain (stronger in midtones, zero in pure highlights — kills denoiser waxiness!)
    rng = np.random.default_rng(seed)
    lum = 0.2126 * rgb[:, :, 0] + 0.7152 * rgb[:, :, 1] + 0.0722 * rgb[:, :, 2]
    midtone_weight = 4.0 * lum * (1.0 - np.clip(lum, 0.0, 1.0))
    grain = rng.normal(0.0, 0.0115, size=(h, w)).astype(np.float32) * (0.35 + 0.65 * midtone_weight)
    rgb = np.clip(rgb + grain[..., None], 0.0, 1.0)

    arr[:, :, :3] = rgb
    img.pixels.foreach_set(arr.ravel())
    img.save()
    bpy.data.images.remove(img)


# Render View 1 (Exact Photo-Match Angle)
scene.camera = cam_photo
render_path_1 = os.path.join(RENDER_DIR, "nha_ba_kien_3d_goc_anh_mau.png")
scene.render.filepath = render_path_1
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(render_path_1, seed=901)
print(f"[BMAD Photoreal] Rendered & Film-Finished Photo-Match View -> {render_path_1}")

# Render View 2 (3/4 Architectural Showcase)
scene.camera = cam_overview
render_path_2 = os.path.join(RENDER_DIR, "nha_ba_kien_3d_toan_canh.png")
scene.render.filepath = render_path_2
bpy.ops.render.render(write_still=True)
apply_optical_film_finish(render_path_2, seed=902)
print(f"[BMAD Photoreal] Rendered & Film-Finished 3/4 Overview -> {render_path_2}")
print("[BMAD Photoreal] ALL DONE!")
