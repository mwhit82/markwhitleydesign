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
  const middle = useRef(0);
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
    // A finger can leave a button or lose capture during a display change.
    // Listen for the real release even if it lands outside our controls.
    const release = (event: globalThis.PointerEvent) => {
      input.release(event.pointerId);
      sync();
    };
    window.addEventListener("pointerup", release, true);
    window.addEventListener("pointercancel", release, true);
    return () => {
      window.removeEventListener("pointerup", release, true);
      window.removeEventListener("pointercancel", release, true);
      input.reset();
    };
  }, [input, sync]);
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
    middle.current = rect.left + rect.width / 2;
    begin(e, e.clientX < middle.current ? "left" : "right");
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    // Slight thumb drift at the seam shouldn't flicker between directions.
    if (!e.buttons || Math.abs(e.clientX - middle.current) < 5) return;
    const previous = input.steer;
    input.slide(e.pointerId, e.clientX < middle.current ? "left" : "right");
    if (input.steer !== previous) sync();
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
        onPointerMove={move}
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
