import { CHAPTER_COUNT, LEVEL_COUNT, LEVELS_PER_CHAPTER, toChapterStage } from '../../engine/modes'
import { PlayType, UserProfile } from '../../engine/types'
import {
  consumeLevelCompletionEvent,
  getCompletedLevels,
  getPreferredBook,
  loadProfile,
} from '../../services/storage'
import { openDictionaryOverlay } from '../../utils/dictionary-overlay'

type LevelState = 'completed' | 'current' | 'locked'

interface LevelNode {
  level: number
  chapter: number
  stage: number
  label: string
  stars: number
  state: LevelState
  unlocked: boolean
  isPromotion: boolean
  xPercent: number
  yRpx: number
  topRpx: number
  actionText: string
}

interface ChapterItem {
  number: number
  name: string
  icon: string
  completedCount: number
  progressPercent: number
  stars: number
  unlocked: boolean
  routeHeight: number
  nextChapterUnlocked: boolean
  nodes: LevelNode[]
}

const CHAPTER_NAMES = [
  '新手森林', '记忆山谷', '词汇海岸', '晨曦花园', '智慧丘陵',
  '云端之路', '星光原野', '探索秘境', '知识之峰', '记忆星空',
]
const CHAPTER_ICONS = ['🌲', '⛰', '≈', '✿', '⌁', '☁', '✦', '◇', '▲', '✧']
const ROUTE_X = [50, 29, 18, 28, 53, 77, 83, 69, 43, 23]
const ROUTE_START_Y = 116
const ROUTE_STEP_Y = 170
const NODE_ANCHOR_OFFSET = 76
const ROUTE_BOTTOM_PADDING = 132
let animationTimers: Array<ReturnType<typeof setTimeout>> = []

const clearAnimationTimers = (): void => {
  animationTimers.forEach(timer => clearTimeout(timer))
  animationTimers = []
}

const schedule = (callback: () => void, delay: number): void => {
  animationTimers.push(setTimeout(callback, delay))
}

const progressFor = (profile: UserProfile, playType: PlayType): Record<string, number> => (
  playType === 'quiz' ? (profile.quizLevelProgress || { '1': 0 }) : profile.levelProgress
)

const buildChapters = (profile: UserProfile, playType: PlayType): {
  chapters: ChapterItem[]
  currentLevel: number
} => {
  const progress = progressFor(profile, playType)
  const completed = new Set(getCompletedLevels(profile, playType))
  const unlockedLevels = Array.from({ length: LEVEL_COUNT }, (_, index) => index + 1)
    .filter(level => level === 1 || progress[String(level)] !== undefined || completed.has(level - 1))
  const currentLevel = unlockedLevels.find(level => !completed.has(level)) || LEVEL_COUNT
  const chapters = Array.from({ length: CHAPTER_COUNT }, (_, chapterIndex): ChapterItem => {
    const chapterNumber = chapterIndex + 1
    const mirrored = chapterNumber % 2 === 0
    const nodes = Array.from({ length: LEVELS_PER_CHAPTER }, (_, stageIndex): LevelNode => {
      const level = chapterIndex * LEVELS_PER_CHAPTER + stageIndex + 1
      const mapping = toChapterStage(level)
      const unlocked = unlockedLevels.includes(level)
      const state: LevelState = completed.has(level)
        ? 'completed'
        : unlocked && level === currentLevel ? 'current' : 'locked'
      const xPercent = mirrored ? 100 - ROUTE_X[stageIndex] : ROUTE_X[stageIndex]
      const yRpx = ROUTE_START_Y + stageIndex * ROUTE_STEP_Y
      return {
        level,
        chapter: mapping.chapter,
        stage: mapping.stage,
        label: mapping.label,
        stars: Math.max(0, Math.min(3, Number(progress[String(level)]) || 0)),
        state,
        unlocked: state !== 'locked',
        isPromotion: mapping.stage === LEVELS_PER_CHAPTER,
        xPercent,
        yRpx,
        topRpx: yRpx - NODE_ANCHOR_OFFSET,
        actionText: state === 'completed'
          ? '再次挑战'
          : state === 'current' ? '继续探索' : '完成上一关后解锁',
      }
    })
    const nextLevel = chapterNumber * LEVELS_PER_CHAPTER + 1
    return {
      number: chapterNumber,
      name: CHAPTER_NAMES[chapterIndex],
      icon: CHAPTER_ICONS[chapterIndex],
      completedCount: nodes.filter(node => node.state === 'completed').length,
      progressPercent: nodes.filter(node => node.state === 'completed').length * 10,
      stars: nodes.reduce((sum, node) => sum + node.stars, 0),
      unlocked: nodes.some(node => node.unlocked),
      routeHeight: nodes[nodes.length - 1].yRpx + ROUTE_BOTTOM_PADDING,
      nextChapterUnlocked: nextLevel <= LEVEL_COUNT && unlockedLevels.includes(nextLevel),
      nodes,
    }
  })
  return { chapters, currentLevel }
}

