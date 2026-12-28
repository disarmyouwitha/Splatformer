export const CELL_WIDE=2;

/** Where a spot ends up after the room turns by this many quarters. */
export function quarterTurn(x:number,z:number,turn:number){
 switch((turn%4+4)%4){
  case 1:return {x:-z,z:x};
  case 2:return {x:-x,z:-z};
  case 3:return {x:z,z:-x};
  default:return {x,z};
 }
}
