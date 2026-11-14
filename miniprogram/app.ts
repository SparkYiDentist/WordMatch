import { AMBIENT_SOUND_OPTIONS, AmbientSoundId, ambientAudioService } from './services/ambient-audio-service'
import { loadAmbientSettings } from './services/storage'

const SPLASH_ROUTE = 'pages/splash/splash'
const HOME_ROUTE = 'pages/index/index'
const AUDIO_PRELOAD_DELAY_MS = 2400

let shouldReplaySplash = false

App<IAppOption>({
  globalData: {},
  onLaunch() {
    setTimeout(() => {
      const selectedId = loadAmbientSettings().soundId
      const selected = selectedId === 'off' ? [] : [selectedId]
      const preload = (includeAlternatives: boolean): void => {
        const soundIds: AmbientSoundId[] = includeAlternatives
          ? [...selected, ...AMBIENT_SOUND_OPTIONS.map(option => option.id).filter(id => id !== selectedId)]
          : selected
        void ambientAudioService.preload(soundIds)
      }
      wx.getNetworkType({
        success: result => preload(result.networkType === 'wifi'),
        fail: () => preload(false),
      })
    }, AUDIO_PRELOAD_DELAY_MS)
  },
  onShow() {
    if (!shouldReplaySplash) return
    shouldReplaySplash = false

    setTimeout(() => {
      const pages = getCurrentPages()
      const currentPage = pages[pages.length - 1]
      if (currentPage && currentPage.route === HOME_ROUTE) {
        wx.reLaunch({ url: `/${SPLASH_ROUTE}` })
      }
    }, 0)
  },
  onHide() {
    shouldReplaySplash = true
  },
})
