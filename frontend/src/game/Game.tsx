import { Suspense, useEffect } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { Physics } from '@react-three/rapier'
import { Color, FogExp2 } from 'three'
import { Bar } from './world/Bar'
import { preloadProps } from './world/Prop'
import { Player } from './player/Player'
import { ThirdPersonCamera } from './camera/ThirdPersonCamera'
import { Npc } from './npc/Npc'
import { NPCS } from './npc/registry'
import { InteractionSystem } from './npc/InteractionSystem'
import { PostProcessing } from './rendering/PostProcessing'
import { TexturePatcher } from './rendering/TexturePatcher'
import { PerfProbe } from './rendering/PerfProbe'
import { pointerLock } from './input/pointerLock'
import { onPointerLockChange } from './session'
import { installDebugHooks } from './debug'
import { CAMERA, LOOK, PLAYER } from './config'
import { useGLTF } from '@react-three/drei'

preloadProps()
useGLTF.preload(PLAYER.modelUrl)
NPCS.forEach((n) => useGLTF.preload(n.modelUrl))

const showColliders = new URLSearchParams(window.location.search).has('colliders')

/** Scene-level wiring that needs the R3F context. */
function SceneSetup() {
  const { gl, scene, camera } = useThree()
  useEffect(() => {
    scene.background = new Color(LOOK.background)
    scene.fog = new FogExp2(LOOK.fog.color, LOOK.fog.density)
    pointerLock.setTarget(gl.domElement)
    const onChange = () => onPointerLockChange(document.pointerLockElement === gl.domElement)
    document.addEventListener('pointerlockchange', onChange)
    installDebugHooks(() => ({ x: camera.position.x, y: camera.position.y, z: camera.position.z }))
    return () => {
      document.removeEventListener('pointerlockchange', onChange)
      pointerLock.setTarget(null)
    }
  }, [gl, scene, camera])
  return null
}

export function Game() {
  return (
    <Canvas
      className="game-canvas"
      dpr={1}
      flat
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ position: [0, 2, 8], fov: CAMERA.fov, near: 0.05, far: 60 }}
    >
      <SceneSetup />
      <Suspense fallback={null}>
        <Physics timeStep="vary" gravity={[0, -9.81, 0]} debug={showColliders}>
          <Bar />
          <Player />
          {NPCS.map((npc) => (
            <Npc key={npc.id} def={npc} />
          ))}
          <ThirdPersonCamera />
          <InteractionSystem />
        </Physics>
      </Suspense>
      <TexturePatcher />
      <PerfProbe />
      <PostProcessing />
    </Canvas>
  )
}
