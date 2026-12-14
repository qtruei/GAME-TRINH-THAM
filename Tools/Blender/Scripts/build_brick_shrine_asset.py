import math
import os
import random

import bpy
from mathutils import Vector


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BLEND_PATH = os.path.join(ROOT, "blender", "ancient_brick_shrine.blend")
GLB_PATH = os.path.join(ROOT, "wwwroot", "models", "ancient_brick_shrine.glb")
PREVIEW_PATH = os.path.join(ROOT, "blender", "renders", "ancient_brick_shrine_preview.png")

os.makedirs(os.path.dirname(GLB_PATH), exist_ok=True)
os.makedirs(os.path.dirname(PREVIEW_PATH), exist_ok=True)
random.seed(23)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.use_denoising = True
scene.render.resolution_x = 1200
scene.render.resolution_y = 850
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.unit_settings.system = "METRIC"
scene.render.film_transparent = False

asset_col = bpy.data.collections.new("Ancient_Brick_Shrine_Asset")
set_col = bpy.data.collections.new("Presentation_Set")
scene.collection.children.link(asset_col)
scene.collection.children.link(set_col)


def link_to(obj, collection=asset_col):
    for old in list(obj.users_collection):
        old.objects.unlink(obj)
    collection.objects.link(obj)
    return obj


def simple_mat(name, color, roughness=0.86):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1.0)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    return m


brick_mats = [
    simple_mat("Fired earth | ochre", (0.39, 0.145, 0.075)),
    simple_mat("Fired earth | warm red", (0.48, 0.19, 0.105)),
    simple_mat("Fired earth | sun faded", (0.53, 0.24, 0.14)),
    simple_mat("Fired earth | dark", (0.31, 0.105, 0.055)),
    simple_mat("Fired earth | dusty", (0.44, 0.205, 0.135)),
]
moss_mats = [
    simple_mat("Moss | olive", (0.105, 0.155, 0.055)),
    simple_mat("Moss | leaf green", (0.12, 0.205, 0.065)),
    simple_mat("Moss | sunlit", (0.22, 0.29, 0.085)),
    simple_mat("Moss | deep", (0.065, 0.105, 0.04)),
]
earth = simple_mat("Dry courtyard earth", (0.25, 0.20, 0.13))
wall_mat = simple_mat("Broken old brick wall", (0.34, 0.155, 0.09))
shadow_mat = simple_mat("Dark interior", (0.018, 0.014, 0.01), 1.0)
mortar_mat = simple_mat("Aged lime mortar", (0.22, 0.115, 0.073), 0.95)

for m in brick_mats:
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 8.0
    noise.inputs["Detail"].default_value = 5.0
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    c = bsdf.inputs["Base Color"].default_value
    base = (c[0], c[1], c[2], 1.0)
    darker = (base[0] * 0.43, base[1] * 0.48, base[2] * 0.52, 1.0)
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = darker
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = base
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.28
    bump.inputs["Distance"].default_value = 0.035
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

    # Noise-driven moss and damp stains break up the repeated brick color.
    texcoord = nt.nodes.new("ShaderNodeTexCoord")
    nt.links.new(texcoord.outputs["Generated"], noise.inputs["Vector"])
    stain_noise = nt.nodes.new("ShaderNodeTexNoise")
    stain_noise.inputs["Scale"].default_value = 13.0
    stain_noise.inputs["Detail"].default_value = 5.0
    stain_ramp = nt.nodes.new("ShaderNodeValToRGB")
    stain_ramp.color_ramp.elements[0].position = 0.43
    stain_ramp.color_ramp.elements[1].position = 0.57
    separate = nt.nodes.new("ShaderNodeSeparateXYZ")
    height_ramp = nt.nodes.new("ShaderNodeMapRange")
    height_ramp.clamp = True
    height_ramp.inputs["From Min"].default_value = 0.08
    height_ramp.inputs["From Max"].default_value = 0.88
    height_ramp.inputs["To Min"].default_value = 0.86
    height_ramp.inputs["To Max"].default_value = 0.0
    multiply = nt.nodes.new("ShaderNodeMath")
    multiply.operation = "MULTIPLY"
    mix = nt.nodes.new("ShaderNodeMixRGB")
    mix.blend_type = "MIX"
    mix.inputs[2].default_value = (0.09, 0.13, 0.045, 1.0)
    nt.links.new(texcoord.outputs["Generated"], stain_noise.inputs["Vector"])
    nt.links.new(stain_noise.outputs["Fac"], stain_ramp.inputs["Fac"])
    nt.links.new(texcoord.outputs["Generated"], separate.inputs["Vector"])
    nt.links.new(separate.outputs["Z"], height_ramp.inputs["Value"])
    nt.links.new(stain_ramp.outputs["Color"], multiply.inputs[0])
    nt.links.new(height_ramp.outputs["Result"], multiply.inputs[1])
    nt.links.new(multiply.outputs["Value"], mix.inputs[0])
    nt.links.new(ramp.outputs["Color"], mix.inputs[1])
    nt.links.new(mix.outputs["Color"], bsdf.inputs["Base Color"])

