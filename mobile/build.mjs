import { build } from 'esbuild'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { cp, mkdir, readFile, readdir, writeFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
await rm('www', { recursive: true, force: true })
await mkdir('www')
await Promise.all(['fitness', 'intro', 'lotus'].map(name =>
  cp('../public/' + name, 'www/' + name, { recursive: true })))
await cp('index.html', 'www/index.html')
const result = await build({
  entryPoints: ['main.jsx'], outfile: 'www/app.js', bundle: true, minify: true,
  format: 'esm', target: 'safari17', jsx: 'automatic', metafile: true,
  define: {
    'process.env.NODE_ENV': '"production"',
    'process.env.NEXT_PUBLIC_EXERCISE_FILES': JSON.stringify((await readdir('www/fitness/exercise-catalog')).join(',')),
  },
  alias: {
    'next/image': './image.jsx',
    '@/app/(frontend)/lotus-actions': './lotus.mjs',
    '@': resolve('../src'),
    react: 'react', 'react-dom': 'react-dom', '@supabase/supabase-js': '@supabase/supabase-js',
  },
})
const inputs = Object.keys(result.metafile.inputs)
assert(inputs.some(p => p.endsWith('lotus.mjs')))
assert(!inputs.some(p => /lotus-actions|lotus-coach|explore-programs|supabase\/functions\/|payload.config/.test(p)))
const js = await readFile('www/app.js', 'utf8')
assert(!/sb_secret_[A-Za-z0-9_-]{8,}|SUPABASE_SERVICE_ROLE_KEY|BEGIN PRIVATE KEY/.test(js))
for (const [,payload] of js.matchAll(/eyJ[\w-]+\.([\w-]+)\.[\w-]+/g)) {
  assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).role, 'anon')
}
const style = await readFile('../src/app/(frontend)/styles.css', 'utf8')
const source = style.replace('@import "tailwindcss";',
  '@import "tailwindcss" source(none);\n@source "../src/components";\n@source "./index.html";')
const { css } = await postcss([tailwind({ optimize: true })]).process(source, { from: resolve('app.css') })
assert(css.includes('safe-area-inset-bottom') && css.includes('100dvh') && css.includes('lotus-glow'))
await writeFile('www/app.css', css)
console.log('Compiled shared UI and checked mobile bundle boundaries.')
