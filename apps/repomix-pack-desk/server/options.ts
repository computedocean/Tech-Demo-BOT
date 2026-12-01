import type { CliOptions } from 'repomix'
import type { PackControls, PackStyle } from './types.ts'

const FILENAMES: Record<PackStyle, string> = {
  xml: 'repomix-output.xml',
  markdown: 'repomix-output.md',
  plain: 'repomix-output.txt',
}

export function outputFilename(style: PackStyle): string {
  return FILENAMES[style]
}

export function buildCliOptions(controls: PackControls, output: string, confineToBaseDir: boolean): CliOptions {
  const options: CliOptions = {
    style: controls.style,
    compress: controls.compress,
    output,
    quiet: true,
    tokenCountEncoding: 'o200k_base',
    skipLocalConfig: true,
    skipGlobalConfig: true,
    confineToBaseDir,
  }
  const include = controls.include.trim()
  const ignore = controls.ignore.trim()
  if (include) options.include = include
  if (ignore) options.ignore = ignore
  return options
}