Page({
  data: {
    chapters: [] as ChapterItem[],
    currentLevel: 1,
    currentChapterNumber: 1,
    bookLabel: '高中英语',
    playType: 'matching' as PlayType,
    pressedLevel: 0,
    celebratingLevel: 0,
    starRevealCount: 0,
    promotionVisible: false,
    promotionNextChapter: 0,
    hasPositioned: false,
    dictionaryRefreshing: false,
  },

  onLoad(query: Record<string, string | undefined>) {
    this.setData({ playType: query.playType === 'quiz' ? 'quiz' : 'matching' })
  },

  onShareAppMessage() {
    return {
      title: 'Pan的英语｜单词配对闯关，边玩边背单词',
      path: '/pages/index/index',
    }
  },
  onShareTimeline() {
    return { title: 'Pan的英语｜单词配对闯关，边玩边背单词' }
  },

  onShow() {
    clearAnimationTimers()
    const bookId = getPreferredBook()
    const profile = loadProfile()
    const map = buildChapters(profile, this.data.playType)
    const bookLabel = bookId === 'cet4'
      ? '大学英语四级'
      : bookId === 'cet6'
        ? '大学英语六级'
        : bookId === 'medical'
          ? '医护英语 · 开放演示'
          : '高中英语'
    const completionEvent = consumeLevelCompletionEvent(this.data.playType)
    this.setData({
      chapters: map.chapters,
      currentLevel: map.currentLevel,
      currentChapterNumber: toChapterStage(map.currentLevel).chapter,
      bookLabel,
      pressedLevel: 0,
      celebratingLevel: 0,
      starRevealCount: 0,
      promotionVisible: false,
      promotionNextChapter: 0,
    }, () => {
      wx.nextTick(() => {
        this.drawRoutes()
        if (completionEvent) {
          const shouldCelebrate = completionEvent.firstCompletion
            || completionEvent.stars > completionEvent.previousStars
          this.setData({ hasPositioned: true })
          this.scrollToChapter(toChapterStage(completionEvent.level).chapter)
          if (shouldCelebrate) this.playCompletionAnimation(completionEvent)
        } else if (!this.data.hasPositioned) {
          this.scrollToChapter(toChapterStage(map.currentLevel).chapter)
          this.setData({ hasPositioned: true })
        }
      })
    })
  },

  onUnload() {
    clearAnimationTimers()
  },

  drawRoutes() {
    const query = wx.createSelectorQuery().in(this)
    query.selectAll('.route-canvas').fields({ node: true, size: true }).exec(result => {
      const entries = (result[0] || []) as Array<{ node: any; width: number; height: number }>
      const systemInfo = wx.getSystemInfoSync()
      const pixelRatio = systemInfo.pixelRatio || 1
      const rpx = (systemInfo.windowWidth || 375) / 750
      entries.forEach((entry, chapterIndex) => {
        const chapter = this.data.chapters[chapterIndex]
        if (!chapter || !entry.node || !entry.width || !entry.height) return
        const canvas = entry.node
        const context = canvas.getContext('2d')
        canvas.width = Math.round(entry.width * pixelRatio)
        canvas.height = Math.round(entry.height * pixelRatio)
        context.scale(pixelRatio, pixelRatio)
        context.lineCap = 'round'
        context.lineJoin = 'round'
        context.lineWidth = Math.max(2, 6 * rpx)
        context.setLineDash([14 * rpx, 12 * rpx])
        const points = [
          { x: entry.width / 2, y: 0, unlocked: chapter.nodes[0].unlocked },
          ...chapter.nodes.map(node => ({
            x: entry.width * node.xPercent / 100,
            y: node.yRpx * rpx,
            unlocked: node.unlocked,
          })),
          { x: entry.width / 2, y: entry.height, unlocked: chapter.nextChapterUnlocked },
        ]
        const drawSegment = (start: typeof points[number], end: typeof points[number], color: string): void => {
          const middleY = (start.y + end.y) / 2
          context.beginPath()
          context.moveTo(start.x, start.y)
          context.bezierCurveTo(start.x, middleY, end.x, middleY, end.x, end.y)
          context.strokeStyle = color
          context.stroke()
        }
        for (let index = 0; index < points.length - 1; index += 1) {
          drawSegment(points[index], points[index + 1], '#D2E0D8')
        }
        for (let index = 0; index < points.length - 1; index += 1) {
          if (points[index].unlocked && points[index + 1].unlocked) {
            drawSegment(points[index], points[index + 1], '#79B7A1')
          }
        }
      })
    })
  },

  playCompletionAnimation(event: { level: number; stars: number; promotion: boolean }) {
    this.setData({ celebratingLevel: event.level, starRevealCount: 0 })
    const stars = Math.max(0, Math.min(3, event.stars))
    for (let star = 1; star <= stars; star += 1) {
      schedule(() => this.setData({ starRevealCount: star }), 130 + star * 120)
    }
    schedule(() => {
      if (event.promotion) {
        this.setData({
          promotionVisible: true,
          promotionNextChapter: toChapterStage(event.level + 1).chapter,
        })
      } else {
        this.setData({ celebratingLevel: 0, starRevealCount: 0 })
      }
    }, 720)
  },

  scrollToChapter(chapter: number) {
    const safeChapter = Math.max(1, Math.min(CHAPTER_COUNT, chapter))
    wx.pageScrollTo({ selector: `#chapter-${safeChapter}`, duration: 0 })
  },

  pressNode(event: WechatMiniprogram.TouchEvent) {
    this.setData({ pressedLevel: Number(event.currentTarget.dataset.level) || 0 })
  },

  releaseNode() {
    if (this.data.pressedLevel) this.setData({ pressedLevel: 0 })
  },

  selectLevel(event: WechatMiniprogram.TouchEvent) {
    const level = Number(event.currentTarget.dataset.level)
    const chapter = this.data.chapters[toChapterStage(level).chapter - 1]
    const item = chapter && chapter.nodes.find(candidate => candidate.level === level)
    this.setData({ pressedLevel: 0 })
    if (!item || !item.unlocked) {
      wx.showToast({ title: '完成上一关后解锁', icon: 'none' })
      return
    }
    const bookId = getPreferredBook()
    const url = this.data.playType === 'quiz'
      ? `/pages/word-quiz/word-quiz?mode=level&level=${level}&bookId=${bookId}`
      : `/pages/game/game?mode=level&level=${level}&bookId=${bookId}`
    wx.navigateTo({ url })
  },

  continuePromotion() {
    const chapter = this.data.promotionNextChapter
    this.setData({
      promotionVisible: false,
      promotionNextChapter: 0,
      celebratingLevel: 0,
      starRevealCount: 0,
    }, () => this.scrollToChapter(chapter))
  },

  preventModalClose() {},
  openDictionary() { openDictionaryOverlay(this) },
  onPullDownRefresh() { openDictionaryOverlay(this, true) },
})
