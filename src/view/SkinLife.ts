/**
 * What moves in a skin. One clock and three signals for every gun and knife, read by the shaders that are there anyway:
 * no extra pass, no extra program, nothing to compile when a skin is changed.
 */

/** How a skin lives. The number goes to the shader. */
export const LIFE = { none: 0, route: 1, melt: 2, pulse: 3, pearl: 4, dust: 5, cells: 6 } as const;
export type Life = keyof typeof LIFE;

/** Shared by all materials. `uShot` counts the seconds since the last shot or cut. */
export const life = {
  uLifeT: { value: 0 },
  uShot: { value: 9 },
  uStreak: { value: 0 },
  /** 1 at rest, less while aiming. */
  uShine: { value: 1 },
};

/** Hits in a row that light up everything. */
const FULL = 10;
/** Seconds without a hit until the lights go out one by one. */
const HOLD = 2.6;
/** What a still skin shows: a third of the cells are lit, no pulse is on its way. */
const STILL = 0.35;
let hits = 0;
let since = 9;

export function lifeShot(): void {
  life.uShot.value = 0;
}
export function lifeHit(): void {
  hits = Math.min(FULL, hits + 1);
  since = 0;
}
/** `ads` from 0 to 1 calms everything down. With `still` nothing moves at all. */
export function lifeTick(dt: number, ads: number, still: boolean): void {
  life.uShine.value = 1 - 0.7 * ads;
  if (still) {
    life.uShot.value = 9;
    life.uStreak.value = STILL;
    return;
  }
  life.uLifeT.value = (life.uLifeT.value + dt * (1 - 0.8 * ads)) % 1000;
  life.uShot.value = Math.min(9, life.uShot.value + dt);
  since += dt;
  if (since > HOLD) hits = Math.max(0, hits - dt * 5);
  life.uStreak.value += (hits / FULL - life.uStreak.value) * Math.min(1, dt * 9);
}
/** In the class editor nobody shoots, so the signals come by themselves: a shot now and then, hits that add up. */
export function lifeShow(dt: number, still: boolean): void {
  const before = life.uLifeT.value;
  lifeTick(dt, 0, still);
  if (still) return;
  const at = life.uLifeT.value;
  if (Math.floor(at / 2.4) !== Math.floor(before / 2.4)) lifeShot();
  life.uStreak.value = 0.5 - 0.5 * Math.cos(at * 0.7);
}

export const NOISE = /* glsl */ `
float fh(vec2 p){ p = fract(p * vec2(.1031, .1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 43.7); }
/** Value noise with its slope in yz. */
vec3 fn(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f), du = 6. * f * (1. - f);
  float a = fh(i), b = fh(i + vec2(1., 0.)), c = fh(i + vec2(0., 1.)), d = fh(i + vec2(1., 1.));
  float k = a - b - c + d;
  return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * (vec2(b - a, c - a) + k * u.yx));
}`;

/**
 * `at`: 0 at the shoulder to 1 at the muzzle. `mm`: place in millimetres. `glow`: where the skin lives. `vary`: a number of its own
 * for every line or cell. `tilt`: view direction seen from the surface, z is 1 when looked at squarely.
 */
