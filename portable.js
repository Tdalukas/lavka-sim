// Minimal packer for this closed set of modules. No CDN or build dependencies.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
const root = new URL('./public/', import.meta.url)
const read = (file) => readFileSync(new URL(file, root), 'utf8')
const embed = (file, mime) =>
  'data:' + mime + ';base64,' + readFileSync(new URL(file, root)).toString('base64')
const modules = ['engine', 'reports', 'sprites', 'icons', 'store', 'app']
const script = modules
  .map((name) =>
    read(name + '.js')
      .replace(/^import \{[^}]+\} from ['"][^'"]+['"];?/gm, '')
      .replace(/^export /gm, ''),
  )
  .join('\n')
const css = read('style.css').replace(/assets\/[\w-]+\.woff2/g, (f) => embed(f, 'font/woff2'))
const images = Object.fromEntries(
  ['kiosk', 'store'].map((k) => [k, embed('assets/' + k + '.png', 'image/png')]),
)
const licenses = readdirSync(new URL('assets/', root))
  .filter((f) => f.endsWith('.txt'))
  .map((f) => read('assets/' + f))
  .join('\n')
const inline =
  'const pictures = ' +
  JSON.stringify(images) +
  ';\n' +
  script.replace(/^const pictures = \{[^}]+\};?/m, '')
if (/^import |^export /m.test(inline)) throw new Error('Unsupported module syntax')
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + css + '</style>')
  .replace(
    '<script type="module" src="app.js"></script>',
    () => '<script type="module">' + inline + '</script>',
  )
  .replace('</html>', () => '<!--\n' + licenses.replaceAll('--', '—') + '\n-->\n</html>')
const dist = new URL('../dist/', root)
mkdirSync(dist, { recursive: true })
writeFileSync(new URL('Lavka.html', dist), html)
console.log('dist/Lavka.html')
