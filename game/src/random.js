// Deterministic randomness for Senja Circuit: one tiny mulberry32 generator.
// The same seed always builds the same track scenery and the same rival
// behaviour, which is what makes the staged screenshots reproducible.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Roll a number in [min, max) from a generator function.
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Roll an integer in [min, max] from a generator function.
export function intRange(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Pick one element of an array at random.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

// A stable hash of a short string, so a name can seed its own jitter.
export function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
