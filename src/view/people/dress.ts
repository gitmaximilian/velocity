import * as THREE from 'three';
import { Rng } from '../../core/Rng';
import { heat, worldUniforms } from '../../maps/Materials';
import { FACE, SLOTS, type Corpse, type Look, type Person, type Slot } from './parts';
import { dissolve } from '../spells';
import type { Trait } from '../../sim/Actor';
import type { GearId } from './gear';
import type { Body, Shape } from './sculpt';

interface Stuff {
  c: number;
  r: number;
  /** Own light by day and by night, so that a team is told apart in the shade. */
  glow?: number;
  night?: number;
  /** Shows a weave from close by. */
  woven?: boolean;
}
/** Skin and hair of the crowd: three of each, a person keeps theirs. */
const SKIN = [0xd9a07c, 0xa86f4b, 0x6f452f];
const HAIR: Record<Person, number[]> = {
  rusher: [0x6b3218, 0x2a1a14, 0x17110f],
  flanker: [0x4a2f1f, 0x1f1612, 0x14100e],
  anchor: [0x6e3f22, 0x241a15, 0x15110f],
};
const WEAR: Record<Person, Partial<Record<Slot, Stuff>>> = {
  rusher: {
    team: { c: 0, r: 0.42, glow: 0.1, night: 0.3 },
    cloth: { c: 0x1f2731, r: 0.55 },
    cloth2: { c: 0x36414d, r: 0.7, woven: true },
    strap: { c: 0x232c36, r: 0.7 },
  },
  flanker: {
    team: { c: 0, r: 0.86, glow: 0.1, night: 0.3, woven: true },
    cloth: { c: 0xa59d8b, r: 0.88, woven: true },
    strap: { c: 0x2a333d, r: 0.75, woven: true },
  },
  anchor: {
    team: { c: 0, r: 0.5, glow: 0.1, night: 0.3 },
    cloth: { c: 0x2d3742, r: 0.88, woven: true },
    inner: { c: 0xdfe3e4, r: 0.9, woven: true },
    strap: { c: 0x20272f, r: 0.7, woven: true },
  },
};
const COMMON: Partial<Record<Slot, Stuff>> = {
  print: { c: 0xf4f6f6, r: 0.6 },
  shoe: { c: 0xf0f2f2, r: 0.55 },
  sole: { c: 0xfafbfb, r: 0.65 },
};
/** The night: washed-out clothes, dead skin, one colour that glows for each kind. */
const DEAD: Record<Corpse, Record<'team' | 'print' | 'cloth' | 'skin' | 'inner' | 'hair' | 'glow', number>> = {
  walker: { team: 0x7d8a92, print: 0xc9cdca, cloth: 0x3f4a55, skin: 0x93a08c, inner: 0x4d2f2c, hair: 0x2a2723, glow: 0xffb21a },
  runner: { team: 0x8f1f38, print: 0xd8d5cf, cloth: 0x7a1c31, skin: 0xa8988a, inner: 0x6b2424, hair: 0x1c1716, glow: 0xff3350 },
  brute: { team: 0xc9971f, print: 0xd9d6c8, cloth: 0x4a4238, skin: 0x8b9079, inner: 0x57352c, hair: 0x2a2723, glow: 0xff4a2a },
  spitter: { team: 0x5b6d4a, print: 0xb9c2a4, cloth: 0x39423a, skin: 0x9aa977, inner: 0x4a5a22, hair: 0x2a2723, glow: 0xa6ff2e },
  bomber: { team: 0x323c47, print: 0x7f8a92, cloth: 0x272f38, skin: 0x9a9a90, inner: 0x5a2d2a, hair: 0x1c1716, glow: 0xff3a2a },
  screamer: { team: 0x35595c, print: 0xb9bdb6, cloth: 0x22292e, skin: 0xb3b1a4, inner: 0x4d2730, hair: 0x14110f, glow: 0x8ff2e6 },
  shield: { team: 0xa85a26, print: 0xd3d2bd, cloth: 0x2b3036, skin: 0x9a937f, inner: 0x4d2f2c, hair: 0x2a2723, glow: 0xffb21a },
  leaper: { team: 0x4f5a44, print: 0xb5ab93, cloth: 0x2a3038, skin: 0xa58f7f, inner: 0x6e2a26, hair: 0x1c1716, glow: 0xffd23a },
  thrower: { team: 0x5b4a3a, print: 0x7f7b74, cloth: 0x36485a, skin: 0x97897a, inner: 0x6b4230, hair: 0x2a2723, glow: 0xff8a2a },
  bull: { team: 0x6e1c1f, print: 0xc2bfb4, cloth: 0x2b2d33, skin: 0x8f8478, inner: 0x4b2622, hair: 0x1c1716, glow: 0xff4022 },
  caller: { team: 0x1d262d, print: 0xb7bcb8, cloth: 0x151b20, skin: 0xa3aaa8, inner: 0x3a2a30, hair: 0xb9bcb6, glow: 0x5aa8ff },
  boss: { team: 0x3c2d6e, print: 0x8f7fd0, cloth: 0x241f3a, skin: 0x7f7d92, inner: 0x3a1f4d, hair: 0x1c1716, glow: 0xb06bff },
};
/** What elites wear and carry. No `hot` means that a thermal sight does not see it. */
const GEAR: Record<
  'armoured' | 'frozen' | 'split' | 'warden' | 'healer' | 'door' | 'planks' | 'plate' | 'rubble',
  Partial<Record<Slot, Stuff>>
