"""Blender 5 background script. Export low-poly models in scenery.js format."""
import bpy, math, struct, json
from pathlib import Path
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
header, payload = {}, bytearray()
red, gold, snow, fir, wood, cocoa, glass = 'c6343f','ffbf38','fff9ee','107369','ab5030','512331','ffed88'

def shape(color, xyz, size, kind='cube', angle=0):
    if kind == 'round':
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.5)
    elif kind == 'cone':
        bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=.5, depth=1)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1)
    obj = bpy.context.object
    obj.location, obj.scale, obj.rotation_euler.y = xyz, size, angle
    obj['paint'] = color
    return obj

def beam(a,b,width,color):
    a,b = Vector(a), Vector(b)
    obj = shape(color,(a+b)/2,(width,width,(a-b).length))
    obj.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()

def export(name):
    bpy.context.view_layer.update()
    points, colors, indices = [], bytearray(), []
    for obj in list(bpy.context.scene.objects):
        base = len(points)
        for vertex in obj.data.vertices:
            x,y,z = obj.matrix_world @ vertex.co
            points.append((x,z,-y))
            colors.extend(bytes.fromhex(obj['paint']))
        obj.data.calc_loop_triangles()
        for tri in obj.data.loop_triangles:
            indices.extend(base+i for i in tri.vertices)
        bpy.data.objects.remove(obj,do_unlink=True)
    header[name] = dict(v=len(points),i=len(indices),at=len(payload))
    for xyz in points:
        payload.extend(struct.pack('<hhh',*(round(n*1000) for n in xyz)))
    payload.extend(colors)
    if len(payload)%2: payload.append(0)
    payload.extend(struct.pack('<%dH'%len(indices),*indices))

def house(x,y,s,roof):
    def part(c,a,b,h,w,d,t,angle=0):
        shape(c,(x+a*s,y+b*s,h*s),(w*s,d*s,t*s),angle=angle)
    part(cocoa,0,0,.12,2.54,2.12,.24)
    part(wood,0,0,.84,2.35,1.98,1.45)
    for h in [.38,.65,.92,1.19,1.46]:
        part('873d29',0,0,h,2.38,2.01,.046)
    part(cocoa,0,-1.18,.13,1.12,.58,.22)
    part(snow,0,-1.37,.24,1.13,.18,.07)
    for side in (-1,1):
        part(cocoa,side*1.08,-1,.86,.16,.15,1.45)
        part(cocoa,side*.72,-1,.93,.58,.12,.72)
        part(glass,side*.72,-1.08,.93,.46,.06,.59)
        part(cocoa,side*.72,-1.13,.93,.055,.05,.6)
        part(cocoa,side*.72,-1.13,.93,.48,.05,.055)
        part(glass,side*1.18,0,.95,.06,.95,.59)
        part(cocoa,side*1.22,0,.95,.06,.08,.65)
        part(fir,side*.72,-1.14,.55,.73,.23,.15)
        part(snow,side*.72,-1.17,.65,.74,.22,.07)
        part(roof,side*.69,0,1.92,1.76,2.48,.25,side*.56)
        part(snow,side*.69,0,2.05,1.8,2.52,.12,side*.56)
    part(roof,0,-1.01,.73,.56,.12,1.15)
    part(gold,.16,-1.1,.73,.08,.07,.09)
    part(roof,0,0,1.56,1.25,2.03,1.25,math.pi/4)
    part(cocoa,0,-1.07,1.81,.62,.12,.62,math.pi/4)
    part(glass,0,-1.15,1.81,.44,.1,.44,math.pi/4)
    part(fir,0,-1.14,1.3,.89,.43,.1)
    part(snow,0,-1.17,1.38,.92,.46,.09)
    for side in [-1,1]:
        part(gold,side*.35,-1.23,.83,.065,.065,1.02)
        for h in [.45,.74,1.03]:
            part(red,side*.35,-1.23,h,.085,.085,.12)
    part(cocoa,.78,.5,2.23,.38,.41,.97)
    part(snow,.78,.5,2.75,.49,.52,.13)
    for i in range(-4,5):
        part([gold,'65e9df','ff7180'][i%3],i*.29,-1.26,2.23-abs(i)*.18,.15,.15,.16)

house(0,0,1,red)
export('lodge')
house(-1.45,.2,.72,fir)
export('wing')
shape(fir,(1.21,0,1.48),(.97,1.05,2.96))
for h in [.42,1.24,2.03,2.91]:
    shape(snow,(1.21,0,h),(1.05,1.13,.14))
for x in [.82,1.6]:
    shape(cocoa,(x,-.55,2.47),(.1,.1,.9))
shape(glass,(1.71,0,2.47),(.1,.72,.66))
shape(glass,(1.21,-.55,2.47),(.63,.12,.64))
shape(gold,(1.21,0,3.04),(1.36,1.39,.23))
shape(red,(1.21,0,3.8),(1.85,1.85,1.42),'cone')
shape(gold,(1.21,0,4.56),(.36,.36,.36),'round')
export('tower')
# A brass five-point star on a candy-striped post.
shape(fir,(0,0,.12),(.82,.75,.24))
shape(red,(0,0,.77),(.18,.18,1.2))
for h in [.33,.66,.99,1.32]:
    shape(snow,(0,0,h),(.21,.21,.15))
for i in range(5):
    a = i*math.tau/5
    shape(gold,(.22*math.sin(a),0,1.76+.22*math.cos(a)),(.42,.24,.83),'cone',a)
shape(glass,(0,-.09,1.76),(.51,.2,.51),'round')
export('beacon')
shape(cocoa,(0,0,.46),(.12,.12,.92))
shape(gold,(0,0,1),(.42,.42,.52))
shape(glass,(0,0,1),(.46,.46,.36))
shape(red,(0,0,1.39),(.71,.71,.4),'cone')
export('lantern')
for pos,size,c in [((0,0,.64),(.98,.45,.52),wood),((.42,0,.98),(.55,.48,.54),wood),
                   ((.63,0,.92),(.34,.39,.26),snow),((.82,0,.96),(.18,.19,.18),red),
                   ((-.5,0,.76),(.24,.22,.23),snow),((.29,0,.8),(.45,.53,.14),fir)]:
    shape(c,pos,size,'round')
for side in [-1,1]:
    shape(cocoa,(.5,.21*side,1.06),(.09,.08,.1))
    beam((.27,.14*side,1.12),(.05,.29*side,1.61),.084,gold)
    beam((.16,.22*side,1.37),(.39,.3*side,1.55),.075,gold)
    for x in [-.28,.28]:
        beam((x,.12*side,.57),(x+side*.16,.12*side,.1),.12,cocoa)
    beam((-.32,.18*side,.66),(-1.04,.18*side,.45),.037,gold)
export('deer')
for name,cloth in [('frost','1683ce'), ('royal','8537a1')]:
    shape(cloth,(0,0,.24),(.84,.63,.62),'cone')
    shape(snow if name=='frost' else gold,(0,0,.03),(.87,.68,.17),'round')
    shape(gold,(0,0,.56),(.19,.19,.19),'round')
    if name=='royal':
        for x in [-.27,.27]:
            shape(gold,(x,0,.24),(.23,.24,.45),'cone')
    export(name)
data = json.dumps(header).encode()
out = Path(__file__).resolve().parents[1]/'assets/village.bin'
out.write_bytes(struct.pack('<I',len(data)+len(data)%2)+data+b' '*(len(data)%2)+payload)
