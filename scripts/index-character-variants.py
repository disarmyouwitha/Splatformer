"""Index the transparent, user-reference-based animation sheets without altering them."""
from pathlib import Path
import json
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import label, find_objects

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'public/characters/variants'
STYLES = ('cell', 'comic', 'paint')
SHOULDER_OVERRIDES = {
    ('comic', 'walk'): {10:[.58,.53],11:[.63,.55],12:[.65,.49],13:[.59,.54]},
    ('comic', 'air'): {0:[.56,.64],8:[.55,.60],11:[.61,.53],12:[.62,.53],15:[.62,.57]},
    ('paint', 'air'): {8:[.60,.60]},
}
SHEETS = {'idle': (4, 4), 'walk': (4, 4), 'air': (4, 4), 'fluid': (4, 4), 'bomb': (3, 2)}

def index_sheet(path, columns, rows, sheet):
    image = Image.open(path).convert('RGBA')
    data = np.array(image)
    components, _ = label(data[:, :, 3] > 150)
    counts = np.bincount(components.ravel())
    counts[0] = 0
    bounds = find_objects(components)
    # Match complete connected silhouettes to grid cells by their centers.
    # Some generated frames extend a few pixels across the nominal cell border.
    cells = {}
    for component in np.argsort(counts)[::-1]:
        if counts[component] < 300: break
        by,bx=bounds[component-1]
        cx,cy=(bx.start+bx.stop)/2,(by.start+by.stop)/2
        cell=(min(columns-1,int(cx*columns/image.width)),min(rows-1,int(cy*rows/image.height)))
        if cell not in cells: cells[cell]=(bx,by)
    frames=[]
    for j in range(rows):
        for i in range(columns):
            if (i,j) not in cells:
                raise ValueError(f'{path}: missing sprite in cell {j*columns+i+1}')
            bx,by=cells[(i,j)]
            left=top=0
            x,y=max(0,bx.start-3),max(0,by.start-3)
            x2,y2=min(image.width,bx.stop+3),min(image.height,by.stop+3)
            region=data
            frame = region[y:y2, x:x2]
            h, w = frame.shape[:2]
            shoulder = [0.54, 0.49]
            if sheet != 'fluid' and not (sheet == 'idle' and j * columns + i == 15):
                # Bright neutral shirt pixels locate the shoulder. Constrain
                # the search to the torso, excluding the white tank and shoes.
                rgb = frame[:, :, :3].astype(int)
                yy, xx = np.mgrid[:h, :w]
                white = ((rgb.min(2)>130) & (rgb.max(2)-rgb.min(2)<100) &
                         (rgb[:,:,0]-rgb[:,:,1]<60) & (frame[:,:,3]>180) &
                         (xx>w*.39) & (xx<w*.79) & (yy>h*.34) & (yy<h*.67))
                possible, _ = label(white)
                candidates=[]
                for component in range(1, possible.max()+1):
                    cy,cx=np.where(possible==component)
                    if len(cx)<max(12,w*h*.0006): continue
                    u,v=float(cx.mean()/w),float(cy.mean()/h)
                    score=(u-.56)**2+(v-.48)**2-.00007*min(len(cx),250)
                    candidates.append((score,u,v))
                if candidates:
                    _,u,v=min(candidates)
                    shoulder=[round(u,3),round(v,3)]
            frames.append({'box':[left+x,top+y,left+x2,top+y2],'shoulder':shoulder})
    return {'width':image.width,'height':image.height,'frames':frames}

def main():
    result={}
    for style in STYLES:
        result[style]={}
        for sheet,(cols,rows) in SHEETS.items():
            path=ASSETS/style/f'{sheet}.png'
            if not path.exists(): continue
            result[style][sheet]=index_sheet(path,cols,rows,sheet)
            for idx,shoulder in SHOULDER_OVERRIDES.get((style,sheet),{}).items():
                result[style][sheet]['frames'][idx]['shoulder']=shoulder
        # Debug proof sheet: bounding boxes are full, dots mark the shoulder attachment.
        for sheet,meta in result[style].items():
            source=Image.open(ASSETS/style/f'{sheet}.png').convert('RGBA')
            draw=ImageDraw.Draw(source)
            for idx,frame in enumerate(meta['frames']):
                x,y,x2,y2=frame['box'];u,v=frame['shoulder']
                draw.rectangle((x,y,x2,y2),outline='#68ffc2',width=2)
                if sheet!='fluid' and not(sheet=='idle' and idx==15):
                    cx=x+(x2-x)*u;cy=y+(y2-y)*v
                    draw.ellipse((cx-5,cy-5,cx+5,cy+5),fill='#25ffff')
            source.thumbnail((680,680))
            source.save(f'/tmp/splatformer-{style}-{sheet}-anchors.png')
    (ROOT/'src/variant-frames.json').write_text(json.dumps(result,separators=(',',':'))+'\n')

if __name__=='__main__':
    main()
