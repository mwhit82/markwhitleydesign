import type { Part, Shape } from './models';
export type CharacterKind =
  | 'guest'
  | 'child'
  | 'bear'
  | 'mage'
  | 'bell'
  | 'rider'
  | 'engineer'
  | 'elf'
  | 'santa'
  | 'infantry'
  | 'ranger'
  | 'artillery'
  | 'pumpkin'
  | 'skeleton'
  | 'zombie'
  | 'witch'
  | 'king';
export type Joint =
  | 'leftKnee'
  | 'rightKnee'
  | 'leftElbow'
  | 'rightElbow'
  | 'body'
  | 'head'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'cargo'
  | 'tool'
  | 'barrel';
export type RigPart = Part & { joint: Joint; rx: number };
export const PIVOTS: Record<Joint, [number, number, number]> = {
  leftKnee: [-0.14, 0.245, 0],
  rightKnee: [0.14, 0.245, 0],
  leftElbow: [-0.29, 0.68, 0],
  rightElbow: [0.29, 0.68, 0],
  body: [0, 0, 0],
  head: [0, 1.08, 0],
  leftArm: [-0.29, 0.88, 0],
  rightArm: [0.29, 0.88, 0],
  leftLeg: [-0.14, 0.43, 0],
  rightLeg: [0.14, 0.43, 0],
  cargo: [0, 0.73, 0.4],
  tool: [0.29, 0.48, 0.15],
  barrel: [0, 0.85, 0],
};
/** Shared articulated toy geometry: portraits and the live instanced renderer. */
export function characterParts(kind: CharacterKind, tool = ''): RigPart[] {
  const v: RigPart[] = [];
  const put = (
    joint: Joint,
    shape: Shape,
    color: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) => {
    const p = PIVOTS[joint];
    v.push({ joint, shape, color, x: x + p[0], y: y + p[1], z: z + p[2], w, h, d, rx, ry, rz });
  };
  const santa = kind === 'santa',
    witch = kind === 'witch',
    zombie = kind === 'zombie',
    skeleton = kind === 'skeleton',
    pumpkin = kind === 'pumpkin' || kind === 'king';
  const coat =
    kind === 'guest'
      ? '#994668'
      : kind === 'child'
        ? '#efa338'
        : kind === 'bear'
          ? '#9d5933'
          : kind === 'mage'
            ? '#52b5df'
            : kind === 'bell'
              ? '#f5b434'
              : kind === 'rider'
                ? '#9a433e'
                : kind === 'engineer'
                  ? '#355079'
                  : santa
                    ? '#b83140'
                    : witch
                      ? '#694085'
                      : zombie
                        ? '#5b6351'
                        : skeleton
                          ? '#e1d7b7'
                          : pumpkin
                            ? '#5a463c'
                            : kind === 'ranger'
                              ? '#457f9c'
                              : kind === 'infantry'
                                ? '#b8433e'
                                : '#35896d';
  const skin = zombie ? '#88a77a' : witch ? '#b5c88a' : skeleton ? '#e1d7b7' : pumpkin ? '#db8230' : '#efc597';
  if (kind === 'artillery') {
    put('body', 'box', '#b74342', 0, 0.5, 0, 0.9, 0.45, 1.1);
    for (const x of [-0.5, 0.5])
      for (const z of [-0.4, 0.4]) {
        put('body', 'cylinder', '#354e4a', x, 0.3, z, 0.5, 0.17, 0.5, 0, 0, Math.PI / 2);
        put('body', 'sphere', '#e4bc68', x * 1.12, 0.3, z, 0.15, 0.15, 0.15);
      }
    put('barrel', 'cylinder', '#b4964f', 0, 0, 0.1, 0.35, 1.2, 0.35, Math.PI / 2);
    put('barrel', 'cylinder', '#384d49', 0, 0, 0.73, 0.25, 0.04, 0.25, Math.PI / 2);
    put('body', 'box', '#f6d886', 0, 0.6, 0.6, 0.1, 0.2, 0.08);
    return v;
  }
  for (const joint of ['leftLeg', 'rightLeg'] as const) {
    const knee = joint === 'leftLeg' ? 'leftKnee' : 'rightKnee';
    put(joint, 'cylinder', skeleton ? skin : '#33465a', 0, -0.09, 0, 0.166, 0.21, 0.17);
    put(knee, 'cylinder', skeleton ? skin : '#3c2b32', 0, -0.07, 0, 0.16, 0.215, 0.17);
    put(knee, 'sphere', skeleton ? skin : '#342933', 0, -0.163, 0.065, 0.216, 0.165, 0.35);
    if (!skeleton) put(knee, 'cylinder', '#955135', 0, -0.04, 0, 0.187, 0.05, 0.19);
  }
  put(
    'body',
    skeleton ? 'cylinder' : 'sphere',
    coat,
    0,
    0.715,
    0,
    skeleton ? 0.3 : santa ? 0.76 : 0.59,
    0.68,
    santa ? 0.69 : 0.48,
  );
  if (!skeleton) {
    put('body', 'sphere', coat, 0, 0.87, 0, 0.68, 0.32, 0.43);
    put('body', 'sphere', coat, 0, 0.49, 0, santa ? 0.76 : 0.636, 0.21, santa ? 0.65 : 0.51);
    put('body', 'sphere', santa ? '#fff5e2' : '#e8b551', 0, 1.01, 0, 0.5, 0.125, 0.435);
  }
  put(
    'body',
    'cylinder',
    santa ? '#eee7d5' : '#caa65e',
    0,
    0.59,
    0,
    santa ? 0.76 : 0.597,
    0.082,
    santa ? 0.68 : 0.49,
  );
  put('body', 'box', '#ffdd81', 0, 0.59, santa ? 0.348 : 0.255, 0.14, 0.12, 0.045);
  for (const y of [0.69, 0.83]) put('body', 'sphere', '#eacc79', 0, y, santa ? 0.34 : 0.245, 0.065, 0.065, 0.04);
  if (skeleton) for (const y of [0.65, 0.77, 0.89]) put('body', 'box', skin, 0, y, 0.13, 0.45, 0.045, 0.13);
  for (const joint of ['leftArm', 'rightArm'] as const) {
    const elbow = joint === 'leftArm' ? 'leftElbow' : 'rightElbow';
    put(joint, 'sphere', coat, 0, -0.081, 0, 0.21, 0.32, 0.213);
    put(elbow, 'sphere', coat, 0, -0.065, 0, 0.18, 0.255, 0.18);
    put(elbow, 'cylinder', santa ? '#fff4e4' : '#eabe73', 0, -0.142, 0, 0.191, 0.062, 0.19);
    put(elbow, 'sphere', santa ? '#472538' : skin, 0, -0.22, 0.012, 0.155, 0.185, 0.167);
  }
  put('head', 'sphere', skin, 0, 0.12, 0, pumpkin ? 0.65 : 0.43, pumpkin ? 0.57 : 0.43, 0.41);
  put('head', 'sphere', skin, 0, 0.08, 0.23, 0.12, 0.12, 0.12);
  for (const x of [-0.09, 0.09]) {
    put('head', 'sphere', pumpkin || witch ? '#ffe291' : '#253b3b', x, 0.16, 0.19, 0.065, 0.07, 0.04);
    put('head', 'box', '#554134', x, 0.23, 0.19, 0.1, 0.025, 0.035, 0, 0, x > 0 ? 0.1 : -0.1);
  }
  put('head', 'box', pumpkin ? '#ffdc79' : '#935c4d', 0, -0.02, 0.2, 0.15, 0.035, 0.03);
  if (!pumpkin && !witch && !skeleton && !zombie && kind !== 'bear') {
    for (const x of [-1, 1]) {
      put('head', 'sphere', '#e79479', 0.128 * x, 0.062, 0.145, 0.09, 0.062, 0.056);
      put('head', 'sphere', '#fffef5', 0.09 * x + 0.009, 0.17, 0.209, 0.022, 0.023, 0.015);
      put('head', 'sphere', santa ? '#fff7e1' : '#653724', 0.182 * x, 0.136, -0.061, 0.102, 0.246, 0.241);
      if (santa) put('head', 'sphere', '#fff8ec', 0.089 * x, 0.033, 0.245, 0.222, 0.093, 0.112, 0, 0, -0.25 * x);
    }
    put('head', 'sphere', santa ? '#fff0dd' : '#603424', 0, 0.174, -0.115, 0.423, 0.376, 0.26);
  }
  if (kind === 'elf' || kind === 'ranger')
    for (const x of [-0.25, 0.25]) put('head', 'cone', skin, x, 0.1, 0, 0.16, 0.23, 0.13, 0, 0, x > 0 ? -1 : 1);
  if (kind === 'guest' || kind === 'child' || kind === 'bear') {
    put('head', 'sphere', coat, 0, 0.29, 0, 0.53, 0.34, 0.52);
    for (const x of [-0.2, 0.2])
      put('head', 'sphere', kind === 'bear' ? coat : '#fff4e9', x, 0.34, 0, 0.19, 0.2, 0.2);
  } else if (santa) {
    put('head', 'sphere', '#fff1d9', 0, -0.02, 0.16, 0.41, 0.32, 0.22);
    put('head', 'sphere', '#c42138', 0, 0.376, -0.02, 0.563, 0.39, 0.517);
    put('head', 'sphere', '#ffefda', 0, 0.297, 0, 0.595, 0.147, 0.537);
    put('head', 'cone', '#c42138', 0.228, 0.45, -0.03, 0.293, 0.393, 0.343, 0, 0, -1.98);
    put('head', 'sphere', '#fff2db', 0.407, 0.34, -0.03, 0.16, 0.16, 0.16);
  } else if (witch) {
    put('head', 'cylinder', '#352b4d', 0, 0.36, 0, 0.9, 0.09, 0.9);
    put('head', 'cone', '#50315f', 0, 0.69, 0, 0.59, 0.66, 0.59, 0, 0, -0.16);
    put('head', 'box', '#ddbb68', 0, 0.43, 0.29, 0.13, 0.11, 0.04);
    put('body', 'cylinder', '#8f6746', 0, 0.46, 0, 0.09, 1.9, 0.09, Math.PI / 2);
    put('body', 'cone', '#b89b62', 0, 0.46, -1, 0.45, 0.65, 0.45, Math.PI / 2);
  } else if (kind === 'infantry') {
    put('head', 'cylinder', '#214a43', 0, 0.48, 0, 0.48, 0.42, 0.46);
    put('head', 'cylinder', '#e6c678', 0, 0.31, 0, 0.51, 0.06, 0.49);
    put('head', 'sphere', '#f8d775', 0, 0.49, 0.25, 0.1, 0.13, 0.06);
  } else if (!zombie && !skeleton && !pumpkin) {
    put('head', 'cone', kind === 'ranger' ? '#c9e3da' : '#377757', 0, 0.48, 0, 0.58, 0.46, 0.55);
    put('head', 'sphere', '#f2e5bb', 0, 0.73, 0, 0.13, 0.13, 0.13);
    put('head', 'sphere', '#a32d38', 0, 0.292, 0, 0.598, 0.132, 0.558);
  }
  if (kind === 'bell') put('leftArm', 'cone', '#ffcb53', 0, -0.44, 0.2, 0.38, 0.39, 0.38);
  if (kind === 'mage') put('rightArm', 'rock', '#96faff', 0, -0.2, 0.4, 0.32, 0.48, 0.32);
  if (kind === 'rider')
    for (const x of [-0.21, 0.21]) put('head', 'box', '#e2a068', x, 0.5, 0, 0.09, 0.63, 0.09, 0, 0, x);
  if (kind === 'engineer') put('head', 'cylinder', '#dfad39', 0, 0.33, 0, 0.72, 0.12, 0.72);
  if (santa || kind === 'elf' || kind === 'guest' || kind === 'child') {
    put('body', 'cylinder', santa ? '#fff4db' : '#d53535', 0, 1, 0, 0.54, 0.15, 0.5);
  }
  if (zombie) {
    put('head', 'box', '#414d40', -0.05, 0.3, -0.02, 0.4, 0.09, 0.35);
    put('body', 'box', '#8f524d', 0.15, 0.78, 0.23, 0.17, 0.12, 0.04);
  }
  if (pumpkin) {
    put('head', 'cylinder', '#70814b', 0, 0.46, 0, 0.1, 0.2, 0.1);
    for (const x of [-0.2, 0, 0.2]) put('head', 'box', '#b76327', x, 0.1, 0.22, 0.02, 0.34, 0.03);
  }
  if (kind === 'king')
    for (let i = 0; i < 5; i++)
      put('head', 'cone', '#f5c56c', Math.sin(i * 1.25) * 0.28, 0.62, Math.cos(i * 1.25) * 0.28, 0.13, 0.4, 0.13);
  if (santa || kind === 'infantry') {
    put('rightElbow', 'cylinder', santa ? '#d3af5b' : '#88764f', 0, -0.02, 0.02, 0.07, 1.2, 0.07);
    put('rightElbow', santa ? 'sphere' : 'cone', santa ? '#ffe89b' : '#cadbd6', 0, 0.62, 0.02, 0.19, 0.3, 0.19);
  }
  if (kind === 'ranger') put('rightArm', 'sphere', '#ecfaff', 0, -0.42, 0.12, 0.25, 0.25, 0.25);
  if (tool) {
    put('tool', 'cylinder', '#a57848', 0, 0, 0.12, 0.07, 0.7, 0.07);
    put(
      'tool',
      'box',
      tool === 'chop' ? '#b9d6d4' : '#849ba0',
      0.05,
      0.32,
      0.12,
      tool === 'mine' ? 0.48 : 0.28,
      0.15,
      0.13,
    );
  }
  // Cargo is hidden by the live rig when the elf is empty-handed.
  if (kind === 'elf') {
    put('cargo', 'box', '#b6834e', 0, 0, 0, 0.5, 0.39, 0.4);
    for (const x of [-0.18, 0.18]) put('cargo', 'box', '#e3ba72', x, 0, 0.21, 0.055, 0.39, 0.025);
  }
  return v;
}
