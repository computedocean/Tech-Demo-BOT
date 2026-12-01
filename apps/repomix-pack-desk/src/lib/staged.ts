import type { StagedFile } from './types.ts'

export function dropPathKey(input: string): string {
  if (input.includes('\0') || input.startsWith('/') || input.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(input)) {
    return input
  }
  const slash = input.replaceAll('\\', '/')
  if (slash.split('/').some((part) => part === '..')) return input
  const parts = slash.split('/').filter((part) => part !== '' && part !== '.')
  return parts.join('/') || input
}

export function mergeStaged(current: StagedFile[], incoming: StagedFile[]): StagedFile[] {
  const next = current.map((file) => ({ path: dropPathKey(file.path), content: file.content }))
  for (const file of incoming) {
    const path = dropPathKey(file.path)
    const index = next.findIndex((item) => item.path === path)
    const entry = { path, content: file.content }
    if (index === -1) next.push(entry)
    else next[index] = entry
  }
  return next
}

export function stagedSignature(files: StagedFile[]): string {
  return files
    .map((file) => `${file.path}\n${file.content}`)
    .sort()
    .join('\n---\n')
}
