export const renderLooks=[
 {name:'Base (Flat)',shade:0,outline:0},
 {name:'Cel Shaded',outline:0},
 {name:'Cel + Outline'},
 {name:'Rim Light',rim:.78},
 {name:'Specular Highlights',gloss:.84},
 {name:'Ambient Occlusion (AO)',ao:.85},
 {name:'Global Illumination (GI)',bounce:.82,note:'Live colored bounce-light approximation.'},
 {name:'Volumetric Lighting',beams:.8,note:'Layered atmospheric shafts.'},
 {name:'Pixel Art (Baked)',pixels:56,note:'A live preview of the baked-sprite look.'},
 {name:'Dithered / Retro',pixels:103,dither:.9},
 {name:'Hybrid 2.5D',pixels:155,rim:.18,gloss:.35},
 {name:'Ink-Enhanced',rim:.49,gloss:.42,glow:.85}
] as const;

export const effectDefaults={rim:0,gloss:0,bounce:0,glow:0,ao:0,beams:0,pixels:0,dither:0};
