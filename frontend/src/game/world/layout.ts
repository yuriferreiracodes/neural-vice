/**
 * Floor plan of the bar, in metres. +X east, +Z south (towards the entrance).
 *
 *   z=-7  ┌──────────── back bar shelves ───────────┬───────────────┐
 *         │  (bartender aisle)                      │ return │ pool │
 *   z=-3.6│══════════ bar counter + stools ═════════╡        │      │
 *         │                                                          │
 *         │ lounge (couch)                pillars       tables  juke │
 *   z=+7  └──────── window ────────── entrance ──────── window ──────┘
 *       x=-9                                                      x=9
 */
export const ROOM = {
  minX: -9,
  maxX: 9,
  minZ: -7,
  maxZ: 7,
  height: 4.2,
  wall: 0.5,
  wainscot: 1.15,
} as const

export const COUNTER = {
  minX: -9,
  maxX: 2.5,
  frontZ: -3.6,
  backZ: -4.3,
  height: 1.1,
  /** Short return segment closing the bartender area on the east side. */
  returnMinX: 2.5,
  returnMaxX: 3.2,
} as const

export const BACKBAR = {
  frontZ: -6.35,
  cabinetHeight: 0.95,
  shelfHeights: [1.45, 1.95, 2.45],
  shelfDepth: 0.32,
} as const

/** KayKit assets are authored on a ~1.3x larger grid than our metric humans. */
export const KAYKIT_SCALE = 0.78

export const STOOL_XS = [-7.6, -6.4, -5.2, -1.3, -0.1, 1.1]
export const STOOL_Z = -3.05

export const PENDANT_XS = [-6.4, -3.1, 0.2]
