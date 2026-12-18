# Lu pronta per il gioco, fatta con Blender senza aprire la finestra del programma.
#  A) cinque figure per il gioco a strati: quattro pose d'ala e una contenta, con gli occhi che ridono;
#  B) il modello per il mondo 3D: forme, colori e ombre morbide già dentro (calcolate qui, così il telefono non deve farlo).
import bpy, bmesh, math, os, sys, json, time
from mathutils import Vector, Matrix
OUT = sys.argv[sys.argv.index('--') + 1]

def hexcol(h):
    h = h.lstrip('#'); r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)

def build(big, small):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    def mat(name, col, rough=0.45, sss=0.0, coat=0.0, emit=0.0):
        m = bpy.data.materials.new(name); m.use_nodes = True; m['base'] = hexcol(col)[:3]
        b = m.node_tree.nodes.get('Principled BSDF')
        def put(k, v):
            if k in b.inputs: b.inputs[k].default_value = v
        put('Base Color', hexcol(col)); put('Roughness', rough)
        if sss: put('Subsurface Weight', sss); put('Subsurface Radius', (1.0, 0.35, 0.3)); put('Subsurface Scale', 0.25)
        if coat: put('Coat Weight', coat); put('Coat Roughness', 0.15)
        if emit: put('Emission Color', hexcol(col)); put('Emission Strength', emit)
        return m
    M = dict(PINK=mat('rosa', '#ff8fa8', 0.42, sss=0.35, coat=0.25), BELLY=mat('pancia', '#ffd6de', 0.5, sss=0.35), DEEP=mat('rosa scuro', '#ec5f85', 0.45, sss=0.2),
             WHITE=mat('bianco', '#e9eefb', 0.55, sss=0.15), DARK=mat('occhio', '#15263a', 0.08, coat=1.0), SHINE=mat('luce', '#ffffff', 0.3, emit=3.0),
             ORANGE=mat('becco', '#ffa51f', 0.35, sss=0.2, coat=0.3), CHEEK=mat('guancia', '#ff5f8c', 0.6, sss=0.3))
    root = bpy.data.objects.new('Lu', None); sc.collection.objects.link(root)
    objs = []
    def ball(name, loc, scale, m, rot=(0, 0, 0), parent=None, seg=None, kind='corpo'):
        s = seg or small
        bpy.ops.mesh.primitive_uv_sphere_add(segments=s[0], ring_count=s[1], radius=1, location=loc, rotation=rot)
        o = bpy.context.object; o.name = name; o.scale = scale
        bpy.ops.object.shade_smooth(); o.data.materials.append(M[m]); o.parent = parent or root; o['kind'] = kind
        objs.append(o); return o
    ball('corpo', (0, 0, 0), (1.0, 0.96, 0.95), 'PINK', seg=big)
    ball('pancia', (0.2, 0, -0.3), (0.82, 0.8, 0.72), 'BELLY', seg=big)
    eyes = []
    for s in (1, -1):
        eyes.append(ball('occhio', (0.74, 0.37 * s, 0.26), (0.17, 0.16, 0.21), 'DARK', kind='occhi'))
        eyes.append(ball('luce occhio', (0.88, 0.33 * s, 0.37), (0.05, 0.05, 0.05), 'SHINE', seg=(12, 6), kind='occhi'))
        ball('guancia', (0.66, 0.6 * s, -0.04), (0.16, 0.1, 0.13), 'CHEEK')
        ball('piede', (0.15, 0.3 * s, -0.98), (0.2, 0.12, 0.08), 'ORANGE')
    bpy.ops.mesh.primitive_cone_add(vertices=small[0], radius1=0.21, radius2=0.02, depth=0.5, location=(1.1, 0, 0.02), rotation=(0, math.radians(90), 0))
    beak = bpy.context.object; beak.name = 'becco'; bpy.ops.object.shade_smooth(); beak.data.materials.append(M['ORANGE']); beak.parent = root; beak['kind'] = 'corpo'; objs.append(beak)
    for i, a in enumerate((-28, 0, 28)):
        ball('coda', (-1.08, 0, 0.12 + 0.18 * (i - 1)), (0.42, 0.13, 0.1), 'DEEP', rot=(0, math.radians(-a), 0))
    for dx, tilt in ((0.06, 12), (-0.16, -28)):
        ball('ciuffo', (dx, 0, 1.02), (0.09, 0.07, 0.24), 'DEEP', rot=(0, math.radians(tilt), 0))
    wings = []
    for s in (1, -1):
        piv = bpy.data.objects.new('spalla', None); sc.collection.objects.link(piv); piv.parent = root; piv.location = (-0.05, 0.82 * s, 0.18)
        k = 'ala_lontana' if s == 1 else 'ala_vicina'
        ball('ala', (-0.16, 0.42 * s, 0), (0.44, 0.48, 0.1), 'WHITE', parent=piv, kind=k)
        ball('piuma', (-0.44, 0.68 * s, 0), (0.3, 0.34, 0.08), 'WHITE', parent=piv, kind=k)
        wings.append((piv, s))
    # occhi che ridono: mezzo anello appoggiato sulla testa, nascosto finché non serve
    smiles = []
    for s in (1, -1):
        n = Vector((0.74, 0.37 * s, 0.26)).normalized(); up = Vector((0, 0, 1)); y = (up - up.dot(n) * n).normalized(); x = y.cross(n)
        bpy.ops.mesh.primitive_torus_add(major_radius=0.15, minor_radius=0.045, major_segments=32, minor_segments=10)
        o = bpy.context.object; o.name = 'occhio che ride'
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < -0.02], context='VERTS'); bm.to_mesh(o.data); bm.free()
        R = Matrix((x, y, n)).transposed().to_4x4(); R.translation = n * 0.985 - y * 0.03
        o.matrix_world = R; bpy.ops.object.shade_smooth(); o.data.materials.append(M['DARK']); o.parent = root; o.hide_render = True; smiles.append(o)
    return sc, root, objs, wings, eyes, smiles, M

