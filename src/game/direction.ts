import { DIR_NAMES, type DirName } from './types';

const INV_SQRT2 = Math.SQRT1_2;

const DIR_VECTORS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],                   // 0: S
  [-INV_SQRT2, INV_SQRT2],  // 1: SW
  [-1, 0],                  // 2: W
  [-INV_SQRT2, -INV_SQRT2], // 3: NW
  [0, -1],                  // 4: N
  [INV_SQRT2, -INV_SQRT2],  // 5: NE
  [1, 0],                   // 6: E
  [INV_SQRT2, INV_SQRT2],   // 7: SE
];

export function vectorToDirIndex(dx: number, dz: number): number {
  const deg = (Math.atan2(-dx, dz) * 180) / Math.PI;
  return Math.round((deg + 360) / 45) % 8;
}

export function dirIndexToVector(dirIndex: number): readonly [number, number] {
  return DIR_VECTORS[((dirIndex % 8) + 8) % 8];
}

export function isDiagonalDir(dirIndex: number): boolean {
  return (dirIndex & 1) === 1;
}

export function dirIndexToName(dirIndex: number): DirName {
  return DIR_NAMES[((dirIndex % 8) + 8) % 8];
}

export function dirIndexToArrow(dirIndex: number): string {
  const arrows = ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'];
  return arrows[((dirIndex % 8) + 8) % 8];
}
