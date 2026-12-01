// Значення, які Vite підставляє під час збірки (див. vite.config.ts)
export {}

declare global {
  /** Версія веб-частини з package.json */
  const __WEB_VERSION__: string
  /** Версія сторінки за посиланнями */
  const __SHARED_VERSION__: string
  /** Час збірки (ISO) */
  const __BUILD_DATE__: string
}
