// One weather look per lap. The director blends between them.
import * as THREE from 'three';
import { U } from './gfx.js';
import { W } from './ocean.js';
import { lerp } from './util.js';

const C = (r, g, b) => new THREE.Color(r, g, b);
export const LOOKS = {
  storm: { uZen: C(0.10, 0.17, 0.21), uHor: C(0.33, 0.45, 0.49), uHorSun: C(2.2, 0.9, 0.3), uCloudDark: C(0.055, 0.082, 0.098), uCloudLit: C(1.6, 0.7, 0.3), uCover: 0.4, uFogDen: 0.0011, uHaze: 0.00016, uFogGain: 1, uRain: 1, uWet: 1, uLedRun: 0.4, uLed: C(0.1, 0.9, 0.8), uSunCol: C(6, 3, 1.4), amp: 1.55, sun: C(1, 0.52, 0.24), sunI: 5, env: 2.3, exposure: 0.95, sat: 1.06, contrast: 1.07, lift: C(0, 0.006, 0.012), gain: C(1.03, 1, 0.97), shafts: 0.5, bloom: 0.07 },
  ebb: { uZen: C(0.16, 0.27, 0.30), uHor: C(0.46, 0.56, 0.52), uHorSun: C(1.7, 0.92, 0.40), uCloudDark: C(0.10, 0.14, 0.15), uCloudLit: C(2.0, 1.25, 0.62), uCover: 0.485, uFogDen: 0.00058, uHaze: 0.000095, uFogGain: 0.84, uRain: 0.12, uWet: 0.9, uLedRun: 0.7, uLed: C(1.0, 0.62, 0.16), uSunCol: C(7, 4.4, 2.2), amp: 0.7, sun: C(1, 0.68, 0.38), sunI: 7, env: 2.6, exposure: 0.97, sat: 1.1, contrast: 1.07, lift: C(0.004, 0.008, 0.006), gain: C(1.03, 1.01, 0.94), shafts: 0.5, bloom: 0.05 },
  wrath: { uZen: C(0.042, 0.066, 0.092), uHor: C(0.150, 0.212, 0.255), uHorSun: C(0.72, 0.145, 0.036), uCloudDark: C(0.034, 0.048, 0.062), uCloudLit: C(1.7, 0.40, 0.12), uCover: 0.36, uFogDen: 0.00072, uHaze: 0.00010, uFogGain: 0.62, uRain: 1, uWet: 1, uLedRun: 1.6, uLed: C(1.2, 0.16, 0.05), uSunCol: C(4.6, 1.35, 0.42), amp: 1.9, sun: C(1, 0.36, 0.14), sunI: 5.6, env: 3.7, exposure: 1.3, sat: 1.08, contrast: 1.07, lift: C(0.000, 0.006, 0.014), gain: C(1.04, 1.0, 0.97), shafts: 0.4, bloom: 0.08 },
  moon: { uZen: C(0.020, 0.036, 0.070), uHor: C(0.090, 0.135, 0.190), uHorSun: C(0.34, 0.36, 0.42), uCloudDark: C(0.026, 0.036, 0.054), uCloudLit: C(0.52, 0.60, 0.76), uCover: 0.60, uFogDen: 0.0017, uHaze: 0.00022, uFogGain: 0.8, uRain: 0, uWet: 0.35, uLedRun: 0.4, uLed: C(0.1, 0.9, 0.8), uSunCol: C(1.5, 1.8, 2.4), amp: 0.9, sun: C(0.66, 0.78, 1), sunI: 3.1, env: 3.0, exposure: 1.45, sat: 1.06, contrast: 1.05, lift: C(0.000, 0.004, 0.012), gain: C(1.0, 1.0, 1.02), shafts: 0.12, bloom: 0.08 },
  noon: { uZen: C(0.085, 0.20, 0.43), uHor: C(0.47, 0.60, 0.72), uHorSun: C(1.5, 1.25, 0.92), uCloudDark: C(0.34, 0.41, 0.50), uCloudLit: C(1.55, 1.48, 1.36), uCover: 0.60, uFogDen: 0.00012, uHaze: 0.00009, uFogGain: 1, uRain: 0, uWet: 0, uLedRun: 0.4, uLed: C(0.1, 0.9, 0.8), uSunCol: C(9, 8, 6.4), amp: 0.9, sun: C(1, 0.92, 0.80), sunI: 5.2, env: 1.5, exposure: 0.86, sat: 1.08, contrast: 1.05, lift: C(0, 0.002, 0.006), gain: C(1.02, 1, 0.98), shafts: 0.12, bloom: 0.035 },
  dusk: { uZen: C(0.050, 0.070, 0.150), uHor: C(0.38, 0.32, 0.33), uHorSun: C(2.3, 0.95, 0.36), uCloudDark: C(0.078, 0.075, 0.105), uCloudLit: C(1.8, 0.74, 0.40), uCover: 0.47, uFogDen: 0.00075, uHaze: 0.00012, uFogGain: 0.85, uRain: 0, uWet: 0.4, uLedRun: 0.4, uLed: C(1.0, 0.55, 0.12), uSunCol: C(6.6, 3.5, 1.6), amp: 0.42, sun: C(1, 0.66, 0.42), sunI: 5.0, env: 2.5, exposure: 1.0, sat: 1.08, contrast: 1.07, lift: C(0.004, 0.004, 0.012), gain: C(1.03, 1.0, 0.97), shafts: 0.5, bloom: 0.06 },
  calm: { uZen: C(0.050, 0.095, 0.185), uHor: C(0.23, 0.31, 0.40), uHorSun: C(1.35, 0.50, 0.24), uCloudDark: C(0.045, 0.062, 0.100), uCloudLit: C(1.0, 0.40, 0.25), uCover: 0.56, uFogDen: 0.0007, uHaze: 0.00010, uFogGain: 0.9, uRain: 0, uWet: 0.95, uLedRun: 0.4, uLed: C(0.1, 0.9, 0.8), uSunCol: C(2.0, 0.90, 0.50), amp: 0.9, sun: C(1, 0.60, 0.40), sunI: 1.9, env: 2.3, exposure: 0.98, sat: 1.1, contrast: 1.07, lift: C(0.000, 0.004, 0.012), gain: C(1.0, 1.0, 1.03), shafts: 0.4, bloom: 0.08 },
};
export const cur = {}; for (const k in LOOKS.storm) { const v = LOOKS.storm[k]; cur[k] = v.isColor ? v.clone() : v; }
export function blendLook(a, b, t) { const A = LOOKS[a], B = LOOKS[b]; for (const k in cur) cur[k].isColor ? cur[k].copy(A[k]).lerp(B[k], t) : (cur[k] = lerp(A[k], B[k], t)); }
export function applyLook(sun, scene, g) {
  for (const k in cur) if (U[k]) cur[k].isColor ? U[k].value.copy(cur[k]) : (U[k].value = cur[k]);
  W.uAmp.value = cur.amp; sun.color.copy(cur.sun); sun.intensity = cur.sunI; scene.environmentIntensity = cur.env;
  for (const k of ['exposure', 'sat', 'contrast', 'shafts', 'bloom']) g[k] = cur[k]; g.lift.copy(cur.lift); g.gain.copy(cur.gain);
}
