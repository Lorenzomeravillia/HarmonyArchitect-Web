# La Lu ridisegnata (dai due fogli fatti con Gemini), ricostruita in Blender a forme semplici e pronta per il mondo 3D.
# Due varianti: "a" (rosa tenue, becco chiuso, ali rosa con le punte chiare) e "b" (rosa acceso, occhi grandi, becco aperto, ali bianche).
# Per ognuna scrive lu-<variante>.js: punti, colori con le ombre morbide già dentro, triangoli. Con --foto fa anche tre immagini di controllo.
# Uso:  python lu_nuova.py -- <cartella di uscita> [a] [b] [--foto]
import bpy, bmesh, math, os, sys, json, time, base64, struct
from mathutils import Vector, Quaternion
ARGS = sys.argv[sys.argv.index('--') + 1:]
OUT = ARGS[0]; WHICH = [a for a in ARGS[1:] if not a.startswith('--')] or ['a', 'b']; FOTO = '--foto' in ARGS; SOLO_MISURA = '--misura' in ARGS
R = math.radians
MID, SMALL = (16, 8), (12, 6)

VAR = {
    'a': dict(pink='#f4809f', deep='#ea5f8a', belly='#f8eedc', blush='#f9a3b6', wing='#f4809f', tip='#f9f1e3', beak='#f7a531', foot='#f0902a', tail='#ea5f8a',
              iris='#3a2226', brow='#8f3a5a', mouth='#a8324e',
              head=(0.86, 0.93, 0.76), hz=1.24, body=(0.72, 0.76, 0.78), bz=0.05, neck=0.14, pancia=(0.50, 0.58, -0.04),
              eye=dict(az=32, el=1, r=(0.10, 0.24, 0.255), iris=0.86, pupil=0.63, dentro=34, giu=13, lid=74, storto=16, ovale=0.90, brow=(0.045, 0.16, 0.045)), rim='#7a3550', chiaro=0.3,
              becco=dict(W=0.29, HU=0.25, HD=0.19, L=0.40, Ld=0.31, th=0.035, giu=0.33, pitch=1, droop=0.03, pu=1.5, pd=1.9, hinge=-0.03), jaw=0, wings='punte', tuft=[(-4, 0.62, -30, 0.15), (-34, 0.52, -24, 0.13), (-62, 0.42, -16, 0.11)], coda=0.62, lean=0.16),
    'b': dict(pink='#f2557f', deep='#f76b90', belly='#fbe7c6', blush='#f8718f', wing='#fff3ee', tip='#fff3ee', beak='#ff9a1f', foot='#ff8a1f', tail='#ffb9c9',
              iris='#6b3a1e', brow='#5a2333', mouth='#a8324e',
              head=(0.92, 1.00, 0.80), hz=1.22, body=(0.72, 0.76, 0.78), bz=0.05, neck=0.14, pancia=(0.50, 0.58, -0.06),
              eye=dict(az=28, el=3, r=(0.12, 0.275, 0.30), iris=0.74, pupil=0.47, dentro=36, giu=6, lid=74, storto=14, ovale=0.88, brow=(0.038, 0.17, 0.036)), rim='#4a2430', chiaro=0.18,
              becco=dict(W=0.28, HU=0.22, HD=0.23, L=0.46, Ld=0.40, th=0.035, giu=0.30, pitch=0, droop=0.025, pu=1.65, pd=1.9, hinge=-0.03, tondo=1, ue=1.5, uk=0.8, sorriso=0.14, sl=0.7, sm=2, sq=1.5), jaw=27, wings='bianche', tuft=[(8, 0.78, -80, 0.16), (-24, 0.58, -60, 0.13), (-54, 0.44, -42, 0.11)], coda=0.46, lean=0.16),
}
# per le prove: LU_PROVA='{"sorriso": 0.1, "jaw": 30}' cambia i numeri del becco della variante b senza toccare il file
if os.environ.get('LU_PROVA'):
    for k, val in json.loads(os.environ['LU_PROVA']).items():
        if k == 'jaw': VAR['b']['jaw'] = val
        else: VAR['b']['becco'][k] = val

def hexcol(h):
    h = h.lstrip('#'); r, g, b = (int(h[i:i + 2], 16) / 255 for i in (0, 2, 4))
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), 1.0)
def sstep(a, b, x): t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def mix(c1, c2, k): return tuple(c1[i] * (1 - k) + c2[i] * k for i in range(3))

