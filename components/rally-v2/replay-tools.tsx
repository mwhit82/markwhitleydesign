import { useEffect, useRef, useState } from "react";
import type { RallyWorld } from "./world";
import { cars, formatTime } from "../rally-core/data";
import { trackName, stagePoints } from "../rally-core/stages";
import { destination } from "../rally-core/destinations";
import s from "./seasons.module.css";

function download(file: File) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function ShareResult({ world }: { world: RallyWorld }) {
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 2200);
    return () => clearTimeout(timer);
  }, [message]);
  const run = world.resultReplay;
  if (!run) return null;
  async function share() {
    if (!run) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 608;
    const c = canvas.getContext("2d");
    if (!c) return;
    const title =
      destination(run.selection)?.name + " · " + trackName(run.selection);
    const text =
      title + " — " + formatTime(run.time) + " · " + cars[run.car].name;
    c.fillStyle = "#11121a";
    c.fillRect(0, 0, 1080, 608);
    const paint = c.createLinearGradient(0, 0, 1080, 608);
    paint.addColorStop(0, "#ffe000");
    paint.addColorStop(0.55, "#ffbf50");
    paint.addColorStop(1, "#a164ff");
    c.fillStyle = paint;
    c.fillRect(0, 585, 1080, 23);
    c.font = "italic 900 44px system-ui";
    c.fillText("POCKET RALLY   V2", 60, 90);
    c.fillStyle = "white";
    c.font = "700 48px system-ui";
    c.fillText(title, 60, 192, 950);
    c.font = "italic 900 157px system-ui";
    c.fillText(formatTime(run.time), 45, 376, 720);
    const path = stagePoints(run.selection);
    const xs = path.map((p) => p.x),
      zs = path.map((p) => p.z);
    const x = Math.min(...xs),
      z = Math.min(...zs),
      width = Math.max(...xs) - x,
      height = Math.max(...zs) - z;
    const scale = 202 / Math.max(width, height, 1);
    c.lineJoin = "round";
    c.lineCap = "round";
    c.strokeStyle = paint;
    c.lineWidth = 10;
    c.beginPath();
    for (const p of path)
      c.lineTo(
        899 + (p.x - x - width / 2) * scale,
        332 + (p.z - z - height / 2) * scale,
      );
    c.stroke();
    c.font = "700 37px system-ui";
    c.fillText(cars[run.car].name, 60, 465);
    c.font = "500 28px system-ui";
    c.fillStyle = "#cccada";
    c.fillText("markwhitley.design/playground/rally-v2", 60, 540);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve),
    );
    if (!blob) {
      setMessage("Could not create card");
      return;
    }
    const file = new File([blob], "rally-time.png", { type: "image/png" });
    const url = "https://www.markwhitley.design/playground/rally-v2";
    const payload = { files: [file], text, url };
    try {
      if (navigator.canShare?.(payload)) await navigator.share(payload);
      else if (navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file], text: text + " " + url });
      else {
        download(file);
        try {
          await navigator.clipboard.writeText(url);
          setMessage("Link copied");
        } catch {
          setMessage("Saved image");
        }
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") download(file);
    }
  }
  return (
    <button
      className={s.shareTime}
      onClick={share}
      aria-label="Share time"
      title="Share time"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M12 15V2m-5 5 5-5 5 5M6 10H3v11h18V10h-3" />
      </svg>
      {message && <span role="status">{message}</span>}
    </button>
  );
}

