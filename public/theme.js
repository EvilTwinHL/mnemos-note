// Тема ставиться до першого малювання: інакше Safari запам'ятовує темний фон системи для своїх панелей
try {
  var t = localStorage.getItem('mynote.theme')
  if (t) document.documentElement.dataset.theme = t
  var bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
  var dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches)
  var color = bg || (dark ? '#15171a' : '#f6f6f5')
  document.documentElement.style.backgroundColor = color
  var meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', color)
} catch (e) {}
