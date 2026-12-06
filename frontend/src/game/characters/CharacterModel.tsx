import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import { useAnimations, useGLTF } from '@react-three/drei'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { AnimationAction, Bone, Group, Mesh, MeshStandardMaterial, Object3D } from 'three'
import { NEURAL_RIG, type AnimationName, type RigProfile } from './rig'

/** Live handle to a spawned character, for systems that drive it per frame. */
export interface CharacterHandle {
  root: Object3D
  headBone: Bone | null
  /** Skinned mesh carrying morph targets (mouth), if any. */
  faceMesh: Mesh | null
  rig: RigProfile
}

/** Mutable controls read every frame (avoid React re-renders for per-frame values). */
export interface CharacterControls {
  timeScale: number
}

interface Props {
  url: string
  animation: AnimationName
  rig?: RigProfile
  controls?: CharacterControls
  fadeSeconds?: number
  /** Random start offset so several NPCs never breathe in sync. */
  randomPhase?: boolean
  /**
   * Cyclic clips that share a step phase (e.g. walk and run, both starting
   * with the left foot planted in front). Switching between two of them keeps
   * the step phase, so the feet never swap mid-blend.
   */
  phaseSync?: readonly AnimationName[]
  /**
   * The textures have lighting baked in (like PS1-era characters), so a little
   * of the texture is added as emission to keep characters readable in a dark bar.
   */
  selfLight?: number
  onReady?: (handle: CharacterHandle) => void
  children?: ReactNode
}

export function CharacterModel({
  url,
  animation,
  rig = NEURAL_RIG,
  controls,
  fadeSeconds = 0.22,
  randomPhase = false,
  phaseSync,
  selfLight = 0.3,
  onReady,
  children,
}: Props) {
  const group = useRef<Group>(null)
  const gltf = useGLTF(url)
  // SkeletonUtils.clone gives every instance its own skeleton.
  const model = useMemo(() => cloneSkinned(gltf.scene), [gltf.scene])
  const { actions } = useAnimations(gltf.animations, group)

  useEffect(() => {
    let headBone: Bone | null = null
    let faceMesh: Mesh | null = null
    model.traverse((obj) => {
      obj.frustumCulled = false // skinned bounds are unreliable while animating
      if ((obj as Bone).isBone && obj.name === rig.headBone) headBone = obj as Bone
      const mesh = obj as Mesh
      if (mesh.isMesh) selfIlluminate(mesh.material as MeshStandardMaterial, selfLight)
      if (mesh.isMesh && mesh.morphTargetDictionary && rig.mouthMorph && rig.mouthMorph in mesh.morphTargetDictionary) {
        faceMesh = mesh
      }
    })
    onReady?.({ root: model, headBone, faceMesh, rig })
    // onReady is intentionally not a dependency: it's a one-shot callback per model.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, rig, selfLight])

  const clipName = rig.clips[animation]
  /** The clip that was playing before the current one, to carry its step phase over. */
  const previous = useRef<{ animation: AnimationName; action: AnimationAction } | null>(null)
  useEffect(() => {
    const action = actions[clipName]
    if (!action) {
      console.warn(`[CharacterModel] clip "${clipName}" missing in ${url}`)
      return
    }
    const prev = previous.current
    action.reset().setEffectiveWeight(1).fadeIn(fadeSeconds).play()
    if (prev && prev.action !== action && phaseSync?.includes(prev.animation) && phaseSync.includes(animation)) {
      const phase = prev.action.time / prev.action.getClip().duration
      action.time = phase * action.getClip().duration
    } else if (randomPhase) {
      action.time = Math.random() * action.getClip().duration
    }
    previous.current = { animation, action }
    return () => {
      action.fadeOut(fadeSeconds)
    }
    // phaseSync is read only at switch time; callers pass a stable array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions, clipName, fadeSeconds, randomPhase, url])

  useFrame(() => {
    if (!controls) return
    const action = actions[clipName]
    if (action) action.timeScale = controls.timeScale
  })

  return (
    <group ref={group} dispose={null}>
      <primitive object={model} />
      {children}
    </group>
  )
}

function selfIlluminate(material: MeshStandardMaterial, amount: number) {
  if (!material?.isMeshStandardMaterial || material.userData.selfLit === amount) return
  material.userData.selfLit = amount
  material.emissive.setScalar(1)
  material.emissiveMap = material.map
  material.emissiveIntensity = amount
  material.metalness = 0
  material.needsUpdate = true
}
