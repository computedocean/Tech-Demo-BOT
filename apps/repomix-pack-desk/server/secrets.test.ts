import { describe, expect, test } from 'bun:test'
import { spawn } from 'node:child_process'
import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { buildCliOptions } from './options.ts'
import { APP_ROOT } from './paths.ts'

const TEXT_EXT = new Set(['.ts', '.tsx', '.js', '.mjs', '.css', '.html', '.json', '.md', '.svg'])

async function collect(dir: string, skip: Set<string>): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (skip.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...(await collect(full, skip)))
    else if (TEXT_EXT.has(path.extname(entry.name))) files.push(full)
  }
  return files
}

describe('no secrets and no remote fetch on the default path', () => {
  test('client and server sources have no VITE_ keys, secrets, or remote packing', async () => {
    const files = [
      ...(await collect(path.join(APP_ROOT, 'src'), new Set())),
      ...(await collect(path.join(APP_ROOT, 'server'), new Set())),
      path.join(APP_ROOT, 'index.html'),
    ]
    const offenders: string[] = []
    for (const file of files) {
      if (file.endsWith('.test.ts') || file.endsWith('secrets.test.ts')) continue
      const text = await readFile(file, 'utf8')
      if (text.includes('VITE_')) offenders.push(`${file} contains VITE_`)
      if (/sk-[A-Za-z0-9]{10,}/.test(text)) offenders.push(`${file} contains a secret-shaped token`)
      if (file.includes(`${path.sep}server${path.sep}`) && text.includes('runRemoteAction')) {
        offenders.push(`${file} calls runRemoteAction`)
      }
      if (file.includes(`${path.sep}src${path.sep}`) && /fetch\(\s*['"`]https?:/.test(text)) {
        offenders.push(`${file} fetches a remote URL`)
      }
    }
    expect(offenders).toEqual([])

    const client = await readFile(path.join(APP_ROOT, 'src/lib/precomputed.ts'), 'utf8')
    expect(client).toContain('precomputed/repomix-output.xml')
    expect(client).not.toContain('fetch(')
    const desk = await readFile(path.join(APP_ROOT, 'src/components/pack-desk.tsx'), 'utf8')
    expect(desk).toContain("fetch('/api/pack'")
    expect(desk).not.toContain('github.com')
    const footer = await readFile(path.join(APP_ROOT, 'src/components/desk-footer.tsx'), 'utf8')
    expect(footer).toContain('https://github.com/yamadashy/repomix')

    const options = buildCliOptions(
      { style: 'markdown', compress: true, include: 'src/**/*.ts', ignore: '**/*.css' },
      '/tmp/repomix-output.md',
      true,
    )
    expect(options).not.toHaveProperty('remote')
    expect(options.style).toBe('markdown')
    expect(options.include).toBe('src/**/*.ts')
    expect(options.ignore).toBe('**/*.css')
  })

  test('the client bundle does not contain repomix, tinypool, or VITE_ keys', async () => {
    await run('bun', ['x', 'vite', 'build'])
    const assets = path.join(APP_ROOT, 'dist/assets')
    const names = await readdir(assets)
    const scripts = names.filter((name) => name.endsWith('.js'))
    expect(scripts.length).toBeGreaterThan(0)
    for (const name of scripts) {
      const text = await readFile(path.join(assets, name), 'utf8')
      expect(text).not.toContain('VITE_')
      expect(text).not.toContain('runRemoteAction')
      expect(text).not.toContain('tinypool')
      expect(text).not.toContain('web-tree-sitter')
      expect(text).not.toContain('node_modules/repomix')
    }
  })
})

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: APP_ROOT, stdio: 'inherit' })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`${command} ${args.join(' ')} exited ${code}`))
    })
  })
}
