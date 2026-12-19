export const MAX_STROKES = 64;

export interface PullStart {
  x: number;
  y: number;
  radius: number;
  strength: number;
  detail: number;
}

export interface PullStroke {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
  detail: number;
}

export interface PullHistory {
  strokes: readonly PullStroke[];
  position: number;
}

/** Normalized, strength-adjusted endpoint and inverse displacement, as in Modify Projection. */
export function computeStroke(start: PullStart, x: number, y: number): PullStroke | null {
  const distance = Math.hypot(x - start.x, y - start.y);
  if (!distance || start.radius <= 0) return null;
  const scale = Math.min(start.strength / 100, 24 * start.radius / distance);
  const dx = (x - start.x) * scale;
  const dy = (y - start.y) * scale;
  return { x: start.x + dx, y: start.y + dy, dx, dy, radius: start.radius, detail: start.detail / 100 };
}

export function appendStroke(history: PullHistory, stroke: PullStroke): PullHistory {
  if (history.position >= MAX_STROKES) return history;
  return { strokes: [...history.strokes.slice(0, history.position), stroke], position: history.position + 1 };
}