def build(v):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    def mat(name, col, rough=0.45, sss=0.0, coat=0.0, emit=0.0, paint=False):
        m = bpy.data.materials.new(name); m.use_nodes = True; m['base'] = hexcol(col)[:3]
        b = m.node_tree.nodes.get('Principled BSDF')
        def put(k, val):
            if k in b.inputs: b.inputs[k].default_value = val
        put('Base Color', hexcol(col)); put('Roughness', rough)
        if sss: put('Subsurface Weight', sss); put('Subsurface Radius', (1.0, 0.35, 0.3)); put('Subsurface Scale', 0.25)
        if coat: put('Coat Weight', coat); put('Coat Roughness', 0.15)
        if emit: put('Emission Color', hexcol(col)); put('Emission Strength', emit)
        if paint:      # il colore è dipinto sui punti (rosa, pancia chiara, guance)
            a = m.node_tree.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'tinta'; m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
        return m
    M = dict(skin=mat('pelle', v['pink'], 0.42, sss=0.3, coat=0.25, paint=True), deep=mat('ciuffo', v['deep'], 0.45, sss=0.2),
             wing=mat('ala', v['wing'], 0.5, sss=0.15), tip=mat('punta', v['tip'], 0.55, sss=0.15), beak=mat('becco', v['beak'], 0.35, sss=0.2, coat=0.3), beakp=mat('becco dipinto', v['beak'], 0.35, sss=0.15, coat=0.3, paint=True), nose=mat('narici', '#b5521a', 0.5),
             foot=mat('zampa', v['foot'], 0.4, sss=0.2), tail=mat('coda', v['tail'], 0.5, sss=0.2), white=mat('bianco occhio', '#ffffff', 0.25, coat=0.6),
             iris=mat('iride', v['iris'], 0.5, coat=0.15), pupil=mat('pupilla', '#140c0c', 0.45, coat=0.15), shine=mat('luce', '#ffffff', 0.3, emit=3.0),
             rim=mat('contorno occhio', v['rim'], 0.6), lid=mat('palpebra', v['pink'], 0.45, sss=0.3),
             brow=mat('sopracciglio', v['brow'], 0.6), throat=mat('gola', '#4a1714', 0.7), tongue=mat('lingua', '#f58a73', 0.5, sss=0.3))
    root = bpy.data.objects.new('Lu', None); sc.collection.objects.link(root)
    objs = []
    def keep(o, m, parent, kind):
        for p in o.data.polygons: p.use_smooth = True
        o.data.materials.append(M[m]); o.parent = parent or root; o['kind'] = kind; objs.append(o); return o
    def ball(name, loc, scale, m, rot=(0, 0, 0), parent=None, seg=SMALL, kind='corpo', taper=0.0):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg[0], ring_count=seg[1], radius=1, location=loc, rotation=rot)
        o = bpy.context.object; o.name = name; o.scale = scale
        if taper:      # si stringe verso la punta (la parte davanti)
            for p in o.data.vertices: f = 1 - taper * (p.co.x + 1) / 2; p.co.y *= f; p.co.z *= f
        return keep(o, m, parent, kind)
    def feather(name, base, lean, L, bend, w, th, m, rot=None, parent=None, kind='corpo'):
        # una piuma curva: nasce in "base", sale lunga L, si piega di "bend" gradi; larga w, spessa th
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=8, radius=1, location=base, rotation=rot or (0, R(lean), 0))
        o = bpy.context.object; o.name = name; be = R(bend)
        for p in o.data.vertices:
            x, y, z = p.co; t = (z + 1) / 2; f = 1 - 0.3 * t; a = be * t
            if abs(be) > 1e-4: rho = L / be; cx, cz = rho * (1 - math.cos(a)), rho * math.sin(a)
            else: cx, cz = 0.0, L * t
            p.co = (cx + x * w * f * math.cos(a), y * th * f, cz - x * w * f * math.sin(a))
        return keep(o, m, parent, kind)
    def cap(name, theta, pole, m, parent, kind, sx=1.0, k=1.0, seg=28, e=1.0, dentro_a=None):
        # una calotta della sfera grande 1: tutto ciò che sta entro l'angolo "theta" dalla direzione "pole".
        # Serve per iride, pupilla e palpebra: stando sulla stessa sfera dell'occhio, ne seguono la curva senza staccarsi.
        n = max(3, int(round(theta / (math.pi / 2) * 9))); q = Vector((1, 0, 0)).rotation_difference(Vector(pole).normalized())
        pts, faces = [Vector((1, 0, 0))], []
        # con "e" minore di 1 la calotta è ovale: più stretta di lato che in altezza
        for i in range(1, n + 1):
            for j in range(seg):
                a = 2 * math.pi * j / seg; f = theta * i / n * e / math.sqrt(math.cos(a) ** 2 + (e * math.sin(a)) ** 2)
                pts.append(Vector((math.cos(f), math.sin(f) * math.cos(a), math.sin(f) * math.sin(a))))
        ring = lambda i, j: 1 + (i - 1) * seg + (j % seg)
        for j in range(seg): faces.append((0, ring(1, j), ring(1, j + 1)))
        for i in range(1, n):
            for j in range(seg): faces.append((ring(i, j), ring(i + 1, j), ring(i + 1, j + 1), ring(i, j + 1)))
        out = []
        for pt in pts:
            w = q @ pt
            if dentro_a:       # non esce dalla calotta (direzione, angolo): ciò che sporgerebbe resta sul bordo
                cdir, amax = dentro_a; ang = w.angle(cdir)
                if ang > amax: ax = cdir.cross(w); ax.normalize(); w = Quaternion(ax, amax) @ cdir
            out.append((w.x * sx * k, w.y * k, w.z * k))
        me = bpy.data.meshes.new(name); me.from_pydata(out, [], faces); me.update()
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
        return keep(o, m, parent, kind)
    def empty(name, loc, parent=None, rot=(0, 0, 0)):
        e = bpy.data.objects.new(name, None); sc.collection.objects.link(e); e.parent = parent or root; e.location = loc; e.rotation_euler = rot; return e

    hr, br = Vector(v['head']), Vector(v['body']); hc = Vector((0.05, 0, v['hz'])); bz0 = v['bz']; PW, PWH = 2.4, 2.1     # quanto sono "a scatola morbida" corpo e testa (2 = sfera)

    # corpo e testa: una sola pelle girata al tornio, con il collo morbido; pancia chiara e guance dipinte sui punti
    SEG, RINGS = 64, 46
    zmin, zmax = bz0 - br.z, hc.z + hr.z
    def prof(z):       # a ogni altezza: larghezza davanti-dietro, larghezza ai fianchi, spostamento in avanti
        ub, uh = abs(z - bz0) / br.z, abs(z - hc.z) / hr.z
        fb = (1 - ub ** PW) ** (1 / PW) if ub < 1 else 0.0; fh = (1 - uh ** PWH) ** (1 / PWH) if uh < 1 else 0.0
        k = v['neck'] * sstep(0.0, 0.55, min(fb, fh))
        smax = lambda a, b: 0.5 * (a + b + math.sqrt((a - b) ** 2 + k * k))
        wgt = (hr.x * fh) / max(1e-6, br.x * fb + hr.x * fh)
        fh *= 1 - 0.10 * max(-1.0, min(1.0, (z - hc.z) / hr.z))       # testa "a goccia": più larga in basso, alle guance, più stretta in cima
        return smax(br.x * fb, hr.x * fh), smax(br.y * fb, hr.y * fh), hc.x * sstep(0.0, 1.0, wgt)
    def on_head(az, el, out=1.0):     # un punto sulla testa: az verso il fianco, el verso l'alto (gradi)
        a, e = R(az), R(el); z = hc.z + hr.z * math.sin(e); rx, ry, cx = prof(z)
        return Vector((cx + rx * math.cos(a) * out, ry * math.sin(a) * out, z)), Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    verts, faces, tint = [(0, 0, zmin)], [], []
    pink, belly, blush = hexcol(v['pink'])[:3], hexcol(v['belly'])[:3], hexcol(v['blush'])[:3]
    by, bh, bz = v['pancia']
    def paint(x, y, z, cosf):
        c = pink
        e = (y / by) ** 2 + ((z - bz) / bh) ** 2
        c = mix(c, belly, (1 - sstep(0.72, 1.08, e)) * sstep(-0.05, 0.22, cosf) * (1 - sstep(bz + bh * 0.8, bz + bh * 1.05, z)))
        for s in (1, -1):      # guance, e la pelle più chiara attorno agli occhi
            p, d = on_head(46 * s, -22)
            c = mix(c, blush, 0.5 * (1 - sstep(0.0, 0.3, (Vector((x, y, z)) - p).length)))
            pe, de = on_head(v['eye']['az'] * s, v['eye']['el'])
            c = mix(c, (1.0, 0.93, 0.93), v['chiaro'] * (1 - sstep(v['eye']['r'][2] * 1.05, v['eye']['r'][2] * 1.75, (Vector((x, y, z)) - pe).length)))
        return c
    tint.append(paint(0, 0, zmin, 0))
    for i in range(1, RINGS):
        z = zmin + (zmax - zmin) * (1 - math.cos(math.pi * i / RINGS)) / 2
        rx, ry, cx = prof(z)
        for j in range(SEG):
            f = 2 * math.pi * j / SEG; x, y = cx + rx * math.cos(f), ry * math.sin(f)
            verts.append((x, y, z)); tint.append(paint(x, y, z, math.cos(f)))
    verts.append((hc.x, 0, zmax)); tint.append(pink)
    ring = lambda i, j: 1 + (i - 1) * SEG + (j % SEG)
    for j in range(SEG): faces.append((0, ring(1, j + 1), ring(1, j))); faces.append((len(verts) - 1, ring(RINGS - 1, j), ring(RINGS - 1, j + 1)))
    for i in range(1, RINGS - 1):
        for j in range(SEG): faces.append((ring(i, j), ring(i, j + 1), ring(i + 1, j + 1), ring(i + 1, j)))
    me = bpy.data.meshes.new('pelle'); me.from_pydata(verts, [], faces); me.update()
    skin = bpy.data.objects.new('pelle', me); sc.collection.objects.link(skin)
    att = me.color_attributes.new('tinta', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(tint): att.data[i].color = (c[0], c[1], c[2], 1.0)
    keep(skin, 'skin', None, 'corpo'); skin['paint'] = 1

    # occhi. Ogni occhio è una sfera schiacciata; dentro il suo spazio (dove la sfera è grande 1) stanno, a strati:
    # il contorno scuro, il bianco, l'iride, la pupilla, i punti di luce e la palpebra.
    # Lo sguardo: l'iride è grande e spostata verso il becco e un filo in basso, come nei fogli di Lorenzo. Il bianco si vede
    # solo dalla parte di fuori e sopra, non tutto intorno: con l'iride al centro Lu sembrava spaventata.
    E = v['eye']; r0, r1, r2 = E['r']; lids = []; TETTO = 1      # 1: occhi e iridi "a tetto", le cime verso il centro del viso, come nei fogli (misurato)
    for s in (1, -1):
        p, d = on_head(E['az'] * s, E['el'], 0.95)
        # ogni occhio è un ovale inclinato, con la cima verso il centro del viso: i due occhi, e le due iridi con loro,
        # "convergono verso l'alto" come nei fogli di Lorenzo. Dritti e paralleli, lo sguardo restava fisso.
        eye = empty('occhio', p, rot=(R(E['storto'] * s * TETTO), 0, R(E['az'] * s))); eye.scale = (r0, r1, r2)
        # il contorno è la sfera stessa dell'occhio, scura; il bianco le sta sopra e si ferma un filo prima del bordo,
        # così resta una riga sottile tutto intorno
        ball('contorno', (0, 0, 0), (1, 1, 1), 'rim', parent=eye, seg=(24, 12), kind='occhi')
        # il bianco sta un filo in basso e verso il becco: così la riga scura è più spessa in alto e di fuori, come una riga di ciglia
        wi, wg = R(-6 * s), R(-6)
        wdir = Vector((math.cos(wg) * math.cos(wi), math.cos(wg) * math.sin(wi), math.sin(wg))); wa = math.asin(0.86)
        cap('bianco', wa, wdir, 'white', eye, 'occhi', sx=1.03, seg=32)
        ai, ag = R(-E['dentro'] * s), R(-E['giu'])
        g = Vector((math.cos(ag) * math.cos(ai), math.cos(ag) * math.sin(ai), math.sin(ag)))     # dove guarda
        # iride e pupilla possono arrivare fino al bordo del bianco dalla parte del becco, ma non oltre
        cap('iride', math.asin(E['iris'] * 0.86), g, 'iris', eye, 'occhi', sx=1.06, e=E['ovale'], dentro_a=(wdir, wa - R(1.5)))
        cap('pupilla', math.asin(E['pupil'] * 0.86), g, 'pupil', eye, 'occhi', sx=1.09, e=E['ovale'], dentro_a=(wdir, wa - R(4)))
        # i punti di luce stanno dalla stessa parte nei due occhi, come una luce vera
        ro = R(E['storto'] * s * TETTO)       # l'occhio è inclinato: i punti di luce no, restano dove li mette la luce
        for (dy0, dz0, size) in ((0.26, 0.36, 0.15 * r1), (-0.22, -0.28, 0.07 * r1)):
            dy, dz = dy0 * math.cos(ro) + dz0 * math.sin(ro), -dy0 * math.sin(ro) + dz0 * math.cos(ro)
            h = (g + Vector((0, dy * E['iris'] * 0.86 * E['ovale'], dz * E['iris'] * 0.86))).normalized()
            ball('luce', (h.x * 1.068, h.y, h.z), (0.042, size / r1, size / r2), 'shine', parent=eye, seg=(10, 5), kind='occhi')     # piatti: a occhi chiusi restano sotto la palpebra
        # la palpebra: mezza sfera un po' più grande dell'occhio, girata all'indietro; ne spunta solo il bordo, ad arco.
        # Nel gioco ruota in avanti per il battito di ciglia.
        hinge = empty('cerniera palpebra', (0, 0, 0), parent=eye, rot=(0, R(-E['lid']), 0))
        lids.append(cap('palpebra', math.pi / 2, (0, 0, 1), 'lid', hinge, 'palpebra', k=1.12, seg=32))
        elb = E['el'] + math.degrees(math.asin(min(1.0, r2 / hr.z))) + 10
        pb, db = on_head((E['az'] + 2) * s, elb, 1.0)
        ball('sopracciglio', pb, E['brow'], 'brow', rot=(R(-16) * s, R(-elb * 0.5), R((E['az'] + 2) * s)))      # anche le sopracciglia salgono verso il centro
        # zampe: nel volo stanno un po' indietro
        hip = empty('anca', (0.0, 0.27 * s, bz0 - br.z * 0.86), rot=(0, R(26), 0))
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.065, depth=0.36, location=(0, 0, -0.14))
        o = bpy.context.object; o.parent = hip; keep(o, 'foot', hip, 'corpo')
        for j in (-1, 0, 1):
            ball('dito', (0.12 * math.cos(R(28 * j)), 0.12 * math.sin(R(28 * j)), -0.33), (0.15, 0.055, 0.045), 'foot', rot=(0, 0, R(28 * j)), parent=hip)

    # becco: una piramide cava, divisa in due lungo la bocca, come nei fogli di Lorenzo. La base è un rombo sulla faccia
    # (punta in alto fra gli occhi, due angoli ai lati, punta in basso); la metà sopra è ferma, quella sotto gira su un perno
    # che passa per i due angoli della bocca: così gli angoli restano sempre uniti, e a becco aperto si vede l'interno vuoto.
    K = v['becco']; W, HU, HD, L, Ld, th = K['W'], K['HU'], K['HD'], K['L'], K['Ld'], K['th']
    zc = hc.z + hr.z * math.sin(R(E['el'])) - K['giu']                     # gli angoli della bocca: sotto il centro degli occhi
    elc = math.degrees(math.asin(max(-1.0, min(1.0, (zc - hc.z) / hr.z))))
    O = on_head(0, elc, 1.0)[0]
    pt = R(K['pitch']); FW, UP = Vector((math.cos(pt), 0, -math.sin(pt))), Vector((math.sin(pt), 0, math.cos(pt)))
    def headx(y, z):      # dove sta la faccia, davanti, a quell'altezza e a quella distanza dal centro
        rx, ry, cx = prof(z); return cx + rx * math.sqrt(max(0.0, 1 - (y / ry) ** 2))
    def BP(sx, y, z):
        # la base del becco segue la curva della faccia: ogni punto è spostato avanti o indietro quanto la faccia a quell'altezza
        q = O + FW * sx + Vector((0, y, 0)) + UP * z; q.x += headx(q.y, q.z) - O.x; return q
    zoff = lambda sx: -K['droop'] * max(0.0, sx / L) ** 2                  # la punta di sopra scende un filo, come un uncino
    # il sorriso: vicino agli angoli della bocca (di lato e verso la base) la bocca sale, il dorso e la punta no.
    # Le due metà salgono allo stesso modo, così restano unite e la riga della bocca, vista di fronte, è un arco all'insù.
    S, SL = K.get('sorriso', 0.0), K.get('sl', 0.5) * L
    def lift(sx, y, w, d=0.0):     # d: quanto il punto sta lontano dalla bocca (0 sul bordo, 1 sul dorso): il dorso non si muove
        g = max(0.0, 1 - max(0.0, sx) / SL) ** 2
        return S * g * min(1.0, abs(y) / max(w, 1e-4)) ** K.get('sm', 3) * (1 - d ** K['sq'] if 'sq' in K else 1)
    # pieno quasi fino alla punta, con il dorso tondo: di lato è un uncino, non un ago
    def wu(sx): t = min(1.0, max(0.0, sx / L)); return W * (1 - t ** 1.3) ** 0.85
    def hu(sx): t = min(1.0, max(0.0, sx / L)); return HU * (1 - t ** 1.6) ** 0.8
    def wd(sx):      # chiusa sta appena dentro quella di sopra; nella Lu col becco sempre aperto è più tonda, a U come nel foglio
        t = min(1.0, max(0.0, sx / Ld))
        return (W - th * 0.5) * (1 - t ** K.get('ue', 2)) ** K.get('uk', 0.6) if K.get('tondo') else (wu(sx) - th * 0.5) * (1 - t ** 3) ** 0.5
    def hd(sx): t = min(1.0, max(0.0, sx / Ld)); return HD * (1 - t ** 1.4) ** 0.8
    orange = hexcol(v['beak'])[:3]; edge = mix(orange, (0.2, 0.04, 0.01), 0.3); deep = hexcol('#5e2219')[:3]
    def se(c, p): return math.copysign(abs(c) ** (2 / p), c)
    def shell(name, length, wf, hf, sign, p, parent, kind, origin):
        # un guscio: fuori la forma piena, dentro la stessa forma più piccola dello spessore; sulla bocca un bordo arrotondato
        N, NS, e = 18, 18, th * 0.22
        rows = [-0.14] + [length * 0.985 * (1 - (1 - j / (NS - 1)) ** 1.5) for j in range(NS)]
        verts, cols, faces = [], [], []
        for sx in rows:
            w, h = wf(sx), hf(sx); wi, hi = max(0.004, w - th), max(0.0, h - th); z0 = zoff(sx); loop = []
            for k in range(N + 1):
                a = math.pi * k / N; loop.append((w * se(math.cos(a), p), z0 + sign * h * abs(math.sin(a)) ** (2 / p), orange))
            loop.append((-(w + wi) / 2, z0 - sign * e, orange))
            for k in range(N, -1, -1):
                a = math.pi * k / N; dep = abs(math.sin(a)) ** (2 / p)
                loop.append((wi * se(math.cos(a), p), z0 + sign * hi * dep, mix(edge, deep, sstep(0.05, 0.7, dep))))
            loop.append(((w + wi) / 2, z0 - sign * e, orange))
            for (y, z, c) in loop:
                d = max(0.0, min(1.0, sign * (z - z0) / max(h, 1e-4)))
                verts.append(BP(sx, y, z + lift(sx, y, w, d)) - origin); cols.append(c)
        n = len(loop)
        for j in range(len(rows) - 1):
            for k in range(n): faces.append((j * n + k, j * n + (k + 1) % n, (j + 1) * n + (k + 1) % n, (j + 1) * n + k))
        for j in (0, len(rows) - 1):            # chiude le due estremità: solo la parete, non il vuoto di dentro
            b = j * n
            for k in range(N): faces.append((b + k, b + k + 1, b + N + 1 + (N - k), b + N + 2 + (N - k)))
            faces.append((b + N, b + N + 1, b + N + 2)); faces.append((b + 2 * N + 2, b + 2 * N + 3, b))
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(q) for q in verts], [], faces); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
        att = me.color_attributes.new('tinta', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(cols): att.data[i].color = (c[0], c[1], c[2], 1.0)
        o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
        return keep(o, 'beakp', parent, kind)
    zero = Vector((0, 0, 0))
    shell('becco sopra', L, wu, hu, 1, K['pu'], None, 'corpo', zero)
    pj = BP(K['hinge'], W, lift(K['hinge'], W, W)); pj.y = 0               # il perno passa per gli angoli della bocca
    jaw = empty('perno becco', pj)
    shell('becco sotto', Ld, wd, hd, -1, K['pd'], jaw, 'becco', pj)
    # la lingua sta nel fondo della metà di sotto e si muove con lei; la gola scura chiude il vuoto verso la testa
    sl = Ld * 0.36
    ball('lingua', BP(sl, 0, zoff(sl) - hd(sl) * 0.5) - pj, (Ld * 0.3, wd(sl) * 0.5, hd(sl) * 0.3), 'tongue', rot=(0, pt, 0), parent=jaw, kind='becco')
    ball('gola', BP(-0.03, 0, 0), (0.07, W * 0.62, min(HU, HD) * 0.55), 'throat', rot=(0, pt, 0), seg=MID)
    # le due narici: due puntini in alto sul becco
    for sgn in (1, -1):
        sx = L * 0.13; a = math.pi / 2 - 0.42 * sgn; w, h = wu(sx), hu(sx)
        y, z = w * se(math.cos(a), K['pu']), zoff(sx) + h * abs(math.sin(a)) ** (2 / K['pu']); d = Vector((0, y, 0)) + UP * (z - zoff(sx)); d.normalize()
        ball('narice', BP(sx, y, z + lift(sx, y, w, (z - zoff(sx)) / h)) - d * 0.004, (0.013, 0.013, 0.013), 'nose', seg=SMALL)

    # ciuffo: tre piume curve, in fila, che si vedono bene di fianco
    top = hc + Vector((-0.02, 0, hr.z * 0.95))
    for i, (lean, L, bend, w) in enumerate(v['tuft']):
        feather('ciuffo', top + Vector((-0.09 * i, 0.0, -0.03 * i * i)), lean, L, bend, w, 0.10, 'deep')
    # coda: tre piume a ventaglio
    L = v['coda']
    for i, ang in enumerate((-112, -86, -60)):
        feather('coda', Vector((-br.x * 0.80, 0.06 * (i - 1), bz0 - 0.36 + 0.09 * i)), ang, L * (1.0 if i == 1 else 0.86), 14, 0.13, 0.07, 'tail')

    # ali: ognuna con il suo perno alla spalla; aperte stanno piatte, e sbattono girando sul perno
    wings = []
    for s in (1, -1):
        piv = empty('spalla', (-0.03, br.y * 0.86 * s, bz0 + 0.30)); piv.scale = (1.22, 1.22, 1.22); k = 'ala_lontana' if s == 1 else 'ala_vicina'
        if v['wings'] == 'bianche':
            ball('ala', (-0.02, 0.44 * s, 0), (0.31, 0.50, 0.11), 'wing', parent=piv, kind=k)
            for (x, y, rx, ry, rz, yaw) in ((0.09, 0.84, 0.17, 0.27, 0.075, 4), (-0.15, 0.76, 0.17, 0.28, 0.07, 22), (-0.35, 0.58, 0.16, 0.27, 0.065, 42)):
                ball('penna', (x, y * s, 0), (rx, ry, rz), 'wing', rot=(0, 0, R(yaw) * s), parent=piv, kind=k)
        else:
            ball('ala', (0.0, 0.38 * s, 0), (0.27, 0.44, 0.11), 'wing', parent=piv, kind=k)
            for i in range(3):
                feather('punta', (0.12 - 0.17 * i, (0.54 - 0.06 * i) * s, -0.012), 0, 0.50 - 0.04 * i, 0, 0.12, 0.055, 'tip',
                        rot=(R(-90) * s, 0, R(8 + 20 * i) * s), parent=piv, kind=k)
        wings.append((piv, s))
    bpy.context.view_layer.update()
    return sc, root, objs, wings, jaw, lids

def misura_occhi(objs):
    # Come appaiono occhi e iridi a chi guarda Lu di fronte: inclinazione (positivo = la cima pende verso destra dell'immagine;
    # "a tetto" = occhio a sinistra positivo, a destra negativo), grandezza e spostamento dell'iride dentro l'occhio.
    import numpy as np
    def proj(name, sgn):
        pts = [o.matrix_world @ vv.co for o in objs if o.name.split('.')[0] == name for vv in o.data.vertices]
        pts = np.array([(p.y, p.z) for p in pts if (p.y > 0) == (sgn > 0)])
        return pts
    for sgn, side in ((-1, 'sinistro'), (1, 'destro')):
        E, I = proj('bianco', sgn), proj('iride', sgn)
        def tilt(P):
            c = P - P.mean(0); w, vv = np.linalg.eigh(np.cov(c.T)); a = vv[:, 1]
            if a[1] < 0: a = -a
            return math.degrees(math.atan2(a[0], a[1]))
        ew, eh = np.ptp(E[:, 0]), np.ptp(E[:, 1]); iw, ih = np.ptp(I[:, 0]), np.ptp(I[:, 1])
        ec, ic = (E.max(0) + E.min(0)) / 2, (I.max(0) + I.min(0)) / 2
        print('   %-8s occhio %+5.1f  iride %+5.1f | iride larga %.2f e alta %.2f dell\'occhio, verso il becco %+.2f, in basso %+.2f'
              % (side, tilt(E), tilt(I), iw / ew, ih / eh, (ec[0] - ic[0]) * sgn / (ew / 2), (ec[1] - ic[1]) / (eh / 2)))

def foto(sc, root, wings, jaw, v, name, hz):
    w = bpy.data.worlds.new('cielo'); sc.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = hexcol('#cfd3da'); bg.inputs[1].default_value = 0.8
    tgt = bpy.data.objects.new('mira', None); sc.collection.objects.link(tgt); tgt.location = (0, 0, 0.66)
    def area(n, loc, power, size, col):
        L = bpy.data.lights.new(n, 'AREA'); L.energy = power; L.size = size; L.color = hexcol(col)[:3]
        o = bpy.data.objects.new(n, L); sc.collection.objects.link(o); o.location = loc
        c = o.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    area('principale', (4.5, -5, 5), 700, 5, '#fff2dc'); area('contorno', (-4, 4, 3), 450, 4, '#bfe0ff'); area('sotto', (1, -3, -4), 120, 6, '#ffd0dc')
    cam = bpy.data.objects.new('camera', bpy.data.cameras.new('camera')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 54
    c = cam.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 40; sc.cycles.use_denoising = True
    sc.render.image_settings.file_format = 'PNG'; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x = sc.render.resolution_y = 440
    jaw.rotation_euler = (0, R(v['jaw']), 0)
    for piv, s in wings: piv.rotation_euler = (R(-22) * s, 0, 0)
    for view, loc in (('trequarti', (8.0, -6.0, 1.6)), ('lato', (1.2, -10.4, 0.9)), ('fronte', (10.4, -0.6, 0.9))):
        cam.location = loc; sc.render.filepath = os.path.join(OUT, 'foto-%s-%s.png' % (name, view)); bpy.ops.render.render(write_still=True)
    # il viso da vicino, di fronte e di tre quarti: è qui che si giudica lo sguardo
    tgt.location = (0, 0, hz + 0.02); cam.data.lens = 150
    for view, loc in (('viso-fronte', (10.4, 0.0, hz + 0.1)), ('viso-trequarti', (8.2, -6.2, hz + 0.5)), ('viso-lato', (1.5, -10.4, hz - 0.2))):
        if view == 'viso-lato': tgt.location = (0.75, 0, hz - 0.25)
        cam.location = loc; sc.render.filepath = os.path.join(OUT, 'foto-%s-%s.png' % (name, view)); bpy.ops.render.render(write_still=True)
    tgt.location = (0, 0, 0.66)
    jaw.rotation_euler = (0, 0, 0)
    for piv, s in wings: piv.rotation_euler = (0, 0, 0)

SC, QP, CZ = 0.54, 2048, 0.66     # grandezza nel gioco, passi per unità nei numeri interi, altezza del centro (fra corpo e testa)
def pack(fmt, vals): return base64.b64encode(struct.pack('<%d%s' % (len(vals), fmt), *vals)).decode()
def srgb8(c): c = max(0.0, min(1.0, c)); return int(round(255 * (12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055)))

for name in WHICH:
    v = VAR[name]; t0 = time.time()
    sc, root, objs, wings, jaw, lids = build(v)
    print('VARIANTE %s, occhi visti di fronte:' % name); misura_occhi(objs)
    if SOLO_MISURA: continue
    if FOTO: foto(sc, root, wings, jaw, v, name, v['hz']); bpy.context.view_layer.update()
    # ombre morbide: calcolate qui una volta e scritte nei colori dei punti, così il telefono non deve farlo
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 48
    w = bpy.data.worlds.new('w'); sc.world = w
    try: w.light_settings.distance = 0.7
    except Exception as e: print('distanza ombre:', e)
    baked = 0
    for o in objs:
        att = o.data.color_attributes.new('ombra', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = att
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        try: bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); baked += 1
        except Exception as e: print('ombra non calcolata per', o.name, e)
    def conv(p): return (p.x * SC, (p.z - CZ) * SC, -p.y * SC)     # Blender ha l'alto su Z, il gioco su Y
    parts = {}; lidout = []
    for o in objs:
        if o['kind'] == 'palpebra':
            # la palpebra resta nello spazio del suo occhio (sfera grande 1): il gioco la fa ruotare lì dentro.
            # "m" porta da quello spazio al corpo di Lu nel gioco (stessa conversione degli altri pezzi), scritta per colonne.
            me = o.data; me.calc_loop_triangles(); mw = o.parent.parent.matrix_world; col = me.materials[0]['base']
            rows = [[mw[0][c] * SC for c in range(4)], [mw[2][c] * SC for c in range(4)], [-mw[1][c] * SC for c in range(4)], [0, 0, 0, 1]]
            rows[1][3] -= CZ * SC
            pos, cols, idx = [], [], []
            for vert in me.vertices: pos.extend(int(round(c * QP)) for c in vert.co); cols.extend((srgb8(col[0] * 0.9), srgb8(col[1] * 0.86), srgb8(col[2] * 0.88)))
            for t in me.loop_triangles: idx.extend(t.vertices)
            lidout.append({'m': [round(rows[r][c], 5) for c in range(4) for r in range(4)], 'pos': pack('h', pos), 'col': pack('B', cols), 'idx': pack('H', idx)})
            continue
        kind = o['kind']; p = parts.setdefault(kind, {'pos': [], 'col': [], 'idx': [], 'piv': [0, 0, 0]})
        mw = o.matrix_world; origin = None
        if kind.startswith('ala') or kind == 'becco': origin = o.parent.matrix_world.translation.copy(); p['piv'] = [round(c, 4) for c in conv(origin)]
        me = o.data; me.calc_loop_triangles(); base = len(p['pos']) // 3
        flat = me.materials[0]['base']; att = me.color_attributes.get('ombra'); tinta = me.color_attributes.get('tinta')
        for i, vert in enumerate(me.vertices):
            q = conv(mw @ vert.co)
            if origin is not None: oq = conv(origin); q = (q[0] - oq[0], q[1] - oq[1], q[2] - oq[2])
            p['pos'].extend(int(round(c * QP)) for c in q)
            col = tinta.data[i].color if tinta else flat
            ao = att.data[i].color[0] if att else 1.0
            k = max(0.0, min(1.0, ao / 0.85)); k = k * k * (3 - 2 * k)      # le superfici aperte restano a colore pieno, scuriscono solo le pieghe
            d = 1.0 if kind == 'corpo' else 0.3                            # l'ombra tira verso un rosa scuro; ali, occhi e becco ne prendono poca
            p['col'].extend((srgb8(col[0] * (1 - d * 0.42 * (1 - k))), srgb8(col[1] * (1 - d * 0.56 * (1 - k))), srgb8(col[2] * (1 - d * 0.46 * (1 - k)))))
        for t in me.loop_triangles: p['idx'].extend((base + t.vertices[0], base + t.vertices[1], base + t.vertices[2]))
    out = {'q': QP, 'lean': v['lean'], 'jaw': v['jaw'], 'lid': v['eye']['lid'], 'lids': lidout, 'parts': {k: {'pos': pack('h', p['pos']), 'col': pack('B', p['col']), 'idx': pack('H', p['idx']), 'piv': p['piv']} for k, p in parts.items()}}
    txt = ('// Lu ridisegnata, variante "%s", ricostruita in Blender: punti (numeri interi, da dividere per q), colori e triangoli, scritti in base64.\n'
           '// File prodotto da strumenti/lu_nuova.py: non si modifica a mano.\nexport const LU = ' % name) + json.dumps(out, separators=(',', ':')) + ';\n'
    open(os.path.join(OUT, 'lu-%s.js' % name), 'w').write(txt)
    print('VARIANTE %s: %d pezzi, ombre su %d, %d byte, punti %s, in %.1f s' % (name, len(objs), baked, len(txt), {k: len(p['pos']) // 3 for k, p in parts.items()}, time.time() - t0))
