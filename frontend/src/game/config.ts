/**
 * Tunable gameplay and rendering constants. Everything that a designer might
 * want to tweak lives here rather than inside components.
 */
import { interactionGroups } from '@react-three/rapier'

export const PLAYER = {
  /** Shown in dialogue captions. */
  name: 'Nico Reyes',
  modelUrl: '/assets/models/characters/player.glb',
  portraitUrl: '/assets/portraits/player.png',
  /** Capsule: total height = 2 * (halfHeight + radius) = 1.7 m */
  radius: 0.3,
  halfHeight: 0.55,
  walkSpeed: 1.55,
  runSpeed: 3.9,
  /** Exponential smoothing rate for velocity changes (1/s). High = arcade, little inertia. */
  acceleration: 20,
  deceleration: 26,
  /** How fast the model turns to face the input direction (1/s). */
  turnRate: 18,
  /** Turns sharper than this (rad) use quickTurnRate: reversing direction snaps around. */
  quickTurnAngle: 2.3,
  quickTurnRate: 34,
  /**
   * Speed thresholds (m/s) for the locomotion animation, with hysteresis so it
   * never flickers at a boundary. Walking tops out at walkSpeed, below runEnter.
   */
  locomotion: { walkEnter: 0.35, walkExit: 0.2, runEnter: 2.3, runExit: 1.95 },
  /** Cross-fade between idle/walk/run clips (s). Short = snappy transitions. */
  animationFade: 0.12,
  /** Clip playback rate limits, so feet roughly match the ground speed. */
  walkTimeScale: [0.8, 1.5] as [number, number],
  runTimeScale: [0.85, 1.4] as [number, number],
  gravity: 20,
  spawn: { x: 0.8, z: 3.7, yaw: Math.PI },
} as const

export const CAMERA = {
  fov: 66,
  /** Running pulls the camera back and widens the lens a bit (GTA-style sense of speed). */
  runFovBoost: 6,
  distance: 3.9,
  runExtraDistance: 0.6,
  minDistance: 0.55,
  /** Orbit pivot above the player's feet. */
  pivotHeight: 1.6,
  /** Aim point above the pivot: the player's head sits around screen centre. */
  lookAboveHeight: 0.05,
  pitchMin: -0.45,
  pitchMax: 1.05,
  defaultPitch: 0.17,
  mouseSensitivity: 0.0024,
  /** Per-event mouse deltas above this (px) are treated as glitches and ignored. */
  maxMouseDelta: 250,
  /** Radius of the sphere swept from the player to the camera to find walls in between. */
  probeRadius: 0.14,
  /** Extra gap kept in front of the point where that sphere touches a surface. With the
   *  radius, the camera stays probeRadius + collisionMargin (0.22 m) from a wall it faces. */
  collisionMargin: 0.08,
  /** Distance recovery speed after an obstruction clears (1/s). Retraction is instant. */
  recoverRate: 4,
  /** GTA-style: swing behind the player after this many seconds without mouse input while moving. */
  autoRecenterDelay: 1.0,
  autoRecenterRate: 2.4,
  /** Only recenter when travelling within this angle (rad) of the camera's forward. */
  autoRecenterMaxAngle: 0.9,
  followSmoothing: 12,
} as const

/**
 * The game's look: late-PS2 era with a Miami-at-night grade (pastel neon,
 * purple haze, warm sodium highlights, soft bloom).
 */
export const LOOK = {
  /** Vertical resolution of the internal framebuffer, upscaled softly (PS2 was ~480; 720 keeps characters readable). */
  targetHeight: 720,
  /** Procedural textures are painted at this multiple of their base pixel size. */
  textureDetail: 4,
  exposure: 1.12,
  saturation: 1.22,
  contrast: 1.04,
  /** Shadows drift toward this colour (the night never goes pitch black). */
  shadowTint: [0.06, 0.018, 0.085] as [number, number, number],
  /** Highlights warm toward this colour (sodium/sunset). */
  highlightTint: [1.0, 0.86, 0.74] as [number, number, number],
  highlightTintAmount: 0.15,
  /** Glow around bright pixels: neon, bulbs, specular hits. */
  bloom: { threshold: 0.8, strength: 0.5, radius: 1.1 },
  /** Very faint CRT lines, like a TV of the time. */
  scanlines: 0.2,
  fog: { color: '#5b3470', density: 0.012 },
  background: '#1a0c26',
} as const

export const INTERACTION = {
  defaultRadius: 2.4,
  /** Beyond the talk radius but within this distance, NPCs show a small "can talk" cue. */
  awareRadius: 7,
  /** Seconds between typewriter characters in dialogue. */
  typewriterDelay: 0.018,
} as const

/** Collision groups. The camera probe only collides with WORLD. */
export const GROUP = {
  WORLD: 0,
  PLAYER: 1,
  NPC: 2,
  SMALL_PROP: 3,
} as const

export const collisionGroups = {
  player: interactionGroups(GROUP.PLAYER),
  npc: interactionGroups(GROUP.NPC),
  smallProp: interactionGroups(GROUP.SMALL_PROP),
  cameraProbe: interactionGroups([GROUP.WORLD, GROUP.PLAYER, GROUP.NPC, GROUP.SMALL_PROP], [GROUP.WORLD]),
}

/** useFrame priorities. Anything > 0 runs after animation mixers and physics. */
export const FRAME = {
  /** Before everything else in the frame (the perf probe starts its clock here). */
  first: -1000,
  afterAnimation: 1,
  camera: 2,
  render: 3,
  /** After the frame has been drawn (the perf probe reads its counters here). */
  afterRender: 4,
} as const