> = {
  armoured: {
    shoe: { c: 0x89939a, r: 0.36, night: 0.14 },
    print: { c: 0xd6d9d3, r: 0.5, night: 0.12 },
    team: { c: 0xc2952c, r: 0.5, night: 0.16 },
    strap: { c: 0x2a2a28, r: 0.7 },
  },
  frozen: { print: { c: 0x9fd0e6, r: 0.12, night: 0.34 }, glow: { c: 0x74c8ff, r: 0.1, glow: 0.7 } },
  split: {
    skin: { c: 0xa98e86, r: 0.5, night: 0.18 },
    inner: { c: 0x64262f, r: 0.5, night: 0.1 },
    glow: { c: 0xff4f7e, r: 0.3, glow: 2.4 },
  },
  warden: { strap: { c: 0x2b343d, r: 0.6 }, shoe: { c: 0x59636c, r: 0.4 }, glow: { c: 0x4a9cff, r: 0.3, glow: 3 } },
  healer: { strap: { c: 0x3a433f, r: 0.6 }, shoe: { c: 0xc7cfca, r: 0.45, night: 0.1 }, glow: { c: 0x2fe874, r: 0.3, glow: 2.4 } },
  door: { team: { c: 0x4f6670, r: 0.32, night: 0.08 }, shoe: { c: 0x8b8f92, r: 0.45, night: 0.06 } },
  planks: { cloth: { c: 0x8c6b48, r: 0.85, night: 0.06 }, inner: { c: 0x4a3625, r: 0.9 } },
  plate: { print: { c: 0xd2d4cf, r: 0.4, night: 0.14 }, inner: { c: 0x7e1f1c, r: 0.45, night: 0.1 } },
  rubble: { shoe: { c: 0x96918a, r: 0.92, night: 0.08 }, inner: { c: 0x5e4234, r: 0.8 } },
};
const bare = (who: Shape): string => who.replace('+', '');
const isGear = (who: Shape): who is GearId => bare(who) in GEAR;
/** The colour in which a trait is seen from afar, always together with its shape. */
export const AURA: Record<Trait | 'warded', number> = {
  armoured: 0xc9d3da,
  burning: 0xff6a1c,
  frozen: 0x74c8ff,
  split: 0xff4f7e,
  warden: 0x4a9cff,
  healer: 0x2fe874,
  warded: 0x4a9cff,
};
const RIM: Record<Trait | 'warded', number> = {
  armoured: 0.35,
  burning: 1.5,
  frozen: 1,
  split: 0.9,
  warden: 0.9,
  healer: 0.8,
  warded: 1.1,
};

