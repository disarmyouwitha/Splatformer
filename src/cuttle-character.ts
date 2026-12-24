export const cuttleStyles=['mtoon3d','inkling','ranna','inkform','friendalias'] as const;
export type CuttleStyle=typeof cuttleStyles[number];
export type CuttleOutfit='athletic'|'classic';
export const cuttleStyleNames:Record<CuttleStyle,string>={
 mtoon3d:'Cuttle MToon 3D',
 inkling:'Inkling Girl',
 ranna:'Ranna',
 inkform:'Cuttle Ink Form',
 friendalias:'FriendAlias 2D'
};

export function cuttleOutfit(value:string):CuttleOutfit{
 return value==='classic'?'classic':'athletic';
}
