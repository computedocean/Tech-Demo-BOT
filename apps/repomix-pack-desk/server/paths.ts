import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SAMPLE_DIR = path.join(APP_ROOT, 'sample-repo')
export const PRECOMPUTED_DIR = path.join(APP_ROOT, 'precomputed')
export const WORKER_PATH = path.join(APP_ROOT, 'server', 'pack-worker.mjs')

export const MAX_FILES = 40
export const MAX_FILE_BYTES = 256 * 1024
export const MAX_TOTAL_BYTES = 2 * 1024 * 1024
export const MAX_BODY_BYTES = MAX_TOTAL_BYTES + 256 * 1024
export const MAX_GLOB_LENGTH = 2_000
