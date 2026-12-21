"""Run with blender -b -t 4 -P tools/render_gift.py from the repository root."""
import math
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 24
scene.render.film_transparent = True
scene.render.resolution_x = scene.render.resolution_y = 192
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'assets/ui/wish-gift.png')

def paint(name, color, metal):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    node = mat.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value = (*color, 1)
    node.inputs['Metallic'].default_value = metal
    node.inputs['Roughness'].default_value = .32
    return mat

red = paint('Cranberry', (.72, .012, .042), .12)
gold = paint('Satin', (1, .51, .045), .38)

def block(size, z, mat, bevel):
    bpy.ops.mesh.primitive_cube_add(location=(0, 0, z))
    obj = bpy.context.object
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    edge = obj.modifiers.new('Round edges', 'BEVEL')
    edge.width, edge.segments = bevel, 5

for width, height, z in [(1.8, 1.32, .66), (1.96, .4, 1.52)]:
    block((width, width, height), z, red, .09)
    block((width+.04, .36, height+.035), z, gold, .03)
    block((.36, width+.04, height+.04), z, gold, .03)
for side in (-1, 1):
    bpy.ops.mesh.primitive_torus_add(major_radius=.37, minor_radius=.105,
        location=(side*.39, 0, 2), rotation=(math.pi/2, -side*.47, 0))
    loop = bpy.context.object
    loop.scale = (1.12, .62, 1.65)
    loop.data.materials.append(gold)
    bpy.ops.object.shade_smooth()
block((.4, .46, .35), 1.92, gold, .13)

def aim(obj):
    obj.rotation_euler = (Vector((0, 0, 1.12))-obj.location).to_track_quat('-Z', 'Y').to_euler()

bpy.ops.object.camera_add(location=(4, -8, 5))
scene.camera = bpy.context.object
aim(scene.camera)
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 3.25
for pos, power in [((-3,-4,6), 620), ((4,-2,3), 240), ((0,3,5), 650)]:
    bpy.ops.object.light_add(type='AREA', location=pos)
    lamp = bpy.context.object
    lamp.data.energy, lamp.data.size = power, 4
    aim(lamp)
bpy.ops.render.render(write_still=True)
