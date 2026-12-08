// Small math helpers shared by the simulation, the camera and the renderer.

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent exponential approach: the share of the gap closed in dt for a time constant tau. */
export const damp = (current, target, tau, dt) => current + (target - current) * (1 - Math.exp(-dt / Math.max(1e-4, tau)));

/** Shortest signed difference between two angles in radians. */
export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Distance in the ground plane between two {x, z} points. */
export const flatDist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Distance from point p to the segment a-b in the ground plane, and how far along it (0..1) the nearest point lies. */
export function pointSegment(p, a, b) {
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const len2 = abx * abx + abz * abz || 1e-6;
  const t = clamp(((p.x - a.x) * abx + (p.z - a.z) * abz) / len2, 0, 1);
  const x = a.x + abx * t;
  const z = a.z + abz * t;
  return { dist: Math.hypot(p.x - x, p.z - z), t };
}

/** Heading angle (as used by the player models, 0 = facing +z) of a ground direction. */
export const headingOf = (dx, dz) => Math.atan2(dx, dz);
