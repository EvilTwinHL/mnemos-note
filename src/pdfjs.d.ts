// Збірка pdf.js для старіших браузерів (legacy) не має власних типів: вони такі самі, як у звичайної
declare module 'pdfjs-dist/legacy/build/pdf.min.mjs' {
  export * from 'pdfjs-dist'
}
