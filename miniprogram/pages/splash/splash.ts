import {
  SplashGesturePoint,
  SplashPhase,
  canEnterWordMatch,
  canRevealMeadow,
  clampSplashProgress,
  easeSplashProgress,
  isUpwardRevealGesture,
  splashLogoProgress,
  splashPlayStyle,
} from '../../engine/splash'

interface CanvasEntry {
  node: WechatMiniprogram.Canvas
  width: number
  height: number
}

interface SplashPageInstance {
  setData(data: { phase: SplashPhase; playStyle: string }): void
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  age: number
  life: number
  color: string
}

interface GrassBlade {
  x: number
  y: number
  length: number
  lean: number
  width: number
  phase: number
  speed: number
  sway: number
  color: string
  alpha: number
}

interface Flower {
  x: number
  y: number
  size: number
  phase: number
}

interface SplashRuntime {
  meadowCanvas: WechatMiniprogram.Canvas
  sceneCanvas: WechatMiniprogram.Canvas
  meadowContext: ReturnType<WechatMiniprogram.Canvas['getContext']>
  sceneContext: ReturnType<WechatMiniprogram.Canvas['getContext']>
  width: number
  height: number
  safeBottom: number
  frameRequestId: number | null
  introStartedAt: number
  revealStartedAt: number | null
  pausedAt: number | null
  lastFrameAt: number
  lastParticleAt: number
  lowPerformance: boolean
  particles: Particle[]
  grass: GrassBlade[]
  flowers: Flower[]
}

const SKY_ASSET = '/assets/splash-v5-sky.jpg'
const HOME_ROUTE = '/pages/index/index'
const BUTTERFLY_ENTRANCE_MS = 720
const LOGO_DRAW_DELAY_MS = 220
const LOGO_DRAW_DURATION_MS = 1550
const MEADOW_REVEAL_MS = 1350
const ENTER_TRANSITION_MS = 80

let runtime: SplashRuntime | null = null
let currentPhase: SplashPhase = 'intro'
let gestureStart: SplashGesturePoint | null = null
let pageVisible = false
let navigationTimer: number | null = null
let readyTimer: number | null = null
let randomSeed = 62021

const seededRandom = (): number => {
  randomSeed = (randomSeed * 1664525 + 1013904223) >>> 0
  return randomSeed / 4294967296
}

const between = (minimum: number, maximum: number): number => (
  minimum + (maximum - minimum) * seededRandom()
)

const drawLeaf = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  x: number,
  y: number,
  length: number,
  curve: number,
  width: number,
  color: string,
  alpha: number,
): void => {
  context.globalAlpha = alpha
  context.fillStyle = color
  context.beginPath()
  context.moveTo(x, y)
  context.quadraticCurveTo(x + curve * 0.25, y - length * 0.4, x + curve, y - length)
  context.quadraticCurveTo(x + curve * 0.45 + width * 0.75, y - length * 0.45, x + width * 0.35, y)
  context.closePath()
  context.fill()
  context.globalAlpha = 1
}

const hillY = (layer: number, x: number, width: number, height: number): number => {
  const ratio = x / Math.max(1, width)
  const shapes = [
    0.718 - 0.032 * ratio + 0.011 * Math.sin(ratio * 5.4 + 1.6),
    0.769 - 0.059 * ratio + 0.023 * Math.sin(ratio * 5.7 + 0.9),
    0.842 - 0.061 * ratio + 0.022 * Math.sin(ratio * 6.5 + 2.7),
    0.928 - 0.058 * ratio + 0.021 * Math.sin(ratio * 5.2 + 0.4),
  ]
  return height * shapes[layer]
}

const traceHill = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  layer: number,
  width: number,
  height: number,
): void => {
  context.beginPath()
  context.moveTo(-24, height + 20)
  for (let x = -20; x <= width + 20; x += 3) {
    context.lineTo(x, hillY(layer, x, width, height))
  }
  context.lineTo(width + 20, height + 25)
  context.closePath()
}

