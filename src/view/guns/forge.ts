import * as THREE from 'three';
import { sharedPaint } from '../../maps/Materials';
import type { Art } from '../GunSkins';
import { LIFE, LIVE, life, NOISE, type Life } from '../SkinLife';

/**
 * Surface of everything held in front of the camera. All detail is computed in the space of the part itself:
 * moulded plastic, brushed metal, cloth and wood, plus dirt in the corners and wear on the edges.
 */

/** Edge length of a cell of the volume, in metres. */
const CELL = 0.004;
const PAD = 4;

export interface Volume {
  tex: THREE.Data3DTexture;
  min: THREE.Vector3;
  /** One divided by the size of the box. */
  inv: THREE.Vector3;
}

/**
 * Fills the gun into a coarse block of cells and blurs it. How full it is around a point tells corners (much)
 * from edges (little), which is all that shading and wear need.
 */
function volumeOf(parts: THREE.BufferGeometry[]): Volume {
  const box = new THREE.Box3();
  for (const g of parts) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  const [x0, y0, z0] = box.min.toArray().map((v) => v - PAD * CELL);
  const [nx, ny, nz] = box
    .getSize(new THREE.Vector3())
    .toArray()
    .map((v) => Math.ceil(v / CELL) + PAD * 2);
  const nxy = nx * ny;
  const n = nxy * nz;
  /** 0 unknown, 1 skin, 2 outside. */
  const cell = new Uint8Array(n);
  /** How much of a skin cell lies inside. Without it flat faces would look different depending on where the grid falls. */
  const cover = new Uint8Array(n);
  for (const g of parts) {
    const p = g.attributes.position.array;
    const nor = g.attributes.normal.array;
    for (let i = 0; i < p.length; i += 9) {
      const ax = (p[i] - x0) / CELL;
      const ay = (p[i + 1] - y0) / CELL;
      const az = (p[i + 2] - z0) / CELL;
      const ux = (p[i + 3] - x0) / CELL - ax;
      const uy = (p[i + 4] - y0) / CELL - ay;
      const uz = (p[i + 5] - z0) / CELL - az;
      const vx = (p[i + 6] - x0) / CELL - ax;
      const vy = (p[i + 7] - y0) / CELL - ay;
      const vz = (p[i + 8] - z0) / CELL - az;
      const cx = uy * vz - uz * vy;
      const cy = uz * vx - ux * vz;
      const cz = ux * vy - uy * vx;
      const m = Math.max(Math.abs(cx), Math.abs(cy), Math.abs(cz));
      const axis = m === Math.abs(cx) ? 0 : m === Math.abs(cy) ? 1 : 2;
      const out = nor[i + axis] > 0;
      const a = Math.ceil(Math.max(Math.abs(ux), Math.abs(uy), Math.abs(uz)) * 1.4) || 1;
      const b = Math.ceil(Math.max(Math.abs(vx), Math.abs(vy), Math.abs(vz)) * 1.4) || 1;
      for (let j = 0; j <= a; j++) {
        const s = j / a;
        for (let k = 0; k <= b; k++) {
          const t = k / b;
          if (s + t > 1.001) break;
          const x = ax + ux * s + vx * t;
          const y = ay + uy * s + vy * t;
          const z = az + uz * s + vz * t;
          const c = (x | 0) + (y | 0) * nx + (z | 0) * nxy;
          const d = axis === 0 ? x - (x | 0) : axis === 1 ? y - (y | 0) : z - (z | 0);
          cell[c] = 1;
          cover[c] = Math.max(cover[c], (out ? d : 1 - d) * 255);
        }
      }
    }
  }
  // Everything the outside cannot reach is solid
  const stack = new Int32Array(n);
  let top = 1;
  cell[0] = 2;
  while (top) {
    const i = stack[--top];
    const x = i % nx;
    const y = ((i / nx) | 0) % ny;
    const z = (i / nxy) | 0;
    if (x > 0 && !cell[i - 1]) ((cell[i - 1] = 2), (stack[top++] = i - 1));
    if (x < nx - 1 && !cell[i + 1]) ((cell[i + 1] = 2), (stack[top++] = i + 1));
    if (y > 0 && !cell[i - nx]) ((cell[i - nx] = 2), (stack[top++] = i - nx));
    if (y < ny - 1 && !cell[i + nx]) ((cell[i + nx] = 2), (stack[top++] = i + nx));
    if (z > 0 && !cell[i - nxy]) ((cell[i - nxy] = 2), (stack[top++] = i - nxy));
    if (z < nz - 1 && !cell[i + nxy]) ((cell[i + nxy] = 2), (stack[top++] = i + nxy));
  }
  let from = new Float32Array(n);
  let to = new Float32Array(n);
  for (let i = 0; i < n; i++) from[i] = cell[i] === 2 ? 0 : cell[i] ? cover[i] : 255;
  for (const d of [1, nx, nxy, 1, nx, nxy]) {
    // The padding is wide enough that reading past a row only meets empty cells
    const end = n - d * 2;
    to.fill(0);
    for (let i = d * 2; i < end; i++)
      to[i] = from[i] * 0.4 + (from[i - d] + from[i + d]) * 0.24 + (from[i - d * 2] + from[i + d * 2]) * 0.06;
    [from, to] = [to, from];
  }
  const tex = new THREE.Data3DTexture(Uint8Array.from(from), nx, ny, nz);
  tex.format = THREE.RedFormat;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  return { tex, min: new THREE.Vector3(x0, y0, z0), inv: new THREE.Vector3(1 / (nx * CELL), 1 / (ny * CELL), 1 / (nz * CELL)) };
}