for m in (mortar_mat, earth):
    nodes = m.node_tree.nodes
    links = m.node_tree.links
    bsdf = nodes.get("Principled BSDF")
    tex = nodes.new("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = 18 if m == mortar_mat else 5.5
    tex.inputs["Detail"].default_value = 5
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.28 if m == mortar_mat else 0.18
    bump.inputs["Distance"].default_value = 0.025 if m == mortar_mat else 0.08
    links.new(tex.outputs["Fac"], bump.inputs["Height"])
    links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])


def smooth_profile(z, profile):
    if z <= profile[0][0]:
        return profile[0][1]
    if z >= profile[-1][0]:
        return profile[-1][1]
    for i in range(len(profile) - 1):
        z0, r0 = profile[i]
        z1, r1 = profile[i + 1]
        if z0 <= z <= z1:
            t = (z - z0) / (z1 - z0)
            t = t * t * (3.0 - 2.0 * t)
            return r0 + (r1 - r0) * t
    return profile[-1][1]


def add_wedge_brick(verts, faces, mids, cx, cy, profile, z0, z1, a0, a1, brick_index):
    # A beveled radial wedge keeps the running courses legible at game distance.
    bevel = 0.012
    z0 += bevel
    z1 -= bevel
    a0 += 0.006
    a1 -= 0.006
    r0 = smooth_profile(z0, profile) - 0.018
    r1 = smooth_profile(z1, profile) - 0.018
    ri0 = max(0.05, r0 - 0.16)
    ri1 = max(0.05, r1 - 0.16)
    relief = random.uniform(-0.008, 0.012)
    z0 += random.uniform(-0.004, 0.004)
    z1 += random.uniform(-0.004, 0.004)
    r0 += relief
    r1 += relief
    ri0 += relief * 0.35
    ri1 += relief * 0.35
    start = len(verts)
    # Inner lower, outer lower, outer upper, inner upper; two angular sides.
    for z, r, a in ((z0, ri0, a0), (z0, r0, a0), (z1, r1, a0), (z1, ri1, a0),
                    (z0, ri0, a1), (z0, r0, a1), (z1, r1, a1), (z1, ri1, a1)):
        verts.append((cx + math.cos(a) * r, cy + math.sin(a) * r, z))
    local_faces = [(1, 2, 6, 5), (3, 7, 6, 2), (0, 4, 7, 3), (0, 1, 5, 4),
                   (0, 3, 2, 1), (4, 5, 6, 7)]
    mat_id = brick_index % len(brick_mats)
    for face in local_faces:
        faces.append(tuple(start + v for v in face))
        mids.append(mat_id)


