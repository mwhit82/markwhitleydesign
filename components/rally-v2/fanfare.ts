// A two-bar D major victory call. Schedule the whole phrase on the audio clock.
export function fanfare(ctx: AudioContext, output: GainNode, volume: number) {
  const bus = ctx.createGain(),
    start = ctx.currentTime + 0.03;
  bus.gain.value = volume * 0.24;
  bus.connect(output);
  const brass = ctx.createPeriodicWave(
    new Float32Array(7),
    new Float32Array([0, 1, 0.52, 0.32, 0.24, 0.12, 0.07]),
  );
  function note(midi: number, beat: number, length: number, level: number) {
    const osc = ctx.createOscillator(),
      env = ctx.createGain();
    const at = start + beat * 0.225,
      end = at + length * 0.225;
    osc.setPeriodicWave(brass);
    osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + 0.035);
    env.gain.exponentialRampToValueAtTime(level * 0.58, end);
    env.gain.exponentialRampToValueAtTime(0.0001, end + 0.32);
    osc.connect(env).connect(bus);
    osc.start(at);
    osc.stop(end + 0.34);
  }
  for (const [beat, length, ...chord] of [
    [0, 3, 38, 57, 62, 66],
    [4, 3, 43, 59, 62, 67],
    [8, 3, 45, 61, 64, 69],
    [12, 7, 38, 57, 66, 74],
  ]) {
    chord.forEach((pitch, i) =>
      note(pitch, beat, length, i === 0 ? 0.52 : 0.22),
    );
  }
  for (const [beat, pitch, length] of [
    [0, 69, 1],
    [1, 69, 0.6],
    [2, 74, 1.6],
    [4, 79, 2],
    [7, 78, 0.7],
    [8, 76, 2],
    [10, 73, 1],
    [11, 76, 0.8],
    [12, 81, 6],
  ])
    note(pitch, beat, length, 0.52);
  return () => {
    bus.gain.setTargetAtTime(0, ctx.currentTime, 0.035);
  };
}