const HEAD = /* glsl */ `
varying vec4 vSurf;
varying vec3 vObj;
varying vec3 vObjN;
uniform highp sampler3D uVol;
uniform vec3 uMin, uInv;
uniform float uHas;
#ifdef ART
uniform sampler2D uArt;
uniform vec4 uArtBox;
uniform float uArtCoat;
float fCoat = 0.;
#endif
uniform mat3 normalMatrix;
float fRough, fMetal, fAo, fFull;
vec2 fUv;
vec3 fGrad;
${NOISE}
#ifdef ART
${LIVE}
#endif`;

const BODY = /* glsl */ `
{
  float kind = -vSurf.w;
  fRough = vSurf.x; fMetal = vSurf.y; fGrad = vec3(0.);
  vec3 on = normalize(vObjN), an = abs(on);
  // Flat coordinates in millimetres, the first one runs along the barrel
  vec2 uv; vec3 T, B;
  if (an.x > an.y && an.x > an.z) { uv = vObj.zy; T = vec3(0., 0., 1.); B = vec3(0., 1., 0.); }
  else if (an.y > an.z) { uv = vObj.zx; T = vec3(0., 0., 1.); B = vec3(1., 0., 0.); }
  else { uv = vObj.xy; T = vec3(1., 0., 0.); B = vec3(0., 1., 0.); }
  uv *= 1000.;
#ifdef ART
  if (kind > 2.5) {
    // The painting folds over the top and around the ends. Its slopes come from the part, so no seam shows at the folds
    vec3 wrap = an.x > an.y && an.x > an.z ? vec3(0.) : an.y > an.z ? vec3(0., -sign(on.y) * sign(vObj.x), 0.) : vec3(sign(vObj.x) * .7, 0., 0.);
    vec3 ox = dFdx(vObj), oy = dFdy(vObj);
    vec2 at = vec2(-vObj.z + wrap.x * vObj.x, vObj.y + wrap.y * vObj.x);
    vec2 ax = vec2(-ox.z + wrap.x * ox.x, ox.y + wrap.y * ox.x), ay = vec2(-oy.z + wrap.x * oy.x, oy.y + wrap.y * oy.x);
    vec2 a = clamp((at - uArtBox.xy) * uArtBox.zw, .003, .997), gx = ax * uArtBox.zw, gy = ay * uArtBox.zw;
    // Colours above, matter and life at half the size below
    const vec2 S = vec2(1., .66667), M = vec2(.5, .33333);
    diffuseColor.rgb = textureGrad(uArt, vec2(a.x, .33333 + a.y * .66667), gx * S, gy * S).rgb;
    vec3 of = sRGBTransferOETF(textureGrad(uArt, a * M, gx * M, gy * M)).rgb;
    // Pure metal would be black wherever there is nothing to mirror
    fMetal = of.x; fRough = of.y; fCoat = uArtCoat;
    // Lines are cut in, foil stands out
    vec2 e = .0005 * uArtBox.zw * M;
    float hx = sRGBTransferOETF(textureGrad(uArt, a * M + vec2(e.x, 0.), gx * M, gy * M)).b, hy = sRGBTransferOETF(textureGrad(uArt, a * M + vec2(0., e.y), gx * M, gy * M)).b;
    float near = smoothstep(1.1, .2, max(length(ax), length(ay)) * 1000.);
    vec2 cut = vec2(of.b - hx, an.x > an.y && an.x > an.z ? hy - of.b : 0.) * 1.5 * near;
    if (uLife > .5) {
      vec2 lv = sRGBTransferOETF(textureGrad(uArt, a * M + vec2(.5, 0.), gx * M, gy * M)).gb;
      vec3 vn = normalize(vNormal), vv = normalize(vViewPosition);
      skinLife(a.x, vec2(-at.x, at.y) * 1000., lv.x, lv.y, vec3((vv - vn * dot(vv, vn)).xy, abs(dot(vv, vn))), diffuseColor.rgb, fRough, fMetal, cut);
    }
    fGrad = T * cut.x + B * cut.y;
  }
#endif
  float px = max(length(dFdx(uv)), length(dFdy(uv)));
  float full = .3;
  if (uHas > .5) full = texture(uVol, (vObj + on * .003 - uMin) * uInv).r;
  float corner = smoothstep(.36, .74, full), edge = smoothstep(.165, .06, full) * uHas;
  fAo = 1. - corner * .78;
  fFull = full; fUv = uv;
  float big = fn(uv * .045 + 7.).x, mid = fn(uv * .23 + 31.).x;
  vec2 g = vec2(0.);
#ifdef ART
  if (kind > 2.5) {
    // Lacquer over paint, brushed metal where the painting has metal
    float line = mix(.5, fn(vec2(uv.x * .06, uv.y * 4.3)).x, smoothstep(1., .25, px * 1.6)) - .5;
    fRough = clamp(fRough + line * .16 * fMetal + (big - .5) * .06, .1, 1.);
    diffuseColor.rgb *= 1. + line * .22 * fMetal + (big - .5) * .06;
    // Only the outermost edges are worn, and only here and there
    float chip = edge * smoothstep(.6, .7, fn(uv * .42 + 3.).x * .55 + mid * .3 + edge * .3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.55, .58, .61), chip * .5);
    fMetal = mix(fMetal, .9, chip * .6);
    fCoat *= 1. - chip;
    fMetal *= .8;
  } else
#endif
  if (kind > .5 && kind < 1.5) {
    // Woven cloth with soft folds
    vec2 w = uv * vec2(1.25, 1.25);
    float on2 = smoothstep(1.1, .4, px * 1.25);
    float over = step(.5, fract((floor(w.x) + floor(w.y)) * .5));
    vec2 c = fract(w) - .5;
    g += mix(vec2(c.x * .3, c.y * 1.5), vec2(c.x * 1.5, c.y * .3), over) * on2 * .55;
    vec3 fold = fn(uv * vec2(.05, .11));
    g += fold.yz * vec2(.05, .11) * 3.2;
    diffuseColor.rgb *= .8 + .34 * big + .12 * (over - .5) * on2;
    fRough = .92;
  } else if (kind > 1.5 && kind < 2.5) {
    // Oiled wood: long grain, a few darker rings
    vec3 q = fn(uv * vec2(.035, .75) + fn(uv * vec2(.012, .06)).x * 5.);
    float ring = .5 + .5 * sin((uv.y * .42 + fn(uv * vec2(.01, .05)).x * 9.) * 2.2);
    float fine = fn(uv * vec2(.12, 3.6)).x;
    diffuseColor.rgb *= mix(vec3(.66, .58, .53), vec3(1.2, 1.13, 1.04), q.x * .5 + ring * .24 + fine * .26);
    g += vec2(0., q.z) * .08;
    fRough = mix(.36, .56, q.x);
  } else if (fMetal > .45 && kind < 2.5) {
    // Turned and brushed metal
    float line = fn(vec2(uv.x * .05, uv.y * 3.1)).x * .6 + fn(vec2(uv.x * .11 + 9., uv.y * 7.3)).x * .4;
    line = mix(.5, line, smoothstep(1., .25, px * 1.4));
    fRough = clamp(fRough + (line - .5) * .22 + (big - .5) * .14, .1, 1.);
    diffuseColor.rgb *= .84 + line * .2 + mid * .1;
    // Bright where hands and holsters rub
    float rub = edge * smoothstep(.3, .75, mid + edge * .3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .65, .68), rub * .7);
    fRough = mix(fRough, .24, rub * .7);
  } else {
    // Moulded plastic and paint: a fine grain that catches the light
    float on3 = smoothstep(.75, .2, px);
    vec3 a = fn(uv * 1.9), b2 = fn(uv * 3.7 + 17.);
    float grain = clamp((fRough - .3) * 2.6, .12, 1.);
    g += (a.yz * .1 + b2.yz * .08) * grain * on3;
    fRough = clamp(fRough + (big - .5) * .16 + (a.x - .5) * .1 * on3, .16, 1.);
    diffuseColor.rgb *= .93 + big * .1 + (a.x - .5) * .08 * on3;
    // The coating is gone on the outer edges, in patches
    float chip = edge * smoothstep(.5, .62, fn(uv * .42 + 3.).x * .55 + mid * .3 + edge * .34);
    vec3 bare = mix(diffuseColor.rgb * 1.6 + .035, vec3(.5, .53, .56), .55);
    diffuseColor.rgb = mix(diffuseColor.rgb, bare, chip * .6);
    fMetal = mix(fMetal, .8, chip * .6);
    fRough = mix(fRough, .34, chip * .7);
  }
  // Single hairline scratches
  vec2 s = mat2(.82, .57, -.57, .82) * uv;
  float hair = smoothstep(.06, 0., abs(fract(s.y * .061 + fh(floor(s.xx * .02)) * 3.) - .5) * 16.) * step(.72, fh(floor(vec2(s.x * .02, s.y * .061))));
  if (kind < .5) { fRough += hair * .12; diffuseColor.rgb += hair * .03 * smoothstep(.8, .3, px); }
  // Dust and oil collect where nobody wipes
  float dirt = corner * (.45 + .55 * mid);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .42, dirt * .75);
  fRough = mix(fRough, .82, dirt * .6);
  fGrad += T * g.x + B * g.y;
}`;