def make_brick_body(name, center, profile, course_height=0.15, door=False, detail_seed=0):
    rng = random.Random(detail_seed)
    verts, faces, mids = [], [], []
    z = profile[0][0]
    course = 0
    while z < profile[-1][0] - 0.05:
        z0 = z
        z1 = min(z + course_height, profile[-1][0])
        rm = smooth_profile((z0 + z1) * 0.5, profile)
        circumference = 2.0 * math.pi * rm
        count = max(10, int(round(circumference / 0.29)))
        offset = (course % 2) * math.pi / count
        step = 2.0 * math.pi / count
        for i in range(count):
            a0 = -math.pi + i * step + offset
            a1 = a0 + step
            amid = (a0 + a1) * 0.5
            mid_z = (z0 + z1) * 0.5
            if door:
                # Front entrance faces -Y; the top of its cut follows a semicircle.
                x = rm * math.cos(amid)
                entrance_half_width = 0.40
                spring = 0.95
                arch_r = 0.40
                top = spring + math.sqrt(max(0.0, arch_r * arch_r - x * x))
                if abs(x) < entrance_half_width and z1 > 0.10 and z0 < top:
                    continue
            idx = rng.choices(range(5), weights=(28, 27, 18, 8, 19))[0]
            add_wedge_brick(verts, faces, mids, center[0], center[1], profile,
                            z0, z1, a0, a1, idx)
        z += course_height
        course += 1

    mesh = bpy.data.meshes.new(name + "_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.clear()
    for m in brick_mats:
        mesh.materials.append(m)
    for poly, mat_id in zip(mesh.polygons, mids):
        poly.material_index = mat_id
    obj = bpy.data.objects.new(name, mesh)
    asset_col.objects.link(obj)
    obj.location = (0, 0, 0)
    mortar_profile = [(pz, max(0.02, pr - 0.145)) for pz, pr in profile]
    mv, mf = [], []
    segments = 72
    for pz, pr in mortar_profile:
        for i in range(segments):
            a = math.tau * i / segments
            mv.append((center[0] + math.cos(a) * pr, center[1] + math.sin(a) * pr, pz))
    for row in range(len(mortar_profile) - 1):
        zmid = (mortar_profile[row][0] + mortar_profile[row + 1][0]) * 0.5
        for i in range(segments):
            angle = math.tau * (i + 0.5) / segments
            if door:
                radius = (mortar_profile[row][1] + mortar_profile[row + 1][1]) * 0.5
                x = radius * math.cos(angle)
                front_dist = abs((angle + math.pi / 2 + math.pi) % (2 * math.pi) - math.pi)
                top = 0.95 + math.sqrt(max(0.0, 0.40 * 0.40 - x * x))
                if front_dist < 0.25 and abs(x) < 0.40 and zmid < top:
                    continue
            a = row * segments + i
            b = row * segments + (i + 1) % segments
            mf.append((a, b, b + segments, a + segments))
    mortar_mesh = bpy.data.meshes.new(name + "_mortar_mesh")
    mortar_mesh.from_pydata(mv, [], mf)
    mortar_mesh.materials.append(mortar_mat)
    mortar = bpy.data.objects.new(name + " | lime mortar core", mortar_mesh)
    asset_col.objects.link(mortar)
    for poly in mortar_mesh.polygons:
        poly.use_smooth = True
    bevel = obj.modifiers.new("Soft worn brick arrises", "BEVEL")
    bevel.width = 0.009
    bevel.segments = 2
    bevel.limit_method = "ANGLE"
    return obj


def scatter_moss(name, center, profile, zmin, zmax, count, seed, collection=asset_col):
    rng = random.Random(seed)
    verts, faces, material_ids = [], [], []
    for _ in range(count):
        z = rng.uniform(zmin, zmax)
        radius = smooth_profile(z, profile)
        angle = rng.uniform(-math.pi, math.pi)
        # Keep the entrance area open and readable.
        x0 = math.cos(angle) * radius
        front_dist = abs((angle + math.pi / 2 + math.pi) % (2 * math.pi) - math.pi)
        if front_dist < 0.29 and z < 1.25:
            continue
        size = rng.uniform(0.055, 0.12) * (0.78 if z > 2.8 else 1.0)
        # Low leaf blades sit tangent to the slope so the growth reads as plants, not stones.
        radial = Vector((math.cos(angle), math.sin(angle), 0.0))
        tangent = Vector((-math.sin(angle), math.cos(angle), 0.0))
        dr = smooth_profile(min(z + 0.04, profile[-1][0]), profile) - smooth_profile(max(z - 0.04, profile[0][0]), profile)
        slope = dr / max(0.08, min(z + 0.04, profile[-1][0]) - max(z - 0.04, profile[0][0]))
        surface_up = Vector((radial.x * slope, radial.y * slope, 1.0)).normalized()
        origin = Vector((center[0] + x0, center[1] + math.sin(angle) * radius,
                         z + rng.uniform(-0.012, 0.012))) + radial * 0.012
        for _blade in range(rng.randint(3, 5)):
            direction = rng.uniform(0, 2 * math.pi)
            forward = (tangent * math.cos(direction) + surface_up * math.sin(direction)).normalized()
            side = (radial * (0.55 + rng.random() * 0.3) - Vector((0, 0, 0.2))).normalized()
            side = forward.cross(side).normalized()
            length = size * rng.uniform(0.7, 1.35)
            width = length * rng.uniform(0.18, 0.34)
            height = rng.uniform(0.018, 0.055)
            start = len(verts)
            verts.extend([tuple(origin - forward * length * 0.25 - side * width * 0.5),
                          tuple(origin - forward * length * 0.25 + side * width * 0.5),
                          tuple(origin + forward * length * 0.45 + surface_up * height)])
            faces.append((start, start + 1, start + 2))
            material_ids.append(rng.choices(range(len(moss_mats)), weights=(32, 35, 14, 19))[0])
    # Irregular low-profile patches unify the individual leaf blades into a mossy mantle.
    patch_count = max(18, int(count * 0.055))
    for _ in range(patch_count):
        zc = rng.uniform(zmin + 0.04, zmax - 0.04)
        ac = rng.uniform(-math.pi, math.pi)
        if abs((ac + math.pi / 2 + math.pi) % (2 * math.pi) - math.pi) < 0.26 and zc < 1.25:
            continue
        hz = rng.uniform(0.045, 0.13)
        ha = rng.uniform(0.035, 0.085)
        n = rng.randint(6, 10)
        base = len(verts)
        def patch_point(dz, da):
            z = max(zmin + 0.01, min(zmax - 0.01, zc + dz))
            a = ac + da
            r = smooth_profile(z, profile) + 0.024
            return (center[0] + math.cos(a) * r, center[1] + math.sin(a) * r, z)
        verts.append(patch_point(0.0, 0.0))
        ring = []
        for i in range(n):
            a = 2.0 * math.pi * i / n
            jitter = rng.uniform(0.78, 1.18)
            ring.append((hz * math.sin(a) * jitter, ha * math.cos(a) * jitter))
        for dz, da in ring:
            verts.append(patch_point(dz, da))
        for i in range(n):
            faces.append((base, base + 1 + i, base + 1 + ((i + 1) % n)))
            material_ids.append(rng.choices(range(len(moss_mats)), weights=(35, 38, 8, 19))[0])
    mesh = bpy.data.meshes.new(name + "_mesh")
    mesh.from_pydata(verts, [], faces)
    for m in moss_mats:
        mesh.materials.append(m)
    for poly, mat_id in zip(mesh.polygons, material_ids):
        poly.material_index = mat_id
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def add_arch_reveal(center, profile, name, half_width=0.40, spring=0.95, radius=0.40):
    # Dark inset surfaces make the entrance read as a deep passage in the open brickwork.
    verts, faces = [], []
    steps = 20
    arch_points = []
    for i in range(steps + 1):
        x = -half_width + 2 * half_width * i / steps
        z = spring + math.sqrt(max(0.0, radius * radius - x * x))
        arch_points.append((x, z))
    outline = [(-half_width, 0.12), (half_width, 0.12), (half_width, spring)] + list(reversed(arch_points[1:-1])) + [(-half_width, spring)]
    # Two offset faces along the doorway depth, joined into a solid dark arch shaped portal.
    depth = [(-1.7, 1.0), (-1.12, 1.0)]
    for y_offset, _ in depth:
        for x, z in outline:
            verts.append((center[0] + x, center[1] + y_offset, z))
    n = len(outline)
    faces.append(tuple(range(n)))
    faces.append(tuple(range(n, 2 * n)))
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    mesh = bpy.data.meshes.new(name + "_mesh")
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(shadow_mat)
    obj = bpy.data.objects.new(name, mesh)
    asset_col.objects.link(obj)
    return obj


def make_tower(name, center, scale, primary=False, seed=1):
    prof = [(0.10, 1.70), (0.35, 1.82), (0.85, 1.80), (1.40, 1.68),
            (1.95, 1.45), (2.45, 1.15), (2.80, 0.88), (3.05, 0.70),
            (3.30, 0.62), (3.60, 0.49), (3.85, 0.28), (3.94, 0.04)]
    prof = [(z * scale, r * scale) for z, r in prof]
    # A small raised cap course echoes the exposed red crown in the reference photo.
    body = make_brick_body(name + " | hand laid brick courses", center, prof,
                           course_height=0.14 * scale, door=primary, detail_seed=seed)
    if primary:
        add_arch_reveal(center, prof, name + " | vaulted entrance")
        scatter_moss(name + " | overgrown green mantle", center, prof,
                     0.65, 3.00 * scale, 2450, seed + 81)
        # Thin brick coping rings around the crown.
        for z, r in ((3.30 * scale, 0.56 * scale), (3.60 * scale, 0.45 * scale)):
            bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.045 * scale,
                                             major_segments=64, minor_segments=8,
                                             location=(center[0], center[1], z))
            ring = link_to(bpy.context.object)
            ring.name = name + " | crown coping"
            ring.data.materials.append(brick_mats[2])
    else:
        scatter_moss(name + " | moss flecks", center, prof,
                     0.35 * scale, 1.45 * scale, int(180 * scale), seed + 9)
    return body