const drawFlower = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  x: number,
  y: number,
  size: number,
  alpha = 0.92,
): void => {
  context.save()
  context.globalAlpha = alpha
  context.fillStyle = '#fffef0'
  for (let petal = 0; petal < 5; petal += 1) {
    const angle = petal * Math.PI * 2 / 5
    context.beginPath()
    context.arc(x + Math.cos(angle) * size, y + Math.sin(angle) * size, size * 0.62, 0, Math.PI * 2)
    context.fill()
  }
  context.fillStyle = '#e6c66b'
  context.beginPath()
  context.arc(x, y, size * 0.43, 0, Math.PI * 2)
  context.fill()
  context.restore()
}

const drawStaticMeadow = (activeRuntime: SplashRuntime): void => {
  const { meadowContext: context, width, height, lowPerformance } = activeRuntime
  randomSeed = 62021
  context.clearRect(0, 0, width, height)
  const palettes = [
    ['#d7ebae', '#b7d58b', '#9abf80', '#dfe4a7'],
    ['#bddb8b', '#a8cf79', '#72ae67', '#e9eaa7'],
    ['#97c36c', '#6ea65f', '#4f8f58', '#d3dd8a'],
    ['#78b35d', '#619953', '#417c47', '#b3d977'],
  ]
  const gradients = [
    ['#d0e2a0', '#abc985'],
    ['#acd27e', '#8bb56c'],
    ['#92c365', '#68a058'],
    ['#85b95e', '#4c8c4f'],
  ]
  const textureCounts = lowPerformance ? [520, 700, 900, 1100] : [1000, 1300, 1700, 2200]

  for (let layer = 0; layer < 4; layer += 1) {
    const gradient = context.createLinearGradient(0, height * 0.58, 0, height)
    gradient.addColorStop(0, gradients[layer][0])
    gradient.addColorStop(1, gradients[layer][1])
    traceHill(context, layer, width, height)
    context.fillStyle = gradient
    context.fill()
    context.save()
    traceHill(context, layer, width, height)
    context.clip()
    for (let index = 0; index < textureCounts[layer]; index += 1) {
      const x = between(-4, width + 4)
      const surface = hillY(layer, x, width, height)
      const depthRange = [24, 36, 48, 64][layer]
      const y = seededRandom() < 0.82 ? surface + between(0, depthRange) : between(surface, height + 8)
      const distance = (y - surface) / Math.max(1, height - surface)
      const scale = [0.6, 0.75, 0.9, 1.05][layer]
      drawLeaf(
        context,
        x,
        y,
        (3.5 + distance * 9) * scale * between(0.75, 1.6),
        between(-2.5, 3.5) * scale,
        between(0.65, 1.55) * scale,
        palettes[layer][Math.floor(seededRandom() * palettes[layer].length)],
        between(0.3, 0.76),
      )
    }
    const lightDots = lowPerformance ? 65 + layer * 18 : 120 + layer * 42
    for (let index = 0; index < lightDots; index += 1) {
      const x = between(0, width)
      const y = between(hillY(layer, x, width, height) + 5, height)
      context.fillStyle = seededRandom() > 0.37 ? 'rgba(250,248,214,.6)' : 'rgba(228,235,177,.46)'
      context.beginPath()
      context.arc(x, y, between(0.35, 1.05), 0, Math.PI * 2)
      context.fill()
    }
    context.restore()
  }
  const sunlight = context.createRadialGradient(width * 0.06, height * 0.74, 5, width * 0.06, height * 0.74, width * 0.84)
  sunlight.addColorStop(0, 'rgba(255,247,193,.27)')
  sunlight.addColorStop(1, 'rgba(255,247,193,0)')
  context.fillStyle = sunlight
  context.fillRect(0, height * 0.64, width, height * 0.4)
  const staticFlowers = lowPerformance ? 22 : 42
  for (let index = 0; index < staticFlowers; index += 1) {
    drawFlower(context, between(8, width - 8), between(height * 0.79, height * 0.99), between(1.3, 3.8), between(0.58, 0.92))
  }
}

