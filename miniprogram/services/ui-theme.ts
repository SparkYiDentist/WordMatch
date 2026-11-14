export type CharacterThemeId = 'detective' | 'student' | 'sneaker' | 'fashion' | 'dinosaur' | 'music'

export interface CharacterTheme {
  id: CharacterThemeId
  label: string
  image: string
  color: string
}

const CHARACTER_THEME_STORAGE_KEY = 'ui:character-theme'

export const CHARACTER_THEMES: readonly CharacterTheme[] = [
  { id: 'detective', label: '小侦探', image: '/assets/characters/character-detective-v2.png', color: '#a95600' },
  { id: 'student', label: '大学生', image: '/assets/characters/character-student-v2.png', color: '#bd3154' },
  { id: 'sneaker', label: '潮鞋匠', image: '/assets/characters/character-sneaker-v2.png', color: '#08779e' },
  { id: 'fashion', label: '时尚达人', image: '/assets/characters/character-fashion-v2.png', color: '#a92b78' },
  { id: 'dinosaur', label: '恐龙装扮', image: '/assets/characters/character-dinosaur-v2.png', color: '#167253' },
  { id: 'music', label: '音乐爱好者', image: '/assets/characters/character-music-v2.png', color: '#6840bc' },
]

export const findCharacterTheme = (value: unknown): CharacterTheme => {
  return CHARACTER_THEMES.find(theme => theme.id === value) || CHARACTER_THEMES[0]
}

export const loadCharacterTheme = (): CharacterTheme => {
  try {
    return findCharacterTheme(wx.getStorageSync(CHARACTER_THEME_STORAGE_KEY))
  } catch (_error) {
    return CHARACTER_THEMES[0]
  }
}

export const saveCharacterTheme = (theme: CharacterTheme): void => {
  try {
    wx.setStorageSync(CHARACTER_THEME_STORAGE_KEY, theme.id)
  } catch (_error) {
    // Theme switching remains available for this session when storage is unavailable.
  }
}