main_center = (0.0, 0.0)
main = make_tower("Main shrine", main_center, 1.0, primary=True, seed=23)

# Four smaller brick domes frame the dominant shrine like the distant structures in the photo.
for i, (x, y, s) in enumerate(((-4.15, 0.65, 0.60), (-2.55, 1.25, 0.48),
                               (2.55, 1.20, 0.56), (4.20, 0.55, 0.69))):
    make_tower("Satellite shrine %02d" % (i + 1), (x, y), s, seed=51 + i)

# A shallow earthen-brick retaining wall in front, broken and irregular like the source image.
wall = bpy.data.collections.new("Foreground_Ruined_Wall")
scene.collection.children.link(wall)
for row in range(4):
    z = 0.10 + row * 0.16
    x = -4.7 + (0.14 if row % 2 else 0.0)
    while x < 4.7:
        length = random.uniform(0.34, 0.67)
        height = random.uniform(0.115, 0.16)
        if random.random() > 0.12:
            bpy.ops.mesh.primitive_cube_add(size=1, location=(x + length / 2, -2.35, z + height / 2))
            brick = link_to(bpy.context.object, wall)
            brick.name = "Broken wall brick"
            brick.dimensions = (length, random.uniform(0.25, 0.37), height)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            brick.data.materials.append(random.choice(brick_mats))
            worn_edge = brick.modifiers.new("Rounded chipped edges", "BEVEL")
            worn_edge.width = 0.018
            worn_edge.segments = 2
        x += length * 0.86
    # Deliberately taper the broken skyline near the ends.
    if row > 1:
        for end_x in (-4.55, 4.55):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(end_x, -2.35, z + 0.06))
            brick = link_to(bpy.context.object, wall)
            brick.dimensions = (0.38, 0.3, 0.12)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            brick.data.materials.append(wall_mat)
            worn_edge = brick.modifiers.new("Rounded chipped edges", "BEVEL")
            worn_edge.width = 0.018
            worn_edge.segments = 2

