"""Convert supplied SFM DMX clips. Requires srctools. Pass the elements directory."""
import gzip
import json
import struct
import sys
from pathlib import Path

from srctools.dmx import Element

destination = Path(__file__).resolve().parents[1] / 'public/characters/inkling/motion'
destination.mkdir(exist_ok=True)
model = (destination.parent / 'Inkling-Girl.glb').read_bytes()
nodes = json.loads(model[20:20 + struct.unpack_from('<I', model, 12)[0]])['nodes']
names = {node['name'] for node in nodes}
# The DMX has the same local joint axes, with Source units instead of metres.
unit = next(n['translation'][0] for n in nodes if n['name'] == 'Arm_1_L') / 2.586466

def bone_name(name):
    if name.startswith('bip_'):
        _, finger, depth, side = name.split('_')
        letter = 'ABCDE'[['thumb', 'index', 'middle', 'ring', 'pinky'].index(finger)]
        return f'Finger_{letter}_{int(depth)+1}_{side}'
    return name

def convert(source):
    root = Element.parse(source.open('rb'))[0]
    clip, = root['animationlist'].val_elem['animations'].iter_elem()
    duration = clip['timeframe'].val_elem['durationtime'].val_int / 10000
    tracks = []
    for channel in clip['channels'].iter_elem():
        bone = bone_name(channel['toelement'].val_elem.name)
        if bone not in names or bone == 'nw4f_root' or bone.endswith('_Model'):
            continue
        layer, = channel['log'].val_elem['layers'].iter_elem()
        ticks = list(layer['times'].iter_int())
        if channel['toattribute'].val_str == 'orientation':
            values = [round(x, 5) for q in layer['values'].iter_quaternion()
                      for x in (q.x, q.y, q.z, q.w)]
            prop = 'quaternion'
        elif bone == 'Skl_Root' or len(ticks) > 1:
            values = [round(x * unit, 6) for v in layer['values'].iter_vec3() for x in v]
            prop = 'position'
        else:
            continue
        tracks.append([bone, prop, ticks, values])
    assert any(t[0] == 'Skl_Root' and t[1] == 'position' for t in tracks)
    packet = json.dumps([duration, tracks], separators=(',', ':')).encode()
    (destination / (source.stem + '.clip')).write_bytes(gzip.compress(packet, compresslevel=6, mtime=0))
    return source.stem

if __name__ == '__main__':
    clips = [convert(source) for source in sorted(Path(sys.argv[1]).glob('*.dmx'))]
    assert 'run' in clips
    (destination / 'index.json').write_text(json.dumps(clips, indent=2) + '\n')
    print(len(clips), 'clips converted')