/** The same two softboxes for the blades, sharper and in the colour of the finish. */
export const STUDIO = /* glsl */ `#include <aomap_fragment>
{
  vec3 fr = reflect(-normalize(vViewPosition), normal);
  float soft = mix(.03, .4, roughnessFactor);
  float top = smoothstep(.42 - soft, .42 + soft, fr.y) * smoothstep(.95 + soft, .8 - soft, fr.y);
  float left = smoothstep(.55 - soft, .55 + soft, -fr.x) * smoothstep(-.6, .2, fr.y) * smoothstep(1.02, .86, -fr.x);
  float back = smoothstep(.35 - soft, .35 + soft, fr.x) * smoothstep(.75 + soft, .6 - soft, fr.x) * .4;
  vec3 tint = mix(vec3(.24), diffuseColor.rgb * 1.15 + .04, .72);
  reflectedLight.indirectSpecular += tint * (irradiance * RECIPROCAL_PI + .22) * (top * 1.5 + left * 1.2 + back);
}`;

/** Two long softboxes that travel with the camera: dark guns keep their shape in any light. */
const LIGHTS = /* glsl */ `
{
  vec3 fr = reflect(-normalize(vViewPosition), normal);
  float soft = mix(.05, .5, fRough);
  float top = smoothstep(.5 - soft, .5 + soft, fr.y) * smoothstep(.98 + soft, .82 - soft * .4, fr.y);
  float left = smoothstep(.62 - soft, .62 + soft, -fr.x) * smoothstep(-.5, .25, fr.y);
  float fres = pow(1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.), 4.);
  vec3 f0 = mix(vec3(.045 + .3 * fres), diffuseColor.rgb, fMetal);
  float k = (1. - fRough * .72) * fAo;
  vec3 sky = irradiance * RECIPROCAL_PI;
  reflectedLight.indirectSpecular += f0 * k * (sky * 1. + .3) * (top * 2. + left * 1.5);
#ifdef ART
  if (fCoat > 0.) {
    // Clear coat: the same lights once more, sharp and white, on the smooth surface above the relief
    vec3 cn = normalize(vNormal), cv = normalize(vViewPosition), cr = reflect(-cv, cn);
    float cf = .05 + .6 * pow(1. - clamp(dot(cn, cv), 0., 1.), 4.);
    float ct = smoothstep(.46, .56, cr.y) * smoothstep(.97, .84, cr.y), cl = smoothstep(.62, .72, -cr.x) * smoothstep(-.4, .2, cr.y);
    reflectedLight.indirectSpecular += cf * fCoat * fAo * (sky + .3) * (ct * 2.4 + cl * 1.6 + .25);
  }
#endif
  reflectedLight.directDiffuse *= mix(1., fAo, .45);
  reflectedLight.directSpecular *= mix(1., fAo, .7);
  reflectedLight.indirectDiffuse *= fAo * 1.3;
  reflectedLight.indirectSpecular *= mix(1., fAo, .8);
}`;