const buildForeground = (activeRuntime: SplashRuntime): void => {
  randomSeed = 14321
  activeRuntime.grass = []
  activeRuntime.flowers = []
  const grassCount = activeRuntime.lowPerformance ? 72 : 142
  const flowerCount = activeRuntime.lowPerformance ? 12 : 26
  const palette = ['#4f8f58', '#5f9d58', '#76ad61', '#96c56d']
  for (let index = 0; index < grassCount; index += 1) {
    activeRuntime.grass.push({
      x: between(-12, activeRuntime.width + 12),
      y: between(activeRuntime.height * 0.82, activeRuntime.height * 1.03),
      length: between(12, 38),
      lean: between(-0.3, 0.62),
      width: between(0.55, 1.35),
      phase: between(0, Math.PI * 2),
      speed: between(0.7, 1.35),
      sway: between(1.1, 3.8),
      color: palette[Math.floor(seededRandom() * palette.length)],
      alpha: between(0.38, 0.78),
    })
  }
  for (let index = 0; index < flowerCount; index += 1) {
    activeRuntime.flowers.push({
      x: between(8, activeRuntime.width - 8),
      y: between(activeRuntime.height * 0.83, activeRuntime.height * 0.99),
      size: between(1.8, 4.6),
      phase: between(0, Math.PI * 2),
    })
  }
}

const drawWing = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  side: -1 | 1,
  fill: string,
  vein: string,
  flap: number,
): void => {
  context.save()
  context.scale(side * flap, 1)
  context.beginPath()
  context.moveTo(0, 0)
  context.bezierCurveTo(12, -25, 29, -20, 22, -2)
  context.bezierCurveTo(28, 14, 10, 22, 0, 3)
  context.closePath()
  context.fillStyle = fill
  context.strokeStyle = 'rgba(255,255,255,.92)'
  context.lineWidth = 1.1
  context.fill()
  context.stroke()
  context.beginPath()
  context.moveTo(2, 0)
  context.quadraticCurveTo(12, -10, 20, -14)
  context.moveTo(2, 2)
  context.quadraticCurveTo(12, 10, 18, 12)
  context.strokeStyle = vein
  context.lineWidth = 0.65
  context.stroke()
  context.restore()
}

const drawButterfly = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  x: number,
  y: number,
  angle: number,
  scale: number,
  flap: number,
  palette: 'gold' | 'blue',
  alpha: number,
): void => {
  context.save()
  context.globalAlpha = alpha
  context.translate(x, y)
  context.rotate(angle * Math.PI / 180)
  context.scale(scale, scale)
  context.shadowBlur = 9
  context.shadowColor = palette === 'gold' ? 'rgba(255,239,183,.72)' : 'rgba(219,248,255,.72)'
  drawWing(context, -1, palette === 'gold' ? '#fff2c5' : '#e5f8ff', palette === 'gold' ? '#d9b979' : '#82b5ca', flap)
  drawWing(context, 1, palette === 'gold' ? '#ffd99d' : '#b9e5f5', palette === 'gold' ? '#d9b979' : '#82b5ca', flap)
  context.shadowBlur = 0
  context.beginPath()
  context.moveTo(0, -8)
  context.lineTo(0, 10)
  context.strokeStyle = palette === 'gold' ? '#9e927b' : '#7897a4'
  context.lineWidth = 2
  context.lineCap = 'round'
  context.stroke()
  context.restore()
}

const addParticle = (activeRuntime: SplashRuntime, x: number, y: number, color: string, radius = 1): void => {
  const maximum = activeRuntime.lowPerformance ? 42 : 88
  if (activeRuntime.particles.length >= maximum) activeRuntime.particles.shift()
  activeRuntime.particles.push({
    x,
    y,
    vx: (Math.random() - 0.5) * 26,
    vy: (Math.random() - 0.55) * 25,
    radius: radius * (0.55 + Math.random() * 0.7),
    age: 0,
    life: 0.75 + Math.random() * 0.9,
    color,
  })
}

const drawParticles = (activeRuntime: SplashRuntime, deltaSeconds: number): void => {
  const context = activeRuntime.sceneContext
  for (let index = activeRuntime.particles.length - 1; index >= 0; index -= 1) {
    const particle = activeRuntime.particles[index]
    particle.age += deltaSeconds
    particle.x += particle.vx * deltaSeconds
    particle.y += particle.vy * deltaSeconds
    if (particle.age >= particle.life) {
      activeRuntime.particles.splice(index, 1)
      continue
    }
    context.save()
    context.globalAlpha = (1 - particle.age / particle.life) * 0.72
    context.fillStyle = particle.color
    context.shadowBlur = particle.radius * 6
    context.shadowColor = particle.color
    context.beginPath()
    context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2)
    context.fill()
    context.restore()
  }
}

