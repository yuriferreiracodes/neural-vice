import type { KeyboardControlsEntry } from '@react-three/drei'

export enum Controls {
  forward = 'forward',
  backward = 'backward',
  left = 'left',
  right = 'right',
  run = 'run',
}

/** Both `code` and `key` values so layouts and Shift-modified keys work. */
export const keyMap: KeyboardControlsEntry<Controls>[] = [
  { name: Controls.forward, keys: ['KeyW', 'ArrowUp', 'w', 'W'] },
  { name: Controls.backward, keys: ['KeyS', 'ArrowDown', 's', 'S'] },
  { name: Controls.left, keys: ['KeyA', 'ArrowLeft', 'a', 'A'] },
  { name: Controls.right, keys: ['KeyD', 'ArrowRight', 'd', 'D'] },
  { name: Controls.run, keys: ['ShiftLeft', 'ShiftRight', 'Shift'] },
]

export const INTERACT_KEYS = ['KeyE']
