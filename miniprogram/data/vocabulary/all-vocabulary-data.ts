import { MEDICAL_VOCABULARY_DATA } from './medical-vocabulary-data'
import { VOCABULARY_DATA, EncodedWord } from './vocabulary-data'

export const ALL_VOCABULARY_DATA: readonly EncodedWord[] = [
  ...VOCABULARY_DATA,
  ...MEDICAL_VOCABULARY_DATA,
]