export function ReplayTools({
  world,
  clock,
}: {
  world: RallyWorld;
  clock: number;
}) {
  // HUD updates are throttled. Keep native scrubbing responsive between frames.
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (slider.current) slider.current.value = String(world.replayClock);
  }, [clock, world]);
  const transport = useRef<HTMLDivElement>(null);
  const [clipFile, setClipFile] = useState<File>();
  const moment = useRef(0);
  const release = useRef<(() => void) | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [recording, setRecording] = useState(false),
    [paused, setPaused] = useState(false),
    [error, setError] = useState(false);
  useEffect(() => {
    const panel = transport.current?.closest<HTMLElement>("[data-replay-view]");
    const game = panel?.parentElement;
    if (!panel || !game || paused || recording || clipFile || error) return;
    let timer: number;
    const reveal = (event?: Event) => {
      if (
        panel.dataset.idle &&
        event instanceof KeyboardEvent &&
        (event.key === "Enter" || event.key === " ")
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
      delete panel.dataset.idle;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (!panel.matches(":has(:active)")) panel.dataset.idle = "true";
      }, 3200);
    };
    const activity = [
      "pointerdown",
      "pointermove",
      "pointerup",
      "focusin",
      "keydown",
      "replayactivity",
    ];
    for (const event of activity) game.addEventListener(event, reveal, true);
    reveal();
    return () => {
      window.clearTimeout(timer);
      delete panel.dataset.idle;
      for (const event of activity)
        game.removeEventListener(event, reveal, true);
    };
  }, [paused, recording, clipFile, error]);
  useEffect(
    () => () => {
      const rec = recorder.current;
      if (rec) {
        rec.onstop = null;
        if (rec.state !== "inactive") rec.stop();
        release.current?.();
      }
    },
    [],
  );
  const run = world.resultReplay;
  if (!run) return null;
  const canvas = world.renderer.domElement;
  const type =
    typeof MediaRecorder !== "undefined" &&
    typeof canvas.captureStream === "function" &&
    ["video/mp4", "video/webm"].find((t) => MediaRecorder.isTypeSupported(t));
  function clip() {
    if (!type || !run) return;
    let stream: MediaStream | undefined;
    try {
      // Copy synchronously after WebGL draws, while the back buffer is valid.
      // The orthographic replay always centres the vehicle.
      const portrait = document.createElement("canvas");
      portrait.width = world.miniature.mobile ? 540 : 720;
      portrait.height = (portrait.width * 16) / 9;
      const ctx = portrait.getContext("2d", { alpha: false });
      if (!ctx) throw Error("Canvas unavailable");
      stream = portrait.captureStream(30);
      const engine = world.muted ? undefined : world.audio?.clipAudio();
      const stopTimer = { id: 0 };
      release.current = () => {
        window.clearTimeout(stopTimer.id);
        world.captureFrame = undefined;
        engine?.disconnect();
        stream?.getTracks().forEach((t) => t.stop());
        release.current = null;
      };
      if (engine?.track) stream.addTrack(engine.track);
      let next = performance.now();
      world.captureFrame = () => {
        const now = performance.now();
        if (now < next - 1) return;
        next = Math.max(now, next + 1000 / 30);
        const width = Math.min(canvas.width, (canvas.height * 9) / 16);
        const height = (width * 16) / 9;
        ctx.drawImage(
          canvas,
          (canvas.width - width) / 2,
          (canvas.height - height) / 2,
          width,
          height,
          0,
          0,
          portrait.width,
          portrait.height,
        );
      };
      const rec = new MediaRecorder(stream, {
        mimeType: type,
        videoBitsPerSecond: 4200000,
      });
      const parts: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      rec.onstop = () => {
        release.current?.();
        recorder.current = null;
        setRecording(false);
        if (parts.length) {
          const file = new File(
            parts,
            "rally-highlight." + type.split("/")[1],
            { type },
          );
          if (navigator.canShare?.({ files: [file] })) setClipFile(file);
          else download(file);
        } else setError(true);
      };
      const at = Math.max(
        0,
        world.director.moment(Math.max(0, moment.current - 1)) - 1.65,
      );
      world.seekReplay(Math.min(Math.max(0, run.time - 6), at));
      world.freezeReplay(false);
      setPaused(false);
      rec.start();
      recorder.current = rec;
      setRecording(true);
      stopTimer.id = window.setTimeout(() => {
        if (rec.state === "recording") rec.stop();
      }, 5500);
    } catch {
      release.current?.();
      stream?.getTracks().forEach((t) => t.stop());
      setError(true);
    }
  }
  return (
    <div ref={transport} className={s.transport}>
      <button
        disabled={recording}
        onClick={() => {
          world.freezeReplay(!paused);
          setPaused(!paused);
        }}
      >
        {paused ? "Play" : "Pause"}
      </button>
      <button
        disabled={recording}
        onClick={() => {
          setClipFile(undefined);
          world.seekReplay(
            Math.max(0, world.director.moment(moment.current++) - 1.65),
          );
          world.freezeReplay(false);
          setPaused(false);
        }}
      >
        Highlight
      </button>
      {type && (
        <button
          disabled={recording}
          onClick={async () => {
            if (!clipFile) {
              clip();
              return;
            }
            try {
              await navigator.share({
                files: [clipFile],
                url: "https://www.markwhitley.design/playground/rally-v2",
              });
              setClipFile(undefined);
            } catch (e) {
              if ((e as Error).name !== "AbortError") download(clipFile);
            }
          }}
          title="Save a vertical highlight with engine audio when sound is on"
        >
          {recording
            ? "Recording…"
            : clipFile
              ? "Share clip"
              : error
                ? "Retry clip"
                : typeof navigator.share === "function"
                  ? "Make clip"
                  : "Save clip"}
        </button>
      )}
      <input
        aria-label="Replay position"
        type="range"
        min="0"
        max={run.time}
        step=".01"
        ref={slider}
        defaultValue={clock}
        aria-valuetext={formatTime(clock)}
        disabled={recording}
        onInput={(e) => world.seekReplay(Number(e.currentTarget.value))}
      />
    </div>
  );
}
