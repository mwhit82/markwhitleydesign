export function randomSource(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Periodic value noise. Both the road bake and the particle texture run only at setup.
export function valueNoise(seed: number) {
  const grid = new Float32Array(256 * 256);
  for (let i = 0; i < grid.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    grid[i] = seed / 2147483648 - 1;
  }
  return (x: number, y: number, mask = 255) => {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const a = ix & mask,
      b = (ix + 1) & mask,
      c = (iy & mask) << 8,
      d = ((iy + 1) & mask) << 8;
    x -= ix;
    y -= iy;
    x *= x * (3 - 2 * x);
    y *= y * (3 - 2 * y);
    const top = grid[c + a] + (grid[c + b] - grid[c + a]) * x;
    const bottom = grid[d + a] + (grid[d + b] - grid[d + a]) * x;
    return top + (bottom - top) * y;
  };
}