const traceWm = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  originX: number,
  originY: number,
  scaleX: number,
  scaleY: number,
): void => {
  context.beginPath()
  context.moveTo(originX + 26 * scaleX, originY + 27 * scaleY)
  context.bezierCurveTo(originX + 42 * scaleX, originY + 77 * scaleY, originX + 52 * scaleX, originY + 121 * scaleY, originX + 65 * scaleX, originY + 118 * scaleY)
  context.bezierCurveTo(originX + 82 * scaleX, originY + 113 * scaleY, originX + 93 * scaleX, originY + 54 * scaleY, originX + 106 * scaleX, originY + 53 * scaleY)
  context.bezierCurveTo(originX + 117 * scaleX, originY + 54 * scaleY, originX + 119 * scaleX, originY + 115 * scaleY, originX + 136 * scaleX, originY + 119 * scaleY)
  context.bezierCurveTo(originX + 153 * scaleX, originY + 118 * scaleY, originX + 161 * scaleX, originY + 73 * scaleY, originX + 177 * scaleX, originY + 29 * scaleY)
  context.moveTo(originX + 195 * scaleX, originY + 118 * scaleY)
  context.bezierCurveTo(originX + 201 * scaleX, originY + 87 * scaleY, originX + 211 * scaleX, originY + 32 * scaleY, originX + 218 * scaleX, originY + 28 * scaleY)
  context.bezierCurveTo(originX + 225 * scaleX, originY + 26 * scaleY, originX + 248 * scaleX, originY + 87 * scaleY, originX + 252 * scaleX, originY + 86 * scaleY)
  context.bezierCurveTo(originX + 259 * scaleX, originY + 86 * scaleY, originX + 286 * scaleX, originY + 27 * scaleY, originX + 293 * scaleX, originY + 28 * scaleY)
  context.bezierCurveTo(originX + 300 * scaleX, originY + 32 * scaleY, originX + 304 * scaleX, originY + 94 * scaleY, originX + 309 * scaleX, originY + 117 * scaleY)
}

const drawWmLogo = (activeRuntime: SplashRuntime, progress: number): void => {
  if (progress <= 0) return
  const context = activeRuntime.sceneContext
  const logoWidth = Math.min(activeRuntime.width * 0.83, 340)
  const scaleX = logoWidth / 330
  const scaleY = scaleX
  const logoHeight = 150 * scaleY
  const originX = (activeRuntime.width - logoWidth) / 2
  const originY = Math.max(74, activeRuntime.height * 0.39 - logoHeight / 2)
  const pathLength = 700 * scaleX
  const easedProgress = easeSplashProgress(progress)
  const gradient = context.createLinearGradient(originX, originY, originX + logoWidth, originY + logoHeight)
  gradient.addColorStop(0, '#fff3bd')
  gradient.addColorStop(0.28, '#d8f3fb')
  gradient.addColorStop(0.5, '#fffef2')
  gradient.addColorStop(0.72, '#a9d8d5')
  gradient.addColorStop(1, '#ffe9a9')
  context.save()
  context.setLineDash([pathLength, pathLength])
  context.lineDashOffset = pathLength * (1 - easedProgress)
  context.lineCap = 'round'
  context.lineJoin = 'round'
  traceWm(context, originX, originY, scaleX, scaleY)
  context.strokeStyle = 'rgba(255,253,218,.42)'
  context.shadowBlur = 18
  context.shadowColor = 'rgba(255,255,225,.7)'
  context.lineWidth = 15 * scaleX
  context.stroke()
  context.shadowBlur = 8
  context.strokeStyle = gradient
  context.lineWidth = 7.5 * scaleX
  context.stroke()
  context.restore()
  const wordmarkProgress = clampSplashProgress((progress - 0.34) / 0.48)
  if (wordmarkProgress <= 0) return
  context.save()
  context.globalAlpha = easeSplashProgress(wordmarkProgress)
  context.textAlign = 'center'
  context.fillStyle = '#416e70'
  context.font = `${Math.max(20, activeRuntime.width * 0.057)}px Georgia`
  context.fillText('W o r d M a t c h', activeRuntime.width / 2, originY + logoHeight + 8)
  context.fillStyle = '#6b9892'
  context.font = `italic ${Math.max(11, activeRuntime.width * 0.029)}px Georgia`
  context.fillText('Every word opens a world.', activeRuntime.width / 2, originY + logoHeight + 34)
  context.restore()
}

