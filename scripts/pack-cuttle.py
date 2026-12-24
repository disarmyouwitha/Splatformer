"""Pack the two rendered animation sets. Usage: python3 scripts/pack-cuttle.py RENDER_DIRECTORY."""
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageFilter

renders=Path(sys.argv[1])
root=Path(__file__).resolve().parents[1]
destination=root/'public/characters/cuttle'
destination.mkdir(parents=True,exist_ok=True)
manifest_path=root/'src/cuttle-frames.json'
only_sheets=set(os.environ.get('CUTTLE_SHEETS','').split(',')) if os.environ.get('CUTTLE_SHEETS') else None
manifest=json.loads(manifest_path.read_text()) if only_sheets else {}
sets={
    'body':['idle','walk','jump','fall','land','morph'],
    'action':['shoot','walkshoot','bomb'],
    'fluid':['swim','roll'],
}
for style in ('soft','mtoon'):
    projections=json.loads((renders/f'{style}-projection.json').read_text())
    manifest.setdefault(style,{})
    for sheet,rows in sets.items():
        if only_sheets and sheet not in only_sheets: continue
        atlas=Image.new('RGBA',(1536,2048))
        x=y=4
        shelf=0
        frames={}
        for name,meta in projections.items():
            row=name.rsplit('-',1)[0]
            if row not in rows: continue
            im=Image.open(renders/f'{style}-{name}.png').convert('RGBA')
            alpha=im.getchannel('A')
            # A narrow screen-space outline uses the rendered silhouette as its mask.
            outer=alpha.filter(ImageFilter.MaxFilter(5 if style=='mtoon' else 3))
            outline=Image.new('RGBA',im.size,(68,38,56,0))
            outline.putalpha(outer.point(lambda a: round(a*(.86 if style=='mtoon' else .66))))
            im=Image.alpha_composite(outline,im)
            crop=im.getbbox()
            left,top,right,bottom=crop
            if min(left,top)<1 or right>=im.width or bottom>=im.height:
                raise ValueError(f'Clipped render: {style}/{name}')
            w,h=right-left,bottom-top
            if x+w+4>atlas.width:
                x=4
                y+=shelf+8
                shelf=0
            if y+h+4>atlas.height: raise ValueError(f'Atlas overflow: {style}/{sheet}')
            atlas.paste(im.crop(crop),(x,y))
            pivot_x,pivot_y=meta['pivot']
            sx,sy=(1.61,1.61) if row in ('swim','roll') else (1.09,1.09)
            unit=1.8/im.width
            anchor_x=(left-pivot_x*im.width)*unit*sx
            anchor_y=(pivot_y*im.height-bottom)*unit*sy
            if row=='roll': anchor_y+=.40
            if row=='swim': anchor_y+=.03
            muzzle=None
            if meta['muzzle'] is not None:
                u,v=meta['muzzle']
                muzzle=[round((u-pivot_x)*1.8*sx,5),round((pivot_y-v)*1.8*sy,5)]
            frames[name]={'rect':[x,y,w,h],'position':[round(anchor_x,5),round(anchor_y,5)],
                          'size':[round(w*unit*sx,5),round(h*unit*sy,5)],'muzzle':muzzle}
            x+=w+8
            shelf=max(shelf,h)
        atlas=atlas.crop((0,0,atlas.width,y+shelf+4))
        atlas.save(destination/f'{style}-{sheet}.webp',quality=94,method=6,exact=True)
        manifest[style][sheet]={'width':atlas.width,'height':atlas.height,'frames':frames}
manifest_path.write_text(json.dumps(manifest,separators=(',',':'))+'\n')
