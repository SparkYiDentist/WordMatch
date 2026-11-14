import { SessionRecord } from '../../engine/types'
import { toChapterStage } from '../../engine/modes'
import { getLastResult } from '../../services/storage'
import { openDictionaryOverlay } from '../../utils/dictionary-overlay'

Page({
  data: {
    result: null as SessionRecord | null,
    durationText: '0:00',
    completionTitle: '闯关成功！',
    levelLabel: '',
  },
  onLoad() {
    const result = getLastResult()
    const seconds = result ? result.durationSeconds : 0
    this.setData({
      result,
      durationText: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
      completionTitle: result && result.mode === 'level' && result.stars === 3
        ? '完美通关！'
        : '闯关成功！',
      levelLabel: result && result.level ? toChapterStage(result.level).label : '',
    })
  },
  onShareAppMessage() {
    return {
      title: 'Pan的英语｜单词配对闯关，边玩边背单词',
      path: '/pages/index/index',
    }
  },
  onPullDownRefresh() {
    openDictionaryOverlay(this, true)
  },
  replay() {
    const result = this.data.result
    if (!result) return
    if (result.playType === 'quiz') {
      if (result.mode === 'level' && result.level) {
        wx.redirectTo({ url: `/pages/word-quiz/word-quiz?mode=level&level=${result.level}` })
        return
      }
      if (result.mode === 'endless') {
        wx.redirectTo({ url: '/pages/word-quiz/word-quiz?mode=endless' })
        return
      }
      if (result.source === 'personal_pack' && result.packId) {
        wx.redirectTo({ url: `/pages/personal-pack-detail/personal-pack-detail?packId=${result.packId}&play=quiz` })
        return
      }
      wx.redirectTo({ url: '/pages/custom/custom?play=quiz' })
      return
    }
    if (result.mode === 'level' && result.level) {
      wx.redirectTo({ url: `/pages/game/game?mode=level&level=${result.level}` })
      return
    }
    if (result.mode === 'endless') {
      wx.redirectTo({ url: '/pages/game/game?mode=endless' })
      return
    }
    if (result.source === 'personal_pack' && result.packId) {
      wx.redirectTo({ url: `/pages/personal-pack-detail/personal-pack-detail?packId=${result.packId}` })
      return
    }
    wx.redirectTo({ url: '/pages/custom/custom' })
  },
  continueAdventure() {
    const result = this.data.result
    if (!result || result.mode !== 'level') return
    const playType = result.playType === 'quiz' ? 'quiz' : 'matching'
    const pages = getCurrentPages()
    const previous = pages[pages.length - 2]
    if (previous && previous.route === 'pages/levels/levels') {
      wx.navigateBack()
      return
    }
    wx.redirectTo({ url: `/pages/levels/levels?playType=${playType}` })
  },
  goHome() {
    wx.reLaunch({ url: '/pages/index/index' })
  },
  openDictionary() { openDictionaryOverlay(this) },
})
