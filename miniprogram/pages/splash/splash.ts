interface DailyCover {
  fileName: string
  english: string
  chinese: string
}

interface DailyCoverCache {
  dateKey: string
  remoteUrl: string
}

interface GestureStyles {
  imageStyle: string
  skyStyle: string
  heroStyle: string
  meadowBackStyle: string
  meadowFrontStyle: string
  mushroomStyle: string
  butterflyOneStyle: string
  butterflyTwoStyle: string
  brandStyle: string
  brandImageStyle: string
  pathOneStyle: string
  pathTwoStyle: string
  pathThreeStyle: string
  footerStyle: string
  hintStyle: string
  hintArrowStyle: string
}

const COVER_ASSET_BASE_URL = 'https://cdn.jsdelivr.net/gh/SparkYiDentist/WordMatch@main/remote-assets/splash'
const COVER_CACHE_KEY = 'cache:image:daily-cover'
const COVER_CACHE_VERSION = 'v1'
const FALLBACK_COVER = '/assets/splash-morning-compact.jpg'
const PULL_DISTANCE = 420
const COMPLETE_THRESHOLD = 0.9
const SETTLE_TRANSITION_MS = 520
const COMPLETE_HOLD_MS = 900
const EXIT_TRANSITION_MS = 320

const DAILY_COVERS: readonly DailyCover[] = [
  { fileName: 'daily-cover-01-forest.jpg', english: 'Small steps, every day.', chinese: '每天向前一点，终会抵达想去的地方。' },
  { fileName: 'daily-cover-02-study.jpg', english: 'Today is a fresh page.', chinese: '今天，又是积累新知的一页。' },
  { fileName: 'daily-cover-03-coast.jpg', english: 'Learn a word. Open a world.', chinese: '记住一个词，也是在打开一个新世界。' },
  { fileName: 'daily-cover-04-tea.jpg', english: 'Consistency creates confidence.', chinese: '持续学习，让自信自然发生。' },
  { fileName: 'daily-cover-05-campus.jpg', english: 'Stay curious. Keep growing.', chinese: '保持好奇，也保持成长。' },
]

let settleTimer: number | null = null
let enterTimer: number | null = null
let coverRequestId = 0
let touchStartY = 0
let latestPullDistance = 0
let currentProgress = 0
let gestureTracking = false

const clamp = (value: number, min = 0, max = 1): number => Math.min(max, Math.max(min, value))
const ramp = (value: number, start: number, end: number): number => clamp((value - start) / (end - start))
const fixed = (value: number): string => value.toFixed(3)