/** Look of the gun in the hands once it is upgraded: colour times strength, and a running clock. */
export const tierLook = { uTier: { value: new THREE.Color(0) }, uTierT: { value: 0 } };
/** Light creeps along worn edges and runs down the barrel. Only near the eye, so guns that stand in the world stay as they are. */
const TIER = /* glsl */ `
if (uTier.r + uTier.g + uTier.b > 0. && vViewPosition.z < 1.05) {
  float rim = smoothstep(.2, .04, fFull) * uHas;
  float run = fract(vObj.z * 1.15 + uTierT * .42);
  float band = smoothstep(.0, .16, run) * smoothstep(.3, .16, run);
  float cloud = fn(fUv * .034 + vec2(uTierT * .09, 3.)).x;
  float vein = smoothstep(.62, .7, cloud) * smoothstep(.8, .72, cloud);
  totalEmissiveRadiance += uTier * (rim * (.3 + band * 1.1) + vein * .45 + band * .06);
}`;

const NONE = new THREE.Data3DTexture(new Uint8Array([77]), 1, 1, 1);
NONE.format = THREE.RedFormat;
NONE.unpackAlignment = 1;
NONE.needsUpdate = true;

/** What a material needs to join the shared clock. */
export const lifeOf = (kind: Life, glow: string) => ({
  ...life,
  uLife: { value: LIFE[kind] },
  uGlow: { value: new THREE.Color(glow) },
});

