export const INK_SPEED = 23;
export const INK_STRAIGHT_TIME = .18;
export const INK_BRAKE_TIME = .12;
export const INK_LIFETIME = 2.5;
export const INK_DRIP_SPACING = 1.05;
export const INK_DRIP_RADIUS = .72;

export type InkFlight = {
  x: number; y: number;
  vx: number; vy: number;
  age: number;
};

// Straight jet, brief strong braking, followed by lower drag and a falling arc.
export function advanceInk(shot: InkFlight, dt: number, droplet = false) {
  const start=shot.age,end=start+dt;
  shot.age=end;
  const brakeEnd=INK_STRAIGHT_TIME+INK_BRAKE_TIME;
  const brake=droplet?0:Math.max(0,Math.min(end,brakeEnd)-Math.max(start,INK_STRAIGHT_TIME));
  const fall=droplet?dt:Math.max(0,end-Math.max(start,brakeEnd));
  const drag=Math.exp(-(brake*6+fall*(droplet?.8:1.5)));
  shot.vx*=drag;
  shot.vy=(shot.vy-18*brake-15*fall)*drag;
  return {x:shot.x+shot.vx*dt,y:shot.y+shot.vy*dt};
}