/** Moonlight on the edges of the dead, so that they stand out from any background. 0 by day, 1 at night. */
export const moon = { uMoon: { value: 0 } };
const PALE = new THREE.Color(0xf0ecd8);
/** How strong it is on whoever wears this: only the dead and their gear, never a person. */
export const paleRim = (who: Shape): number => (isGear(who) || isDead(who) ? 0.34 : 0);

const isDead = (who: Look): who is Corpse => who in DEAD;

function stuff(who: Shape, slot: Slot, team: number, tone: number): Stuff {
  if (isGear(who)) return GEAR[bare(who) as keyof typeof GEAR][slot] ?? { c: 0x3a4148, r: 0.7 };
  if (isDead(who)) {
    const d = DEAD[who];
    if (slot === 'glow') return { c: d.glow, r: 0.3, glow: 2.6 };
    if (slot === 'shoe') return { c: who === 'boss' ? 0x5a5068 : who === 'bomber' ? 0xd9dcd8 : 0x8b8a83, r: 0.6 };
    if (slot === 'sole') return { c: 0x9d9b92, r: 0.8 };
    if (slot === 'strap') return { c: 0x20272f, r: 0.6 };
    if (slot === 'cloth2') return { c: 0x39424b, r: 0.88, night: 0.1, woven: true };
    const c = d[slot as keyof typeof d] ?? 0x333333;
    // A little light of their own keeps them readable at night
    return { c, r: slot === 'skin' ? 0.55 : 0.88, night: slot === 'skin' ? 0.16 : 0.1, woven: slot === 'team' || slot === 'cloth' };
  }
  if (slot === 'skin') return { c: SKIN[tone], r: 0.52, night: 0.06 };
  if (slot === 'hair') return { c: HAIR[who][tone], r: 0.72 };
  const base = WEAR[who][slot] ?? COMMON[slot];
  if (slot === 'team') return { ...base!, c: team };
  return base ?? { c: 0x222a33, r: 0.7 };
}

export function geometry(b: Body): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const n = b.pos.length / 3;
  const short = Int16Array.from(b.nor, (v) => Math.round(v * 32767));
  const print = new Uint16Array(n * 4);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < 3; j++) print[i * 4 + j] = Math.round(b.print[i * 3 + j] * 65535);
    print[i * 4 + 3] = b.shade[i] * 257;
  }
  const nor = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) nor.set(short.subarray(i * 3, i * 3 + 3), i * 4);
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(b.idx) : b.idx, 1));
  g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('print', new THREE.BufferAttribute(print, 4, true));
  g.setAttribute('slots', new THREE.BufferAttribute(b.slots, 4));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(b.bone, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(b.weight, 4, true));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.4);
  return g;
}

/* ---------- Printed sheet: the face on the left, the front and the back of the top on the right ---------- */

const S = 1024;
const NUMBER: Record<Person, string> = { rusher: '07', flanker: '23', anchor: '54' };
const OLD: Record<Corpse, string> = {
  walker: '31',
  runner: '',
  brute: '66',
  spitter: '',
  bomber: '13',
  screamer: '',
  shield: '',
  leaper: '',
  boss: '01',
  thrower: '',
  bull: '99',
  caller: '',
};

