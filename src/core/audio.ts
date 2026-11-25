// Аудіозаписи в нотатках. У тексті це ![🎙 0:42](mn:ІДЕНТИФІКАТОР): той самий вузол, що й картинка,
// а тип файлу визначає, що показати: зображення чи програвач. Звук стискається вже під час запису.

/** Сервер приймає файл приблизно до 1,1 МБ: запис зупиняється трохи раніше */
export const MAX_AUDIO_BYTES = 1_050_000
export const MAX_AUDIO_SECONDS = 300
/** 24 кбіт/с у моно: розбірлива мова, приблизно 180 КБ за хвилину */
export const AUDIO_BITRATE = 24_000

// Спершу Opus (найменші файли), mp4 лише там, де іншого немає (старіший Safari)
const TYPES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4', 'audio/webm']

export const canRecord = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia

export const pickAudioType = (): string => TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? ''

export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

export const audioAlt = (seconds: number) => `🎙 ${clockText(seconds)}`
