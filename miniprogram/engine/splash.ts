export type SplashPhase = 'intro' | 'logoFormed' | 'meadowRevealing' | 'ready' | 'entering'

export interface SplashGesturePoint {
  x: number
  y: number
}

export interface SplashGestureOptions {
  viewportHeight: number
  minimumDistance?: number
  minimumStartRatio?: number
  maximumHorizontalRatio?: number
}

export const clampSplashProgress = (value: number): number => Math.max(0, Math.min(1, value))

export const easeSplashProgress = (value: number): number => {
  const progress = clampSplashProgress(value)
  return progress * progress * (3 - 2 * progress)
}

export const splashLogoProgress = (
  now: number,
  revealStartedAt: number | null,
  delay: number,
  duration: number,
): number => {
  if (revealStartedAt === null || duration <= 0) return 0
  return clampSplashProgress((now - revealStartedAt - Math.max(0, delay)) / duration)
}

export const isUpwardRevealGesture = (
  start: SplashGesturePoint,
  end: SplashGesturePoint,
  options: SplashGestureOptions,
): boolean => {
  const minimumDistance = options.minimumDistance ?? 45
  const minimumStartRatio = options.minimumStartRatio ?? 0.52
  const maximumHorizontalRatio = options.maximumHorizontalRatio ?? 1.2
  const deltaX = end.x - start.x
  const deltaY = end.y - start.y
  const upwardDistance = -deltaY

  if (options.viewportHeight <= 0 || start.y < options.viewportHeight * minimumStartRatio) return false
  if (upwardDistance < minimumDistance) return false
  return Math.abs(deltaX) <= upwardDistance * maximumHorizontalRatio
}

export const canRevealMeadow = (phase: SplashPhase): boolean => (
  phase === 'intro' || phase === 'logoFormed'
)

export const canEnterWordMatch = (phase: SplashPhase): boolean => phase === 'ready'

export const splashPlayStyle = (phase: SplashPhase): string => {
  if (phase === 'ready') return 'pointer-events:auto;'
  return 'pointer-events:none;'
}