const traceRoundedRect = (
  context: ReturnType<WechatMiniprogram.Canvas['getContext']>,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void => {
  const safeRadius = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + safeRadius, y)
  context.lineTo(x + width - safeRadius, y)
  context.quadraticCurveTo(x + width, y, x + width, y + safeRadius)
  context.lineTo(x + width, y + height - safeRadius)
  context.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height)
  context.lineTo(x + safeRadius, y + height)
  context.quadraticCurveTo(x, y + height, x, y + height - safeRadius)
  context.lineTo(x, y + safeRadius)
  context.quadraticCurveTo(x, y, x + safeRadius, y)
  context.closePath()
}

const drawPlayButton = (
  activeRuntime: SplashRuntime,
  revealProgress: number,
  logoProgress: number,
): void => {
  const revealReady = clampSplashProgress((revealProgress - 0.64) / 0.36)
  const logoReady = clampSplashProgress((logoProgress - 0.72) / 0.28)
  const progress = easeSplashProgress(Math.min(revealReady, logoReady))
  if (progress <= 0) return

  const context = activeRuntime.sceneContext
  const width = Math.min(activeRuntime.width * 0.59, 220)
  const height = Math.max(54, Math.min(60, activeRuntime.width * 0.155))
  const finalY = activeRuntime.height - activeRuntime.safeBottom - activeRuntime.height * 0.14 - height
  const meadowOffset = (1 - easeSplashProgress(revealProgress)) * activeRuntime.height * 0.12
  const x = (activeRuntime.width - width) / 2
  const y = finalY + meadowOffset + (1 - progress) * 18
  const capsuleSize = height - 10
  const capsuleX = x + 6
  const capsuleY = y + 5

  context.save()
  context.globalAlpha = progress
  context.shadowBlur = 24
  context.shadowOffsetY = 10
  context.shadowColor = 'rgba(57,107,81,.22)'
  traceRoundedRect(context, x, y, width, height, height / 2)
  const glass = context.createLinearGradient(x, y, x, y + height)
  glass.addColorStop(0, 'rgba(250,255,252,.72)')
  glass.addColorStop(1, 'rgba(225,244,234,.5)')
  context.fillStyle = glass
  context.fill()
  context.shadowBlur = 0
  context.shadowOffsetY = 0
  context.strokeStyle = 'rgba(255,255,255,.82)'
  context.lineWidth = 1
  context.stroke()

  traceRoundedRect(context, capsuleX, capsuleY, capsuleSize, capsuleSize, capsuleSize / 2)
  context.fillStyle = 'rgba(255,255,255,.34)'
  context.fill()
  context.strokeStyle = 'rgba(255,255,255,.55)'
  context.stroke()

  const triangleCenterX = capsuleX + capsuleSize / 2 + 2
  const triangleCenterY = capsuleY + capsuleSize / 2
  context.beginPath()
  context.moveTo(triangleCenterX - 6, triangleCenterY - 9)
  context.lineTo(triangleCenterX + 9, triangleCenterY)
  context.lineTo(triangleCenterX - 6, triangleCenterY + 9)
  context.closePath()
  context.fillStyle = 'rgba(255,255,255,.98)'
  context.fill()

  context.fillStyle = '#315b50'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = `${Math.max(17, activeRuntime.width * 0.047)}px Georgia`
  context.fillText('P L A Y', x + capsuleSize + (width - capsuleSize) / 2 - 2, y + height / 2 + 1)
  context.restore()
}

