import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { ParticleSystem, QuarksProvider, type ParticleSystemRef } from 'quarks.r3f'
import { useEffect, useMemo, type RefObject } from 'react'
import {
  AdditiveBlending,
  DoubleSide,
  MeshBasicMaterial,
} from 'three'
import {
  Bezier,
  ColorOverLife,
  ConeEmitter,
  ConstantValue,
  Gradient,
  PiecewiseBezier,
  PointEmitter,
  RenderMode,
  SizeOverLife,
  SpeedOverLife,
  SphereEmitter,
  Vector3,
} from 'three.quarks'
import type { ParticleSystemConfig } from '@/domain/lab.ts'
import { createSoftDiskTexture } from '@/scene/sprite.ts'

const RENDER_MODES = {
  BillBoard: RenderMode.BillBoard,
  StretchedBillBoard: RenderMode.StretchedBillBoard,
  Mesh: RenderMode.Mesh,
  Trail: RenderMode.Trail,
} as const

function useParticleMaterial() {
  const resources = useMemo(() => {
    const texture = createSoftDiskTexture()
    const material = new MeshBasicMaterial({
      map: texture,
      color: 0xffffff,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    })
    return { texture, material }
  }, [])
  useEffect(() => {
    return () => {
      resources.material.dispose()
      resources.texture.dispose()
    }
  }, [resources])
  return resources.material
}

function LiveSystem({
  config,
  playing,
  systemRef,
  material,
}: {
  config: ParticleSystemConfig
  playing: boolean
  systemRef: RefObject<ParticleSystemRef | null>
  material: MeshBasicMaterial
}) {

  const shape = useMemo(() => {
    if (config.shape.type === 'point') return new PointEmitter()
    if (config.shape.type === 'cone') {
      return new ConeEmitter({
        angle: config.shape.angle,
        radius: config.shape.radius,
        arc: config.shape.arc,
      })
    }
    return new SphereEmitter({
      radius: config.shape.radius,
      thickness: config.shape.thickness,
    })
  }, [config])

  const behaviors = useMemo(() => {
    return config.behaviors.map((behavior) => {
      if (behavior.type === 'sizeOverLife') {
        const [a, b, c, d] = behavior.curve
        return new SizeOverLife(new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]))
      }
      if (behavior.type === 'speedOverLife') {
        const [a, b, c, d] = behavior.curve
        return new SpeedOverLife(new PiecewiseBezier([[new Bezier(a, b, c, d), 0]]))
      }
      return new ColorOverLife(
        new Gradient(
          behavior.colors.map((rgb, index) => [new Vector3(rgb[0], rgb[1], rgb[2]), behavior.times[index] ?? 0]),
          behavior.alphas.map((alpha, index) => [alpha, behavior.times[index] ?? 0]),
        ),
      )
    })
  }, [config])

  const emissionBursts = useMemo(() => {
    if (!config.emissionBursts) return undefined
    return config.emissionBursts.map((burst) => ({
      time: burst.time,
      count: new ConstantValue(burst.count),
      cycle: burst.cycle,
      interval: burst.interval,
      probability: burst.probability,
    }))
  }, [config])

  const rendererEmitterSettings = useMemo(() => {
    if (!config.trail) return undefined
    return {
      startLength: new ConstantValue(config.trail.startLength),
      followLocalOrigin: config.trail.followLocalOrigin,
    }
  }, [config])

  return (
    <ParticleSystem
      ref={systemRef}
      duration={config.duration}
      looping={config.looping}
      startLife={config.startLife}
      startSpeed={config.startSpeed}
      startSize={config.startSize}
      startColor={config.startColor}
      emissionOverTime={config.emissionOverTime}
      emissionBursts={emissionBursts}
      shape={shape}
      material={material}
      renderMode={RENDER_MODES[config.renderMode]}
      behaviors={behaviors}
      rendererEmitterSettings={rendererEmitterSettings}
      worldSpace={config.worldSpace}
      position={config.position}
      rotation={config.rotation}
      autoPlay={playing}
    />
  )
}

function StageSet() {
  return (
    <>
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#d5e2f5', '#2a211c', 0.4]} />
      <directionalLight position={[4, 6, 3]} intensity={1.6} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <circleGeometry args={[2.35, 72]} />
        <meshStandardMaterial color="#232a38" roughness={0.92} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[2.22, 2.35, 72]} />
        <meshStandardMaterial color="#9aa6bd" roughness={0.45} metalness={0.25} />
      </mesh>
      <mesh position={[0, 0.07, 0]}>
        <cylinderGeometry args={[0.045, 0.07, 0.14, 24]} />
        <meshStandardMaterial color="#e7edf6" roughness={0.35} metalness={0.18} />
      </mesh>
      <gridHelper args={[6, 12, '#44506a', '#2c3446']} position={[0, 0.008, 0]} />
    </>
  )
}

export function ParticleStage({
  config,
  playing,
  systemRef,
  onReady,
}: {
  config: ParticleSystemConfig
  playing: boolean
  systemRef: RefObject<ParticleSystemRef | null>
  onReady: () => void
}) {
  const systemKey = JSON.stringify(config)
  const material = useParticleMaterial()
  return (
    <div
      data-testid="stage"
      className="relative h-[680px] overflow-hidden rounded-xl bg-[#0c1018] ring-1 ring-foreground/10"
    >
      <Canvas
        camera={{ position: [2.6, 1.85, 3.35], fov: 42, near: 0.1, far: 40 }}
        dpr={[1, 1.5]}
        gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
        onCreated={onReady}
      >
        <color attach="background" args={['#0c1018']} />
        <QuarksProvider>
          <LiveSystem key={systemKey} config={config} playing={playing} systemRef={systemRef} material={material} />
        </QuarksProvider>
        <StageSet />
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.08}
          minDistance={1.8}
          maxDistance={10}
          maxPolarAngle={Math.PI / 2.05}
          target={[0, 0.55, 0]}
        />
      </Canvas>
      <p className="pointer-events-none absolute bottom-3 left-3 text-xs text-white/70">Drag to orbit</p>
    </div>
  )
}

export function stageCanvas() {
  const stage = document.querySelector('[data-testid="stage"]')
  return stage?.querySelector('canvas') ?? null
}
