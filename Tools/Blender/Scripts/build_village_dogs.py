import os
import math
import bpy
import bmesh
import numpy as np
from mathutils import Vector, Euler, Quaternion, Matrix

PROJECT_DIR = r"c:\Users\long\Desktop\GAME"
BLENDER_DIR = os.path.join(PROJECT_DIR, "blender")
TEX_DIR = os.path.join(BLENDER_DIR, "textures_dogs")
CUSTOM_MODELS_DIR = os.path.join(PROJECT_DIR, "wwwroot", "models", "custom")
REF_SHIBA_GLTF = r"C:\Users\long\.gemini\antigravity\brain\0cea8c2c-ef6b-438b-b36f-8927df761488\scratch\dog_refs\shiba2\scene.gltf"
REF_SHIBA_TEX_DIR = os.path.join(os.path.dirname(REF_SHIBA_GLTF), "textures")

os.makedirs(TEX_DIR, exist_ok=True)
os.makedirs(CUSTOM_MODELS_DIR, exist_ok=True)


# ==============================================================================
# 1. FAST NUMPY IMAGE & SEPARABLE GAUSSIAN FILTER HELPERS (ZERO SCIPY NEEDED)
# ==============================================================================
def box_blur_2d(arr, radius):
    """Fast 3-pass separable box blur approximating a smooth Gaussian kernel."""
    if radius <= 0:
        return arr.copy()
    out = arr.astype(np.float32, copy=True)
    w = 2 * radius + 1
    for _ in range(3):
        # Horizontal pass
        pad_x = np.pad(out, ((0, 0), (radius, radius)) + ((0, 0),) * (out.ndim - 2), mode='edge')
        csum_x = np.cumsum(pad_x, axis=1, dtype=np.float32)
        out = (csum_x[:, w - 1:] - np.pad(csum_x[:, :-w], ((0, 0), (1, 0)) + ((0, 0),) * (out.ndim - 2))) / float(w)
        # Vertical pass
        pad_y = np.pad(out, ((radius, radius), (0, 0)) + ((0, 0),) * (out.ndim - 2), mode='edge')
        csum_y = np.cumsum(pad_y, axis=0, dtype=np.float32)
        out = (csum_y[w - 1:, :] - np.pad(csum_y[:-w, :], ((1, 0), (0, 0)) + ((0, 0),) * (out.ndim - 2))) / float(w)
    return out


def load_png_as_np(filepath, target_sz=1024, is_data=False):
    img = bpy.data.images.load(filepath, check_existing=False)
    if img.size[0] != target_sz or img.size[1] != target_sz:
        img.scale(target_sz, target_sz)
    w, h = img.size[0], img.size[1]
    ch = img.channels
    px = np.array(img.pixels[:], dtype=np.float32).reshape((h, w, ch))
    # Flip vertically so row 0 = top (v_uv = 1.0), row H-1 = bottom (v_uv = 0.0)
    px_top = px[::-1, :, :3].copy()
    bpy.data.images.remove(img)
    return px_top


def save_np_image(name, rgb, is_data=False):
    h, w = rgb.shape[:2]
    path = os.path.join(TEX_DIR, f"{name}.png")
    rgba = np.ones((h, w, 4), dtype=np.float32)
    if rgb.ndim == 2:
        rgba[:, :, 0] = np.clip(rgb, 0.0, 1.0)
        rgba[:, :, 1] = rgba[:, :, 0]
        rgba[:, :, 2] = rgba[:, :, 0]
    elif rgb.shape[2] == 3:
        rgba[:, :, :3] = np.clip(rgb, 0.0, 1.0)
    else:
        rgba = np.clip(rgb, 0.0, 1.0)
    rgba_bl = rgba[::-1, :, :].ravel()
    old = bpy.data.images.get(name)
    if old:
        bpy.data.images.remove(old)
    img = bpy.data.images.new(name=name, width=w, height=h, alpha=False)
    img.pixels.foreach_set(rgba_bl)
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    if is_data:
        img.colorspace_settings.name = 'Non-Color'
    return img


# ==============================================================================
# 2. RASTERIZE 3D REST-POSE ANATOMY TO UV SPACE & MASTER NON-PLASTIC FUR MAPS
# ==============================================================================
def rasterize_mesh_3d_to_uv(mesh_obj, sz=1024):
    """Maps every pixel (u, v) on `Object_10` to its exact 3D rest coordinate (x, y, z) in cm."""
    pos_buf = np.zeros((sz, sz, 3), dtype=np.float32)
    mask_buf = np.zeros((sz, sz), dtype=np.float32)

    me = mesh_obj.data
    me.calc_loop_triangles()
    uv_layer = me.uv_layers.active.data
    verts = me.vertices

    for tri in me.loop_triangles:
        l0, l1, l2 = tri.loops
        uv0 = uv_layer[l0].uv
        uv1 = uv_layer[l1].uv
        uv2 = uv_layer[l2].uv

        # Convert UV (0..1, bottom-up) to top-down pixel coordinates (x_px, y_px)
        x0, y0 = uv0.x * (sz - 1), (1.0 - uv0.y) * (sz - 1)
        x1, y1 = uv1.x * (sz - 1), (1.0 - uv1.y) * (sz - 1)
        x2, y2 = uv2.x * (sz - 1), (1.0 - uv2.y) * (sz - 1)

        min_x = max(0, int(math.floor(min(x0, x1, x2))))
        max_x = min(sz - 1, int(math.ceil(max(x0, x1, x2))))
        min_y = max(0, int(math.floor(min(y0, y1, y2))))
        max_y = min(sz - 1, int(math.ceil(max(y0, y1, y2))))
        if min_x > max_x or min_y > max_y:
            continue

        denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(denom) < 1e-6:
            continue

        p0 = np.array(verts[tri.vertices[0]].co[:], dtype=np.float32)
        p1 = np.array(verts[tri.vertices[1]].co[:], dtype=np.float32)
        p2 = np.array(verts[tri.vertices[2]].co[:], dtype=np.float32)

        xs = np.arange(min_x, max_x + 1, dtype=np.float32)[None, :]
        ys = np.arange(min_y, max_y + 1, dtype=np.float32)[:, None]

        w0 = ((y1 - y2) * (xs - x2) + (x2 - x1) * (ys - y2)) / denom
        w1 = ((y2 - y0) * (xs - x2) + (x0 - x2) * (ys - y2)) / denom
        w2 = 1.0 - w0 - w1

        inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if not np.any(inside):
            continue

        interp = w0[..., None] * p0 + w1[..., None] * p1 + w2[..., None] * p2
        sub_pos = pos_buf[min_y:max_y + 1, min_x:max_x + 1]
        sub_msk = mask_buf[min_y:max_y + 1, min_x:max_x + 1]
        sub_pos[inside] = interp[inside]
        sub_msk[inside] = 1.0

    # Dilate 8 pixels into UV gutter margins so mipmaps never bleed seam artifacts!
    for _ in range(8):
        empty = mask_buf < 0.5
        if not np.any(empty):
            break
        for dy, dx in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            s_msk = np.roll(np.roll(mask_buf, dy, axis=0), dx, axis=1)
            s_pos = np.roll(np.roll(pos_buf, dy, axis=0), dx, axis=1)
            fill = empty & (s_msk > 0.5)
            pos_buf[fill] = s_pos[fill]
            mask_buf[fill] = 1.0
            empty = mask_buf < 0.5

    return pos_buf, mask_buf


