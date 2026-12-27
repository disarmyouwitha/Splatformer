/** Which way along the track the over-the-shoulder view looks, and what the stick means from there. */
export class TravelCamera{
 direction:1|-1=1;
 private reversingFor=0;
 private backingDirection:1|-1|null=null;

 movement(horizontal:number,forward:number){
  const vertical=Math.abs(forward)>Math.abs(horizontal);
  // Keep the initial heading through a turn so a held stick
  // doesn't reverse movement and flip the camera back again.
  this.backingDirection=vertical&&forward<0?(this.backingDirection??this.direction):null;
  return vertical?forward*(this.backingDirection??this.direction):horizontal;
 }

 track(dt:number,move:number,velocity:number,flipDelay:number){
  if(!(move*this.direction<-.06&&velocity*this.direction<-.28)){
   this.reversingFor=0;
   return;
  }
  this.reversingFor+=dt;
  if(this.reversingFor+1e-8<flipDelay)return;
  this.direction=this.direction===1?-1:1;
  this.reversingFor=0;
 }

 clearReversal(){this.reversingFor=0;this.backingDirection=null;}
}
