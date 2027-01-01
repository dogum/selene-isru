"""Pack the CLV-1 Polar mobility study for Selene.

python baking/pack-clv.py /path/to/CLV-1_Engineering.zip [dist/clv.bin]
Requires numpy + scipy. No GLB loader or source archive needed at runtime.
The study is an independent reconstruction, not a validated flight vehicle.
"""
import gzip
import hashlib
import json
import struct
import sys
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile

import numpy as np
from scipy.ndimage import maximum_filter
from scipy.spatial.transform import Rotation

with ZipFile(sys.argv[1]) as z:
    glb = z.read('CLV-1_Engineering/hero.glb')
digest = hashlib.sha256(glb).hexdigest()
if digest != '541c2dbc1d15712763e6a473fc496682eab1785041b3d0163388a1119f336490':
    raise ValueError('This baker targets the original CLV-1 study rig. Check joint layout before repacking.')
length = struct.unpack_from('<I', glb, 12)[0]
doc = json.loads(glb[20:20+length])
nodes = doc['nodes']


def read(index):
    attr = doc['accessors'][index]
    view = doc['bufferViews'][attr['bufferView']]
    start = length+28+view.get('byteOffset', 0)+attr.get('byteOffset', 0)
    dtype = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[attr['componentType']]
    width = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}[attr['type']]
    return np.frombuffer(glb, dtype, attr['count']*width, start).reshape(-1, width)


# Take the actual seated pose from the final frame of Ingress. Retain the
# helmet separately so the driver sees their own arms, lap and controller.
clip = next(a for a in doc['animations'] if a['name'] == 'Ingress')
for channel in clip['channels']:
    target = channel['target']
    sampler = clip['samplers'][channel['sampler']]
    nodes[target['node']][target['path']] = read(sampler['output'])[-1]

batches = defaultdict(list)
origins = {}
corners = ('fl', 'fr', 'rl', 'rr')


def visit(i, origin, rotation, key):
    node = nodes[i]
    name = node['name']
    pos = origin+rotation @ node.get('translation', [0, 0, 0])
    mat = rotation @ Rotation.from_quat(node.get('rotation', [0, 0, 0, 1])).as_matrix()
    if name in ('chassis', 'crew', 'eva_helmet'):
        key = dict(chassis='body', crew='pilot', eva_helmet='helmet')[name]
        origins[key] = pos
    if name[:2] in corners and name[2:] in ('_arm', '_carrier', '_steer', '_wheel'):
        key = name
        origins[key] = pos
    if 'mesh' in node:
        for p in doc['meshes'][node['mesh']]['primitives']:
            a, m = p['attributes'], p['material']
            xyz = read(a['POSITION']) @ mat.T + pos
            normal = read(a['NORMAL']) @ mat.T
            group = {15: 'lights', 13: 'status'}.get(m, key)
            batches[group].append((xyz, normal, m, read(p['indices']).ravel()))
    for child in node.get('children', []):
        visit(child, pos, mat, key)


# Engineering coordinates are Z-up. Preserve +X forward.
axis = Rotation.from_quat(nodes[0]['rotation']).as_matrix()
for idx in nodes[0]['children']:
    if nodes[idx]['name'] in ('chassis', 'crew'):
        visit(idx, np.zeros(3), axis, '')
print('Helmet centre', origins['helmet'], flush=True)


def shade(points, normals):
    # Deterministic directional depth splats. Bias along the normal prevents
    # self-shadowing, distance weighting keeps the open seats readable.
    total = np.zeros(len(points))
    for k in range(24):
        y = (k+.5)/12 - 1
        r = np.sqrt(1-y*y)
        v = np.array([r*np.sin(2.399963*k), y, r*np.cos(2.399963*k)])
        u = np.cross(v, [0, 1, 0])/r
        a, b, d = (points @ np.array([u, np.cross(v, u), v]).T).T
        a = np.rint((a-a.min())*80).astype(int)
        b = np.rint((b-b.min())*80).astype(int)
        z = np.full((a.max()+1, b.max()+1), -10.)
        np.maximum.at(z, (a, b), d)
        diff = maximum_filter(z, 5)[a, b]-d
        total += np.clip(normals@v, 0, 1)*(diff > .032)*np.clip(1-diff/2., 0, 1)
    return np.clip(1.02-.11*total, .47, 1)


def combine(primitives):
    verts, norms, mats, indices = [], [], [], []
    count = 0
    for v, normal, m, idx in primitives:
        verts.append(v)
        norms.append(normal)
        mats.append(np.full(len(v), m, dtype='u1'))
        indices.append(idx.astype('i4')+count)
        count += len(v)
    return np.vstack(verts), np.vstack(norms), np.concatenate(mats), np.concatenate(indices)


parts = {key: combine(group) for key, group in batches.items()}
ao = {}
# Do not bake crew shadows into the empty vehicle.
for seated in [False, True]:
    keys = [k for k in parts if (k in ('pilot', 'helmet')) == seated]
    values = shade(*[np.vstack([parts[k][i] for k in keys]) for i in (0, 1)])
    for key in keys:
        n = len(parts[key][0])
        ao[key], values = values[:n], values[n:]


def distant(xyz, normals, mats, idx, shade, spacing):
    # Far representation only. Never weld adjacent surface finishes together.
    grid = np.column_stack((np.rint(xyz/spacing), mats))
    _, chosen, ids = np.unique(grid, axis=0, return_index=True, return_inverse=True)
    ids = ids.ravel()
    faces = ids[idx].reshape(-1, 3)
    faces = faces[(faces != np.roll(faces, 1, axis=1)).all(axis=1)]
    return xyz[chosen], normals[chosen], mats[chosen], faces.ravel(), shade[chosen]


data = bytearray()
slices = []


def store(name, xyz, normals, mats, idx, shade):
    assert abs(xyz).max() < 3.27 and idx.max() < len(xyz)
    slices.append((name, len(xyz), len(idx)))
    data.extend(np.rint(xyz*10000).astype('<i2').tobytes())
    data.extend(np.rint(normals*127).astype('i1').tobytes())
    data.extend(mats.tobytes())
    data.extend(np.rint(shade*255).astype('u1').tobytes())
    data.extend(b'\0'*(-len(data) % 4))
    # Difference coding preserves long contiguous runs across adjacent faces.
    delta = np.diff(idx, prepend=0)
    data.extend(delta.astype('<u2' if len(xyz) <= 65535 else '<u4').tobytes())
    data.extend(b'\0'*(-len(data) % 4))


for key, (v, n, m, f) in parts.items():
    # Mirror FL for the right side. Rear wheels share the front buffers.
    if key.endswith('_wheel') and key != 'fl_wheel':
        continue
    mesh = v-origins.get(key, 0), n, m, f, ao[key]
    store(key, *mesh)
    if len(v) > 1500:
        store(key+'-far', *distant(*mesh, .024 if key == 'fl_wheel' else .035))

palette = []
for material in doc['materials']:
    pbr = material['pbrMetallicRoughness']
    palette.append([*pbr['baseColorFactor'][:3], pbr['metallicFactor'], pbr['roughnessFactor']])
header = json.dumps(dict(parts=slices, palette=palette, source=digest,
                         origins={k: v.round(6).tolist() for k, v in origins.items()}),
                    separators=(',', ':')).encode()
header += b' '*(-len(header) % 4)
out = Path(sys.argv[2] if len(sys.argv) > 2 else 'dist/clv.bin')
out.write_bytes(gzip.compress(b'CLV1'+struct.pack('<I', len(header))+header+data, compresslevel=8, mtime=0))
print(slices)
print(out, out.stat().st_size, 'bytes')
