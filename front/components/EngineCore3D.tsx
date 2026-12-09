'use client'

import React, { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

interface EngineCore3DProps {
  running?: boolean
  boost?: boolean
  eventCount?: number
  className?: string
}

type Axis = 'x' | 'y' | 'z'

interface CubieState {
  mesh: THREE.Mesh
  gx: number
  gy: number
  gz: number
}

/**
 * Pure monochrome studio softbox environment map calibrated to Resend.com:
 * crisp neutral white light bands on pure #000000 for deep dark-on-dark reflections.
 */
function createMonochromeStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer)
  pmrem.compileEquirectangularShader()

  const envScene = new THREE.Scene()
  envScene.background = new THREE.Color(0x000000)

  const addPanel = (
    hex: number,
    intensity: number,
    pos: [number, number, number],
    scale: [number, number, number]
  ) => {
    const geo = new THREE.PlaneGeometry(1, 1)
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(hex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(...pos)
    mesh.scale.set(...scale)
    mesh.lookAt(0, 0, 0)
    envScene.add(mesh)
  }

  // Calibrated overhead softbox strip — illuminates top bevel seams without blowing out matte top tiles
  addPanel(0xffffff, 2.55, [-1.0, 7.8, 3.2], [11.0, 3.0, 1])
  // Front-upper-right wide studio diffuser — catches woven/brushed/fluted front cubies like Resend
  addPanel(0xeef0f4, 2.35, [4.6, 3.6, 8.4], [8.5, 6.2, 1])
  // Front-upper-left grazing fill strip — sculpts left-facing diagonal plane
  addPanel(0xd4d9e2, 1.85, [-5.8, 2.8, 7.6], [5.8, 7.8, 1])
  // Upper-right diagonal softbox — mirrors Resend's diagonal light beam
  addPanel(0xf3f4f6, 2.9, [7.2, 5.2, 2.5], [5.8, 7.8, 1])
  // Subtle lower bounce so downward-facing micro-textures stay sculptural
  addPanel(0x6e7480, 1.1, [0.5, -7.8, 3.8], [11, 4.2, 1])
  // Back hairline rim light separating silhouette cleanly from #000 void
  addPanel(0xffffff, 2.8, [1.8, 4.2, -7.8], [9.5, 2.2, 1])

  const renderTarget = pmrem.fromScene(envScene, 0.028)
  envScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose()
      if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose())
      else obj.material.dispose()
    }
  })
  pmrem.dispose()
  return renderTarget.texture
}

/**
 * Generates 512x512 offline procedural micro-machined textures (100% self-contained, zero CDN):
 * 1) Knurled / woven carbon grid  2) Brushed anodized metal  3) Bead-blasted matte grain  4) Micro-fluted titanium
 */
