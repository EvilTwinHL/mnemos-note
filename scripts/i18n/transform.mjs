// Одноразове перетворення: обгортає український текст інтерфейсу викликами tt('…') (див. src/core/i18n.ts).
// Запуск: node scripts/i18n/transform.mjs [--write] [файли…]   (без --write лише звіт)
// Працює з AST (svelte/compiler): .svelte цілком, .ts загортається в <script lang="ts"> для розбору.
import { parse } from 'svelte/compiler'
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, dirname, sep } from 'node:path'

const CYR = /[А-Яа-яІіЇїЄєҐґ]/
const args = process.argv.slice(2)
const WRITE = args.includes('--write')
const files = args.filter((a) => !a.startsWith('--'))
const root = process.cwd()
const SRC = join(root, 'src')

function walkDir(d, out = []) {
  for (const n of readdirSync(d)) {
    const p = join(d, n)
    if (statSync(p).isDirectory()) {
      if (n === 'assets' || n === 'i18n') continue
      walkDir(p, out)
    } else if (/\.(svelte|ts)$/.test(n) && !n.endsWith('.d.ts')) out.push(p)
  }
  return out
}

// Файли, де кирилиця майже вся службова (ключові слова пошуку тощо): обробляються вручну
const SKIP_FILES = new Set(['core/search.ts', 'core/i18n.ts'].map((f) => join(SRC, f)))

const SKIP_METHODS = new Set([
  'includes', 'startsWith', 'endsWith', 'indexOf', 'lastIndexOf', 'test', 'match', 'matchAll', 'split', 'localeCompare',
  'getItem', 'setItem', 'removeItem', 'querySelector', 'querySelectorAll', 'closest', 'addEventListener', 'removeEventListener',
  'has', 'get', 'set', 'delete', 'replace', 'replaceAll', 'search', 'exec', 'log', 'warn', 'error', 'info', 'debug', 'dispatchEvent',
])

const catalog = new Map() // ключ → кількість
const skipped = [] // для перевірки вручну
const review = [] // const X = '…' на верхньому рівні

const escSingle = (s) => "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '') + "'"