const buildGestureStyles = (progress: number): GestureStyles => {
  const p = clamp(progress)
  const heroOut = ramp(p, 0.02, 0.3)
  const meadowBack = ramp(p, 0.12, 0.52)
  const meadowFront = ramp(p, 0.22, 0.66)
  const details = ramp(p, 0.42, 0.76)
  const brand = ramp(p, 0.27, 0.68)
  const brandSettle = ramp(p, 0.64, 0.86)
  const pathOne = ramp(p, 0.38, 0.61)
  const pathTwo = ramp(p, 0.58, 0.78)
  const pathThree = ramp(p, 0.75, 0.94)
  const footer = ramp(p, 0.72, 0.96)
  const hintOut = ramp(p, 0.02, 0.2)

  return {
    imageStyle: `opacity:${fixed(0.08 + p * 0.05)};transform:scale(${fixed(1.06 - p * 0.03)})`,
    skyStyle: `background-position:50% ${fixed(48 + p * 8)}%`,
    heroStyle: `opacity:${fixed(1 - heroOut)};transform:translateY(${fixed(heroOut * -54)}rpx) scale(${fixed(1 - heroOut * 0.04)})`,
    meadowBackStyle: `transform:translateY(${fixed((1 - meadowBack) * 108)}%)`,
    meadowFrontStyle: `transform:translateY(${fixed((1 - meadowFront) * 108)}%)`,
    mushroomStyle: `opacity:${fixed(details)};transform:translateY(${fixed((1 - details) * 34)}rpx) scale(${fixed(0.76 + details * 0.24)})`,
    butterflyOneStyle: `opacity:${fixed(details)};transform:translate(${fixed((1 - details) * -26)}rpx, ${fixed((1 - details) * 28)}rpx) rotate(${fixed(-12 + details * 12)}deg)`,
    butterflyTwoStyle: `opacity:${fixed(details * 0.88)};transform:translate(${fixed((1 - details) * 22)}rpx, ${fixed((1 - details) * 20)}rpx) scale(${fixed(0.72 + details * 0.28)})`,
    brandStyle: `opacity:${fixed(brand)};transform:translateY(${fixed((1 - brand) * -42 + brandSettle * 10)}rpx) rotateY(${fixed((1 - brand) * -86)}deg) scale(${fixed(0.9 + brand * 0.1)})`,
    brandImageStyle: `filter:brightness(0) invert(1) blur(${fixed((1 - brand) * 5)}rpx) drop-shadow(0 0 ${fixed(12 + brand * 20)}rpx rgba(255,255,255,.72))`,
    pathOneStyle: `transform:scaleY(${fixed(pathOne)})`,
    pathTwoStyle: `transform:rotate(-8deg) scaleX(${fixed(pathTwo)})`,
    pathThreeStyle: `transform:rotate(4deg) scaleY(${fixed(pathThree)})`,
    footerStyle: `opacity:${fixed(footer)};transform:translateY(${fixed((1 - footer) * 34)}rpx)`,
    hintStyle: `opacity:${fixed(1 - hintOut)};transform:translateY(${fixed(p * 14)}rpx)`,
    hintArrowStyle: `transform:translateY(${fixed(p * 42)}rpx)`,
  }
}

const coverCacheDirectory = (): string => `${wx.env.USER_DATA_PATH}/wordmatch-cache/image/daily-cover-${COVER_CACHE_VERSION}`
const coverCachePath = (): string => `${coverCacheDirectory()}/cover.jpg`

const fileExists = (filePath: string): boolean => {
  try {
    wx.getFileSystemManager().accessSync(filePath)
    return true
  } catch (_error) {
    return false
  }
}

const removeCachedCover = (): void => {
  try {
    wx.getFileSystemManager().unlinkSync(coverCachePath())
  } catch (_error) {
    // The previous cover is already absent; continue with today's download.
  }
  try {
    wx.removeStorageSync(COVER_CACHE_KEY)
  } catch (_error) {
    // Cache metadata is optional and can be recreated after a successful download.
  }
}

const readCachedCover = (): DailyCoverCache | null => {
  try {
    const value = wx.getStorageSync<DailyCoverCache | null>(COVER_CACHE_KEY)
    if (!value || typeof value.dateKey !== 'string' || typeof value.remoteUrl !== 'string') return null
    return value
  } catch (_error) {
    return null
  }
}

const resolveDailyCover = (dateKey: string, cover: DailyCover): Promise<string> => {
  const remoteUrl = `${COVER_ASSET_BASE_URL}/${cover.fileName}`
  const cached = readCachedCover()
  const destination = coverCachePath()
  if (cached && cached.dateKey === dateKey && cached.remoteUrl === remoteUrl && fileExists(destination)) {
    return Promise.resolve(destination)
  }

  removeCachedCover()
  return new Promise((resolve, reject) => {
    try {
      wx.getFileSystemManager().mkdirSync(coverCacheDirectory(), true)
      wx.downloadFile({
        url: remoteUrl,
        filePath: destination,
        timeout: 20000,
        success: result => {
          if (result.statusCode < 200 || result.statusCode >= 300) {
            removeCachedCover()
            reject(new Error(`封面下载失败：HTTP ${result.statusCode}`))
            return
          }
          try {
            wx.setStorageSync(COVER_CACHE_KEY, { dateKey, remoteUrl } as DailyCoverCache)
          } catch (_error) {
            // The downloaded file remains usable even if metadata cannot be persisted.
          }
          resolve(destination)
        },
        fail: error => {
          removeCachedCover()
          reject(new Error(error.errMsg || '封面下载失败'))
        },
      })
    } catch (error) {
      removeCachedCover()
      reject(error)
    }
  })
}

