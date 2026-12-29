import * as THREE from 'three';

/** Looks that take the place of the clothes of a body: glass for whoever is frozen, light for the ghost of an Encore. */
export type Spell = 'ice' | 'ghost';

/** Whatever is closer to the eye than an arm's length dissolves, so that nobody ever fills the picture. Shadows stay whole. */
export const NEAR = { gone: 0.35, whole: 0.7 };
/** Shader lines for it, `v` is the way from the surface to the eye. */
export const dissolve = (v: string): string => `{
  float near = length(${v});
  if (near < ${NEAR.whole.toFixed(2)} && smoothstep(${NEAR.gone.toFixed(2)}, ${NEAR.whole.toFixed(2)}, near) <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715))))) discard;
}`;

const uTime = { value: 0 };
export const spellTime = (t: number): void => void (uTime.value = t % 1000);

const VERT = `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV; varying float vY;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
#include <project_vertex>
vN = transformedNormal; vV = -mvPosition.xyz; vY = (modelMatrix * vec4(transformed, 1.)).y; }`;

const ice = new THREE.ShaderMaterial({
  uniforms: { uTime },
  vertexShader: VERT,
  // Cut like a crystal: half of the light comes from flat faces, half from the round body
  fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
void main(){
  ${dissolve('vV')}
  vec3 v = normalize(vV), flat3 = normalize(cross(dFdx(vV), dFdy(vV)));
  vec3 n = normalize(mix(normalize(vN), flat3, .55));
  float f = 1. - clamp(abs(dot(n, v)), 0., 1.);
  float top = clamp(n.y * .5 + .5, 0., 1.);
  float glint = pow(clamp(dot(reflect(-v, n), normalize(vec3(.35, .8, .5))), 0., 1.), 26.);
  float band = smoothstep(.93, 1., sin(vY * 9. - uTime * 2.2) * .5 + .5);
  vec3 c = mix(vec3(.035, .13, .22), vec3(.32, .68, .86), top * .75);
  c = mix(c, vec3(.82, .97, 1.), pow(f, 2.2)) + glint * vec3(1.3) + band * vec3(.05, .13, .16);
  gl_FragColor = vec4(c * exp(-length(vV) / 160.), 1.); }`,
});
const ghost = new THREE.ShaderMaterial({
  uniforms: { uTime },
  transparent: true,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: VERT,
  fragmentShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY;
void main(){
  ${dissolve('vV')}
  float f = 1. - clamp(abs(dot(normalize(vN), normalize(vV))), 0., 1.);
  float line = .72 + .28 * sin(vY * 70. - uTime * 14.);
  float roll = smoothstep(.86, 1., sin(vY * 3.1 - uTime * 5.) * .5 + .5);
  float a = (.16 + pow(f, 1.6) * .95) * line + roll * .3;
  vec3 c = mix(vec3(1., .42, .06), vec3(1., .86, .5), f);
  gl_FragColor = vec4(c * a * 1.25, a * .42); }`,
});
export const spellMaterial = (s: Spell): THREE.Material => (s === 'ice' ? ice : ghost);