def build_photoreal_dog_textures(mesh_obj, sz=1024):
    """
    Masters non-plastic, hair-strand-detailed 1024x1024 PBR maps from the real photographic Shiba fur:
    1) `cau_vang_photoreal_albedo.png` (Rich golden-honey & cream Urajiro Cheems Shiba coat)
    2) `cho_co_photoreal_albedo.png` (Northern Vietnamese `Chó Cỏ` tan-gold coat + smoky charcoal agouti saddleback!)
    3) `dog_photoreal_roughness.png` (0.88..0.96 matte velvet fur + 0.14 glossy wet nose ONLY -> ZERO PLASTIC!)
    4) `dog_photoreal_normal.png` (Sculpted fur-lock normal map fused with photographic hair-fiber micro-normals!)
    """
    base_rgb = load_png_as_np(os.path.join(REF_SHIBA_TEX_DIR, "Material_0_baseColor.png"), target_sz=sz)
    norm_src = load_png_as_np(os.path.join(REF_SHIBA_TEX_DIR, "Material.001_normal.png"), target_sz=sz, is_data=True)

    pos_uv, uv_mask = rasterize_mesh_3d_to_uv(mesh_obj, sz=sz)
    px_x = pos_uv[:, :, 0]
    px_y = pos_uv[:, :, 1]
    px_z = pos_uv[:, :, 2]

    luma = 0.299 * base_rgb[:, :, 0] + 0.587 * base_rgb[:, :, 1] + 0.114 * base_rgb[:, :, 2]
    luma_smooth = np.maximum(0.03, box_blur_2d(luma, radius=6))
    # High-frequency photographic hair-strand detail ratio (preserves every real hair fiber, whisker & pore!)
    hair_fiber_ratio = np.clip(luma / luma_smooth, 0.52, 1.52)

    # Detect wet black nose truffle & dark lips/paw-pads so they stay 100% crisp & wet-glossy!
    is_nose_3d = (uv_mask > 0.5) & (px_y < -55.5) & (px_z > 60.0) & (px_z < 69.5) & (np.abs(px_x) < 4.5)
    is_dark_feature = (luma < 0.17) | is_nose_3d
    protect_feature = np.clip(box_blur_2d(is_dark_feature.astype(np.float32), radius=2), 0.0, 1.0)

    # Soft anatomical underbelly / armpit / inner-leg Ambient Occlusion for grounded 3D volume (never flat!)
    under_ao = np.ones((sz, sz), dtype=np.float32)
    in_under = (uv_mask > 0.5) & (px_z > 14.0) & (px_z < 46.0) & (np.abs(px_x) < 9.5) & (px_y > -28.0) & (px_y < 24.0)
    under_ao = 1.0 - 0.16 * box_blur_2d(in_under.astype(np.float32), radius=10)

    # --------------------------------------------------------------------------
    # A) CẬU VÀNG (CHEEMS SHIBA INU — Crisp Real Photographic Hair Fibers, Photo 2)
    # --------------------------------------------------------------------------
    # Preserve 100% of real photographic fur strands & whiskers, subtly sharpening individual hair fibers!
    shiba_rgb = np.clip(np.power(np.clip(base_rgb, 0.0, 1.0), 1.02) * (hair_fiber_ratio[..., None] ** 0.22), 0.0, 1.0)
    shiba_rgb = shiba_rgb * under_ao[..., None] * (1.0 - protect_feature[..., None]) + base_rgb * protect_feature[..., None]

    # --------------------------------------------------------------------------
    # B) CHÓ CỎ BẮC BỘ (USER PHOTO 3 — Warm Earthy Tan-Gold + Full Flank Smoky Charcoal Blanket!)
    # --------------------------------------------------------------------------
    # 1. Full smoky charcoal-black agouti saddle & flank blanket (`z > 23`, `y > -34` wrapping down shoulders, ribs & neck collar like Photo 3!)
    s_y = np.clip((px_y + 34.0) / 13.0, 0.0, 1.0)
    s_z = np.clip((px_z - 23.0) / 14.0, 0.0, 1.0)
    raw_saddle = (uv_mask > 0.5).astype(np.float32) * s_y * s_z
    # Smoky agouti neck-collar band wrapping around upper neck/throat sides (`y in [-40..-24]`, `z > 49`) like Photo 3!
    raw_collar = (
        (uv_mask > 0.5)
        & (px_y > -41.0)
        & (px_y < -22.0)
        & (px_z > 48.0)
        & (np.abs(px_x) > 3.5)
    ).astype(np.float32) * 0.78
    raw_tail_top = ((uv_mask > 0.5) & (px_y > 18.0) & (px_z > 50.0)).astype(np.float32) * 0.92
    saddle_mask = np.clip(box_blur_2d(np.maximum(np.maximum(raw_saddle, raw_collar), raw_tail_top), radius=11), 0.0, 1.0)

    # 2. Subtle dark agouti widow's-peak brow & dusky muzzle bridge like Photo 3!
    raw_dusky_muzzle = (
        (uv_mask > 0.5)
        & (px_y < -43.0)
        & (px_z > 61.5)
        & (px_z < 71.0)
        & (np.abs(px_x) < 5.2)
    ).astype(np.float32) * 0.48
    raw_brow_peak = (
        (uv_mask > 0.5)
        & (px_y < -33.0)
        & (px_y > -47.0)
        & (px_z > 71.5)
        & (np.abs(px_x) < 4.2)
    ).astype(np.float32) * 0.36
    dusky_face_mask = np.clip(box_blur_2d(raw_dusky_muzzle + raw_brow_peak, radius=8), 0.0, 0.65)

    # 3. Blend stark white Shiba Urajiro cheeks/legs toward warm Vietnamese tan-buff (`vàng rơm`) while keeping paler cream belly
    saturation = np.max(base_rgb, axis=-1) - np.min(base_rgb, axis=-1)
    is_white_coat = (uv_mask > 0.5) & (luma > 0.55) & (saturation < 0.20)
    is_head_or_leg_white = is_white_coat & ((px_y < -24.0) | (px_z < 36.0))
    tan_fill_mask = np.clip(box_blur_2d(is_head_or_leg_white.astype(np.float32), radius=9), 0.0, 1.0)

    # Base warm Vietnamese golden-tan re-hue from photographic Shiba coat (shifts red-orange -> earthy golden-ochre)
    tan_base = np.stack([
        base_rgb[:, :, 0] * 0.93,
        base_rgb[:, :, 1] * 0.97 + base_rgb[:, :, 0] * 0.05,
        base_rgb[:, :, 2] * 0.90 + base_rgb[:, :, 1] * 0.04,
    ], axis=-1)
    warm_buff_target = np.array([0.78, 0.61, 0.40], dtype=np.float32)[None, None, :] * hair_fiber_ratio[..., None]
    choco_rgb = tan_base * (1.0 - tan_fill_mask[..., None] * 0.62) + warm_buff_target * (tan_fill_mask[..., None] * 0.62)

    # Apply smoky charcoal-agouti saddleback (dark charcoal roots + salt-and-pepper guard hair tips from `hair_fiber_ratio`!)
    agouti_charcoal = np.stack([
        0.21 * (hair_fiber_ratio ** 1.25),
        0.19 * (hair_fiber_ratio ** 1.22),
        0.17 * (hair_fiber_ratio ** 1.18),
    ], axis=-1)
    eff_saddle = np.clip(saddle_mask * 0.88 + dusky_face_mask, 0.0, 0.92)
    choco_rgb = choco_rgb * (1.0 - eff_saddle[..., None]) + agouti_charcoal * eff_saddle[..., None]
    choco_rgb = np.clip(choco_rgb * under_ao[..., None], 0.0, 1.0)
    # Restore 100% untouched wet nose, dark lips, whiskers & paw pads!
    choco_rgb = choco_rgb * (1.0 - protect_feature[..., None]) + base_rgb * protect_feature[..., None]

    # --------------------------------------------------------------------------
    # C) NON-PLASTIC MATTE VELVET FUR ROUGHNESS MAP (`0.88..0.97` fur, `0.14` wet nose!)
    # --------------------------------------------------------------------------
    nose_gloss_mask = np.clip(box_blur_2d(is_nose_3d.astype(np.float32), radius=2), 0.0, 1.0)
    fur_rough = np.clip(0.93 - 0.07 * (hair_fiber_ratio - 1.0), 0.86, 0.98)
    rough_map = fur_rough * (1.0 - nose_gloss_mask) + 0.14 * nose_gloss_mask

    # --------------------------------------------------------------------------
    # D) HIGH-FREQUENCY HAIR-STRAND NORMAL MAP (Sculpted Clumps + Photographic Fibers!)
    # --------------------------------------------------------------------------
    nx_s = (norm_src[:, :, 0] - 0.5) * 2.0
    ny_s = (norm_src[:, :, 1] - 0.5) * 2.0
    nz_s = np.maximum(0.1, (norm_src[:, :, 2] - 0.5) * 2.0)

    # Extract fine tangent-space micro-hair gradients from `hair_fiber_ratio`
    dh_x = np.roll(hair_fiber_ratio, -1, axis=1) - np.roll(hair_fiber_ratio, 1, axis=1)
    dh_y = np.roll(hair_fiber_ratio, -1, axis=0) - np.roll(hair_fiber_ratio, 1, axis=0)
    fiber_weight = (1.0 - nose_gloss_mask) * 0.85
    nx_f = nx_s - dh_x * fiber_weight
    ny_f = ny_s + dh_y * fiber_weight
    nz_f = nz_s
    n_len = np.sqrt(nx_f * nx_f + ny_f * ny_f + nz_f * nz_f)
    fused_norm = np.stack([
        (nx_f / n_len) * 0.5 + 0.5,
        (ny_f / n_len) * 0.5 + 0.5,
        (nz_f / n_len) * 0.5 + 0.5,
    ], axis=-1)

    img_shiba_a = save_np_image("cau_vang_photoreal_albedo", shiba_rgb, is_data=False)
    img_choco_a = save_np_image("cho_co_photoreal_albedo", choco_rgb, is_data=False)
    img_rough = save_np_image("dog_photoreal_roughness", rough_map, is_data=True)
    img_norm = save_np_image("dog_photoreal_normal", fused_norm, is_data=True)
    return img_shiba_a, img_choco_a, img_rough, img_norm


