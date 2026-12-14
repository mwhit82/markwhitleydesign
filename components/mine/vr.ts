import * as T from 'three';
import { letGo, trace, type Palms } from '../../lib/mine/arms';
import {
  looks,
  handSurface,
  type Input,
  clamp,
  gear,
  idle,
  objective,
  pursuing,
  shelf,
  stock,
  inShop,
  quote,
  capacity,
} from '../../lib/mine/simulation';
import type { Session } from './session';

// The headset owns the view. Translate its reference frame, never the eyes.
export function headset(gl: T.WebGLRenderer, camera: T.Camera, s: Session) {
  const rig = new T.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!,
    map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const display = new T.Mesh(
    new T.PlaneGeometry(1.25, 0.176),
    new T.MeshBasicMaterial({ map, transparent: true, depthTest: false, depthWrite: false }),
  );
  display.renderOrder = 99;
  const hands = [-1, 1].map(
    () =>
      new T.Mesh(new T.SphereGeometry(0.075, 12, 8), new T.MeshStandardMaterial({ color: '#ffde40' })),
  );
  const tool = new T.Group();
  hands[1].add(tool);
  const shaft = new T.Mesh(
    new T.CylinderGeometry(0.015, 0.016, 0.44),
    new T.MeshStandardMaterial({ color: '#9f672f' }),
  );
  const tip = new T.Mesh(new T.OctahedronGeometry(0.09), new T.MeshStandardMaterial());
  shaft.position.y = 0.1;
  tip.position.y = 0.32;
  tool.add(shaft, tip);
  const previous = new Map<XRInputSource, T.Vector3>();
  let held = new Set<string>(),
    drive = 0,
    side = 0,
    turn = 0,
    yaw = 0,
    reset = true,
    last = '',
    closed = false;
  let session: XRSession | undefined;
  const angles = new T.Euler(0, 0, 0, 'YXZ'),
    head = new T.Vector3(),
    q = new T.Quaternion(),
    v = new T.Vector3();
  const releaseTracking = () => {
    const g = s.g;
    if (g.arms.holds.some(Boolean)) g.vx = g.vy = g.vz = 0;
    letGo(g.arms);
    previous.clear();
    drive = side = 0;
    hands.forEach((hand) => (hand.visible = false));
  };
  const end = () => {
    session = undefined;
    s.xrInput = undefined;
    s.endVR = undefined;
    rig.remove(camera);
    rig.removeFromParent();
    releaseTracking();
    s.reset();
    if (!closed && s.panel === 'play') s.open('paused');
  };
  async function enter() {
    if (!navigator.xr || session) return;
    s.vrError = '';
    try {
      session = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'] });
      session.addEventListener('end', end, { once: true });
      if (closed) {
        await session.end();
        return;
      }
      gl.xr.setReferenceSpaceType('local-floor');
      gl.xr.setFramebufferScaleFactor(0.85);
      await gl.xr.setSession(session);
      if (!session || closed) return;
      reset = true;
      held.clear();
      drive = side = turn = 0;
      s.xrInput = { ...idle };
      s.open('play');
      s.endVR = () => {
        void session?.end().catch(() => {});
      };
      rig.add(camera, display, ...hands);
      s.audio.open();
    } catch {
      if (session) await session.end().catch(() => {});
      s.vrError = 'VR unavailable. Check headset permissions and floor tracking.';
      s.refresh();
    }
  }
  function read(d: number) {
    const space = gl.xr.getReferenceSpace(),
      frame = gl.xr.getFrame();
    if (!session || !s.xrInput) return;
    const input: Input = { ...idle };
    s.xrInput = input;
    const pose = space && frame?.getViewerPose(space);
    if (!space || !pose || session.visibilityState !== 'visible') {
      releaseTracking();
      return;
    }
    const g = s.g;
    head.copy(pose.transform.position);
    q.copy(pose.transform.orientation);
    angles.setFromQuaternion(q, 'YXZ');
    if (reset) {
      yaw = g.yaw + angles.y;
      reset = false;
    }
    const palms: Palms = [null, null];
    input.palms = palms;
    const next = new Set<string>();
    drive *= Math.exp(-d * 4.8);
    side *= Math.exp(-d * 4.8);
    hands.forEach((h) => (h.visible = false));
    let snap = 0,
      down = 0;
    let skipContact = false;
    const sources = new Set(session.inputSources);
    for (const source of previous.keys()) if (!sources.has(source)) previous.delete(source);
    for (const source of sources) {
      const pad = source.gamepad,
        grip = source.gripSpace && frame.getPose(source.gripSpace, space);
      if (!pad || !grip) {
        previous.delete(source);
        continue;
      }
      const right = source.handedness === 'right',
        hand = hands[right ? 1 : 0];
      hand.visible = true;
      hand.material.color.set(looks[s.save.skin].color);
      hand.position.copy(grip.transform.position);
      hand.quaternion.copy(grip.transform.orientation);
      const pressed = (i: number) => !!pad.buttons[i]?.pressed;
      const edge = (i: number) => {
        if (!pressed(i)) return false;
        const id = source.handedness + i;
        next.add(id);
        return !held.has(id);
      };
      if (right) {
        input.mine = pressed(0);
        input.jump = pressed(4);
        if (edge(5)) {
          s.travel();
          skipContact = true;
          reset = true;
        }
        snap = pad.axes[2] || 0;
      } else {
        if (edge(0)) s.equip();
        if (edge(5)) s.scan();
        input.use = edge(4);
        input.slide = pressed(3);
      }
      // Grip to plant a hand, sweep back to push off, release to recover.
      // Work in tracking space so the rig's own motion cannot feed back.
      const old = previous.get(source);
      const continuous = d > 0 && d < 0.065 && (!old || old.distanceTo(hand.position) < 0.28);
      if (continuous && !(right && input.mine)) {
        // Extend the virtual arms relative to the headset, without requiring
        // players to reach their real floor or take a step towards a wall.
        v.subVectors(hand.position, head).applyAxisAngle(T.Object3D.DEFAULT_UP, -yaw);
        const reach = Math.min(1.65, 1.42 / Math.max(0.01, Math.hypot(v.x, v.z)));
        palms[right ? 1 : 0] = {
          x: v.x * reach,
          z: -v.z * reach,
          y: head.y + v.y * (v.y < 0 ? 2.05 : 1.25),
          grip: pressed(1),
        };
      }
      if (old && pressed(1) && continuous) {
        v.subVectors(old, hand.position).applyAxisAngle(T.Object3D.DEFAULT_UP, -angles.y);
        if (v.length() < 0.28) {
          drive = clamp(drive - v.z * 3.4, -1, 1);
          side = clamp(side + v.x * 3.4, -1, 1);
          if (v.y / d > 1.2) down++;
        }
      }
      if (old) old.copy(hand.position);
      else previous.set(source, hand.position.clone());
    }
    if (Math.abs(snap) > 0.7 && !turn) {
      turn = Math.sign(snap);
      yaw += (turn * Math.PI) / 6;
      skipContact = true;
    }
    if (Math.abs(snap) < 0.3) turn = 0;
    if (reset) {
      yaw = g.yaw + angles.y;
      reset = false;
    }
    g.yaw = yaw - angles.y;
    g.pitch = -angles.x;
    if (skipContact) {
      releaseTracking();
      delete input.palms;
    }
    // Do not apply the free-space paddle impulse on top of a planted hand.
    if (g.arms.holds.some(Boolean) || g.arms.carry > 0) {
      drive = side = down = 0;
    }
    input.forward = drive;
    input.right = side;
    input.jump ||= down === 2;
    input.slide ||= head.y < 1.03;
    held = next;
  }
  function draw(root: T.Group, foreground: T.Group) {
    if (!session || !s.xrInput) return;
    if (rig.parent !== root) root.add(rig);
    foreground.visible = false;
    const g = s.g;
    yaw = g.yaw + angles.y;
    rig.rotation.y = -yaw;
    v.set(head.x, 0, head.z).applyQuaternion(rig.quaternion);
    rig.position.set(g.x - v.x, g.y, -g.z - v.z);
    rig.updateMatrixWorld(true);
    const palms = s.xrInput.palms;
    for (const i of [0, 1] as const) {
      const p = palms?.[i],
        hand = hands[i],
        anchor = g.arms.holds[i]?.anchor;
      if (!hand.visible || !p) continue;
      const hit = anchor ?? trace(g, p, (point) => handSurface(g, point));
      if (hit) v.set(hit.x, hit.y, -hit.z);
      else v.set(g.x + p.x, g.y + p.y, -g.z - p.z);
      hand.position.copy(rig.worldToLocal(v));
      hand.material.emissive.set(anchor ? '#279b78' : hit ? '#79561f' : '#000000');
      hand.scale.setScalar(anchor ? 1.35 : 1);
    }
    tool.visible = !g.arms.holds[1];
    display.position.set(0, -0.47, -1.55).applyQuaternion(q).add(head);
    display.quaternion.copy(q);
    tool.rotation.x = -0.6 - g.swing * 2;
    tip.scale.set(g.tool === 0 ? 2.4 : 0.65, g.tool === 1 ? 1.9 : 0.7, 0.75);
    tip.material.color.set(['#dcb685', '#887bed', '#83ecff', '#ffde49'][g.tool]);
    const j = shelf(g),
      w = pursuing(g),
      target = objective(g);
    const relative = Math.atan2(target.x - g.x, target.z - g.z) - g.yaw;
    const arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
      ((Math.round((relative * 4) / Math.PI) % 8) + 8) % 8
    ];
    const hint =
      j >= 0
        ? 'X · ' + stock[j].name + ' · ' + stock[j].price + ' cr'
        : inShop(g)
          ? 'X · Sell ' + quote(g) + ' cr    B · Return'
          : w
            ? ['Hide from the Warden', 'Ring the bell', 'Frost then bell'][w.kind]
            : g.ttl > 0
              ? g.msg
              : arrow +
                ' ' +
                target.label +
                '   ·   ' +
                Math.round(Math.hypot(target.x - g.x, target.z - g.z)) +
                ' m';
    const holding = g.arms.holds.some(Boolean);
    const line =
      (holding ? 'Holding' : gear[g.tool]) +
      '    ' +
      g.bag.length +
      '/' +
      capacity(g, s.save) +
      '    ' +
      s.save.cash +
      ' cr    ' +
      hint;
    if (last !== line) {
      last = line;
      ctx.clearRect(0, 0, 1024, 144);
      ctx.fillStyle = '#10131be0';
      ctx.fillRect(0, 0, 1024, 144);
      ctx.textAlign = 'center';
      ctx.font = 'bold 38px sans-serif';
      ctx.fillStyle = '#ffe869';
      ctx.fillText(line, 512, 56, 990);
      ctx.font = '29px sans-serif';
      ctx.fillStyle = 'white';
      ctx.fillText(
        holding
          ? 'Pull down to climb    Release mid-push to launch    Hold still to drop'
          : 'Grip + pull    A jump    Crouch to slide    Triggers: switch / use    B shop    Y scan',
        512,
        112,
        980,
      );
      map.needsUpdate = true;
    }
  }
  return {
    enter,
    read,
    draw,
    dispose() {
      closed = true;
      s.endVR?.();
      rig.removeFromParent();
      rig.remove(camera);
      for (const m of [...hands, shaft, tip, display]) {
        m.geometry.dispose();
        m.material.dispose();
      }
      map.dispose();
    },
  };
}
