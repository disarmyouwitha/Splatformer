export const cuttleStyles=['mtoon3d','inkling','friendalias'] as const;
export type CuttleStyle=typeof cuttleStyles[number];
export const cuttleStyleNames:Record<CuttleStyle,string>={
 mtoon3d:'Cuttle MToon 3D',
 inkling:'Inkling Girl',
 friendalias:'FriendAlias 2D'
};
