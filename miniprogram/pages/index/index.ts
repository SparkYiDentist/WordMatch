import {
  checkInToday,
  getCheckInStatus,
  getTodayCompletedCount,
  getActiveWrongWordIds,
  setPreferredBook,
  loadProfile,
} from '../../services/storage'
import { openDictionaryOverlay } from '../../utils/dictionary-overlay'
import { CHARACTER_THEMES, loadCharacterTheme } from '../../services/ui-theme'
import { getLearningStreak } from '../../services/daily-learning'
import { listPersonalWordPacks } from '../../services/personal-word-pack'

interface MascotMessage {
  title: string
  content: string
}

const MASCOT_INTERACTION_DURATION = 620
const MASCOT_BUBBLE_DURATION = 3000
const MILESTONES = [100, 50, 30, 10] as const

let mascotMessages: MascotMessage[] = []
let mascotMessageIndex = 0
let mascotInteractionTimer: ReturnType<typeof setTimeout> | undefined
let mascotBubbleTimer: ReturnType<typeof setTimeout> | undefined

const buildMascotMessages = (todayCount: number, wrongCount: number, learningStreak: number): MascotMessage[] => {
  const messages: MascotMessage[] = []

  if (todayCount > 0) {
    messages.push({
      title: '今日进度',
      content: `今天已经学习了 ${todayCount} 个单词，继续保持！`,
    })

    const milestone = MILESTONES.find(value => todayCount >= value)
    if (milestone) {
      messages.push({
        title: '学习里程碑',
        content: `今天完成了 ${milestone} 词里程碑，稳稳向前！`,
      })
    }
  } else {
    messages.push({
      title: '今日探索',
      content: '今天还没开始探索呢，一起发现新单词吧！',
    })
  }

  if (wrongCount > 0) {
    messages.push({
      title: '复习线索',
      content: `发现 ${wrongCount} 个待复习的单词线索，一起回顾吧！`,
    })
  }

  if (learningStreak > 1) {
    messages.push({
      title: '连续学习',
      content: `已经连续学习 ${learningStreak} 天，坚持得不错！`,
    })
  }

  return messages.length ? messages : [{ title: '学习提示', content: '今天也一起轻松学几个新单词吧！' }]
}

const clearMascotTimers = (): void => {
  if (mascotInteractionTimer !== undefined) clearTimeout(mascotInteractionTimer)
  if (mascotBubbleTimer !== undefined) clearTimeout(mascotBubbleTimer)
  mascotInteractionTimer = undefined
  mascotBubbleTimer = undefined
}

Page({
  data: {
    selectedTheme: CHARACTER_THEMES[0].id,
    selectedCharacter: CHARACTER_THEMES[0],
    playType: 'matching' as 'matching' | 'quiz',
    todayCount: 0,
    personalPackCount: 0,
    wrongCount: 0,
    checkedToday: false,
    checkInStreak: 0,
    dictionaryRefreshing: false,
    mascotInteracting: false,
    mascotBubbleVisible: false,
    mascotBubbleCycle: 0,
    mascotMessageTitle: '',
    mascotMessageContent: '',
  },
  selectPlayType(event: WechatMiniprogram.TouchEvent) {
    this.setData({ playType: String(event.currentTarget.dataset.value) as 'matching' | 'quiz' })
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
  onShow() {
    const selectedCharacter = loadCharacterTheme()
    const profile = loadProfile()
    const checkIn = getCheckInStatus()
    const wrongCount = getActiveWrongWordIds(profile).length
    const todayCount = getTodayCompletedCount()
    const learningStreak = getLearningStreak()
    mascotMessages = buildMascotMessages(todayCount, wrongCount, learningStreak)
    mascotMessageIndex = 0
    clearMascotTimers()
    this.setData({
      selectedTheme: selectedCharacter.id,
      selectedCharacter,
      todayCount,
      personalPackCount: listPersonalWordPacks().length,
      wrongCount,
      checkedToday: checkIn.checkedToday,
      checkInStreak: checkIn.streak,
      mascotInteracting: false,
      mascotBubbleVisible: false,
    })
  },
  handleMascotTap() {
    if (this.data.mascotInteracting) return

    const message = mascotMessages[mascotMessageIndex % mascotMessages.length]
    mascotMessageIndex = (mascotMessageIndex + 1) % mascotMessages.length
    if (mascotBubbleTimer !== undefined) clearTimeout(mascotBubbleTimer)

    this.setData({
      mascotInteracting: true,
      mascotBubbleVisible: true,
      mascotBubbleCycle: this.data.mascotBubbleCycle === 0 ? 1 : 0,
      mascotMessageTitle: message.title,
      mascotMessageContent: message.content,
    })

    mascotInteractionTimer = setTimeout(() => {
      mascotInteractionTimer = undefined
      this.setData({ mascotInteracting: false })
    }, MASCOT_INTERACTION_DURATION)
    mascotBubbleTimer = setTimeout(() => {
      mascotBubbleTimer = undefined
      this.setData({ mascotBubbleVisible: false })
    }, MASCOT_BUBBLE_DURATION)
  },
  handleCheckIn() {
    if (this.data.checkedToday) {
      wx.showToast({ title: `已连续签到 ${this.data.checkInStreak} 天`, icon: 'none' })
      return
    }
    const checkIn = checkInToday()
    this.setData({
      checkedToday: checkIn.checkedToday,
      checkInStreak: checkIn.streak,
    })
    if (checkIn.checkedToday) {
      wx.showToast({ title: `签到成功，连续 ${checkIn.streak} 天`, icon: 'success' })
    }
  },
  startEndless() {
    const bookIds = ['high_school', 'cet4', 'cet6', 'medical'] as const
    wx.showActionSheet({
      itemList: ['高中英语', '大学英语四级 CET-4', '大学英语六级 CET-6', '医护英语（开放演示）'],
      success: result => {
        const bookId = bookIds[result.tapIndex]
        if (!bookId) return
        setPreferredBook(bookId)
        const page = this.data.playType === 'quiz' ? 'word-quiz/word-quiz' : 'game/game'
        wx.navigateTo({ url: `/pages/${page}?mode=endless&bookId=${bookId}` })
      },
    })
  },
  openLevels() {
    wx.navigateTo({ url: `/pages/levels/levels?playType=${this.data.playType}` })
  },
  openCustom() {
    wx.navigateTo({ url: `/pages/custom/custom?play=${this.data.playType}` })
  },
  openTodayWords() {
    wx.navigateTo({ url: '/pages/vocabulary/vocabulary?view=today' })
  },
  openPersonalPacks() {
    wx.navigateTo({ url: `/pages/personal-packs/personal-packs?play=${this.data.playType}` })
  },
  openVocabulary() {
    wx.navigateTo({ url: '/pages/vocabulary/vocabulary?view=wrong' })
  },
  openLearningStats() {
    wx.navigateTo({ url: '/pages/learning-stats/learning-stats' })
  },
  openSettings() {
    wx.navigateTo({ url: '/pages/settings/settings' })
  },
  openDictionary() {
    openDictionaryOverlay(this)
  },
  onPullDownRefresh() {
    openDictionaryOverlay(this, true)
  },
  onHide() {
    clearMascotTimers()
    this.setData({ mascotInteracting: false, mascotBubbleVisible: false })
  },
  onUnload() {
    clearMascotTimers()
  },
})