function face(g: CanvasRenderingContext2D, who: Person): void {
  g.save();
  // Millimetres of the face: x to the wearer's right is mirrored on neither side, y up from the ground
  g.scale(S / 2 / (FACE.x * 2000), -S / ((FACE.y1 - FACE.y0) * 1000));
  g.translate(FACE.x * 1000, -FACE.y1 * 1000);
  const soft = (x: number, y: number, rx: number, ry: number, c: string, a: number) => {
    for (const s of x ? [-1, 1] : [1]) {
      g.save();
      g.translate(x * s, y);
      g.scale(rx, ry);
      const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      r.addColorStop(0, `rgba(${c},${a})`);
      r.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = r;
      g.fillRect(-1, -1, 2, 2);
      g.restore();
    }
  };
  const woman = who === 'rusher';
  // Blood under the skin, shade in the hollows
  soft(44, 1652, 21, 15, '190,60,45', woman ? 0.26 : 0.18);
  soft(0, 1655, 13, 10, '180,60,45', 0.2);
  soft(31, 1689, 21, 12, '60,25,20', woman ? 0.4 : 0.34);
  soft(33, 1672, 17, 6, '90,35,35', 0.22);
  soft(0, 1603, 14, 5, '60,25,20', 0.25);
  if (who === 'flanker') {
    // Three days without a razor
    soft(0, 1590, 34, 26, '30,24,24', 0.3);
    soft(40, 1610, 26, 26, '30,24,24', 0.24);
    soft(0, 1631, 24, 6, '30,24,24', 0.22);
  }
  for (const s of [-1, 1]) {
    g.save();
    g.scale(s, 1);
    // Eye: white, iris, pupil, light, lids
    const lid = () => {
      g.beginPath();
      g.moveTo(18.6, 1681.6);
      g.bezierCurveTo(23, 1690.5, 36, 1692, 44.4, 1684.6);
      g.bezierCurveTo(39, 1677.4, 26, 1676.6, 18.6, 1681.6);
    };
    lid();
    g.fillStyle = '#ece7e2';
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = woman ? '#3f6b58' : who === 'flanker' ? '#5b3a22' : '#3c5a75';
    g.beginPath();
    g.arc(31.2, 1684.4, 6.1, 0, 7);
    g.fill();
    g.strokeStyle = 'rgba(15,12,12,.85)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = '#0c0a0a';
    g.beginPath();
    g.arc(31.2, 1684.4, 2.9, 0, 7);
    g.fill();
    // Shadow of the upper lid
    g.strokeStyle = 'rgba(30,15,15,.45)';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(17, 1684);
    g.bezierCurveTo(23, 1693, 36, 1694.5, 46, 1687);
    g.stroke();
    g.restore();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(29.2 * 1, 1687, 1.25, 0, 7);
    g.fill();
    g.lineCap = 'round';
    g.strokeStyle = '#1a1010';
    g.lineWidth = woman ? 2.5 : 1.8;
    g.beginPath();
    g.moveTo(18.6, 1681.8);
    g.bezierCurveTo(23, 1690.8, 36, 1692.4, woman ? 46.8 : 44.8, woman ? 1686.6 : 1684.4);
    g.stroke();
    g.strokeStyle = 'rgba(70,30,28,.6)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(19.5, 1681);
    g.bezierCurveTo(26, 1676.4, 39, 1677.2, 44, 1684);
    g.stroke();
    g.beginPath();
    g.moveTo(20, 1688);
    g.bezierCurveTo(25, 1695.5, 37, 1696.5, 45.5, 1690);
    g.stroke();
    // Brow, thick in the middle and thin at the temple
    const t = woman ? 0.72 : who === 'anchor' ? 1.25 : 1;
    g.fillStyle = 'rgba(28,18,14,.88)';
    g.beginPath();
    g.moveTo(13, 1699.5 - 2 * t);
    g.quadraticCurveTo(14, 1702 + 2.4 * t, 20, 1703 + 2 * t);
    g.quadraticCurveTo(36, 1708.6 + 1.4 * t, 52, 1699);
    g.quadraticCurveTo(36, 1705 - 1 * t, 13, 1699.5 - 2 * t);
    g.fill();
    g.restore();
  }
  // Lips
  g.fillStyle = woman ? 'rgba(168,52,56,.72)' : 'rgba(150,68,60,.42)';
  g.beginPath();
  g.moveTo(-24, 1617.5);
  g.bezierCurveTo(-14, 1623, -7, 1629, 0, 1625.4);
  g.bezierCurveTo(7, 1629, 14, 1623, 24, 1617.5);
  g.bezierCurveTo(13, 1604.5, -13, 1604.5, -24, 1617.5);
  g.fill();
  g.strokeStyle = 'rgba(60,18,20,.8)';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(-24, 1617.6);
  g.quadraticCurveTo(-9, 1619.4, 0, 1617.8);
  g.quadraticCurveTo(9, 1619.4, 24, 1617.6);
  g.stroke();
  soft(6, 1647.5, 4, 3, '40,12,12', 0.8);
  g.restore();
}