export const LIVE = /* glsl */ `
uniform float uLifeT, uShot, uStreak, uShine, uLife;
uniform vec3 uGlow;
vec3 skinGlow = vec3(0.);
void skinLife(float at, vec2 mm, float glow, float vary, vec3 tilt, inout vec3 col, inout float rough, inout float metal, inout vec2 slope) {
  if (uLife < .5) return;
  float t = uLifeT;
  if (uLife < 1.5) {
    // Trains of light on engraved lines
    float d = fract(at * 1.25 - t * .16 + vary * 3.7);
    float run = smoothstep(.62, .97, d) * smoothstep(1., .985, d);
    skinGlow = mix(uGlow, vec3(1.), run * .45) * glow * (.2 + run * 1.5);
  } else if (uLife < 2.5) {
    // Metal that never quite sets
    vec2 p = mm * vec2(.02, .034);
    vec3 a = fn(p + vec2(t * .05, -t * .03));
    vec3 b = fn(p * 1.6 + a.x * 2.4 + vec2(-t * .04, t * .06) + 7.);
    vec3 c = fn(p * .8 + vec2(b.x, a.x) * 2.6 + 19.);
    float h = c.x * .6 + b.x * .4;
    slope += (c.yz * .62 + b.yz * .42) * glow;
    float fold = 1. - smoothstep(0., .09, abs(h - .52));
    vec3 q = mix(uGlow, vec3(.86, .9, .95), smoothstep(.26, .6, h));
    col = mix(col, mix(q, vec3(1.), fold * .5), glow);
    rough = mix(rough, .13, glow); metal = mix(metal, 1., glow);
  } else if (uLife < 3.5) {
    // Every shot sends a wave to the muzzle
    float x = (at - .3 - uShot * 1.9) * 7.;
    float wave = exp(-x * x) * step(uShot, .8) + .5 * exp(-uShot * 3.4) * step(at, .3 + uShot * 1.9);
    skinGlow = uGlow * glow * (.2 + .06 * sin(t * 1.3 - at * 6.) + wave * 2.2);
  } else if (uLife < 4.5) {
    // The colour depends on where you stand
    float k = (1. - tilt.z) * 1.15 + tilt.x * .55 + tilt.y * .35 + vary * .2 + at * .3 + sin(t * .22) * .07;
    vec3 q = .5 + .5 * cos(6.2832 * (k + vec3(.02, .36, .62)));
    // Between petrol, violet and a warm gold, never green or red
    vec3 warm = mix(vec3(.02, .42, .46), vec3(.34, .1, .72), smoothstep(.0, .75, q.x));
    warm = mix(warm, vec3(.95, .42, .3), smoothstep(.55, 1., q.y) * smoothstep(.3, .9, q.x));
    col = mix(col, warm * (.8 + vary * .4), glow);
  } else if (uLife < 5.5) {
    // Dust in two depths: the deeper, the less it follows the hand
    vec3 sum = vec3(0.);
    for (int i = 0; i < 2; i++) {
      float f = float(i), z = .17 - f * .06;
      vec2 p = mm * z + tilt.xy * (1.2 + f * 1.4) + vec2(t * (.1 - f * .026), sin(t * .11 + f * 2.) * .3) + f * 17.;
      vec2 id = floor(p), q = fract(p) - .5;
      float r = fh(id + f * 5.3);
      q -= (vec2(fh(id + 3.1), fh(id + 8.7)) - .5) * .6;
      float size = mix(.03, .15, pow((r - .72) * 3.6, 3.)), blink = .65 + .35 * sin(t * (.6 + r) + r * 40.);
      float wide = max(fwidth(p.x), .02);
      sum += mix(uGlow, vec3(1.), fh(id + 1.7)) * smoothstep(size + wide, size * .3, length(q)) * step(.72, r) * blink * min(1., .16 / wide);
    }
    float haze = fn(mm * .018 + vec2(t * .03, -t * .017) + tilt.xy * 1.4).x;
    col += uGlow * haze * haze * .2 * glow;
    skinGlow = (sum * .95 + uGlow * haze * haze * .1) * glow;
  } else {
    // Cells light up from the stock to the muzzle, a few run ahead
    float lit = smoothstep(.0, .06, uStreak * 1.12 + .2 - (at * .86 + vary * .3));
    float own = smoothstep(.3, 1., vary) * (.8 + .2 * sin(t * 1.1 + vary * 30.));
    skinGlow = uGlow * glow * lit * (.06 + 1.1 * own);
    col = mix(col, uGlow * .4, glow * lit * (.06 + own * .94));
  }
  skinGlow *= uShine;
}`;