def build_sting_bottle_and_straw_textures():
    H, W = 512, 512
    vv = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    uu = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]
    v_uv = 1.0 - vv

    rgb = np.zeros((H, W, 3), dtype=np.float32)
    # Deep ruby-crimson chilled Sting Strawberry liquid with internal refraction ribs & cold condensation micro-droplets!
    rib_shine = 0.82 + 0.24 * np.sin(uu * np.pi * 14.0)
    rgb[:, :, 0] = np.clip(0.76 * rib_shine, 0.0, 1.0)
    rgb[:, :, 1] = np.clip(0.025 * rib_shine, 0.0, 1.0)
    rgb[:, :, 2] = np.clip(0.075 * rib_shine, 0.0, 1.0)

    in_lbl = (v_uv >= 0.34) & (v_uv <= 0.73)
    lbl_r = 0.86 - 0.18 * np.abs(v_uv - 0.535) * 3.0
    lbl_rgb = np.stack([
        np.broadcast_to(lbl_r, (H, W)).copy(),
        np.full((H, W), 0.04, dtype=np.float32),
        np.full((H, W), 0.10, dtype=np.float32),
    ], axis=-1)

    border = ((v_uv >= 0.34) & (v_uv < 0.366)) | ((v_uv > 0.704) & (v_uv <= 0.73))
    lbl_rgb = np.where(border[..., None], np.array([0.98, 0.80, 0.16], dtype=np.float32), lbl_rgb)

    for u_center in (0.50, 0.0):
        du = ((uu - u_center + 0.5) % 1.0) - 0.5
        dv = (v_uv - 0.535) / 0.18
        bolt_1 = (dv > -0.15) & (dv < 0.85) & (np.abs(du - (0.045 * dv - 0.015)) < 0.030 * (1.1 - 0.5 * dv))
        bolt_2 = (dv > -0.85) & (dv < 0.15) & (np.abs(du - (0.045 * dv + 0.018)) < 0.028 * (1.1 + 0.5 * dv))
        lbl_rgb = np.where((bolt_1 | bolt_2)[..., None], np.array([1.0, 0.90, 0.15], dtype=np.float32), lbl_rgb)

    GLYPHS = {
        'S': ["01111", "11000", "11110", "00011", "00011", "10011", "01110"],
        'T': ["11111", "11111", "00100", "00100", "00100", "00100", "00100"],
        'I': ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
        'N': ["10001", "11001", "11101", "10111", "10011", "10001", "10001"],
        'G': ["01110", "11001", "10000", "10111", "10001", "11001", "01110"],
    }
    for u_start in (0.31, 0.81):
        for ch_i, ch in enumerate("STING"):
            mat_g = GLYPHS[ch]
            u0 = u_start + ch_i * 0.076
            for ry_i in range(7):
                v_hi = 0.630 - ry_i * 0.026
                v_lo = v_hi - 0.024
                for cx_i in range(5):
                    if mat_g[ry_i][cx_i] == '1':
                        c_u0 = (u0 + cx_i * 0.0125) % 1.0
                        c_u1 = (c_u0 + 0.0115) % 1.0
                        um = ((uu >= c_u0) & (uu <= c_u1)) if c_u0 < c_u1 else ((uu >= c_u0) | (uu <= c_u1))
                        vm = (v_uv >= v_lo) & (v_uv <= v_hi)
                        vm_sh = (v_uv >= v_lo - 0.005) & (v_uv <= v_hi - 0.005)
                        lbl_rgb = np.where((um & vm_sh)[..., None], np.array([0.10, 0.10, 0.20], dtype=np.float32), lbl_rgb)
                        lbl_rgb = np.where((um & vm)[..., None], np.array([1.0, 1.0, 1.0], dtype=np.float32), lbl_rgb)

    rgb = np.where(in_lbl[..., None], lbl_rgb, rgb)

    # Top band [0.86..0.93]: Gold knurled cap; [0.93..1.00]: Candy-striped red & white drinking straw!
    cap_m = (v_uv >= 0.86) & (v_uv < 0.93)
    knurl = np.broadcast_to(0.84 + 0.16 * np.sin(uu * np.pi * 64.0), (H, W))
    cap_col = np.clip(np.stack([0.96 * knurl, 0.76 * knurl, 0.18 * knurl], axis=-1), 0.0, 1.0)
    rgb = np.where(cap_m[..., None], cap_col, rgb)

    straw_m = v_uv >= 0.93
    stripe = (np.sin((uu * 6.0 + (v_uv - 0.93) * 85.0) * np.pi) > 0.05).astype(np.float32)
    straw_col = np.array([0.97, 0.97, 0.97])[None, None, :] * (1.0 - stripe[..., None]) + np.array([0.88, 0.06, 0.13])[None, None, :] * stripe[..., None]
    rgb = np.where(straw_m[..., None], straw_col, rgb)

    rough = np.full((H, W), 0.11, dtype=np.float32)
    rough = np.where(in_lbl, 0.22, rough).astype(np.float32)
    rough = np.where(cap_m, 0.28, rough).astype(np.float32)
    rough = np.where(straw_m, 0.26, rough).astype(np.float32)
    return save_np_image("sting_bottle_albedo", rgb), save_np_image("sting_bottle_rough", rough, is_data=True)


