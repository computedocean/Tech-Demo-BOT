import type { StagedFile } from './types.ts'

type EntryReader = {
  readEntries: (success: (entries: FileSystemEntry[]) => void, error?: (err: DOMException) => void) => void
}

function readEntries(reader: EntryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = []
    const next = () => {
      reader.readEntries((batch) => {
        if (batch.length === 0) {
          resolve(all)
          return
        }
        all.push(...batch)
        next()
      }, reject)
    }
    next()
  })
}

async function readEntry(entry: FileSystemEntry, prefix: string): Promise<StagedFile[]> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry
    const file = await new Promise<File>((resolve, reject) => fileEntry.file(resolve, reject))
    return [{ path: `${prefix}${file.name}`, content: await file.text() }]
  }
  if (!entry.isDirectory) return []
  const directory = entry as FileSystemDirectoryEntry
  const children = await readEntries(directory.createReader())
  const nested = await Promise.all(children.map((child) => readEntry(child, `${prefix}${entry.name}/`)))
  return nested.flat()
}

export async function readFileList(list: FileList | File[]): Promise<StagedFile[]> {
  const files = [...list]
  return Promise.all(
    files.map(async (file) => ({
      path: file.webkitRelativePath || file.name,
      content: await file.text(),
    })),
  )
}

export async function readDataTransfer(transfer: DataTransfer): Promise<StagedFile[]> {
  const items = [...transfer.items]
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => entry !== null && entry !== undefined)
  if (entries.length === 0) return readFileList(transfer.files)
  const groups = await Promise.all(entries.map((entry) => readEntry(entry, '')))
  return groups.flat()
}