function transformFile(file) {
  const isSvelte = file.endsWith('.svelte')
  const original = readFileSync(file, 'utf8')
  let src = original
  let shift = 0
  if (!isSvelte) {
    const pre = '<script lang="ts">\n'
    src = pre + original + '\n</script>'
    shift = pre.length
  }
  let ast
  try {
    ast = parse(src, { modern: true })
  } catch (e) {
    console.error('ПОМИЛКА РОЗБОРУ', file, e.message)
    return null
  }
  const rel = relative(SRC, file).split(sep).join('/')
  const cands = [] // {start,end,render(), kind}
  let usesLocale = false
  let usesTT = false

  const text = (s, e) => src.slice(s, e)

  // ---------- рендер діапазону з вкладеними кандидатами ----------
  function renderRange(s, e, list = cands) {
    const inside = list.filter((c) => c.start >= s && c.end <= e).sort((a, b) => a.start - b.start || b.end - a.end)
    let out = ''
    let pos = s
    for (const c of inside) {
      if (c.start < pos) continue // вкладений: його відрендерить зовнішній
      out += text(pos, c.start) + c.render()
      pos = c.end
    }
    return out + text(pos, e)
  }

  // ---------- повідомлення з виразами ----------
  function nameFor(expr, used) {
    let base = 'n'
    if (expr.type === 'Identifier') base = expr.name
    else if (expr.type === 'MemberExpression' && !expr.computed && expr.property.type === 'Identifier') base = expr.property.name
    else if (expr.type === 'CallExpression' && expr.callee.type === 'Identifier') base = expr.callee.name
    else if (expr.type === 'CallExpression' && expr.callee.type === 'MemberExpression' && expr.callee.property.type === 'Identifier') base = expr.callee.property.name
    base = base.replace(/[^A-Za-z0-9_]/g, '') || 'n'
    if (/^\d/.test(base)) base = 'n' + base
    let name = base
    let i = 2
    while (used.has(name)) name = base + i++
    used.add(name)
    return name
  }
  function call(msg, params) {
    usesTT = true
    catalog.set(msg, (catalog.get(msg) ?? 0) + 1)
    if (!params.length) return `tt(${escSingle(msg)})`
    const body = params.map(([n, code]) => (n === code ? n : `${n}: ${code}`)).join(', ')
    return `tt(${escSingle(msg)}, { ${body} })`
  }

  // ---------- ESTree ----------
  function isSkipContext(node, parent, grand, key) {
    if (!parent) return false
    if (parent.type === 'ImportDeclaration' || parent.type === 'ExportAllDeclaration' || (parent.type === 'ExportNamedDeclaration' && parent.source)) return true
    if ((parent.type === 'Property' || parent.type === 'MethodDefinition' || parent.type === 'PropertyDefinition') && key === 'key' && !parent.computed) return true
    if (parent.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(parent.operator)) return true
    if (parent.type === 'SwitchCase' && key === 'test') return true
    if (parent.type === 'TSLiteralType' || parent.type === 'TSEnumMember' || parent.type === 'TSPropertySignature') return true
    if (parent.type === 'TaggedTemplateExpression') return true
    if (parent.type === 'NewExpression' && parent.callee.type === 'Identifier' && parent.callee.name === 'RegExp') return true
    if ((parent.type === 'CallExpression' || parent.type === 'NewExpression') && key === 'arguments') {
      const c = parent.callee
      if (c.type === 'MemberExpression' && !c.computed && c.property.type === 'Identifier' && SKIP_METHODS.has(c.property.name)) return true
      if (c.type === 'Identifier' && c.name === 'tt') return true
    }
    if (parent.type === 'MemberExpression' && key === 'property') return true
    return false
  }

  function considerString(node, parent, grand, key, topLevelDecl) {
    const value = node.type === 'Literal' ? node.value : null
    if (!CYR.test(value)) return
    if (isSkipContext(node, parent, grand, key)) {
      skipped.push(`${rel}:${lineOf(node.start)} ${JSON.stringify(value).slice(0, 80)}`)
      return
    }
    if (topLevelDecl) review.push(`${rel}:${lineOf(node.start)} const ${topLevelDecl} = ${JSON.stringify(value).slice(0, 60)}`)
    cands.push({ start: node.start, end: node.end, kind: 'str', render: () => call(value, []) })
  }

  function considerTemplate(node, parent, grand, key) {
    const raw = node.quasis.map((q) => q.value.cooked ?? q.value.raw).join('')
    if (!CYR.test(raw)) return
    if (isSkipContext(node, parent, grand, key)) {
      skipped.push(`${rel}:${lineOf(node.start)} \`${raw.slice(0, 70)}\``)
      return
    }
    cands.push({
      start: node.start,
      end: node.end,
      kind: 'tpl',
      render: () => {
        const used = new Set()
        let msg = ''
        const params = []
        node.quasis.forEach((q, i) => {
          msg += q.value.cooked ?? q.value.raw
          if (i < node.expressions.length) {
            const ex = node.expressions[i]
            const name = nameFor(ex, used)
            msg += `{${name}}`
            params.push([name, renderRange(ex.start, ex.end)])
          }
        })
        return call(msg, params)
      },
    })
  }

  const lineStarts = [0]
  for (let i = 0; i < original.length; i++) if (original[i] === '\n') lineStarts.push(i + 1)
  const lineOf = (pos) => {
    const p = pos - shift
    let lo = 0
    let hi = lineStarts.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (lineStarts[mid] <= p) lo = mid
      else hi = mid - 1
    }
    return lo + 1
  }

  function walkEs(node, parent, grand, key, ctx) {
    if (!node || typeof node.type !== 'string') return
    if (node.type === 'TSTypeAnnotation' || node.type === 'TSTypeAliasDeclaration' || node.type === 'TSInterfaceDeclaration') return
    if (node.type === 'ImportDeclaration') return
    // дата-локаль: Intl.* і toLocale*String
    if (node.type === 'Literal' && (node.value === 'uk' || node.value === 'uk-UA') && parent) {
      const callee = parent.callee
      const isIntl = parent.type === 'NewExpression' && callee?.type === 'MemberExpression' && callee.object?.name === 'Intl'
      const isLoc = parent.type === 'CallExpression' && callee?.type === 'MemberExpression' && /^toLocale(Date|Time)?String$/.test(callee.property?.name ?? '')
      const isCmp = parent.type === 'CallExpression' && callee?.type === 'MemberExpression' && callee.property?.name === 'localeCompare'
      if ((isIntl || isLoc || isCmp) && key === 'arguments') {
        usesLocale = true
        cands.push({ start: node.start, end: node.end, kind: 'loc', render: () => 'LOCALE' })
        return
      }
    }
    if (node.type === 'Literal' && typeof node.value === 'string') {
      considerString(node, parent, grand, key, ctx.decl)
      return
    }
    if (node.type === 'TemplateLiteral') {
      considerTemplate(node, parent, grand, key)
      // вирази всередині обробляються рекурсивно в render (вкладені кандидати збираються нижче)
      for (const ex of node.expressions) walkEs(ex, node, parent, 'expressions', { decl: null })
      return
    }
    for (const k of Object.keys(node)) {
      if (k === 'type' || k === 'start' || k === 'end' || k === 'loc' || k === 'range' || k === 'metadata') continue
      const v = node[k]
      if (Array.isArray(v)) {
        for (const c of v) if (c && typeof c === 'object') walkEs(c, node, parent, k, { decl: null })
      } else if (v && typeof v === 'object' && typeof v.type === 'string') {
        let decl = null
        if (node.type === 'VariableDeclarator' && k === 'init' && node.id.type === 'Identifier' && ctx.top) decl = node.id.name
        walkEs(v, node, parent, k, { decl, top: ctx.top && (node.type === 'Program' || node.type === 'VariableDeclaration' || node.type === 'VariableDeclarator' || node.type === 'ExportNamedDeclaration') })
      }
    }
  }

  // ---------- Svelte-шаблон ----------
  const simple = (n) => n.type === 'ExpressionTag'

  function messageFromRun(nodes) {
    const used = new Set()
    let msg = ''
    const params = []
    for (const n of nodes) {
      if (n.type === 'Text') msg += n.data
      else {
        const ex = n.expression
        const name = nameFor(ex, used)
        msg += `{${name}}`
        params.push([name, renderRange(ex.start, ex.end)])
      }
    }
    return { msg: msg.replace(/\s+/g, ' ').trim(), params }
  }

  function processFragment(frag) {
    const nodes = frag.nodes
    let i = 0
    while (i < nodes.length) {
      const n = nodes[i]
      if (n.type === 'Text' || simple(n)) {
        let j = i
        while (j < nodes.length && (nodes[j].type === 'Text' || simple(nodes[j]))) j++
        const run = nodes.slice(i, j)
        if (run.some((x) => x.type === 'Text' && CYR.test(x.data))) {
          // межі без пробільних країв
          const first = run[0]
          const last = run[run.length - 1]
          const lead = first.type === 'Text' ? first.data.match(/^\s*/)[0].length : 0
          const trail = last.type === 'Text' ? last.data.match(/\s*$/)[0].length : 0
          const start = first.start + (first.type === 'Text' ? rawLead(first, lead) : 0)
          const end = last.end - (last.type === 'Text' ? rawTrail(last, trail) : 0)
          cands.push({
            start,
            end,
            kind: 'run',
            render: () => {
              const { msg, params } = messageFromRun(run)
              return `{${call(msg, params)}}`
            },
          })
        }
        i = j
      } else i++
    }
    for (const n of nodes) walkSvelte(n)
  }
  // позиція в сирому тексті, що відповідає data без країв (сутності на краях рідкісні)
  const rawLead = (t, lead) => {
    const raw = text(t.start, t.end)
    return raw.match(/^\s*/)[0].length
  }
  const rawTrail = (t, trail) => {
    const raw = text(t.start, t.end)
    return raw.match(/\s*$/)[0].length
  }

  function processAttribute(a) {
    const v = a.value
    if (v === true || !v) return
    const parts = Array.isArray(v) ? v : [v]
    if (!Array.isArray(v)) {
      // {expression}
      if (v.type === 'ExpressionTag') walkEs(v.expression, v, a, 'expression', { decl: null })
      return
    }
    const hasCyr = parts.some((p) => p.type === 'Text' && CYR.test(p.data))
    if (!hasCyr) {
      for (const p of parts) if (p.type === 'ExpressionTag') walkEs(p.expression, p, a, 'expression', { decl: null })
      return
    }
    if (['class', 'id', 'name', 'href', 'src', 'for'].includes(a.name)) return
    const first = parts[0]
    const last = parts[parts.length - 1]
    const q = src[first.start - 1]
    const quoted = (q === '"' || q === "'") && src[last.end] === q
    const start = quoted ? first.start - 1 : first.start
    const end = quoted ? last.end + 1 : last.end
    cands.push({
      start,
      end,
      kind: 'attr',
      render: () => {
        const { msg, params } = messageFromRun(parts)
        return `{${call(msg, params)}}`
      },
    })
  }

  function walkSvelte(n) {
    if (!n || typeof n !== 'object') return
    switch (n.type) {
      case 'Text':
      case 'Comment':
        return
      case 'ExpressionTag':
      case 'HtmlTag':
      case 'RenderTag':
      case 'ConstTag':
      case 'DebugTag':
        walkEs(n.expression ?? n.declaration, n, null, 'expression', { decl: null })
        return
      case 'Attribute':
        processAttribute(n)
        return
    }
    // директиви й вирази блоків
    for (const k of Object.keys(n)) {
      if (k === 'type' || k === 'start' || k === 'end' || k === 'metadata' || k === 'parent') continue
      const v = n[k]
      if (!v || typeof v !== 'object') continue
      if (v.type === 'Fragment') {
        processFragment(v)
      } else if (Array.isArray(v)) {
        for (const c of v) {
          if (!c || typeof c !== 'object') continue
          if (c.type === 'Attribute') processAttribute(c)
          else if (c.type === 'Fragment') processFragment(c)
          else if (typeof c.type === 'string' && /Directive|Spread|Attach/.test(c.type)) walkEs(c.expression, c, n, 'expression', { decl: null })
          else if (k === 'attributes') walkSvelte(c)
        }
      } else if (typeof v.type === 'string' && k !== 'expression' && k !== 'test' && k !== 'key' && k !== 'context' && k !== 'declaration' && !('raw' in v && v.type === 'Literal')) {
        // вирази блоків ({#if test}, {#each expression}) і вкладені вузли
        if (/Block$/.test(n.type) && ['test', 'expression', 'key', 'value', 'error'].includes(k)) walkEs(v, n, null, k, { decl: null })
        else walkSvelte(v)
      }
      if (['expression', 'test', 'key'].includes(k) && v && typeof v.type === 'string' && /Block$/.test(n.type)) walkEs(v, n, null, k, { decl: null })
    }
  }

  // ---------- запуск ----------
  const script = ast.instance
  const mod = ast.module
  if (script) walkEs(script.content, null, null, 'body', { decl: null, top: true })
  if (mod) walkEs(mod.content, null, null, 'body', { decl: null, top: true })
  if (isSvelte) processFragment(ast.fragment)

  if (!cands.length) return { changed: false }

  // зовнішні кандидати → одна проекція
  cands.sort((a, b) => a.start - b.start || b.end - a.end)
  const top = []
  let lastEnd = -1
  for (const c of cands) {
    if (c.start >= lastEnd) {
      top.push(c)
      lastEnd = c.end
    }
  }
  let out = ''
  let pos = 0
  for (const c of top) {
    out += text(pos, c.start) + c.render()
    pos = c.end
  }
  out += text(pos, src.length)

  // імпорт
  const needs = []
  if (usesTT) needs.push('tt')
  if (usesLocale) needs.push('LOCALE')
  if (needs.length) {
    const importPath = relative(dirname(file), join(SRC, 'core', 'i18n')).split(sep).join('/')
    const spec = importPath.startsWith('.') ? importPath : './' + importPath
    const line = `import { ${needs.join(', ')} } from '${spec}'`
    if (isSvelte) {
      if (script) {
        // одразу після відкривального тега <script …>
        const m = /<script\b[^>]*>/.exec(out)
        out = out.slice(0, m.index + m[0].length) + '\n  ' + line + out.slice(m.index + m[0].length)
      } else {
        out = `<script lang="ts">\n  ${line}\n</script>\n\n` + out
      }
    } else {
      // out містить обгортку: знімаємо її
      const inner = out.slice(shift, out.length - '\n</script>'.length)
      const imports = [...inner.matchAll(/^import[^;\n]*(?:\n[^;\n]*)*?from\s+['"][^'"]+['"]\s*;?\s*$/gm)]
      if (imports.length) {
        const lastImp = imports[imports.length - 1]
        const at = lastImp.index + lastImp[0].length
        out = inner.slice(0, at) + '\n' + line + inner.slice(at)
      } else out = line + '\n' + inner
    }
  } else if (!isSvelte) out = out.slice(shift, out.length - '\n</script>'.length)

  return { changed: out !== original, out }
}

const targets = files.length ? files.map((f) => join(root, f)) : walkDir(SRC)
let changed = 0
for (const f of targets) {
  if (SKIP_FILES.has(f)) continue
  const r = transformFile(f)
  if (!r || !r.changed) continue
  changed++
  if (WRITE) writeFileSync(f, r.out, 'utf8')
  if (args.includes('--print')) console.log('=====', f, '\n' + r.out)
}
console.log(`змінено файлів: ${changed}; унікальних рядків: ${catalog.size}`)
writeFileSync(join(root, 'scripts', 'i18n', '.skipped.txt'), skipped.join('\n'))
writeFileSync(join(root, 'scripts', 'i18n', '.review.txt'), review.join('\n'))
writeFileSync(join(root, 'scripts', 'i18n', '.catalog.json'), JSON.stringify([...catalog.keys()], null, 1))