function createProceduralTexture(
  kind: 'knurled' | 'brushed' | 'blasted' | 'fluted',
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  if (kind === 'knurled') {
    // Bold woven / knurled carbon micro-grid (clearly legible on hero cubie faces)
    ctx.fillStyle = '#181818'
    ctx.fillRect(0, 0, size, size)
    const step = 16
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const checker = ((x / step) + (y / step)) % 2 === 0
        const g = ctx.createLinearGradient(x, y, x + step, y + step)
        if (checker) {
          g.addColorStop(0, '#ededed')
          g.addColorStop(0.5, '#7c7c7c')
          g.addColorStop(1, '#141414')
        } else {
          g.addColorStop(0, '#8a8a8a')
          g.addColorStop(0.5, '#2b2b2b')
          g.addColorStop(1, '#cccccc')
        }
        ctx.fillStyle = g
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2)
      }
    }
  } else if (kind === 'brushed') {
    // Fine directional brushed anodized aluminum streaks with strong sheen modulation
    ctx.fillStyle = '#707070'
    ctx.fillRect(0, 0, size, size)
    for (let i = 0; i < 2000; i++) {
      const y = Math.random() * size
      const h = 0.7 + Math.random() * 1.8
      const v = Math.floor(35 + Math.random() * 200)
      ctx.fillStyle = `rgba(${v},${v},${v},${0.32 + Math.random() * 0.52})`
      ctx.fillRect(0, y, size, h)
    }
  } else if (kind === 'blasted') {
    // Fine bead-blasted matte carbon micro-grain
    const img = ctx.createImageData(size, size)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const v = 95 + Math.floor(Math.random() * 85)
      d[i] = v
      d[i + 1] = v
      d[i + 2] = v
      d[i + 3] = 255
    }
    ctx.putImageData(img, 0, 0)
  } else {
    // Micro-fluted precision parallel grooves (high-contrast metallic ridges)
    ctx.fillStyle = '#141414'
    ctx.fillRect(0, 0, size, size)
    const pitch = 14
    for (let x = 0; x < size; x += pitch) {
      const g = ctx.createLinearGradient(x, 0, x + pitch, 0)
      g.addColorStop(0, '#121212')
      g.addColorStop(0.32, '#efefef')
      g.addColorStop(0.62, '#626262')
      g.addColorStop(1, '#121212')
      ctx.fillStyle = g
      ctx.fillRect(x, 0, pitch, size)
    }
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = Math.min(maxAnisotropy, 8)
  tex.needsUpdate = true
  return tex
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

/**
 * Exact 90-degree integer grid rotation around X / Y / Z axis (zero drift).
 */
function rotateGridCoord(gx: number, gy: number, gz: number, axis: Axis, dir: 1 | -1): [number, number, number] {
  if (axis === 'x') {
    // Right-hand rule around +X: y' = -dir * z, z' = dir * y
    return [gx, -dir * gz, dir * gy]
  }
  if (axis === 'y') {
    // Right-hand rule around +Y: x' = dir * z, z' = -dir * x
    return [dir * gz, gy, -dir * gx]
  }
  // Right-hand rule around +Z: x' = -dir * y, y' = dir * x
  return [-dir * gy, dir * gx, gz]
}

function snapAngleToRightAngle(rad: number): number {
  const halfPi = Math.PI / 2
  return Math.round(rad / halfPi) * halfPi
}

export default function EngineCore3D({
  running = false,
  boost = false,
  eventCount = 0,
  className = '',
}: EngineCore3DProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [webglReady, setWebglReady] = useState(false)
  const stateRef = useRef({ running, boost, pulse: 0 })
  const prevEventsRef = useRef(eventCount)

  useEffect(() => {
    stateRef.current.running = running
    stateRef.current.boost = boost
    if (eventCount > prevEventsRef.current) {
      stateRef.current.pulse = 1.0
      prevEventsRef.current = eventCount
    }
  }, [running, boost, eventCount])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let timedOut = false
    let committedFirstFrame = false
    // REA Redline #4: 3.5s WebGL timeout fuse — gracefully stays on static SVG fallback
    const fuseTimer = window.setTimeout(() => {
      if (!committedFirstFrame) {
        timedOut = true
      }
    }, 3500)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      window.clearTimeout(fuseTimer)
      return
    }

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let reducedMotion = motionQuery.matches
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.18
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.position = 'relative'
    renderer.domElement.style.zIndex = '2'
    container.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const envMap = createMonochromeStudioEnv(renderer)
    scene.environment = envMap

    const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 100)
    camera.position.set(0, 0, 7.3)

    // Calibrated pure white monochrome studio lighting
    const ambient = new THREE.AmbientLight(0xffffff, 0.16)
    scene.add(ambient)

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.9)
    keyLight.position.set(4.8, 6.2, 5.4)
    scene.add(keyLight)

    const rimLight = new THREE.DirectionalLight(0xe5e7eb, 1.8)
    rimLight.position.set(-5.8, 2.8, 3.6)
    scene.add(rimLight)

    const backRim = new THREE.DirectionalLight(0xffffff, 1.5)
    backRim.position.set(-1.5, -4.5, -5.5)
    scene.add(backRim)

    // Whisper emerald core glow ONLY active while autopilot is genuinely running
    const coreStatusLight = new THREE.PointLight(0x10b981, 0, 4.5, 2)
    coreStatusLight.position.set(0, 0, 0)
    scene.add(coreStatusLight)

    const rootGroup = new THREE.Group()
    scene.add(rootGroup)

    const cubeGroup = new THREE.Group()
    // Resend signature sculpted 3-plane isometric angle
    cubeGroup.rotation.set(0.42, -0.66, 0.22)
    rootGroup.add(cubeGroup)

    const pivotGroup = new THREE.Group()
    cubeGroup.add(pivotGroup)

    // Procedural PBR micro-textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy()
    const texKnurled = createProceduralTexture('knurled', maxAniso)
    const texBrushed = createProceduralTexture('brushed', maxAniso)
    const texBlasted = createProceduralTexture('blasted', maxAniso)
    const texFluted = createProceduralTexture('fluted', maxAniso)
    const textures = [texKnurled, texBrushed, texBlasted, texFluted]

    // 5 Dark-on-Dark Industrial Finishes calibrated for dramatic tactile contrast
    const matKnurledCarbon = new THREE.MeshPhysicalMaterial({
      color: 0x353942,
      map: texKnurled,
      metalness: 0.78,
      roughness: 0.36,
      bumpMap: texKnurled,
      bumpScale: 0.048,
      roughnessMap: texKnurled,
      clearcoat: 0.45,
      clearcoatRoughness: 0.26,
      envMapIntensity: 2.15,
    })

    const matBrushedBlack = new THREE.MeshPhysicalMaterial({
      color: 0x2e323a,
      map: texBrushed,
      metalness: 0.88,
      roughness: 0.28,
      bumpMap: texBrushed,
      bumpScale: 0.028,
      roughnessMap: texBrushed,
      clearcoat: 0.65,
      clearcoatRoughness: 0.16,
      envMapIntensity: 2.25,
    })

    const matPianoObsidian = new THREE.MeshPhysicalMaterial({
      color: 0x040406,
      metalness: 0.84,
      roughness: 0.04,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      envMapIntensity: 2.2,
    })

    const matBlastedMatte = new THREE.MeshPhysicalMaterial({
      color: 0x1a1c21,
      metalness: 0.48,
      roughness: 0.62,
      bumpMap: texBlasted,
      bumpScale: 0.016,
      clearcoat: 0.12,
      clearcoatRoughness: 0.5,
      envMapIntensity: 1.35,
    })

    const matFlutedTitanium = new THREE.MeshPhysicalMaterial({
      color: 0x30343d,
      map: texFluted,
      metalness: 0.86,
      roughness: 0.32,
      bumpMap: texFluted,
      bumpScale: 0.042,
      roughnessMap: texFluted,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      envMapIntensity: 2.15,
    })

    const materials = [
      matKnurledCarbon,
      matBrushedBlack,
      matPianoObsidian,
      matBlastedMatte,
      matFlutedTitanium,
    ]

    // Tight precision bevelled cubies (0.685 size, 0.715 step -> 0.03 crisp dark recessed seam)
    const subGeo = new RoundedBoxGeometry(0.688, 0.688, 0.688, 5, 0.058)
    const step = 0.715
    const cubies: CubieState[] = []

    // Deterministic curated distribution so every visible face displays rich texture variety
    let idx = 0
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue
          // Ensure center-front / prominent faces get knurled & brushed textures like Resend hero
          let mat: THREE.Material
          if (x === 0 && y === 0 && z === 1) mat = matKnurledCarbon
          else if ((x === 1 && y === 0 && z === 1) || (x === 0 && y === 1 && z === 1)) mat = matBrushedBlack
          else if ((x === -1 && y === 1 && z === 1) || (x === 1 && y === -1 && z === 1)) mat = matPianoObsidian
          else mat = materials[(idx * 7 + (x + 2) * 3 + (y + 2)) % materials.length]
          idx += 1

          const mesh = new THREE.Mesh(subGeo, mat)
          mesh.position.set(x * step, y * step, z * step)
          cubeGroup.add(mesh)
          cubies.push({ mesh, gx: x, gy: y, gz: z })
        }
      }
    }

    // Responsive sizing inside the right-hand hero container
    const updateSize = () => {
      const w = Math.max(container.clientWidth, 1)
      const h = Math.max(container.clientHeight, 1)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }
    updateSize()
    const resizeObserver = new ResizeObserver(updateSize)
    resizeObserver.observe(container)

    // True Rubik's Cube 90-degree Slice Turn State Machine
    let turnActive = false
    let turnAxis: Axis = 'y'
    let turnLayer: -1 | 0 | 1 = -1
    let turnDir: 1 | -1 = 1
    let turnElapsed = 0
    let turnDuration = 0.95
    let turnCubies: CubieState[] = []
    let pauseRemaining = 0.9
    let lastAxis: Axis = 'z'

    const startNextTurn = () => {
      const isRunning = stateRef.current.running
      // Alternate orthogonal axes for crisp Rubik's choreography
      const candidates: Axis[] = (['x', 'y', 'z'] as Axis[]).filter((a) => a !== lastAxis)
      turnAxis = candidates[Math.floor(Math.random() * candidates.length)]
      lastAxis = turnAxis

      // Favor outer layers (-1, +1) most often like a real Rubik's solve, occasional middle slice
      const layers: (-1 | 0 | 1)[] = [-1, 1, -1, 1, 0]
      turnLayer = layers[Math.floor(Math.random() * layers.length)]
      turnDir = Math.random() > 0.5 ? 1 : -1
      turnElapsed = 0
      turnDuration = isRunning ? 0.56 : 0.96

      pivotGroup.position.set(0, 0, 0)
      pivotGroup.rotation.set(0, 0, 0)
      pivotGroup.updateMatrixWorld(true)

      turnCubies = cubies.filter((c) => {
        if (turnAxis === 'x') return c.gx === turnLayer
        if (turnAxis === 'y') return c.gy === turnLayer
        return c.gz === turnLayer
      })

      for (const c of turnCubies) {
        pivotGroup.attach(c.mesh)
      }
      turnActive = true
    }

    const finishTurn = () => {
      pivotGroup.rotation[turnAxis] = turnDir * (Math.PI / 2)
      pivotGroup.updateMatrixWorld(true)

      for (const c of turnCubies) {
        cubeGroup.attach(c.mesh)
        const [nx, ny, nz] = rotateGridCoord(c.gx, c.gy, c.gz, turnAxis, turnDir)
        c.gx = nx
        c.gy = ny
        c.gz = nz
        // Snap exact position and right-angle orientation to eliminate floating-point drift forever
        c.mesh.position.set(nx * step, ny * step, nz * step)
        c.mesh.rotation.set(
          snapAngleToRightAngle(c.mesh.rotation.x),
          snapAngleToRightAngle(c.mesh.rotation.y),
          snapAngleToRightAngle(c.mesh.rotation.z)
        )
      }

      pivotGroup.rotation.set(0, 0, 0)
      turnCubies = []
      turnActive = false
      pauseRemaining = stateRef.current.running ? 0.28 : 1.25
    }

    // Direct Click-Drag 360 Orbit with Smooth Damped Inertia (Resend + Lusion feel)
    let isDragging = false
    let lastX = 0
    let lastY = 0
    let velX = 0
    let velY = 0

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true
      lastX = e.clientX
      lastY = e.clientY
      container.style.cursor = 'grabbing'
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return
      const dx = e.clientX - lastX
      const dy = e.clientY - lastY
      velX = dx * 0.0075
      velY = dy * 0.0075
      cubeGroup.rotation.y += velX
      cubeGroup.rotation.x += velY
      lastX = e.clientX
      lastY = e.clientY
    }

    const onPointerUp = () => {
      if (!isDragging) return
      isDragging = false
      container.style.cursor = 'grab'
    }

    container.style.cursor = 'grab'
    container.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerup', onPointerUp, { passive: true })

    let rafId = 0
    const clock = new THREE.Clock()

    const renderFrame = () => {
      if (timedOut) return
      const dt = Math.min(clock.getDelta(), 0.05)
      const t = clock.getElapsedTime()
      const { running: isRunning, boost: isBoost, pulse } = stateRef.current
      stateRef.current.pulse = Math.max(0, pulse - dt * 1.5)

      // Smooth inertial coast + composed Resend slow ambient tumbling
      if (!isDragging && !reducedMotion) {
        const ambientSpeed = isRunning ? 0.24 : isBoost ? 0.14 : 0.085
        cubeGroup.rotation.y += velX + dt * ambientSpeed
        cubeGroup.rotation.x += velY + dt * (ambientSpeed * 0.42)
        velX *= 0.92
        velY *= 0.92
      }

      // Gentle levitation breath (disabled under reduced-motion)
      rootGroup.position.y = reducedMotion ? 0 : Math.sin(t * 0.75) * 0.07

      // Whisper emerald internal core light strictly when running
      const targetCore = isRunning ? 2.0 + pulse * 2.8 : 0
      coreStatusLight.intensity += (targetCore - coreStatusLight.intensity) * 0.08

      // Drive the independent 90-degree Rubik's slice turn state machine
      if (!reducedMotion) {
        if (turnActive) {
          turnElapsed += dt
          const progress = Math.min(1, turnElapsed / turnDuration)
          const eased = easeInOutCubic(progress)
          pivotGroup.rotation[turnAxis] = eased * turnDir * (Math.PI / 2)
          if (progress >= 1) {
            finishTurn()
          }
        } else {
          pauseRemaining -= dt
          if (pauseRemaining <= 0) {
            startNextTurn()
          }
        }
      }

      renderer.render(scene, camera)
      if (!committedFirstFrame) {
        committedFirstFrame = true
        window.clearTimeout(fuseTimer)
        setWebglReady(true)
      }
      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches
      if (reducedMotion) {
        window.cancelAnimationFrame(rafId)
        renderer.render(scene, camera)
      } else {
        clock.getDelta()
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }
    motionQuery.addEventListener('change', onMotionChange)

    renderFrame()

    return () => {
      window.clearTimeout(fuseTimer)
      window.cancelAnimationFrame(rafId)
      motionQuery.removeEventListener('change', onMotionChange)
      container.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      resizeObserver.disconnect()
      subGeo.dispose()
      materials.forEach((m) => m.dispose())
      textures.forEach((tex) => tex.dispose())
      envMap.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    }
  }, [])

  return (
    <div
      ref={containerRef}
      data-webgl-quad="engine-core-3d"
      className={`relative aspect-[11/9] w-full select-none overflow-hidden ${className}`}
      role="img"
      aria-label="交互式 3D 黑曜石魔方（可拖拽旋转）"
    >
      {/* REA Layer 1 Zero-WebGL Static Fallback (instant 0ms LCP & 3.5s fuse target) */}
      <svg
        viewBox="0 0 440 360"
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-[1] h-full w-full transition-opacity duration-500 ${
          webglReady ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <defs>
          <linearGradient id="obsTop" x1="120" y1="40" x2="320" y2="180" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2c3038" />
            <stop offset="100%" stopColor="#0f1115" />
          </linearGradient>
          <linearGradient id="obsLeft" x1="90" y1="120" x2="220" y2="310" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1b1e24" />
            <stop offset="100%" stopColor="#060709" />
          </linearGradient>
          <linearGradient id="obsRight" x1="220" y1="120" x2="350" y2="310" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#111318" />
            <stop offset="100%" stopColor="#030305" />
          </linearGradient>
        </defs>
        <polygon points="220,44 344,114 220,184 96,114" fill="url(#obsTop)" stroke="rgba(255,255,255,0.2)" strokeWidth="1.2" />
        <polygon points="96,114 220,184 220,318 96,248" fill="url(#obsLeft)" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" />
        <polygon points="344,114 220,184 220,318 344,248" fill="url(#obsRight)" stroke="rgba(255,255,255,0.12)" strokeWidth="1.2" />
        {/* Isometric 3x3 precision seam lines */}
        <path
          d="M137 91L261 161M179 67L303 137M137 137L261 67M179 161L303 91M96 159L220 229M96 204L220 274M137 137V271M179 161V295M344 159L220 229M344 204L220 274M303 137V271M261 161V295"
          stroke="rgba(255,255,255,0.15)"
          strokeWidth="1"
        />
      </svg>
    </div>
  )
}
