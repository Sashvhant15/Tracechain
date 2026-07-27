import { useMemo } from "react";

// Tiny deterministic pseudo-QR (visual only, not scannable) — generates a
// stable grid pattern from the payload string.
export function QRCode({ value, size = 180 }: { value: string; size?: number }) {
  const cells = 21;
  const grid = useMemo(() => {
    let h = 0;
    for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) >>> 0;
    const out: boolean[][] = [];
    for (let y = 0; y < cells; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < cells; x++) {
        h = (h * 1103515245 + 12345) >>> 0;
        row.push((h & 1) === 1);
      }
      out.push(row);
    }
    // Finder patterns
    const setFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 7; x++) {
          const edge = x === 0 || y === 0 || x === 6 || y === 6;
          const inner = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          out[oy + y][ox + x] = edge || inner;
        }
      }
    };
    setFinder(0, 0);
    setFinder(cells - 7, 0);
    setFinder(0, cells - 7);
    return out;
  }, [value]);

  const cellSize = size / cells;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="rounded-lg bg-white">
      {grid.map((row, y) =>
        row.map((on, x) =>
          on ? (
            <rect
              key={`${x}-${y}`}
              x={x * cellSize}
              y={y * cellSize}
              width={cellSize}
              height={cellSize}
              fill="#0F172A"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}