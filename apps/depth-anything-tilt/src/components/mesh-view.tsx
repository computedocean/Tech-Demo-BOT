import { useEffect, useRef } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/addons/controls/OrbitControls.js"
import type { LoadedPicture } from "@/lib/load-scene.ts"
import { subdivisionSegments, type ViewConfig } from "@/lib/view-config.ts"

const PLANE_WIDTH = 2.2

type MeshViewProps = {
  picture: LoadedPicture
  config: ViewConfig
}

type LiveProps = MeshViewProps

function depthBytes(depth: Float32Array, width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(width * height * 4)
  const count = Math.min(depth.length, width * height)
  for (let i = 0; i < count; i++) {
    const sample = depth[i] ?? 0
    const value = Math.round(Math.min(1, Math.max(0, sample)) * 255)
    const offset = i * 4
    bytes[offset] = value
    bytes[offset + 1] = value
    bytes[offset + 2] = value
    bytes[offset + 3] = 255
  }
  return bytes
}

function makeTexture(data: Uint8Array, width: number, height: number, colorSpace: string) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat)
  texture.colorSpace = colorSpace
  texture.flipY = true
  texture.needsUpdate = true
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.wrapS = THREE.ClampToEdgeWrapping
  texture.wrapT = THREE.ClampToEdgeWrapping
  texture.generateMipmaps = false
  return texture
}

export function MeshView({ picture, config }: MeshViewProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const liveRef = useRef<LiveProps>({ picture, config })

  useEffect(() => {
    liveRef.current = { picture, config }
  })

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let disposed = false

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x14181f, 1)
    renderer.domElement.dataset.testid = "mesh-canvas"
    renderer.domElement.style.position = "absolute"
    renderer.domElement.style.inset = "0"
    renderer.domElement.style.width = "100%"
    renderer.domElement.style.height = "100%"
    renderer.domElement.style.display = "block"

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(0x14181f)
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30)
    camera.position.set(0.2, 0.42, 2.45)

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.connect(renderer.domElement)
    controls.enableDamping = true
    controls.enablePan = false
    controls.minDistance = 1.5
    controls.maxDistance = 4.4
    controls.maxPolarAngle = Math.PI / 1.65
    controls.target.set(0, 0, 0)
    controls.enabled = false

    scene.add(new THREE.HemisphereLight(0xf6f1e6, 0x2a241e, 0.72))
    const key = new THREE.DirectionalLight(0xfff6e8, 1.2)
    key.position.set(-0.7, 1.15, 1.35)
    const fill = new THREE.DirectionalLight(0xc5d0e4, 0.38)
    fill.position.set(1.1, 0.15, 0.6)
    scene.add(key, fill)

    const solid = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.DoubleSide,
    })
    const wire = new THREE.MeshStandardMaterial({
      color: 0xf4ead8,
      roughness: 1,
      metalness: 0,
      wireframe: true,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
    const solidMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 1), solid)
    const wireMesh = new THREE.Mesh(solidMesh.geometry, wire)
    wireMesh.visible = false
    scene.add(solidMesh, wireMesh)

    let colorTexture: THREE.DataTexture | null = null
    let depthTexture: THREE.DataTexture | null = null
    let appliedKey = ""
    let appliedSubdivisions = -1
    let appliedNavigation: ViewConfig["navigation"] | null = null
    const pointer = { x: 0, y: 0, inside: false }

    const onMove = (event: PointerEvent) => {
      const rect = host.getBoundingClientRect()
      pointer.x = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1
      pointer.y = ((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 - 1
      pointer.inside = true
    }
    const onLeave = () => {
      pointer.inside = false
    }
    host.addEventListener("pointermove", onMove)
    host.addEventListener("pointerleave", onLeave)

    const resize = () => {
      const width = Math.max(host.clientWidth, 1)
      const height = Math.max(host.clientHeight, 1)
      renderer.setSize(width, height, false)
      camera.aspect = width / height
      camera.updateProjectionMatrix()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(host)
    host.appendChild(renderer.domElement)
    resize()

    const homeCamera = () => {
      camera.position.set(0.2, 0.42, 2.45)
      controls.target.set(0, -0.02, 0)
      controls.update()
    }

    let frame = 0
    const tick = () => {
      if (disposed) return
      frame = requestAnimationFrame(tick)
      const current = liveRef.current
      if (current.picture.key !== appliedKey) {
        colorTexture?.dispose()
        depthTexture?.dispose()
        const { width, height, rgba, depth } = current.picture
        colorTexture = makeTexture(new Uint8Array(rgba), width, height, THREE.SRGBColorSpace)
        depthTexture = makeTexture(depthBytes(depth, width, height), width, height, THREE.NoColorSpace)
        solid.map = colorTexture
        solid.displacementMap = depthTexture
        wire.displacementMap = depthTexture
        solid.needsUpdate = true
        wire.needsUpdate = true
        appliedKey = current.picture.key
        appliedSubdivisions = -1
      }
      const aspect = current.picture.width / Math.max(current.picture.height, 1)
      if (current.config.subdivisions !== appliedSubdivisions) {
        const { widthSegments, heightSegments } = subdivisionSegments(
          current.config.subdivisions,
          aspect,
        )
        const previous = solidMesh.geometry
        const geometry = new THREE.PlaneGeometry(
          PLANE_WIDTH,
          PLANE_WIDTH / aspect,
          widthSegments,
          heightSegments,
        )
        solidMesh.geometry = geometry
        wireMesh.geometry = geometry
        previous.dispose()
        appliedSubdivisions = current.config.subdivisions
      }
      const strength = current.config.displacementStrength
      const focus = current.config.focusPlane
      solid.displacementScale = strength
      solid.displacementBias = -focus * strength
      wire.displacementScale = strength
      wire.displacementBias = -focus * strength
      wireMesh.visible = current.config.wireframe

      if (current.config.navigation === "tilt") {
        if (appliedNavigation !== "tilt") homeCamera()
        controls.enabled = false
        const targetX = -0.2 + (pointer.inside ? pointer.y * 0.28 : 0)
        const targetY = 0.55 + (pointer.inside ? pointer.x * 0.42 : 0)
        solidMesh.rotation.x += (targetX - solidMesh.rotation.x) * 0.12
        solidMesh.rotation.y += (targetY - solidMesh.rotation.y) * 0.12
      } else {
        controls.enabled = true
        solidMesh.rotation.x += (0 - solidMesh.rotation.x) * 0.14
        solidMesh.rotation.y += (0 - solidMesh.rotation.y) * 0.14
        controls.update()
      }
      wireMesh.rotation.copy(solidMesh.rotation)
      appliedNavigation = current.config.navigation
      renderer.render(scene, camera)
    }
    tick()

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      observer.disconnect()
      host.removeEventListener("pointermove", onMove)
      host.removeEventListener("pointerleave", onLeave)
      controls.dispose()
      solidMesh.geometry.dispose()
      solid.dispose()
      wire.dispose()
      colorTexture?.dispose()
      depthTexture?.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [])

  return (
    <div
      ref={hostRef}
      data-testid="mesh-view"
      className="relative h-[360px] w-full overflow-hidden rounded-lg bg-[#14181f]"
    />
  )
}