# ==============================================================================
# 3. GLTF PBR MATERIAL BUILDERS & QUATERNION WORLD-DELTA POSE HELPERS
# ==============================================================================
def make_clean_pbr_mat(name, img_albedo, img_rough=None, img_norm=None, rough_val=0.92, spec_ior=0.35, normal_str=1.25):
    old = bpy.data.materials.get(name)
    if old:
        bpy.data.materials.remove(old)
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new('ShaderNodeOutputMaterial')
    bsdf = nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = rough_val
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = spec_ior
    links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    if img_albedo is not None:
        tc = nodes.new('ShaderNodeTexImage')
        tc.image = img_albedo
        links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])

    if img_rough is not None:
        tr = nodes.new('ShaderNodeTexImage')
        tr.image = img_rough
        links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])

    if img_norm is not None:
        tn = nodes.new('ShaderNodeTexImage')
        tn.image = img_norm
        nm = nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = normal_str
        links.new(tn.outputs['Color'], nm.inputs['Color'])
        links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])

    return mat


def rotate_pb_world(pb, rx_w, ry_w, rz_w):
    """Applies a pure Armature/World-Space (X=right, Y=back, Z=up) Euler delta around `pb.head`, automatically solving parent bone chains!"""
    if abs(rx_w) < 1e-6 and abs(ry_w) < 1e-6 and abs(rz_w) < 1e-6:
        return
    bpy.context.view_layer.update()
    head_pos = pb.matrix.to_translation()
    r_w = Euler((rx_w, ry_w, rz_w), 'XYZ').to_matrix().to_4x4()
    pb.matrix = Matrix.Translation(head_pos) @ r_w @ Matrix.Translation(-head_pos) @ pb.matrix
    bpy.context.view_layer.update()


def load_clean_shiba_base():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=REF_SHIBA_GLTF)
    for o in list(bpy.data.objects):
        if 'Icosphere' in o.name:
            bpy.data.objects.remove(o, do_unlink=True)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    body = bpy.data.objects['Object_10']
    eyes = bpy.data.objects['Object_8']
    return arm, body, eyes


def snapshot_pose(arm, action, frame):
    if not arm.animation_data:
        arm.animation_data_create()
    arm.animation_data.action = action
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()
    snap = {}
    for pb in arm.pose.bones:
        snap[pb.name] = (
            pb.location.copy(),
            pb.rotation_quaternion.copy(),
            pb.scale.copy(),
        )
    return snap


def apply_pose_snapshot(arm, snap):
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        if pb.name in snap:
            loc, q, sc = snap[pb.name]
            pb.location = loc.copy()
            pb.rotation_quaternion = q.copy()
            pb.scale = sc.copy()


def wipe_all_actions_and_nla(arm):
    if arm.animation_data:
        arm.animation_data.action = None
        for tr in list(arm.animation_data.nla_tracks):
            arm.animation_data.nla_tracks.remove(tr)
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)