const drawForeground = (activeRuntime: SplashRuntime, now: number, revealProgress: number): void => {
  if (activeRuntime.revealStartedAt === null) return
  const context = activeRuntime.sceneContext
  const offset = (1 - easeSplashProgress(revealProgress)) * activeRuntime.height * 0.27
  const seconds = now / 1000
  context.save()
  context.translate(0, offset)
  for (const blade of activeRuntime.grass) {
    drawLeaf(
      context,
      blade.x,
      blade.y,
      blade.length,
      blade.length * blade.lean + Math.sin(seconds * blade.speed + blade.phase) * blade.sway,
      blade.width,
      blade.color,
      blade.alpha,
    )
  }
  for (const flower of activeRuntime.flowers) {
    drawFlower(context, flower.x + Math.sin(seconds * 0.9 + flower.phase) * 2.1, flower.y, flower.size)
  }
  context.restore()
}

const drawButterflies = (activeRuntime: SplashRuntime, now: number, revealProgress: number): void => {
  const context = activeRuntime.sceneContext
  const elapsed = now - activeRuntime.introStartedAt
  const logoElapsed = activeRuntime.revealStartedAt === null ? 0 : now - activeRuntime.revealStartedAt
  const entrance = easeSplashProgress(elapsed / BUTTERFLY_ENTRANCE_MS)
  const collapse = activeRuntime.revealStartedAt === null ? 0 : easeSplashProgress(logoElapsed / 620)
  const opacity = activeRuntime.revealStartedAt === null
    ? entrance
    : entrance * (1 - collapse)
  const seconds = elapsed / 1000
  const flap = 0.35 + (Math.sin(seconds * 24) + 1) * 0.325
  const orbitAngle = seconds * 0.82 - Math.PI * 0.55 + collapse * 0.7
  const orbitScale = 1 - collapse * 0.78
  const orbitCenterX = activeRuntime.width * 0.5
  const orbitCenterY = activeRuntime.height * 0.36
  const orbitRadiusX = activeRuntime.width * 0.22 * orbitScale
  const orbitRadiusY = activeRuntime.height * 0.067 * orbitScale
  const blueAngle = orbitAngle + Math.PI
  const goldX = orbitCenterX + Math.cos(orbitAngle) * orbitRadiusX
  const blueX = orbitCenterX + Math.cos(blueAngle) * orbitRadiusX
  const goldY = orbitCenterY + Math.sin(orbitAngle) * orbitRadiusY + Math.sin(seconds * 5.8) * 3
  const blueY = orbitCenterY + Math.sin(blueAngle) * orbitRadiusY - Math.sin(seconds * 5.2) * 3
  const butterflyScale = (0.48 + entrance * 0.26) * (1 - collapse * 0.18)
  const goldHeading = orbitAngle * 180 / Math.PI + 90
  const blueHeading = blueAngle * 180 / Math.PI + 90
  drawButterfly(context, goldX, goldY, goldHeading, butterflyScale, flap, 'gold', opacity)
  drawButterfly(context, blueX, blueY, blueHeading, butterflyScale, flap, 'blue', opacity)
  if (opacity > 0.08 && now - activeRuntime.lastParticleAt >= (activeRuntime.lowPerformance ? 90 : 55)) {
    activeRuntime.lastParticleAt = now
    addParticle(activeRuntime, goldX - 15, goldY + (Math.random() - 0.5) * 18, '#fff4bc')
    addParticle(activeRuntime, blueX + 15, blueY + (Math.random() - 0.5) * 18, '#def7ff')
  }
  if (revealProgress <= 0) return
  const meadowOffset = (1 - easeSplashProgress(revealProgress)) * activeRuntime.height * 0.27
  const extraOpacity = easeSplashProgress(revealProgress) * 0.82
  const paths = [
    { x: activeRuntime.width * (0.17 + 0.25 * Math.sin(seconds * 0.24 + 0.1)), y: activeRuntime.height * (0.67 - 0.13 * Math.cos(seconds * 0.19)) + meadowOffset, angle: 15, palette: 'gold' as const, color: '#fff4bc' },
    { x: activeRuntime.width * (0.76 - 0.22 * Math.sin(seconds * 0.21 + 1)), y: activeRuntime.height * (0.57 + 0.09 * Math.cos(seconds * 0.23 + 0.9)) + meadowOffset, angle: -12, palette: 'blue' as const, color: '#def7ff' },
  ]
  for (const butterfly of paths) {
    drawButterfly(context, butterfly.x, butterfly.y, butterfly.angle + Math.sin(seconds) * 7, 0.58, flap, butterfly.palette, extraOpacity)
    if (now - activeRuntime.lastParticleAt < 18 && !activeRuntime.lowPerformance) {
      addParticle(activeRuntime, butterfly.x + (Math.random() - 0.5) * 18, butterfly.y, butterfly.color, 0.6)
    }
  }
}

