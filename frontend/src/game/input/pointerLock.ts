/**
 * Thin wrapper around the Pointer Lock API. The game canvas registers itself
 * as the lock target; UI code calls request()/release() without needing a ref.
 */
let target: HTMLElement | null = null

export const pointerLock = {
  setTarget(el: HTMLElement | null) {
    target = el
  },
  isLocked() {
    return !!target && document.pointerLockElement === target
  },
  /** Must be called from a user gesture (click / key press). Resolves to whether the lock was acquired. */
  async request(): Promise<boolean> {
    if (!target || document.pointerLockElement === target) return !!target
    try {
      // Some browsers return a promise, older ones return undefined.
      await (target.requestPointerLock as () => Promise<void> | void)()
      return true
    } catch {
      return false
    }
  },
  release() {
    if (document.pointerLockElement) document.exitPointerLock()
  },
}