def lights(sc, root):
    w = bpy.data.worlds.new('cielo'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = hexcol('#cfe9ff'); bg.inputs[1].default_value = 0.7
    def area(name, loc, power, size, col):
        L = bpy.data.lights.new(name, 'AREA'); L.energy = power; L.size = size; L.color = hexcol(col)[:3]
        o = bpy.data.objects.new(name, L); sc.collection.objects.link(o); o.location = loc
        c = o.constraints.new('TRACK_TO'); c.target = root; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    area('principale', (3.5, -5, 5), 620, 5, '#fff2dc'); area('contorno', (-4, 4, 3), 500, 4, '#bfe0ff'); area('sotto', (1, -3, -4), 120, 6, '#ffd0dc')
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 85; cam.location = (2.6, -9.7, 1.0)
    c = cam.constraints.new('TRACK_TO'); c.target = root; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'

# ---------- A) le figure ----------
sc, root, objs, wings, eyes, smiles, M = build((64, 32), (48, 24))
lights(sc, root)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 64; sc.cycles.use_denoising = True
sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x = sc.render.resolution_y = 560
t0 = time.time()
POSE = [-42, -18, 8, 32, 32]
for i, ang in enumerate([] if os.path.exists(os.path.join(OUT, 'posa-4.png')) and '--tutto' not in sys.argv else POSE):
    for piv, s in wings: piv.rotation_euler = (math.radians(ang) * s, 0, math.radians(8) * -s)
    happy = i == 4
    for o in eyes: o.hide_render = happy
    for o in smiles: o.hide_render = not happy
    sc.render.filepath = os.path.join(OUT, 'posa-%d.png' % i); bpy.ops.render.render(write_still=True)
print('FIGURE: 5 pose in %.1f s' % (time.time() - t0))

# ---------- B) il modello per il 3D ----------
sc, root, objs, wings, eyes, smiles, M = build((48, 24), (20, 10))
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48
w = bpy.data.worlds.new('w'); sc.world = w
try: w.light_settings.distance = 0.7
except Exception as e: print('distanza ombre:', e)
bpy.context.view_layer.update()
t0 = time.time(); baked = 0
for o in objs:
    att = o.data.color_attributes.new('ombra', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = att
    try: o.data.color_attributes.render_color_index = 0
    except Exception: pass
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    try:
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); baked += 1
    except Exception as e:
        print('ombra non calcolata per', o.name, e)
print('MODELLO: ombre calcolate su %d pezzi di %d in %.1f s' % (baked, len(objs), time.time() - t0))

SC = 0.56   # nel gioco il corpo di Lu ha raggio 0,56
def conv(v): return (round(v.x * SC, 4), round(v.z * SC, 4), round(-v.y * SC, 4))   # Blender ha l'alto su Z, il gioco su Y
parts = {}
lo, hi = 1.0, 0.0
for o in objs:
    kind = o['kind']; p = parts.setdefault(kind, {'pos': [], 'col': [], 'idx': [], 'piv': [0, 0, 0]})
    mw = o.matrix_world; origin = Vector((0, 0, 0))
    if kind.startswith('ala'): origin = o.parent.matrix_world.translation.copy(); p['piv'] = list(conv(origin))
    me = o.data; me.calc_loop_triangles(); base = len(p['pos']) // 3
    col = me.materials[0]['base']; att = me.color_attributes.get('ombra')
    for i, v in enumerate(me.vertices):
        p['pos'].extend(conv(mw @ v.co - origin))
        ao = att.data[i].color[0] if att else 1.0
        lo = min(lo, ao); hi = max(hi, ao)
        k = max(0.0, min(1.0, ao / 0.85)); k = k * k * (3 - 2 * k)     # le superfici aperte restano a colore pieno, scuriscono solo le pieghe
        # l'ombra non è nera: tira verso un rosa scuro, così resta morbida. Ali e occhi ne prendono poca.
        d = 0.2 if kind != 'corpo' else 1.0
        p['col'].extend((round(col[0] * (1 - d * 0.42 * (1 - k)), 4), round(col[1] * (1 - d * 0.56 * (1 - k)), 4), round(col[2] * (1 - d * 0.46 * (1 - k)), 4)))
    for t in me.loop_triangles: p['idx'].extend((base + t.vertices[0], base + t.vertices[1], base + t.vertices[2]))
print('ombra: da %.2f a %.2f' % (lo, hi))
txt = '// Lu modellata in Blender: punti, colori (con le ombre morbide già dentro) e triangoli. File prodotto da lu_gioco.py: non si modifica a mano.\nexport const LU = ' + json.dumps(parts, separators=(',', ':')) + ';\n'
open(os.path.join(OUT, 'lu-modello.js'), 'w').write(txt)
print('MODELLO: %d byte, punti per pezzo: %s' % (len(txt), {k: len(v['pos']) // 3 for k, v in parts.items()}))