const setPhase = (page: SplashPageInstance, phase: SplashPhase): void => {
  if (currentPhase === phase) return
  currentPhase = phase
  page.setData({ phase, playStyle: splashPlayStyle(phase) })
}

const renderFrame = (page: SplashPageInstance): void => {
  const activeRuntime = runtime
  if (!activeRuntime || !pageVisible || currentPhase === 'entering') return
  const now = Date.now()
  const frameInterval = activeRuntime.lowPerformance ? 42 : 30
  if (now - activeRuntime.lastFrameAt >= frameInterval) {
    const deltaSeconds = Math.min((now - activeRuntime.lastFrameAt) / 1000, 0.08)
    activeRuntime.lastFrameAt = now
    activeRuntime.sceneContext.clearRect(0, 0, activeRuntime.width, activeRuntime.height)
    const logoProgress = splashLogoProgress(
      now,
      activeRuntime.revealStartedAt,
      LOGO_DRAW_DELAY_MS,
      LOGO_DRAW_DURATION_MS,
    )
    const revealProgress = activeRuntime.revealStartedAt === null ? 0 : clampSplashProgress((now - activeRuntime.revealStartedAt) / MEADOW_REVEAL_MS)
    drawForeground(activeRuntime, now, revealProgress)
    drawButterflies(activeRuntime, now, revealProgress)
    drawWmLogo(activeRuntime, logoProgress)
    drawParticles(activeRuntime, deltaSeconds)
    drawPlayButton(activeRuntime, revealProgress, logoProgress)
    if (logoProgress >= 1 && revealProgress >= 1 && currentPhase === 'meadowRevealing') setPhase(page, 'ready')
  }
  activeRuntime.frameRequestId = activeRuntime.sceneCanvas.requestAnimationFrame(() => renderFrame(page))
}

const stopAnimation = (): void => {
  if (!runtime || runtime.frameRequestId === null) return
  runtime.sceneCanvas.cancelAnimationFrame(runtime.frameRequestId)
  runtime.frameRequestId = null
}

const resumeAnimation = (page: SplashPageInstance): void => {
  if (!runtime || runtime.frameRequestId !== null || !pageVisible || currentPhase === 'entering') return
  const now = Date.now()
  if (runtime.pausedAt !== null) {
    const pauseDuration = Math.max(0, now - runtime.pausedAt)
    runtime.introStartedAt += pauseDuration
    if (runtime.revealStartedAt !== null) runtime.revealStartedAt += pauseDuration
    runtime.pausedAt = null
  }
  runtime.lastFrameAt = now
  runtime.frameRequestId = runtime.sceneCanvas.requestAnimationFrame(() => renderFrame(page))
}

