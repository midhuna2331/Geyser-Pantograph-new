export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function circleIntersects(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const radii = a.radius + b.radius;
  return dx * dx + dy * dy <= radii * radii;
}
