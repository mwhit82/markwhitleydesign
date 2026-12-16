"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import type { RallyWorld } from "./world";
import { HudIcon } from "../rally-core/ui";
import styles from "../rally-core/rally.module.css";
import type { Command } from "./drive-input";

export function DrivePad({ world }: { world: RallyWorld }) {
  const input = world.driveInput;
  const pad = useRef<HTMLDivElement>(null);
  const bounds = useRef<DOMRect | null>(null);
  const [held, setHeld] = useState({ steer: 0, go: false, brake: false });
  const sync = useCallback(() => {
    const { steer, go, brake } = input;
    setHeld((old) =>
      old.steer === steer && old.go === go && old.brake === brake
        ? old
        : { steer, go, brake },
    );
  }, [input]);
  useEffect(() => {
    const missed = new Set<number>();
    // A finger can leave a button or lose capture during a display change.
    // Listen for the real release even if it lands outside our controls.
    const release = (event: globalThis.PointerEvent) => {
      missed.delete(event.pointerId);
      input.release(event.pointerId);
      sync();
    };
    // Route moves by contact ID even after capture is lost. A touch that
    // started on the road can slide onto the pad without lifting the thumb.
    const invalidate = () => {
      bounds.current = null;
    };
    const watch = (event: globalThis.PointerEvent) => {
      if (
        event.pointerType === "touch" &&
        event.target instanceof HTMLCanvasElement &&
        pad.current?.closest("[data-mode]")?.contains(event.target)
      ) {
        missed.add(event.pointerId);
        bounds.current = null;
      }
    };
    const move = (event: globalThis.PointerEvent) => {
      const id = event.pointerId;
      if (!pad.current || (!missed.has(id) && !input.steering(id))) return;
      bounds.current ??= pad.current.getBoundingClientRect();
      const { left, right, top, bottom } = bounds.current;
      const x = event.clientX;
      const offset = x - (left + right) / 2;
      const direction = offset < 0 ? "left" : "right";
      if (missed.has(id)) {
        if (x < left || x > right || event.clientY < top || event.clientY > bottom)
          return;
        missed.delete(id);
        world.touchActive = true;
        input.press(id, direction);
        sync();
      } else if (Math.abs(offset) >= 4) {
        const previous = input.steer;
        input.slide(id, direction);
        if (input.steer !== previous) sync();
      }
    };
    window.addEventListener("resize", invalidate);
    window.addEventListener("pointerdown", watch, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener("resize", invalidate);
      window.removeEventListener("pointerdown", watch, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      input.reset();
    };
  }, [input, sync, world]);
  function begin(e: PointerEvent<HTMLElement>, action: Command) {
    e.preventDefault();
    if (e.pointerType === "touch") world.touchActive = true;
    input.press(e.pointerId, action);
    sync();
    // Capture can fail if the pointer has already left the document. The
    // window listeners still handle releases when capture is unavailable.
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  }
  const turn = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    bounds.current = rect;
    begin(e, e.clientX < rect.left + rect.width / 2 ? "left" : "right");
  };
  return (
    <div
      className={styles.touchControls}
      aria-label="Touch driving controls"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className={styles.steeringPad}
        data-driving-control="true"
        data-turn-pad="true"
        onPointerDown={turn}
        ref={pad}
      >
        <button
          type="button"
          aria-label="Steer left"
          data-driving-control="true"
          data-held={held.steer === -1 || undefined}
        >
          <HudIcon name="left" />
        </button>
        <button
          type="button"
          aria-label="Steer right"
          data-driving-control="true"
          data-held={held.steer === 1 || undefined}
        >
          <HudIcon name="right" />
        </button>
      </div>
      <div className={styles.pedalPad}>
        <button
          type="button"
          aria-label="Brake"
          data-driving-control="true"
          data-held={held.brake || undefined}
          onPointerDown={(e) => begin(e, "brake")}
        >
          Brake
        </button>
        <button
          type="button"
          aria-label="Accelerate"
          data-driving-control="true"
          data-held={held.go || undefined}
          onPointerDown={(e) => begin(e, "go")}
        >
          Go
        </button>
      </div>
    </div>
  );
}