/** Dead face: sunken eyes, veins, a torn mouth with teeth. */
function deadFace(g: CanvasRenderingContext2D, who: Corpse): void {
  g.save();
  g.scale(S / 2 / (FACE.x * 2000), -S / ((FACE.y1 - FACE.y0) * 1000));
  g.translate(FACE.x * 1000, -FACE.y1 * 1000);
  const soft = (x: number, y: number, rx: number, ry: number, c: string, a: number) => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, `rgba(${c},${a})`);
    r.addColorStop(0.5, `rgba(${c},${a * 0.7})`);
    r.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = r;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  const rng = new Rng(who.length * 97 + who.charCodeAt(0));
  for (const s of [-1, 1]) {
    soft(s * 31, 1684, 27, 21, '24,12,18', 0.95);
    soft(s * 46, 1640, 22, 24, '30,18,22', 0.6);
    // Veins from the temple towards the eye
    g.strokeStyle = 'rgba(58,32,58,.55)';
    for (let i = 0; i < 6; i++) {
      let [x, y] = [s * rng.range(56, 74), rng.range(1700, 1745) - i * 9];
      g.lineWidth = rng.range(0.8, 1.7);
      g.beginPath();
      g.moveTo(x, y);
      for (let j = 0; j < 6; j++) g.lineTo((x -= s * rng.range(3, 8)), (y -= rng.range(-3, 7)));
      g.stroke();
    }
  }
  soft(0, 1603, 40, 27, '70,14,14', 0.75);
  for (let i = 0; i < 9; i++) {
    const x = rng.range(-26, 26);
    g.fillStyle = 'rgba(74,12,14,.8)';
    g.fillRect(x, 1606 - rng.range(14, 46), rng.range(1.5, 4), rng.range(16, 34));
  }
  // Teeth above and below the opening
  g.fillStyle = '#d6cdb2';
  for (let i = -4; i <= 4; i++) {
    const h = 7.5 - Math.abs(i) * 0.7 + rng.range(-1, 1);
    if (rng.next() > 0.12) g.fillRect(i * 4.1 - 1.8, 1620 - h, 3.5, h);
    if (rng.next() > 0.2) g.fillRect(i * 3.7 - 1.6, 1586, 3.1, h * 0.8);
  }
  g.restore();
}

function letters(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  px: number,
  wide: 'normal' | 'ultra-condensed' | 'expanded',
  squeeze = 1
): void {
  g.save();
  g.translate(x, y);
  g.scale(squeeze, 1);
  g.font = `800 ${px}px "Archivo Variable", "Arial Narrow", Arial, sans-serif`;
  if ('fontStretch' in g) g.fontStretch = wide;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, 0, 0);
  g.restore();
}