const formatDate = (date: Date): { dateText: string; weekdayText: string } => {
  const weekdays = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY']
  return {
    dateText: `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`,
    weekdayText: weekdays[date.getDay()],
  }
}

const formatDateKey = (date: Date): string => {
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

Page({
  data: {
    coverSrc: FALLBACK_COVER,
    dateText: '',
    weekdayText: '',
    englishQuote: '',
    chineseQuote: '',
    leaving: false,
    dragging: false,
    settling: false,
    completing: false,
    gestureProgress: 0,
    ...buildGestureStyles(0),
  },
  onLoad() {
    const today = new Date()
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()
    const cover = DAILY_COVERS[Math.floor(startOfToday / 86400000) % DAILY_COVERS.length]
    const requestId = ++coverRequestId
    this.setData({
      ...formatDate(today),
      coverSrc: FALLBACK_COVER,
      englishQuote: cover.english,
      chineseQuote: cover.chinese,
    })

    void resolveDailyCover(formatDateKey(today), cover)
      .then(coverSrc => {
        if (requestId === coverRequestId) this.setData({ coverSrc })
      })
      .catch(() => {
        // Keep the bundled fallback cover when GitHub is unavailable.
      })

  },
  onTouchStart(event: WechatMiniprogram.TouchEvent) {
    if (this.data.completing || this.data.leaving) return
    const touch = event.touches[0]
    if (!touch) return
    if (settleTimer !== null) clearTimeout(settleTimer)
    settleTimer = null
    touchStartY = touch.clientY
    latestPullDistance = 0
    gestureTracking = true
    this.setData({ dragging: true, settling: false })
  },
  onTouchMove(event: WechatMiniprogram.TouchEvent) {
    if (!gestureTracking || this.data.completing) return
    const touch = event.touches[0]
    if (!touch) return
    latestPullDistance = Math.max(0, touch.clientY - touchStartY)
    currentProgress = clamp(latestPullDistance / PULL_DISTANCE)
    this.setData({
      gestureProgress: currentProgress,
      ...buildGestureStyles(currentProgress),
    })
  },
  onTouchEnd() {
    if (!gestureTracking || this.data.completing) return
    gestureTracking = false
    const shouldComplete = currentProgress >= COMPLETE_THRESHOLD

    if (shouldComplete) {
      currentProgress = 1
      this.setData({
        dragging: false,
        settling: true,
        completing: true,
        gestureProgress: 1,
        ...buildGestureStyles(1),
      })
      try {
        wx.vibrateShort({ type: 'light' })
      } catch (_error) {
        // Haptic feedback is optional on unsupported devices.
      }
      settleTimer = setTimeout(() => {
        this.setData({ leaving: true })
        enterTimer = setTimeout(() => {
          wx.reLaunch({ url: '/pages/index/index' })
        }, EXIT_TRANSITION_MS)
      }, SETTLE_TRANSITION_MS + COMPLETE_HOLD_MS)
      return
    }

    currentProgress = 0
    this.setData({
      dragging: false,
      settling: true,
      gestureProgress: 0,
      ...buildGestureStyles(0),
    })
    settleTimer = setTimeout(() => {
      this.setData({ settling: false })
      settleTimer = null
    }, SETTLE_TRANSITION_MS)
  },
  onShareAppMessage() {
    return {
      title: 'Pan的英语｜单词配对闯关，边玩边背单词',
      path: '/pages/index/index',
    }
  },
  onShareTimeline() {
    return {
      title: 'Pan的英语｜单词配对闯关，边玩边背单词',
    }
  },
  onUnload() {
    coverRequestId += 1
    gestureTracking = false
    currentProgress = 0
    if (settleTimer !== null) clearTimeout(settleTimer)
    if (enterTimer !== null) clearTimeout(enterTimer)
    settleTimer = null
    enterTimer = null
  },
})