# ==============================================================================
# 4. BUILD MODEL A: `cau_vang_cheems_sting.glb` (PHOTOREAL CHEEMS + STING BOTTLE!)
# ==============================================================================
def build_cau_vang_cheems_sting():
    print("\n[BMAD Photoreal Dogs V4] Building `cau_vang_cheems_sting.glb` from real photographic Shiba fur & 122-bone rig...")
    arm, body, eyes = load_clean_shiba_base()
    scene = bpy.context.scene
    scene.render.fps = 24

    shiba_a, choco_a, img_rough, img_norm = build_photoreal_dog_textures(body, sz=1024)
    sting_a, sting_r = build_sting_bottle_and_straw_textures()

    mat_fur = make_clean_pbr_mat("Mat_CauVang_PhotorealFur", shiba_a, img_rough, img_norm, rough_val=1.0, spec_ior=0.32, normal_str=1.32)
    mat_eyes = make_clean_pbr_mat("Mat_Photoreal_Eyes", shiba_a, None, None, rough_val=0.05, spec_ior=0.65, normal_str=0.0)
    mat_sting = make_clean_pbr_mat("Mat_ChaiStingDauDo", sting_a, sting_r, None, rough_val=1.0, spec_ior=0.55, normal_str=0.0)

    body.data.materials.clear()
    body.data.materials.append(mat_fur)
    eyes.data.materials.clear()
    eyes.data.materials.append(mat_eyes)

    # Subtle Cheems / Balltze chubby cheek & plump belly sculpt in rest space (centimeters)
    # Keep eye region rigid so 3D eyeballs `Object_8` never desync from eyelids!
    def cheems_puff(co):
        x, y, z = co.x, co.y, co.z
        # Distance from eye sockets `(±3.8, -51.5, 70.1)`
        d_eye = min(
            math.sqrt((x - 3.8) ** 2 + (y + 51.5) ** 2 + (z - 70.1) ** 2),
            math.sqrt((x + 3.8) ** 2 + (y + 51.5) ** 2 + (z - 70.1) ** 2),
        )
        eye_guard = max(0.0, min(1.0, (d_eye - 3.8) / 4.5))
        # Plump cheeks & neck ruff (`y in [-49..-22]`, `z in [54..75]`)
        cheek_w = math.exp(-(((y + 37.0) / 11.5) ** 2 + ((z - 64.0) / 10.5) ** 2)) * eye_guard
        # Plump pear-shaped Cheems belly & ribs (`y in [-22..+22]`, `z in [34..64]`)
        belly_w = math.exp(-(((y - 1.0) / 22.0) ** 2 + ((z - 48.0) / 14.0) ** 2))
        nx = x * (1.0 + 0.17 * cheek_w + 0.16 * belly_w)
        nz = z - 1.2 * belly_w
        return Vector((nx, y, nz))

    for v in body.data.vertices:
        v.co = cheems_puff(v.co)
    body.data.update()

    # Gentle UV-preserving decimation (`32.6k -> ~17.5k` tris) for crisp fur contours & fast 60FPS skinning
    bpy.context.view_layer.objects.active = body
    dec = body.modifiers.new("CleanDecimate", type='DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = 0.54
    bpy.ops.object.modifier_apply(modifier=dec.name)

    # Snapshot clean sitting base pose from `sitting_skeletal.3` frame 1, then center head & craft Cheems hunched Sting-sipping pose!
    act_sit_src = next(a for a in bpy.data.actions if 'sitting' in a.name.lower())
    base_sit = snapshot_pose(arm, act_sit_src, 1)
    wipe_all_actions_and_nla(arm)

    apply_pose_snapshot(arm, base_sit)
    pbs = arm.pose.bones
    bpy.context.view_layer.update()

    # Automatically measure sideways head yaw in `sitting_skeletal.3` frame 1 and center Cheems's head (keeping a cute ~8 deg side-eye tilt!)
    neck_p = pbs["neck_base_jnt.38_95"].matrix.to_translation()
    nose_p = pbs["nose_jnt.68_59"].matrix.to_translation()
    cur_yaw = math.atan2(nose_p.x - neck_p.x, -(nose_p.y - neck_p.y))
    # Negative -cur_yaw rotates +X nose back toward X=0 center!
    fix_yaw = -cur_yaw * 0.76
    rotate_pb_world(pbs["chest_jnt.37_116"], 0.07, 0.0, fix_yaw * 0.25)
    rotate_pb_world(pbs["neck_base_jnt.38_95"], 0.12, 0.0, fix_yaw * 0.42)
    rotate_pb_world(pbs["neck_mid_jnt.39_93"], 0.10, 0.0, fix_yaw * 0.22)
    rotate_pb_world(pbs["head_jnt.40_92"], 0.14, 0.0, fix_yaw * 0.25)

    # Spread front paws slightly (+/- 3cm) so his two fluffy white paws frame the Sting bottle cleanly!
    rotate_pb_world(pbs["L_shoulder_jnt.105_104"], 0.0, -0.10, 0.0)
    rotate_pb_world(pbs["R_shoulder_jnt.115_114"], 0.0, 0.10, 0.0)

    # Iconic Cheems side-eye squint & asymmetric wry smirk!
    if "L_squint_jnt.59_48" in pbs:
        pbs["L_squint_jnt.59_48"].location.z += 0.30
    if "R_squint_jnt.58_47" in pbs:
        pbs["R_squint_jnt.58_47"].location.z += 0.30
    if "R_mouth_corner_jnt.98_87" in pbs:
        pbs["R_mouth_corner_jnt.98_87"].location.z += 0.40

    bpy.context.view_layer.update()
    # Record hunched Cheems base snapshot
    cheems_base = {
        pb.name: (pb.location.copy(), pb.rotation_quaternion.copy(), pb.scale.copy())
        for pb in pbs
    }

    # Measure EXACT mouth/lip coordinates in armature space (cm) so the Sting bottle & bent straw connect with millimeter precision!
    arm_inv = arm.matrix_world.inverted()
    nose_cm = arm_inv @ (arm.matrix_world @ pbs["nose_jnt.68_59"].head)
    jaw_cm = arm_inv @ (arm.matrix_world @ pbs["jaw_jnt.41_46"].head)
    lhand_cm = arm_inv @ (arm.matrix_world @ pbs["L_hand_jnt.108_101"].head)
    rhand_cm = arm_inv @ (arm.matrix_world @ pbs["R_hand_jnt.118_111"].head)
    # Front lip sip point is ~3.2cm below & 1.5cm behind the nose tip
    lip_cm = Vector((nose_cm.x, nose_cm.y + 1.8, nose_cm.z - 3.4))
    print(f"[BMAD Photoreal Dogs V4] Cheems Lip(cm)={[round(v,2) for v in lip_cm]} Lhand={[round(v,2) for v in lhand_cm]} Rhand={[round(v,2) for v in rhand_cm]}")

    # Build Contoured 330ml `Sting Dâu Đỏ` Bottle + Flexible Accordion Striped Straw in Armature Space (cm)!
    bm_b = bmesh.new()
    uv_b = bm_b.loops.layers.uv.verify()
    bx_cm = lip_cm.x
    by_cm = min(lhand_cm.y, rhand_cm.y) - 10.5  # Seated cleanly right in front of his white paws!
    # 27.5 cm tall contoured PET bottle in 86cm Shiba rig space (scales to ~21cm real 330ml bottle at 0.66m in-game height!)
    bottle_prof_cm = [
        (0.0, 0.0, 0.01),
        (0.25, 3.6, 0.03),
        (4.2, 3.85, 0.16),
        (8.2, 3.45, 0.28),
        (10.0, 3.75, 0.34),
        (14.5, 3.35, 0.52),
        (18.8, 3.85, 0.72),
        (22.0, 2.85, 0.81),
        (24.6, 1.55, 0.855),
        (25.1, 1.78, 0.865),
        (27.3, 1.72, 0.925),
        (27.5, 0.68, 0.928),
    ]
    b_segs = 28
    b_rings = []
    for zp, rp, vp in bottle_prof_cm:
        ring = []
        for s in range(b_segs):
            ang = (s / b_segs) * math.pi * 2.0
            vx = bx_cm + math.sin(ang) * rp
            vy = by_cm - math.cos(ang) * rp
            ring.append((s / b_segs, vp, bm_b.verts.new((vx, vy, zp))))
        b_rings.append(ring)
    for i in range(len(b_rings) - 1):
        r0, r1 = b_rings[i], b_rings[i + 1]
        for s in range(b_segs):
            sn = (s + 1) % b_segs
            u0, u1 = s / b_segs, (s + 1) / b_segs
            f = bm_b.faces.new([r0[s][2], r0[sn][2], r1[sn][2], r1[s][2]])
            for lp, (uu_p, vv_p) in zip(f.loops, [(u0, r0[s][1]), (u1, r0[sn][1]), (u1, r1[sn][1]), (u0, r1[s][1])]):
                lp[uv_b].uv = (uu_p, vv_p)

    bottle_vert_count = len(bm_b.verts)

    # Add Bendy Accordion Red-and-White Candy-Striped Straw rising out of the golden Sting cap right into Cậu Vàng's mouth!
    cap_top = Vector((bx_cm, by_cm, 27.4))
    elbow_pt = Vector((bx_cm, by_cm + 0.4, min(lip_cm.z - 6.5, 39.5)))
    mouth_target = Vector((lip_cm.x + 0.3, lip_cm.y + 0.9, lip_cm.z - 0.5))
    straw_spine = [
        Vector((bx_cm, by_cm, 20.0)),
        cap_top,
        cap_top.lerp(elbow_pt, 0.55),
        elbow_pt,
        elbow_pt.lerp(mouth_target, 0.35) + Vector((0.0, 0.0, 0.9)),
        elbow_pt.lerp(mouth_target, 0.70) + Vector((0.0, 0.0, 0.6)),
        mouth_target,
    ]
    # Straw head-follow weights: 0.0 inside bottle/below elbow -> 0.95 at lip tip so the straw flexes naturally as he sips!
    straw_head_weights = [0.0, 0.0, 0.05, 0.20, 0.52, 0.82, 0.96]
    s_segs = 12
    s_rings = []
    straw_vert_weights = []
    for idx_s, pt in enumerate(straw_spine):
        if idx_s == 0:
            tan = (straw_spine[1] - pt).normalized()
        elif idx_s == len(straw_spine) - 1:
            tan = (pt - straw_spine[-2]).normalized()
        else:
            tan = (straw_spine[idx_s + 1] - straw_spine[idx_s - 1]).normalized()
        ref_up = Vector((1.0, 0.0, 0.0))
        up = tan.cross(ref_up).normalized()
        right = up.cross(tan).normalized()
        # Subtle accordion ridges at elbow (`idx_s == 3`)
        rad = 0.68 if idx_s == 3 else 0.58
        ring_v = []
        for s in range(s_segs):
            ang = (s / s_segs) * math.pi * 2.0
            vp_pos = pt + right * (math.cos(ang) * rad) + up * (math.sin(ang) * rad)
            bv = bm_b.verts.new(vp_pos)
            ring_v.append(bv)
            straw_vert_weights.append(straw_head_weights[idx_s])
        s_rings.append(ring_v)

    for i in range(len(s_rings) - 1):
        v0 = 0.935 + (i / len(s_rings)) * 0.058
        v1 = 0.935 + ((i + 1) / len(s_rings)) * 0.058
        for s in range(s_segs):
            sn = (s + 1) % s_segs
            u0, u1 = s / s_segs, (s + 1) / s_segs
            f = bm_b.faces.new([s_rings[i][s], s_rings[i][sn], s_rings[i + 1][sn], s_rings[i + 1][s]])
            for lp, uv_c in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_b].uv = uv_c

    bmesh.ops.recalc_face_normals(bm_b, faces=bm_b.faces)
    m_sting = bpy.data.meshes.new("Chai_Sting_Dau_Do_330ml")
    bm_b.to_mesh(m_sting)
    bm_b.free()
    for p in m_sting.polygons:
        p.use_smooth = True

    o_sting = bpy.data.objects.new("Chai_Sting_Dau_Do", m_sting)
    o_sting.data.materials.append(mat_sting)
    scene.collection.objects.link(o_sting)
    o_sting.parent = arm
    mod_arm = o_sting.modifiers.new(name="Armature", type='ARMATURE')
    mod_arm.object = arm

    vg_root = o_sting.vertex_groups.new(name="root.4_121")
    vg_head = o_sting.vertex_groups.new(name="head_jnt.40_92")
    for vid in range(bottle_vert_count):
        vg_root.add([vid], 1.0, 'REPLACE')
    for idx_w, hw in enumerate(straw_vert_weights):
        vid = bottle_vert_count + idx_w
        if hw < 0.001:
            vg_root.add([vid], 1.0, 'REPLACE')
        else:
            vg_root.add([vid], 1.0 - hw, 'REPLACE')
            vg_head.add([vid], hw, 'REPLACE')

    # Bake 96-frame (4.0s @ 24fps) seamless `sip_sting_idle` NLA clip!
    act_sip = bpy.data.actions.new(name="sip_sting_idle")
    arm.animation_data.action = act_sip

    key_bones = [
        "COG_jnt.5_120", "pelvis_jnt.6_29", "spine_1_jnt.35_119", "spine_2_jnt.36_118",
        "chest_jnt.37_116", "breathe_jnt.124_117", "neck_base_jnt.38_95", "neck_mid_jnt.39_93",
        "neck_fat_jnt.103_94", "head_jnt.40_92", "jaw_jnt.41_46",
        "L_ear_base_jnt.66_56", "L_ear_tip_jnt.67_55", "R_ear_base_jnt.64_54", "R_ear_tip_jnt.65_53",
        "tail_1_jnt.7_7", "tail_2_jnt.8_6", "tail_3_jnt.9_5", "tail_4_jnt.10_4",
        "L_clavicle_jnt.104_105", "R_clavicle_jnt.114_115",
        "L_shoulder_jnt.105_104", "R_shoulder_jnt.115_114",
        "L_elbow_jnt.106_103", "R_elbow_jnt.116_113",
        "L_wrist_jnt.107_102", "R_wrist_jnt.117_112",
        "L_hand_jnt.108_101", "R_hand_jnt.118_111",
        "L_hip_jnt.24_27", "R_hip_jnt.14_17",
        "L_knee_jnt.25_26", "R_knee_jnt.15_16",
        "L_ankle_jnt.26_24", "R_ankle_jnt.16_14",
        "L_foot_jnt.27_23", "R_foot_jnt.17_13",
        "L_squint_jnt.59_48", "R_squint_jnt.58_47", "R_mouth_corner_jnt.98_87",
    ]

    for fr in range(1, 98, 3):
        scene.frame_set(fr)
        apply_pose_snapshot(arm, cheems_base)
        ph = ((fr - 1) / 96.0) * math.pi * 2.0

        breath = math.sin(ph * 2.0)
        sip_phase = max(0.0, math.sin(ph))
        gulp = sip_phase * (0.55 + 0.45 * math.sin(ph * 7.0))
        side_glance = max(0.0, -math.sin(ph)) * 0.055

        rotate_pb_world(pbs["chest_jnt.37_116"], 0.016 * breath + 0.022 * sip_phase, 0.0, 0.0)
        rotate_pb_world(
            pbs["head_jnt.40_92"],
            0.045 * gulp - 0.022 * (side_glance / 0.055 if side_glance > 0 else 0.0),
            side_glance * 0.35,
            side_glance,
        )
        rotate_pb_world(pbs["jaw_jnt.41_46"], 0.050 * abs(math.sin(ph * 6.0)) * sip_phase, 0.0, 0.0)
        ef = 0.065 * math.sin(ph * 3.0)
        rotate_pb_world(pbs["L_ear_base_jnt.66_56"], ef, 0.0, 0.0)
        rotate_pb_world(pbs["R_ear_base_jnt.64_54"], -ef * 0.8, 0.0, 0.0)
        wag = 0.14 * math.sin(ph * 4.0)
        rotate_pb_world(pbs["tail_1_jnt.7_7"], 0.0, 0.0, wag)
        rotate_pb_world(pbs["tail_2_jnt.8_6"], 0.0, 0.0, wag * 0.65)

        if fr == 1:
            for pb in pbs:
                pb.keyframe_insert(data_path="location", frame=1)
                pb.keyframe_insert(data_path="rotation_quaternion", frame=1)
                pb.keyframe_insert(data_path="scale", frame=1)
        else:
            for bn in key_bones:
                if bn in pbs:
                    pbs[bn].keyframe_insert(data_path="location", frame=fr)
                    pbs[bn].keyframe_insert(data_path="rotation_quaternion", frame=fr)

    tr = arm.animation_data.nla_tracks.new()
    tr.name = "sip_sting_idle"
    st = tr.strips.new("sip_sting_idle", 1, act_sip)
    st.action_frame_start = 1
    st.action_frame_end = 97
    arm.animation_data.action = None

    out_glb = os.path.join(CUSTOM_MODELS_DIR, "cau_vang_cheems_sting.glb")
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_nla_strips_merged_animation_name='sip_sting_idle',
        export_skins=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_image_quality=92,
    )
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, "cau_vang_cheems_sting.blend"))
    print(f"[BMAD Photoreal Dogs V4] Exported {out_glb} ({os.path.getsize(out_glb) / 1024:.1f} KB)")
    return choco_a, img_rough, img_norm


