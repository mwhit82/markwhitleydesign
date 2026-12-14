import { useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { Vector3 } from 'three';
import { heightAt, type Troop } from './simulation';

/** Capture shift-drag before OrbitControls starts panning. Screen-space
 * projection keeps the marquee accurate at any zoom or camera heading. */
export function SquadSelection({ troops, onSelect }: { troops: Troop[]; onSelect: (ids: number[]) => void }) {
  const { camera, gl } = useThree();
  const latest = useRef({ troops, onSelect });
  useEffect(() => {
    latest.current = { troops, onSelect };
  }, [troops, onSelect]);
  useEffect(() => {
    const canvas = gl.domElement;
    let start: PointerEvent | undefined;
    const box = document.createElement('div');
    box.style.cssText =
      'position:fixed;pointer-events:none;border:1px solid #fff2bb;background:#ffde7529;z-index:100';
    function press(e: PointerEvent) {
      if (e.button !== 0 || !e.shiftKey || e.pointerType !== 'mouse') return;
      e.stopImmediatePropagation();
      start = e;
      canvas.setPointerCapture(e.pointerId);
      document.body.appendChild(box);
      move(e);
    }
    function move(e: PointerEvent) {
      if (!start || e.pointerId !== start.pointerId) return;
      e.stopImmediatePropagation();
      Object.assign(box.style, {
        left: Math.min(start.clientX, e.clientX) + 'px',
        top: Math.min(start.clientY, e.clientY) + 'px',
        width: Math.abs(e.clientX - start.clientX) + 'px',
        height: Math.abs(e.clientY - start.clientY) + 'px',
      });
    }
    function release(e: PointerEvent) {
      if (!start || e.pointerId !== start.pointerId) return;
      move(e);
      start = undefined;
      canvas.releasePointerCapture(e.pointerId);
      const r = box.getBoundingClientRect(),
        c = canvas.getBoundingClientRect();
      box.remove();
      if (e.type === 'pointercancel') return;
      latest.current.onSelect(
        latest.current.troops
          .filter((t) => {
            const p = new Vector3(t.x, heightAt(t.x, t.z) + 0.9, t.z).project(camera);
            const x = c.left + ((p.x + 1) * c.width) / 2,
              y = c.top + ((1 - p.y) * c.height) / 2;
            return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
          })
          .map((t) => t.id),
      );
    }
    canvas.addEventListener('pointerdown', press, true);
    canvas.addEventListener('pointermove', move, true);
    canvas.addEventListener('pointerup', release, true);
    canvas.addEventListener('pointercancel', release, true);
    return () => {
      box.remove();
      canvas.removeEventListener('pointerdown', press, true);
      canvas.removeEventListener('pointermove', move, true);
      canvas.removeEventListener('pointerup', release, true);
      canvas.removeEventListener('pointercancel', release, true);
    };
  }, [gl, camera]);
  return null;
}
