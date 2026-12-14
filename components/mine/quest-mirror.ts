import * as T from 'three';

// Render the dressed slime in isolation once for both eyes. Recursively drawing
// the cave from the XR array camera is expensive and loses the headset viewport.
export function questMirror() {
  const studio = new T.Scene();
  studio.background = new T.Color('#223552');
  const camera = new T.OrthographicCamera(-1.45, 1.45, 1.65, -1.65, 0.1, 10);
  camera.position.set(0, 0.22, 4);
  const key = new T.DirectionalLight('#fff5d6', 3.2);
  key.position.set(-2, 4, 3);
  studio.add(key, new T.HemisphereLight('#edffff', '#b9aeff', 1.6));
  const target = new T.WebGLRenderTarget(384, 448);
  const surface = new T.MeshBasicMaterial({ map: target.texture, toneMapped: false });
  let elapsed = 1;
  const pose = new T.Object3D();
  return {
    surface,
    update(gl: T.WebGLRenderer, avatar: T.Mesh, turn: number, d: number) {
      elapsed += d;
      if (elapsed < 1 / 30) return;
      elapsed = 0;
      const parent = avatar.parent!,
        previous = gl.getRenderTarget(),
        enabled = gl.xr.enabled;
      pose.position.copy(avatar.position);
      pose.quaternion.copy(avatar.quaternion);
      pose.scale.copy(avatar.scale);
      const visible = avatar.visible;
      try {
        gl.xr.enabled = false;
        studio.add(avatar);
        avatar.visible = true;
        avatar.position.set(0, 0, 0);
        avatar.rotation.set(0, Math.sin(turn) * 0.8, 0);
        avatar.scale.set(-1, pose.scale.y / 1.18, 1);
        gl.setRenderTarget(target);
        gl.render(studio, camera);
      } finally {
        gl.setRenderTarget(previous);
        gl.xr.enabled = enabled;
        parent.add(avatar);
        avatar.visible = visible;
        avatar.position.copy(pose.position);
        avatar.quaternion.copy(pose.quaternion);
        avatar.scale.copy(pose.scale);
      }
    },
    dispose() {
      target.dispose();
      surface.dispose();
    },
  };
}
