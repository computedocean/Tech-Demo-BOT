import { Bounds, OrbitControls, useGLTF } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Component, Suspense, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react'
import {
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Material,
  type Texture,
} from 'three'
import { decodeBase64 } from '@/domain/export.ts'
import { SAMPLE_MESHES } from '@/domain/samples.ts'

for (const sample of SAMPLE_MESHES) useGLTF.preload(sample.src)

type Source = { map: Texture | null; color: Color }

type ModelProps = {
  url: string
  wireframe: boolean
  textured: boolean
  lighting: boolean
}

function sourcesOf(mesh: Mesh): Source[] {
  const stored = mesh.userData.sources as Source[] | undefined
  if (stored) return stored
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  const sources = materials.map((material) => {
    const standard = material as MeshStandardMaterial
    return {
      map: standard.map ?? null,
      color: standard.color?.clone() ?? new Color('#ffffff'),
    }
  })
  mesh.userData.sources = sources
  return sources
}

function Model({ url, wireframe, textured, lighting }: ModelProps) {
  const gltf = useGLTF(url)
  const scene = useMemo(() => gltf.scene.clone(true), [gltf.scene])

  useLayoutEffect(() => {
    const created: Material[] = []
    scene.traverse((object) => {
      if (!(object instanceof Mesh)) return
      const next = sourcesOf(object).map((source) => {
        if (!lighting) {
          const basic = new MeshBasicMaterial({
            map: textured ? source.map : null,
            color: textured ? '#ffffff' : '#c4b5a0',
            wireframe,
          })
          created.push(basic)
          return basic
        }
        const standard = new MeshStandardMaterial({
          map: textured ? source.map : null,
          color: textured ? source.color : '#c4b5a0',
          roughness: 0.62,
          metalness: 0.04,
          wireframe,
        })
        created.push(standard)
        return standard
      })
      object.material = next.length === 1 ? next[0]! : next
    })
    return () => {
      for (const material of created) material.dispose()
    }
  }, [lighting, scene, textured, wireframe])

  return <primitive object={scene} />
}

function Scene({ url, wireframe, textured, lighting, turntable }: ModelProps & { turntable: boolean }) {
  return (
    <>
      {lighting ? (
        <>
          <ambientLight intensity={0.55} />
          <directionalLight position={[3.4, 4.6, 2.4]} intensity={1.4} />
          <directionalLight position={[-2.6, 1.4, -2.2]} intensity={0.38} />
        </>
      ) : null}
      <Bounds fit clip observe margin={1.35}>
        <Model url={url} wireframe={wireframe} textured={textured} lighting={lighting} />
      </Bounds>
      <OrbitControls makeDefault autoRotate={turntable} autoRotateSpeed={2.4} enablePan />
    </>
  )
}

class ViewErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <p role="alert" className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-[#f3efe6]">
          This mesh could not be displayed.
        </p>
      )
    }
    return this.props.children
  }
}

function useViewerUrl(meshRef: string): string {
  const url = useMemo(() => {
    if (!meshRef.startsWith('data:')) return meshRef
    const bytes = decodeBase64(meshRef)
    const copy = new Uint8Array(bytes.byteLength)
    copy.set(bytes)
    return URL.createObjectURL(new Blob([copy], { type: 'model/gltf-binary' }))
  }, [meshRef])

  useEffect(() => {
    if (!url.startsWith('blob:')) return
    return () => URL.revokeObjectURL(url)
  }, [url])

  return url
}

export function MeshViewer(props: ModelProps & { turntable: boolean }) {
  const url = useViewerUrl(props.url)
  return (
    <ViewErrorBoundary key={url}>
      <Canvas camera={{ position: [1.9, 1.25, 2.25], fov: 42 }} dpr={[1, 1.75]} style={{ background: '#171512' }}>
        <Suspense fallback={null}>
          <Scene {...props} url={url} />
        </Suspense>
      </Canvas>
    </ViewErrorBoundary>
  )
}
