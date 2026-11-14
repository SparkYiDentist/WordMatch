export type EndlessReminderCount = 0 | 10 | 20 | 30 | 50 | 100

export interface PracticeSettings {
  pronunciationEnabled: boolean
  endlessReminderCount: EndlessReminderCount
}

export const PRACTICE_SETTINGS_KEY = 'wordmatch:v2:practiceSettings'
export const ENDLESS_REMINDER_OPTIONS: readonly EndlessReminderCount[] = [10, 20, 30, 50, 100, 0]

export const DEFAULT_PRACTICE_SETTINGS: PracticeSettings = {
  pronunciationEnabled: true,
  endlessReminderCount: 20,
}

const isReminderCount = (value: unknown): value is EndlessReminderCount => (
  value === 0 || value === 10 || value === 20 || value === 30 || value === 50 || value === 100
)

export const normalizePracticeSettings = (value: unknown): PracticeSettings => {
  if (!value || typeof value !== 'object') return { ...DEFAULT_PRACTICE_SETTINGS }
  const candidate = value as Partial<PracticeSettings>
  return {
    pronunciationEnabled: typeof candidate.pronunciationEnabled === 'boolean'
      ? candidate.pronunciationEnabled
      : DEFAULT_PRACTICE_SETTINGS.pronunciationEnabled,
    endlessReminderCount: isReminderCount(candidate.endlessReminderCount)
      ? candidate.endlessReminderCount
      : DEFAULT_PRACTICE_SETTINGS.endlessReminderCount,
  }
}

export const loadPracticeSettings = (): PracticeSettings => {
  try {
    return normalizePracticeSettings(wx.getStorageSync(PRACTICE_SETTINGS_KEY))
  } catch (_error) {
    return { ...DEFAULT_PRACTICE_SETTINGS }
  }
}

export const savePracticeSettings = (settings: PracticeSettings): PracticeSettings => {
  const normalized = normalizePracticeSettings(settings)
  try {
    wx.setStorageSync(PRACTICE_SETTINGS_KEY, normalized)
  } catch (_error) {
    wx.showToast({ title: '练习设置保存失败', icon: 'none' })
  }
  return normalized
}

export const formatReminderCount = (count: EndlessReminderCount): string => (
  count === 0 ? '不提醒' : `每 ${count} 个单词`
)

export const shouldShowEndlessReminder = (
  completedWords: number,
  count: EndlessReminderCount,
  lastShownAt: number,
): boolean => count > 0
  && completedWords > 0
  && completedWords % count === 0
  && completedWords !== lastShownAt