const sheets = new Map<Look, THREE.CanvasTexture>();
/** Gear has nothing printed on it. */
let blank: THREE.DataTexture | null = null;
function noSheet(): THREE.DataTexture {
  if (!blank) {
    blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
  }
  return blank;
}
function sheetOf(who: Look): THREE.CanvasTexture {
  let t = sheets.get(who);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f4f6f6';
  if (isDead(who)) {
    deadFace(g, who);
    // What is left of an old number
    g.fillStyle = 'rgba(214,214,204,.75)';
    letters(g, OLD[who], S * 0.75, S * 0.23, 330, 'normal');
    if (who !== 'boss') letters(g, OLD[who], S * 0.75, S * 0.68, 150, 'normal');
    const rng = new Rng(who.charCodeAt(1));
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 240; i++) {
      g.globalAlpha = rng.range(0.3, 1);
      g.save();
      g.translate(S * rng.range(0.52, 1), S * rng.next());
      g.rotate(rng.range(0, 3));
      g.fillRect(0, 0, rng.range(3, 70), rng.range(1, 9));
      g.restore();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
  } else {
    // Back: number over the name of the show
    letters(g, NUMBER[who], S * 0.75, S * 0.215, 330, 'normal');
    letters(g, 'VELOCITY', S * 0.75, S * 0.42, 62, 'expanded');
    // Front
    if (who === 'flanker') {
      letters(g, 'VELOCITY', S * 0.75, S * 0.645, 88, 'normal');
      g.fillRect(S * 0.75 - 198, S * 0.7, 396, 9);
    } else letters(g, NUMBER[who], S * 0.75 + 110, S * (who === 'anchor' ? 0.66 : 0.6), 92, 'normal');
    face(g, who);
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  sheets.set(who, t);
  return t;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
/**
 * Cloth and skin. The net only says what a spot is made of; the colours come from here, one set for each
 * person, team and tone, all with the same program. `aura` is the light around the edges that tells an elite from afar.
 */
export function clothes(who: Shape, team: number, tone: number, trait: Trait | '' = '', warded = false): THREE.MeshStandardMaterial {
  const key = `${who}:${team}:${tone}:${trait}:${warded}`;
  const aura = warded ? 'warded' : trait;
  let m = mats.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ metalness: 0 });
  const all = SLOTS.map((s) => stuff(who, s, team, tone));
  const gear = isGear(who);
  const rim = new THREE.Color(aura ? AURA[aura] : 0);
  const cold = gear && !who.startsWith('split');
  const own = {
    ...moon,
    uPale: { value: PALE.clone().multiplyScalar(paleRim(who)) },
    uHeat: cold ? { value: 0 } : heat.uHeat,
    uSheet: { value: gear ? noSheet() : sheetOf(who) },
    uAura: { value: new THREE.Vector4(rim.r, rim.g, rim.b, aura ? RIM[aura] : 0) },
    // Skin and cloth that burn from within, or lie under frost
    uCrust: { value: gear ? 0 : trait === 'burning' ? 1 : trait === 'frozen' ? 2 : 0 },
    uDye: { value: all.map((p) => new THREE.Color(p.c)) },
    uStuff: {
      value: all.map(
        (p, i) =>
          new THREE.Vector4(
            p.r,
            (p.woven ? 1 : 0) + (SLOTS[i] === 'skin' || (!gear && isDead(who) && SLOTS[i] === 'inner') ? 2 : 0),
            p.glow ?? 0,
            p.night ?? 0
          )
      ),
    },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, worldUniforms, own);
    s.vertexShader = s.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 slots; attribute vec4 print;
uniform vec3 uDye[${SLOTS.length}]; uniform vec4 uStuff[${SLOTS.length}];
varying vec4 vOne; varying vec4 vTwo; varying vec4 vSurf; varying vec4 vPrint; varying vec3 vRest;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
int one = int(slots.x + .5), two = int(slots.y + .5);
vOne = vec4(uDye[one], slots.w / 255.); vTwo = vec4(uDye[two], slots.z / 255.);
vSurf = mix(uStuff[one], uStuff[two], vTwo.a); vPrint = print; vRest = position;`
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec4 vOne; varying vec4 vTwo; varying vec4 vSurf; varying vec4 vPrint; varying vec3 vRest;
uniform float uNight; uniform float uWet; uniform float uHeat; uniform float uTime; uniform sampler2D uSheet; uniform vec4 uAura; uniform float uCrust; uniform float uMoon; uniform vec3 uPale;
float grit(vec3 i) { i = fract(i * vec3(.1031, .1030, .0973)); i += dot(i, i.yzx + 33.33); return fract((i.x + i.y) * i.z); }
float lump(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  vec2 o = vec2(0., 1.);
  return mix(
    mix(mix(grit(i), grit(i + o.yxx), f.x), mix(grit(i + o.xyx), grit(i + o.yyx), f.x), f.y),
    mix(mix(grit(i + o.xxy), grit(i + o.yxy), f.x), mix(grit(i + o.xyy), grit(i + 1.), f.x), f.y), f.z);
}`
      )
      .replace(
        '#include <color_fragment>',
        `${dissolve('vViewPosition')}
        // Smooth edges sample a little outside the triangle, where these values leave their range
        vec4 surf = vec4(clamp(vSurf.x, .05, 1.), max(vSurf.yzw, 0.));
        float e1 = max(fwidth(vTwo.a), .004), e2 = max(fwidth(vOne.a), .004);
        diffuseColor.rgb = mix(max(vOne.rgb, 0.), max(vTwo.rgb, 0.), smoothstep(.5 - e1, .5 + e1, vTwo.a));
        diffuseColor.rgb *= 1. - .58 * smoothstep(.5 - e2, .5 + e2, vOne.a);
        float flesh = smoothstep(1., 2., surf.y), open = clamp(vPrint.w, 0., 1.);
        diffuseColor.rgb *= vec3(mix(open, pow(open, .6), flesh), open, open);
        vec4 ink = texture2D(uSheet, vPrint.xy);
        ink.a *= smoothstep(.3, .7, vPrint.z);
        vec2 yarn = vec2(vRest.x + vRest.z, vRest.y) * 2300.;
        float fine = (1. - smoothstep(.2, .6, max(fwidth(yarn.x), fwidth(yarn.y)))) * min(surf.y, 1.) * (1. - flesh);
        diffuseColor.rgb *= 1. + fine * .1 * sin(yarn.x + 1.57 * sign(sin(yarn.y))) * sin(yarn.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
        // Eyes shine through whatever covers the rest
        float ember = 0., skin = 1. - smoothstep(.5, 1.5, surf.z);
        if (uCrust > 1.5) {
          // Frost settles on whatever points up, and in patches
          float n = lump(vRest * vec3(19., 12., 19.)) * .68 + lump(vRest * 47.) * .32;
          float ice = smoothstep(.46, .74, n + .17 * smoothstep(.9, 1.7, vRest.y));
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(.62, .78, .92), skin), vec3(.55, .74, .84), ice * .8 * skin);
        } else if (uCrust > .5) {
          // Charred, with cracks that still glow
          float n = lump(vRest * vec3(17., 13., 17.)), q = lump(vRest * 43.);
          float crack = abs(n * .75 + q * .25 - .5);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.028, .024, .022), (.62 + .3 * smoothstep(.3, .6, q)) * skin);
          // Far away the cracks melt into an even glimmer
          float wide = fwidth(n * .75 + q * .25);
          ember = skin * (1. - smoothstep(.0, .05 + wide, crack)) * .05 / (.05 + wide) * (.65 + .35 * sin(uTime * 3.1 + vRest.y * 9. + n * 20.));
        }`
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(surf.x, surf.x * .6, uWet);')
      .replace(
        '#include <emissivemap_fragment>',
        'totalEmissiveRadiance += diffuseColor.rgb * (surf.z + uNight * surf.w) * open;\nfloat edge = 1. - clamp(abs(dot(normalize(vNormal), normalize(vViewPosition))), 0., 1.);\n// Fades out where a body is only a few pixels wide, otherwise its outline flickers\nfloat thin = smoothstep(.12, .5, fwidth(edge));\n// The dead do not lose it there, it spreads evenly instead\nfloat pale = mix(edge * edge, .3, thin) * mix(.35, 1., smoothstep(1., 4., vViewPosition.z));\nedge *= edge * (1. - thin);\ntotalEmissiveRadiance += uAura.rgb * uAura.a * edge + uPale * uMoon * pale + vec3(3.2, .75, .1) * ember;'
      )
      .replace(
        '#include <dithering_fragment>',
        `#include <dithering_fragment>
        if (uHeat > .5) { float f = 8. + 8. * abs(dot(normalize(vNormal), normalize(vViewPosition))); gl_FragColor.rgb = vec3(f, 0., f); }`
      );
  };
  m.customProgramCacheKey = () => 'clothes';
  mats.set(key, m);
  return m;
}