function forge(v: Volume | null, art: Art | null = null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 });
  const own = {
    uVol: { value: v?.tex ?? NONE },
    uMin: { value: v?.min ?? new THREE.Vector3() },
    uInv: { value: v?.inv ?? new THREE.Vector3(1, 1, 1) },
    uHas: { value: v ? 1 : 0 },
    ...(art && { uArt: { value: art.tex }, uArtBox: { value: art.box }, uArtCoat: { value: art.coat }, ...lifeOf(art.life, art.glow) }),
  };
  if (art) m.defines = { ...m.defines, ART: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, own, tierLook);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 surf;\nvarying vec4 vSurf;\nvarying vec3 vObj;\nvarying vec3 vObjN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf; vObj = position; vObjN = normal;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform vec3 uTier;\nuniform float uTierT;\n${HEAD}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${BODY}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal - normalMatrix * fGrad);')
      .replace(
        '#include <emissivemap_fragment>',
        `totalEmissiveRadiance += diffuseColor.rgb * vSurf.z;\n#ifdef ART\ntotalEmissiveRadiance += skinGlow;\n#endif\n${TIER}`
      )
      .replace('#include <aomap_fragment>', LIGHTS);
  };
  m.customProgramCacheKey = () => (art ? 'forge-art' : 'forge');
  m.userData.volume = v?.tex;
  return m;
}
let plain: THREE.MeshStandardMaterial | null = null;

/** Gives everything painted below `o` the detailed surface. With `solid` it also gets its own dirt and wear. */
export function detail(o: THREE.Object3D, solid = false, art: Art | null = null): void {
  const list: THREE.Mesh[] = [];
  o.traverse((m) => {
    if (m instanceof THREE.Mesh && m.material === sharedPaint()) list.push(m);
  });
  if (!list.length) return;
  const mat = solid ? forge(volumeOf(list.map((m) => m.geometry)), art) : (plain ??= forge(null));
  for (const m of list) m.material = mat;
}