# Ground plane for the presentation render. It stays in the presentation collection and is not exported.
bpy.ops.mesh.primitive_plane_add(size=200, location=(0, 0, -0.03))
ground = link_to(bpy.context.object, set_col)
ground.name = "Dry ground"
ground.data.materials.append(earth)

# A few tufts along the ruined wall, using low-poly blades.
grass_mats = [simple_mat("Dry grass", (0.30, 0.29, 0.10)), simple_mat("Grass green", (0.15, 0.21, 0.06))]
gv, gf, gm = [], [], []
for _ in range(150):
    x = random.uniform(-5.6, 5.6)
    y = random.uniform(-2.8, -1.9)
    for _blade in range(random.randint(3, 6)):
        px, py = x + random.uniform(-0.12, 0.12), y + random.uniform(-0.1, 0.1)
        h = random.uniform(0.12, 0.34)
        w = random.uniform(0.018, 0.04)
        start = len(gv)
        gv.extend([(px - w, py, 0.0), (px + w, py, 0.0), (px + random.uniform(-0.1, 0.1), py, h)])
        gf.append((start, start + 1, start + 2))
        gm.append(random.randrange(2))
gmesh = bpy.data.meshes.new("Foreground grass mesh")
gmesh.from_pydata(gv, [], gf)
gmesh.materials.clear()
for m in grass_mats:
    gmesh.materials.append(m)