Page({
  data: {
    phase: 'intro' as SplashPhase,
    playStyle: splashPlayStyle('intro'),
    skyAsset: SKY_ASSET,
    skyFailed: false,
  },

  onLoad() {
    runtime = null
    currentPhase = 'intro'
    gestureStart = null
    pageVisible = true
    if (navigationTimer !== null) clearTimeout(navigationTimer)
    if (readyTimer !== null) clearTimeout(readyTimer)
    navigationTimer = null
    readyTimer = null
  },

  onReady() {
    const query = wx.createSelectorQuery().in(this)
    query.select('#meadowCanvas').fields({ node: true, size: true })
    query.select('#sceneCanvas').fields({ node: true, size: true })
    query.exec(result => {
      const meadow = result[0] as CanvasEntry | undefined
      const scene = result[1] as CanvasEntry | undefined
      if (!meadow?.node || !scene?.node || !scene.width || !scene.height) return
      const systemInfo = wx.getSystemInfoSync()
      const pixelRatio = Math.min(systemInfo.pixelRatio || 1, 2)
      const benchmarkLevel = typeof systemInfo.benchmarkLevel === 'number' ? systemInfo.benchmarkLevel : 0
      const lowPerformance = benchmarkLevel > 0 && benchmarkLevel <= 10
      const safeBottom = systemInfo.safeArea
        ? Math.max(0, (systemInfo.screenHeight || scene.height) - systemInfo.safeArea.bottom)
        : 0
      for (const entry of [meadow, scene]) {
        entry.node.width = Math.round(entry.width * pixelRatio)
        entry.node.height = Math.round(entry.height * pixelRatio)
        entry.node.getContext('2d').scale(pixelRatio, pixelRatio)
      }
      const now = Date.now()
      const initializedRuntime: SplashRuntime = {
        meadowCanvas: meadow.node,
        sceneCanvas: scene.node,
        meadowContext: meadow.node.getContext('2d'),
        sceneContext: scene.node.getContext('2d'),
        width: scene.width,
        height: scene.height,
        safeBottom,
        frameRequestId: null,
        introStartedAt: now,
        revealStartedAt: null,
        pausedAt: null,
        lastFrameAt: now,
        lastParticleAt: 0,
        lowPerformance,
        particles: [],
        grass: [],
        flowers: [],
      }
      runtime = initializedRuntime
      drawStaticMeadow(initializedRuntime)
      buildForeground(initializedRuntime)
      resumeAnimation(this)
    })
  },

  onShow() {
    pageVisible = true
    resumeAnimation(this)
  },

  onHide() {
    pageVisible = false
    if (runtime) runtime.pausedAt = Date.now()
    stopAnimation()
  },

  onTouchStart(event: WechatMiniprogram.TouchEvent) {
    if (!canRevealMeadow(currentPhase)) return
    const touch = event.touches[0]
    if (!touch) return
    gestureStart = { x: touch.clientX, y: touch.clientY }
  },

  noop() {
    // Intentionally consume page scrolling while preserving the native touch sequence.
  },

  onTouchEnd(event: WechatMiniprogram.TouchEvent) {
    const start = gestureStart
    gestureStart = null
    if (!start || !runtime || !canRevealMeadow(currentPhase)) return
    const touch = event.changedTouches[0]
    if (!touch) return
    if (!isUpwardRevealGesture(start, { x: touch.clientX, y: touch.clientY }, { viewportHeight: runtime.height })) return
    runtime.revealStartedAt = Date.now()
    setPhase(this, 'meadowRevealing')
    const readyDelay = Math.max(MEADOW_REVEAL_MS, LOGO_DRAW_DELAY_MS + LOGO_DRAW_DURATION_MS)
    readyTimer = setTimeout(() => {
      readyTimer = null
      if (currentPhase === 'meadowRevealing') setPhase(this, 'ready')
    }, readyDelay)
  },

  onTouchCancel() {
    gestureStart = null
  },

  enterWordMatch() {
    if (!canEnterWordMatch(currentPhase)) return
    setPhase(this, 'entering')
    gestureStart = null
    stopAnimation()
    navigationTimer = setTimeout(() => {
      navigationTimer = null
      wx.reLaunch({ url: HOME_ROUTE })
    }, ENTER_TRANSITION_MS)
  },

  onSkyError() {
    this.setData({ skyFailed: true })
  },

  onShareAppMessage() {
    return { title: 'Pan的英语｜单词配对闯关，边玩边背单词', path: HOME_ROUTE }
  },

  onShareTimeline() {
    return { title: 'Pan的英语｜单词配对闯关，边玩边背单词' }
  },

  onUnload() {
    pageVisible = false
    gestureStart = null
    stopAnimation()
    if (navigationTimer !== null) clearTimeout(navigationTimer)
    if (readyTimer !== null) clearTimeout(readyTimer)
    navigationTimer = null
    readyTimer = null
    runtime = null
  },
})