# ==============================================================================
# 5. BUILD MODEL B: `cho_co_lang_vu_dai_rigged.glb` (PHOTOREAL CHÓ CỎ BẮC BỘ!)
# ==============================================================================
def build_cho_co_bac_bo():
    print("\n[BMAD Photoreal Dogs V4] Building `cho_co_lang_vu_dai_rigged.glb` (Northern Vietnamese Chó Cỏ)...")
    arm, body, eyes = load_clean_shiba_base()
    scene = bpy.context.scene
    scene.render.fps = 24

    choco_a = bpy.data.images.load(os.path.join(TEX_DIR, "cho_co_photoreal_albedo.png"))
    img_rough = bpy.data.images.load(os.path.join(TEX_DIR, "dog_photoreal_roughness.png"))
    img_rough.colorspace_settings.name = 'Non-Color'
    img_norm = bpy.data.images.load(os.path.join(TEX_DIR, "dog_photoreal_normal.png"))
    img_norm.colorspace_settings.name = 'Non-Color'

    mat_fur = make_clean_pbr_mat("Mat_ChoCo_PhotorealFur", choco_a, img_rough, img_norm, rough_val=1.0, spec_ior=0.32, normal_str=1.34)
    mat_eyes = make_clean_pbr_mat("Mat_Photoreal_Eyes", choco_a, None, None, rough_val=0.05, spec_ior=0.65, normal_str=0.0)
    body.data.materials.clear()
    body.data.materials.append(mat_fur)
    eyes.data.materials.clear()
    eyes.data.materials.append(mat_eyes)

    # Smooth rest-mesh anatomical sculpt `warp_to_cho_co` (leaves armature rest matrices & eye sockets/paw pads 100% intact!):
    # - Slimmer cheeks & leaner athletic Vietnamese village-dog ribcage/waist
    # - Longer tapered wedge snout (+18% forward `-Y`)
    # - Tall, large erect pointed `Chó Cỏ` radar ears (+52% taller `+Z` & +24% flared `±X` matching Photo 3!)
    def warp_to_cho_co(co):
        x, y, z = co.x, co.y, co.z
        d_eye = min(
            math.sqrt((x - 3.8) ** 2 + (y + 51.5) ** 2 + (z - 70.1) ** 2),
            math.sqrt((x + 3.8) ** 2 + (y + 51.5) ** 2 + (z - 70.1) ** 2),
        )
        eye_keep = 1.0 - max(0.0, min(1.0, (d_eye - 3.6) / 4.2))
        paw_keep = 1.0 - max(0.0, min(1.0, (z - 5.5) / 6.5))
        keep = max(eye_keep, paw_keep)

        nx = x * (0.80 * (1.0 - keep) + 1.0 * keep)

        snout_ext = max(0.0, -52.5 - y)
        ny = y - 0.22 * snout_ext * (1.0 - eye_keep)
        if y < -52.5:
            taper = max(0.78, 1.0 - 0.015 * (-52.5 - y))
            nx *= (taper * (1.0 - eye_keep) + 1.0 * eye_keep)

        nz = z
        if z > 74.0 and -52.0 < y < -31.0 and abs(x) > 3.2:
            ear_h = z - 74.0
            ear_lat = min(1.0, (abs(x) - 3.2) / 3.2)
            nz = z + ear_h * 0.60 * ear_lat
            nx += math.copysign(ear_h * 0.24 * ear_lat, x)

        tuck = math.exp(-(((y - 8.0) / 12.0) ** 2 + ((z - 37.0) / 9.0) ** 2))
        nz += 2.4 * tuck * (1.0 - paw_keep)
        return Vector((nx, ny, nz))

    for v in body.data.vertices:
        v.co = warp_to_cho_co(v.co)
    body.data.update()

    # Optimize mesh to ~11.8k crisp triangles per village dog so 6 dogs run at locked 60 FPS!
    bpy.context.view_layer.objects.active = body
    dec = body.modifiers.new("ChoCoOpt", type='DECIMATE')
    dec.decimate_type = 'COLLAPSE'
    dec.ratio = 0.36
    bpy.ops.object.modifier_apply(modifier=dec.name)

    # Capture source frame snapshots from `sitting_skeletal.3` and `standing_skeletal.3` BEFORE clearing raw actions!
    act_sit_src = next(a for a in bpy.data.actions if 'sitting' in a.name.lower())
    act_std_src = next(a for a in bpy.data.actions if 'standing' in a.name.lower())
    sit_snaps = [snapshot_pose(arm, act_sit_src, int(round(1 + (i / 32.0) * 286))) for i in range(33)]
    std_snaps = [snapshot_pose(arm, act_std_src, int(round(1 + (i / 32.0) * 286))) for i in range(33)]
    trot_base = std_snaps[0]

    wipe_all_actions_and_nla(arm)
    pbs = arm.pose.bones
    tail_names = [f"tail_{k}_jnt.{k+6}_{8-k}" for k in range(1, 8)]
    id_quat = Quaternion((1.0, 0.0, 0.0, 0.0))

    def push_nla(act_obj, end_fr):
        tr = arm.animation_data.nla_tracks.new()
        tr.name = act_obj.name
        st = tr.strips.new(act_obj.name, 1, act_obj)
        st.action_frame_start = 1
        st.action_frame_end = end_fr
        arm.animation_data.action = None

    # 1) `sit_guard` (97 frames @ 24fps): Real canine sitting guard animation + uncurled `Chó Cỏ` sickle tail + slight alert pant!
    act_sit = bpy.data.actions.new(name="sit_guard")
    arm.animation_data.action = act_sit
    for idx, snap in enumerate(sit_snaps):
        fr = 1 + idx * 3
        scene.frame_set(fr)
        apply_pose_snapshot(arm, snap)
        ph = (idx / 32.0) * math.pi * 2.0
        wag = 0.14 * math.sin(ph * 3.0)
        for t_i, tbn in enumerate(tail_names):
            if tbn in pbs:
                pbs[tbn].rotation_quaternion = id_quat.slerp(snap[tbn][1], 0.24)
                rotate_pb_world(pbs[tbn], 0.0, 0.0, wag * (0.45 if t_i < 3 else 0.25))
        if "jaw_jnt.41_46" in pbs:
            rotate_pb_world(pbs["jaw_jnt.41_46"], 0.12 + 0.03 * math.sin(ph * 5.0), 0.0, 0.0)
        for pb in pbs:
            pb.keyframe_insert(data_path="location", frame=fr)
            pb.keyframe_insert(data_path="rotation_quaternion", frame=fr)
    push_nla(act_sit, 97)

    # 2) `sniff_idle` (97 frames @ 24fps): Real standing idle + relaxed sickle tail + curious downward ground-sniff dip!
    act_sniff = bpy.data.actions.new(name="sniff_idle")
    arm.animation_data.action = act_sniff
    for idx, snap in enumerate(std_snaps):
        fr = 1 + idx * 3
        scene.frame_set(fr)
        apply_pose_snapshot(arm, snap)
        ph = (idx / 32.0) * math.pi * 2.0
        sniff_dip = max(0.0, math.sin(ph)) * (0.75 + 0.25 * math.sin(ph * 6.0))
        rotate_pb_world(pbs["neck_base_jnt.38_95"], 0.24 * sniff_dip, 0.0, 0.0)
        rotate_pb_world(pbs["head_jnt.40_92"], 0.18 * sniff_dip, 0.0, 0.0)
        wag = 0.18 * math.sin(ph * 4.0)
        for t_i, tbn in enumerate(tail_names):
            if tbn in pbs:
                pbs[tbn].rotation_quaternion = id_quat.slerp(snap[tbn][1], 0.28)
                rotate_pb_world(pbs[tbn], 0.0, 0.0, wag * (0.45 if t_i < 3 else 0.25))
        for pb in pbs:
            pb.keyframe_insert(data_path="location", frame=fr)
            pb.keyframe_insert(data_path="rotation_quaternion", frame=fr)
    push_nla(act_sniff, 97)

    # 3) `trot_patrol` (25 frames @ 24fps): Diagonal 4-joint canine trot along village brick alleys!
    act_trot = bpy.data.actions.new(name="trot_patrol")
    arm.animation_data.action = act_trot
    for idx in range(13):
        fr = 1 + idx * 2
        scene.frame_set(fr)
        apply_pose_snapshot(arm, trot_base)
        bpy.context.view_layer.update()
        ph = (idx / 12.0) * math.pi * 2.0
        sa, sb = math.sin(ph), math.sin(ph + math.pi)
        la, lb = max(0.0, math.cos(ph)), max(0.0, math.cos(ph + math.pi))

        # Center head yaw forward along patrol path!
        neck_p = pbs["neck_base_jnt.38_95"].matrix.to_translation()
        nose_p = pbs["nose_jnt.68_59"].matrix.to_translation()
        cur_yaw = math.atan2(nose_p.x - neck_p.x, -(nose_p.y - neck_p.y))
        rotate_pb_world(pbs["neck_base_jnt.38_95"], 0.04 * math.cos(ph * 2.0), 0.0, -cur_yaw * 0.5)
        rotate_pb_world(pbs["head_jnt.40_92"], 0.03 * math.cos(ph * 2.0), 0.0, -cur_yaw * 0.5)

        pbs["COG_jnt.5_120"].location.y += 1.4 * abs(math.sin(ph))
        rotate_pb_world(pbs["COG_jnt.5_120"], 0.02 * math.sin(ph * 2.0), 0.0, 0.0)

        rotate_pb_world(pbs["L_shoulder_jnt.105_104"], 0.34 * sa, 0.0, 0.0)
        rotate_pb_world(pbs["L_elbow_jnt.106_103"], 0.38 * la, 0.0, 0.0)
        rotate_pb_world(pbs["R_hip_jnt.14_17"], 0.32 * sa, 0.0, 0.0)
        rotate_pb_world(pbs["R_knee_jnt.15_16"], -0.34 * la, 0.0, 0.0)

        rotate_pb_world(pbs["R_shoulder_jnt.115_114"], 0.34 * sb, 0.0, 0.0)
        rotate_pb_world(pbs["R_elbow_jnt.116_113"], 0.38 * lb, 0.0, 0.0)
        rotate_pb_world(pbs["L_hip_jnt.24_27"], 0.32 * sb, 0.0, 0.0)
        rotate_pb_world(pbs["L_knee_jnt.25_26"], -0.34 * lb, 0.0, 0.0)

        wag = 0.14 * math.sin(ph)
        for t_i, tbn in enumerate(tail_names):
            if tbn in pbs:
                pbs[tbn].rotation_quaternion = id_quat.slerp(trot_base[tbn][1], 0.30)
                rotate_pb_world(pbs[tbn], 0.0, 0.0, wag * (0.45 if t_i < 3 else 0.22))

        for pb in pbs:
            pb.keyframe_insert(data_path="location", frame=fr)
            pb.keyframe_insert(data_path="rotation_quaternion", frame=fr)
    push_nla(act_trot, 25)

    out_glb = os.path.join(CUSTOM_MODELS_DIR, "cho_co_lang_vu_dai_rigged.glb")
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format='GLB',
        use_selection=True,
        export_animations=True,
        export_animation_mode='NLA_TRACKS',
        export_skins=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_image_quality=92,
    )
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(BLENDER_DIR, "cho_co_lang_vu_dai_rigged.blend"))
    print(f"[BMAD Photoreal Dogs V4] Exported {out_glb} ({os.path.getsize(out_glb) / 1024:.1f} KB)")


if __name__ == "__main__":
    build_cau_vang_cheems_sting()
    build_cho_co_bac_bo()
    print("\n[BMAD Photoreal Dogs V4] BOTH PHOTOREALISTIC DOG GLBS EXPORTED SUCCESSFULLY!")
