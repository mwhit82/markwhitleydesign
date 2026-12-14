'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  Euler,
  Color,
} from 'three';
import { characterParts, PIVOTS, type CharacterKind, type RigPart, type Joint } from './character-model';
import { heightAt, specialistPost, type Game, type Actor, type Elf } from './simulation';
import type { Shape } from './models';
const shapes: Shape[] = ['box', 'cone', 'cylinder', 'sphere', 'rock'];
const noop = () => {};
type Figure = Actor & {
  id: number;
  kind: CharacterKind;
  hp?: number;
  maxHp?: number;
  cargo?: Elf['cargo'];
  tool?: string;
};
const templates = new Map<string, RigPart[]>();
export default function Characters({
  g,
  paused,
  reduced,
  speed,
}: {
  g: Game;
  paused: boolean;
  reduced: boolean;
  speed: number;
}) {
  const refs = useRef<Partial<Record<Shape, InstancedMesh>>>({});
  const clock = useRef(0);
  const previous = useRef(
    new Map<
      number,
      {
        x: number;
        z: number;
        heading: number;
        hp: number;
        hit: number;
        figure: Figure;
        missing: number;
        stride: number;
        walk: number;
        work: number;
        strike: number;
        carry: number;
        turn: number;
      }
    >(),
  );
  const geometries = useMemo(
    () => [
      new BoxGeometry(),
      new ConeGeometry(0.5, 1, 8),
      new CylinderGeometry(0.5, 0.5, 1, 8),
      new SphereGeometry(0.5, 8, 6),
      new IcosahedronGeometry(0.5, 0),
    ],
    [],
  );
  useEffect(() => () => geometries.forEach((x) => x.dispose()), [geometries]);
  const matrix = useMemo(() => new Matrix4(), []),
    root = useMemo(() => new Matrix4(), []),
    joint = useMemo(() => new Matrix4(), []),
    local = useMemo(() => new Matrix4(), []),
    q = useMemo(() => new Quaternion(), []),
    p = useMemo(() => new Vector3(), []),
    scale = useMemo(() => new Vector3(), []),
    euler = useMemo(() => new Euler(), []),
    color = useMemo(() => new Color(), []);
  useFrame((_, dt) => {
    if (!paused) clock.current += Math.min(dt, 0.1) * Math.min(1.65, Math.sqrt(speed));
    const time = clock.current;
    const figures: Figure[] = [
      ...g.village.families.flatMap((f) => {
        const site = g.buildings.find((b) => b.id === f.target);
        const riding =
          site && f.state === 'playing' && ['rink', 'carousel', 'railway', 'sled', 'parade'].includes(site.kind);
        const angle = f.id + (reduced ? 0 : time * 1.7);
        const playing = site && f.state === 'playing';
        const x = riding ? site.x + 1 + Math.cos(angle) * 0.8 : playing ? site.x + 0.25 : f.x,
          z = riding ? site.z + 1 + Math.sin(angle) * 0.8 : playing ? site.z + 1.87 : f.z;
        return [
          { ...f, x, z, kind: 'guest' as const },
          { ...f, x: x + 0.42, z: z + 0.26, id: -f.id, kind: 'child' as const },
        ];
      }),
      ...g.elves.map((e) => ({
        ...e,
        kind: 'elf' as const,
        tool:
          e.assignment?.type === 'harvest'
            ? g.buildings.find((b) => b.id === e.assignment?.buildingId)?.kind === 'lumber'
              ? 'chop'
              : 'mine'
            : e.assignment?.type === 'build'
              ? 'build'
              : '',
      })),
      ...(g.phase === 'day'
        ? g.village.book.hired.map((i): Figure => ({
            ...specialistPost(g, i),
            id: -10000000 - i,
            kind: 'elf',
            path: [],
            activity: i === 0 ? 'build' : i === 3 ? 'craft' : 'cast',
            tool: i === 0 ? 'build' : '',
          }))
        : []),
      ...g.troops,
      ...g.enemies.map((e) => ({ ...e, kind: e.clan })),
      ...(g.santa.recovering <= 0 ? [{ ...g.santa, id: -1, kind: 'santa' as const }] : []),
    ];
    const alive = new Set(figures.map((a) => a.id));
    for (const [id, old] of previous.current) {
      if (alive.has(id)) continue;
      if (!paused) old.missing += dt;
      if (old.missing > 0.55 || reduced) {
        previous.current.delete(id);
        continue;
      }
      figures.push(old.figure);
    }
    const counts: Record<string, number> = { box: 0, cone: 0, cylinder: 0, sphere: 0, rock: 0 };
    for (const a of figures) {
      let old = previous.current.get(a.id);
      if (!old) {
        old = {
          x: a.x,
          z: a.z,
          heading: a.heading ?? 0,
          hp: a.hp ?? 1,
          hit: 0,
          figure: a,
          missing: 0,
          stride: 0,
          walk: 0,
          work: 0,
          strike: 0,
          carry: 0,
          turn: 0,
        };
        previous.current.set(a.id, old);
      }
      if (alive.has(a.id)) {
        old.figure = a;
        old.missing = 0;
      }
      if ((a.hp ?? 1) < old.hp) old.hit = 0.24;
      old.hp = a.hp ?? 1;
      if (!paused) old.hit = Math.max(0, old.hit - dt);
      const f = 1 - Math.exp(-dt * 23);
      const distance = Math.hypot(a.x - old.x, a.z - old.z) * f;
      const guest = a.kind === 'guest' || a.kind === 'child';
      const aim = guest && distance > 0.001 ? Math.atan2(a.x - old.x, a.z - old.z) : (a.heading ?? old.heading);
      old.x += (a.x - old.x) * f;
      old.z += (a.z - old.z) * f;
      const delta = Math.atan2(Math.sin(aim - old.heading), Math.cos(aim - old.heading));
      const blend = 1 - Math.exp(-dt * 10);
      old.heading += delta * (1 - Math.exp(-dt * 13));
      old.turn += (Math.max(-0.45, Math.min(0.45, delta)) - old.turn) * blend;
      const walking = (guest && distance > 0.001) || a.activity === 'walk' || a.activity === 'carry',
        working = ['chop', 'mine', 'build', 'saw', 'craft'].includes(a.activity ?? ''),
        attack = a.activity === 'attack' || a.activity === 'cast',
        carrying = !!a.cargo && Object.values(a.cargo).some((n) => n > 0),
        witch = a.kind === 'witch',
        zombie = a.kind === 'zombie';
      const motion = reduced ? 0 : 1;
      old.walk += (Number(walking) - old.walk) * blend;
      old.work += (Number(working) - old.work) * blend;
      old.strike += (Number(attack) - old.strike) * blend;
      old.carry += (Number(carrying) - old.carry) * blend;
      const cadence = a.kind === 'child' ? 12 : a.kind === 'elf' ? 8.9 : zombie ? 6.1 : 7.4;
      old.stride += Math.min(distance * cadence, dt * 16);
      const swing = Math.sin(old.stride) * old.walk,
        lift = Math.cos(old.stride) * old.walk;
      const phase = time * (a.kind === 'santa' ? 5.6 : 6.9) + a.id * 0.7;
      const breath = Math.sin(time * 2.55 + a.id * 1.31);
      const glance = Math.sin(time * 1.19 + a.id) * Math.pow(Math.max(0, Math.cos(time * 0.82 + a.id)), 2);
      const stroke = Math.pow((Math.sin(phase) + 1) * 0.5, 2) * old.work;
      const bob = motion * (0.033 * Math.abs(lift) + 0.009 * breath - 0.031 * stroke);
      const size =
        a.kind === 'king'
          ? 1.65
          : a.kind === 'child'
            ? 0.58
            : a.kind === 'guest'
              ? 0.86
              : a.kind === 'bear'
                ? 1.36
                : a.kind === 'elf'
                  ? 0.89
                  : 1.1;
      root.compose(
        p.set(old.x, heightAt(old.x, old.z) + (witch ? 1.35 + Math.sin(time * 2 + a.id) * 0.14 : 0) + bob, old.z),
        q.setFromEuler(
          euler.set(
            zombie ? 0.17 : motion * (0.048 * old.walk + 0.077 * stroke - 0.045 * old.carry),
            old.heading,
            old.missing
              ? old.missing * 2.4
              : old.hit
                ? -0.12
                : witch && walking
                  ? Math.sin(phase * 0.3) * 0.07
                  : motion * (0.033 * swing - 0.072 * old.turn + 0.01 * breath),
            'YXZ',
          ),
        ),
        scale.set(size, size, size),
      );
      const key = a.kind + ':' + (a.tool ?? '');
      if (!templates.has(key)) templates.set(key, characterParts(a.kind, a.tool));
      for (const part of templates.get(key)!) {
        if (part.joint === 'cargo' && !carrying) continue;
        if (part.joint === 'tool' && !working) continue;
        const mesh = refs.current[part.shape];
        if (!mesh) continue;
        const idx = counts[part.shape]++;
        if (idx >= 6000) continue;
        const side = part.joint.startsWith('left') ? -1 : 1;
        const leg = part.joint.endsWith('Leg') || part.joint.endsWith('Knee');
        const arm = part.joint.endsWith('Arm') || part.joint.endsWith('Elbow') || part.joint === 'tool';
        const parent: Joint = leg
          ? side < 0
            ? 'leftLeg'
            : 'rightLeg'
          : arm
            ? side < 0
              ? 'leftArm'
              : 'rightArm'
            : part.joint;
        const pivot = PIVOTS[parent];
        let angle = 0,
          yaw = 0,
          roll = 0;
        if (leg) angle = witch ? -0.7 : side * swing * 0.51 - 0.09 * old.walk;
        if (arm) {
          const wave =
            a.kind === 'santa' && side === -1 && !walking && !attack
              ? Math.pow(Math.max(0, Math.sin(0.8 * time)), 10)
              : 0;
          angle = zombie
            ? -1.4
            : -0.08 -
              0.39 * swing * side * (1 - old.carry) -
              0.55 * old.carry -
              (side > 0 ? 1 : 0.42) * (0.38 * old.work + stroke) -
              old.strike * (1.12 + 0.34 * Math.cos(phase * 1.6)) +
              0.037 * breath -
              wave * 1.48;
          roll = side * (0.1 + 0.055 * old.walk + wave * (0.44 + 0.17 * Math.sin(phase * 1.7)));
        }
        if (parent === 'head') {
          yaw = 0.47 * glance * (1 - old.walk) + 0.51 * old.turn + 0.05 * swing;
          angle = 0.077 * old.carry + 0.114 * old.work - 0.064 * old.strike + 0.024 * breath;
          roll = -0.06 * swing + 0.076 * glance;
        }
        if (parent === 'body') yaw = -0.092 * swing + 0.08 * stroke;
        if (parent === 'cargo') roll = -0.022 * swing;
        const amount = reduced ? 0.35 : 1;
        joint.makeTranslation(...pivot);
        joint.multiply(local.makeRotationFromEuler(euler.set(angle * amount, yaw * motion, roll * motion, 'YXZ')));
        joint.multiply(local.makeTranslation(-pivot[0], -pivot[1], -pivot[2]));
        if (part.joint.endsWith('Knee') || part.joint.endsWith('Elbow') || part.joint === 'tool') {
          const hinge =
            PIVOTS[leg ? (side < 0 ? 'leftKnee' : 'rightKnee') : side < 0 ? 'leftElbow' : 'rightElbow'];
          const bend = leg
            ? 0.09 + 0.71 * Math.max(0, -side * lift)
            : -0.28 - 0.68 * old.carry - 0.44 * old.work - 0.26 * old.strike - 0.16 * Math.max(0, swing * side);
          joint.multiply(local.makeTranslation(...hinge));
          joint.multiply(local.makeRotationX(bend * amount));
          joint.multiply(local.makeTranslation(-hinge[0], -hinge[1], -hinge[2]));
        }
        local.compose(
          p.set(
            part.x,
            part.y,
            part.z + (part.joint === 'barrel' && attack ? -0.16 * Math.abs(Math.sin(phase * 2)) : 0),
          ),
          q.setFromEuler(euler.set(part.rx, part.ry, part.rz, 'XYZ')),
          scale.set(part.w, part.h, part.d),
        );
        matrix.copy(root).multiply(joint).multiply(local);
        mesh.setMatrixAt(idx, matrix);
        const tint =
          a.kind === 'elf' && part.color === '#35896d'
            ? a.id <= -10000000
              ? ['#e99f33', '#254e93', '#c83e68', '#885334'][-a.id - 10000000]
              : ['#348a62', '#218076', '#2c6782', '#b04043'][a.id % 4]
            : a.kind === 'guest' && part.color === '#994668'
              ? ['#9c3865', '#354f84', '#23937a', '#a04134'][a.id % 4]
              : part.color;
        mesh.setColorAt(idx, color.set(old.hit ? '#fff3cd' : tint));
      }
    }
    for (const shape of shapes) {
      const mesh = refs.current[shape];
      if (mesh) {
        mesh.count = Math.min(counts[shape], 6000);
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  });
  return (
    <>
      {shapes.map((shape, i) => (
        <instancedMesh
          key={shape}
          ref={(node) => {
            if (node) refs.current[shape] = node;
          }}
          args={[geometries[i], undefined, 6000]}
          frustumCulled={false}
          castShadow={!reduced}
          raycast={noop}
        >
          <meshStandardMaterial roughness={0.72} />
        </instancedMesh>
      ))}
    </>
  );
}
