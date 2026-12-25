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
    if name.startswith(('bip_thumb_', 'bip_index_', 'bip_middle_', 'bip_ring_', 'bip_pinky_')):
        _, finger, depth, side = name.split('_')
        letter = 'ABCDE'[['thumb', 'index', 'middle', 'ring', 'pinky'].index(finger)]
        return f'Finger_{letter}_{int(depth)+1}_{side}'
    return name

def convert(source):
    root = Element.parse(source.open('rb'))[0]
    clip, = root['animationlist'].val_elem['animations'].iter_elem()
    timeframe = clip['timeframe'].val_elem
    # SFM sessions use typed times and can start before zero. Standalone
    # clips use integer ticks relative to the beginning of the animation.
    session = 'duration' in timeframe
    duration = timeframe['duration'].val_time.value if session else timeframe['durationtime'].val_int / 10000
    start = timeframe['start'].val_time.value if session else 0
    # The supplied idle session repeats the same 216-frame cycle at 24 fps.
    if source.stem == 'inkling_idle':
        duration = 9
    tracks = []
    for channel in clip['channels'].iter_elem():
        bone = bone_name(channel['toelement'].val_elem.name)
        if channel['toattribute'].val_str not in ('position', 'orientation'):
            continue
        if bone not in names or bone == 'nw4f_root' or bone.endswith('_Model'):
            continue
        layer, = channel['log'].val_elem['layers'].iter_elem()
        ticks = ([round((t.value - start) * 10000) for t in layer['times'].iter_time()]
                 if session else list(layer['times'].iter_int()))
        if not ticks:
            continue
        # This session uses a different hair rig. Static hair transforms
        # would rotate the long tentacles through the face in our model.
        if session and len(ticks) == 1 and bone.startswith(('Hair_', 'Front_', 'Nape_')):
            continue
        if channel['toattribute'].val_str == 'orientation':
            values = [round(x, 5) for q in layer['values'].iter_quaternion()
                      for x in (q.x, q.y, q.z, q.w)]
            prop = 'quaternion'
        elif bone == 'Skl_Root' or len(ticks) > 1:
            values = [round(x * unit, 6) for v in layer['values'].iter_vec3() for x in v]
            prop = 'position'
        else:
            continue
        if session and len(ticks) > 1:
            # Retain the bracketing keys for interpolation at each endpoint.
            first = max(0, next((i for i,t in enumerate(ticks) if t >= 0), len(ticks)) - 1)
            last = next((i+1 for i,t in enumerate(ticks) if t >= duration*10000), len(ticks))
            size = 4 if prop == 'quaternion' else 3
            ticks = ticks[first:last]
            values = values[first*size:last*size]
        tracks.append([bone, prop, ticks, values])
    assert any(t[0] == 'Skl_Root' and t[1] == 'position' for t in tracks)
    packet = json.dumps([duration, tracks], separators=(',', ':')).encode()
    (destination / (source.stem + '.clip')).write_bytes(gzip.compress(packet, compresslevel=6, mtime=0))
    return source.stem

if __name__ == '__main__':
    source = Path(sys.argv[1])
    if source.is_file():
        convert(source)
        clips = sorted(clip.stem for clip in destination.glob('*.clip'))
    else:
        clips = [convert(file) for file in sorted(source.glob('*.dmx'))]
    assert 'run' in clips
    (destination / 'index.json').write_text(json.dumps(clips, indent=2) + '\n')
    print(len(clips), 'clips converted')
