// A tiny seeded RNG (mulberry32) so the staged screenshots and the self-test are the
// same on every run, while the live race can still seed from the clock.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeRandom(seed) {
  if (seed === undefined || seed === null) return Math.random;
  return mulberry32(seed);
}
