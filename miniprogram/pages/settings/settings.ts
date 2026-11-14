import { openDictionaryOverlay } from '../../utils/dictionary-overlay'
import {
  CHARACTER_THEMES,
  findCharacterTheme,
  loadCharacterTheme,
  saveCharacterTheme,
} from '../../services/ui-theme'

Page({
  data: {
    dictionaryRefreshing: false,
    themePickerOpen: false,
    characterThemes: CHARACTER_THEMES,
    selectedTheme: CHARACTER_THEMES[0].id,
    selectedCharacter: CHARACTER_THEMES[0],
  },
  onShow() {
    const selectedCharacter = loadCharacterTheme()
    this.setData({
      selectedTheme: selectedCharacter.id,
      selectedCharacter,
    })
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
  openStorageManager() {
    wx.navigateTo({ url: '/pages/storage-manager/storage-manager' })
  },
  openWrongManager() {
    wx.navigateTo({ url: '/pages/vocabulary/vocabulary?view=wrong&manage=1' })
  },
  toggleThemePicker() {
    this.setData({ themePickerOpen: !this.data.themePickerOpen })
  },
  selectCharacterTheme(event: WechatMiniprogram.TouchEvent) {
    const selectedCharacter = findCharacterTheme(event.currentTarget.dataset.theme)
    saveCharacterTheme(selectedCharacter)
    this.setData({
      selectedTheme: selectedCharacter.id,
      selectedCharacter,
    })
    wx.showToast({ title: `已切换为${selectedCharacter.label}`, icon: 'none' })
  },
  openDictionary() { openDictionaryOverlay(this) },
  onPullDownRefresh() { openDictionaryOverlay(this, true) },
})
