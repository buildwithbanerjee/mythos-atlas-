export type Point2D = { x: number; y: number };
export type Cell = { x: number; y: number; index: number };

export interface WorldGeometry {
  readonly kind: "planar" | "spherical";
  readonly width: number;
  readonly height: number;
  cellAt(x: number, y: number): Cell | null;
  neighbours(index: number): Cell[];
  distance(a: Point2D, b: Point2D): number;
  areaWeight(index: number): number;
  latitude(y: number): number;
}

/** Row-major planar grid. The first release uses non-wrapping boundaries by default. */
export class PlanarGeometry implements WorldGeometry {
  readonly kind = "planar" as const;
  readonly width: number;
  readonly height: number;
  private readonly wrapX: boolean;
  private readonly wrapY: boolean;

  constructor(width: number, height: number, wrapX = false, wrapY = false) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
      throw new RangeError("Planar geometry dimensions must be positive integers.");
    }
    this.width = width;
    this.height = height;
    this.wrapX = wrapX;
    this.wrapY = wrapY;
  }

  cellAt(x: number, y: number): Cell | null {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
    let cx = x;
    let cy = y;
    if (this.wrapX) cx = ((cx % this.width) + this.width) % this.width;
    if (this.wrapY) cy = ((cy % this.height) + this.height) % this.height;
    if (cx < 0 || cy < 0 || cx >= this.width || cy >= this.height) return null;
    return { x: cx, y: cy, index: cy * this.width + cx };
  }

  neighbours(index: number): Cell[] {
    if (!Number.isInteger(index) || index < 0 || index >= this.width * this.height) {
      throw new RangeError("Cell index is outside this geometry.");
    }
    const x = index % this.width;
    const y = Math.floor(index / this.width);
    const result: Cell[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const cell = this.cellAt(x + dx, y + dy);
        if (cell && !result.some((entry) => entry.index === cell.index)) result.push(cell);
      }
    }
    return result;
  }

  distance(a: Point2D, b: Point2D): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  areaWeight(_index: number): number {
    return 1;
  }

  latitude(y: number): number {
    if (!Number.isFinite(y) || y < 0 || y >= this.height) throw new RangeError("Raster row is outside this geometry.");
    return 1 - 2 * ((y + 0.5) / this.height);
  }
}
