export const illustratedStyles=['cell','comic','paint'] as const;
export type IllustratedStyle=typeof illustratedStyles[number];
export const gameStyles=['inkling',...illustratedStyles] as const;
export type GameStyle=typeof gameStyles[number];
export const styleNames:Record<GameStyle,string>={
 inkling:'FriendAlias 2D',
 cell:'Cel Anime',
 comic:'Urban Ink',
 paint:'Painted Gouache'
};
