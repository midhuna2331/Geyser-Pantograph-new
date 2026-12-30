/**
 * Normalized blueprint definitions (u, v in [0, 1] inside the miniature tablet).
 * Each blueprint contains:
 *  - nodes: [{ u, v }]
 *  - edges: [[i, j], ...] connecting node indices
 *  - closed: whether the path forms a loop
 */
export const BLUEPRINTS = [
  {
    id: 1,
    name: 'Aether Triangle',
    nodes: [
      { u: 0.5, v: 0.16 },
      { u: 0.82, v: 0.8 },
      { u: 0.18, v: 0.8 },
      { u: 0.5, v: 0.56 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 0],
      [0, 3],
      [1, 3],
      [2, 3],
    ],
  },
  {
    id: 2,
    name: 'Hexagonal Seal',
    nodes: [
      { u: 0.5, v: 0.14 },
      { u: 0.82, v: 0.34 },
      { u: 0.82, v: 0.68 },
      { u: 0.5, v: 0.86 },
      { u: 0.18, v: 0.68 },
      { u: 0.18, v: 0.34 },
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 0],
      [0, 3],
      [1, 4],
    ],
  },
  {
    id: 3,
    name: 'Diamond Star',
    nodes: [
      { u: 0.5, v: 0.12 },
      { u: 0.64, v: 0.36 },
      { u: 0.86, v: 0.5 },
      { u: 0.64, v: 0.64 },
      { u: 0.5, v: 0.88 },
      { u: 0.36, v: 0.64 },
      { u: 0.14, v: 0.5 },
      { u: 0.36, v: 0.36 },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [4, 5], [5, 6], [6, 7], [7, 0],
      [0, 4], [2, 6],
    ],
  },
  {
    id: 4,
    name: 'Obsidian Forge',
    nodes: [
      { u: 0.2, v: 0.2 },
      { u: 0.5, v: 0.36 },
      { u: 0.8, v: 0.2 },
      { u: 0.8, v: 0.8 },
      { u: 0.5, v: 0.64 },
      { u: 0.2, v: 0.8 },
      { u: 0.5, v: 0.5 },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0],
      [0, 6], [2, 6], [3, 6], [5, 6],
    ],
  },
  {
    id: 5,
    name: 'Storm Spire Finale',
    nodes: [
      { u: 0.5, v: 0.1 },
      { u: 0.78, v: 0.24 },
      { u: 0.88, v: 0.5 },
      { u: 0.76, v: 0.78 },
      { u: 0.5, v: 0.9 },
      { u: 0.24, v: 0.78 },
      { u: 0.12, v: 0.5 },
      { u: 0.22, v: 0.24 },
      { u: 0.5, v: 0.36 },
      { u: 0.5, v: 0.64 },
    ],
    edges: [
      [0, 1], [1, 2], [2, 3], [3, 4],
      [4, 5], [5, 6], [6, 7], [7, 0],
      [0, 8], [8, 9], [9, 4],
      [1, 8], [7, 8], [3, 9], [5, 9],
      [2, 6],
    ],
  },
];

export function getBlueprintForLevel(level) {
  const idx = (Math.max(1, Number(level) || 1) - 1) % BLUEPRINTS.length;
  return BLUEPRINTS[idx];
}

/**
 * Shortest distance from point (px, py) to line segment (ax, ay)-(bx, by).
 */
export function pointToSegmentDistance(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / lenSq));
  const projX = ax + t * vx;
  const projY = ay + t * vy;
  return Math.hypot(px - projX, py - projY);
}