for p, idx in zip(gmesh.polygons, gm):
    p.material_index = idx
gobj = bpy.data.objects.new("Grass tufts", gmesh)
set_col.objects.link(gobj)
gobj.location.y = 0.0

# A soft blue-grey sky world and late-afternoon sun.
world = bpy.data.worlds.new("Warm overcast sky")
scene.world = world
world.use_nodes = True
world_nodes = world.node_tree.nodes
world_links = world.node_tree.links
sky = world_nodes.new("ShaderNodeTexSky")
sky.sky_type = "MULTIPLE_SCATTERING"
sky.sun_elevation = math.radians(31)
sky.sun_rotation = math.radians(132)
sky.air_density = 1.15
background = world_nodes["Background"]
world_links.new(sky.outputs["Color"], background.inputs["Color"])
background.inputs["Strength"].default_value = 0.11

# A distant, softly graded backdrop gives the preview a hazy daylight horizon.
backdrop_mat = bpy.data.materials.new("Hazy pale sky")
backdrop_mat.use_nodes = True
bn = backdrop_mat.node_tree.nodes
bl = backdrop_mat.node_tree.links
bbsdf = bn.get("Principled BSDF")
btc = bn.new("ShaderNodeTexCoord")
bsep = bn.new("ShaderNodeSeparateXYZ")
bramp = bn.new("ShaderNodeValToRGB")
bramp.color_ramp.elements[0].color = (0.33, 0.43, 0.52, 1.0)
bramp.color_ramp.elements[1].color = (0.62, 0.69, 0.71, 1.0)
bl.new(btc.outputs["Generated"], bsep.inputs["Vector"])
bl.new(bsep.outputs["Y"], bramp.inputs["Fac"])
emission = bn.new("ShaderNodeEmission")
boutput = bn.get("Material Output")
bl.new(bramp.outputs["Color"], emission.inputs["Color"])
bl.new(emission.outputs["Emission"], boutput.inputs["Surface"])
emission.inputs["Strength"].default_value = 0.8
bpy.ops.mesh.primitive_plane_add(size=2, location=(0, 24, 45))
backdrop = link_to(bpy.context.object, set_col)
backdrop.name = "Distant hazy backdrop"
backdrop.rotation_euler.x = math.radians(90)
backdrop.scale = (100, 50, 1)
backdrop.data.materials.append(backdrop_mat)

sun_data = bpy.data.lights.new("Soft afternoon sun", "AREA")
sun = bpy.data.objects.new("Soft afternoon sun", sun_data)
set_col.objects.link(sun)
sun.location = (-5.0, -7.5, 10.0)
sun_data.energy = 820
sun_data.shape = "DISK"
sun_data.size = 7.0
sun.rotation_euler = (math.radians(28), 0, math.radians(-25))

cam_data = bpy.data.cameras.new("Shrine asset camera")
camera = bpy.data.objects.new("Shrine asset camera", cam_data)
set_col.objects.link(camera)
camera.location = (7.6, -18.5, 7.0)
target = Vector((0.0, -0.25, 1.9))
camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
cam_data.lens = 45
scene.camera = camera

scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = -1.25
scene.render.filepath = PREVIEW_PATH

# Save a clean project and render its preview before exporting the game asset.
bpy.ops.wm.save_as_mainfile(filepath=BLEND_PATH)
bpy.ops.render.render(write_still=True)

# Export the shrine ensemble and foreground ruin. Keep only the display ground and camera lighting out.
bpy.ops.object.select_all(action="DESELECT")
for obj in asset_col.objects:
    obj.select_set(True)
for obj in wall.objects:
    obj.select_set(True)
gobj.select_set(True)
bpy.context.view_layer.objects.active = main
bpy.ops.export_scene.gltf(filepath=GLB_PATH, export_format="GLB", use_selection=True,
                          export_apply=True, export_materials="EXPORT", export_cameras=False,
                          export_lights=False)
print("Created:", BLEND_PATH)
print("Created:", GLB_PATH)
print("Created:", PREVIEW_PATH)
