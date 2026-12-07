import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

export type ServerEnv = Record<string, string | undefined>

export function liveAdapterStatus(env: ServerEnv): { enabled: boolean } {
  const gemini = env.GEMINI_API_KEY?.trim() ?? ''
  const langextract = env.LANGEXTRACT_API_KEY?.trim() ?? ''
  return { enabled: gemini.length > 0 || langextract.length > 0 }
}

export type LiveRunner = (payload: unknown) => Promise<{ ok: true; document: unknown } | { ok: false; error: string }>

export async function handleExtractRequest(
  body: unknown,
  env: ServerEnv,
  runner: LiveRunner = runPythonSidecar,
): Promise<{ status: number; json: Record<string, unknown> }> {
  if (!liveAdapterStatus(env).enabled) {
    return {
      status: 200,
      json: {
        ok: false,
        code: 'offline',
        error: 'Live extraction is off. No server API key is configured.',
      },
    }
  }
  if (!isPayload(body)) {
    return { status: 400, json: { ok: false, code: 'invalid', error: 'The extraction request is incomplete.' } }
  }
  if (body.text.length > 100_000) {
    return { status: 400, json: { ok: false, code: 'invalid', error: 'The source text is too long for the sidecar.' } }
  }
  const result = await runner(body)
  if (!result.ok) return { status: 200, json: { ok: false, code: 'unavailable', error: result.error } }
  return { status: 200, json: { ok: true, document: result.document } }
}

function isPayload(body: unknown): body is { text: string; prompt_description: string; examples: unknown[] } {
  if (!body || typeof body !== 'object') return false
  const record = body as Record<string, unknown>
  return typeof record.text === 'string' && typeof record.prompt_description === 'string' && Array.isArray(record.examples)
}

export function runPythonSidecar(payload: unknown): Promise<{ ok: true; document: unknown } | { ok: false; error: string }> {
  const script = fileURLToPath(new URL('./sidecar.py', import.meta.url))
  return runChildJson('python3', [script], payload)
}

/** Spawn a JSON-in/JSON-out process. Stdin errors, including EPIPE, stay inside this promise. */
export function runChildJson(
  command: string,
  args: string[],
  payload: unknown,
): Promise<{ ok: true; document: unknown } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    let child: ReturnType<typeof spawn>
    try {
      child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] })
    } catch {
      resolve({ ok: false, error: 'Python 3 is not available. Staying offline.' })
      return
    }

    const stdoutStream = child.stdout
    const stderrStream = child.stderr
    const stdinStream = child.stdin
    if (!stdoutStream || !stderrStream || !stdinStream) {
      resolve({ ok: false, error: 'Python 3 is not available. Staying offline.' })
      return
    }

    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    let settled = false
    const finish = (result: { ok: true; document: unknown } | { ok: false; error: string }) => {
      if (settled) return
      settled = true
      resolve(result)
    }

    const timer = setTimeout(() => {
      child.kill()
      finish({ ok: false, error: 'The Python sidecar timed out. Staying offline.' })
    }, 45_000)

    stdoutStream.on('data', (chunk: Buffer) => stdout.push(chunk))
    stderrStream.on('data', (chunk: Buffer) => stderr.push(chunk))
    stdoutStream.on('error', () => {})
    stderrStream.on('error', () => {})
    // The sidecar can exit before it reads stdin. Swallow EPIPE so it cannot crash the dev server.
    stdinStream.on('error', () => {})
    child.on('error', () => {
      clearTimeout(timer)
      finish({ ok: false, error: 'Python 3 is not available. Staying offline.' })
    })
    child.on('close', () => {
      clearTimeout(timer)
      const raw = Buffer.concat(stdout).toString('utf8').trim()
      try {
        const parsed = JSON.parse(raw) as { ok?: boolean; document?: unknown; error?: string }
        if (parsed.ok && parsed.document) finish({ ok: true, document: parsed.document })
        else finish({ ok: false, error: parsed.error || 'The sidecar did not return an annotated document.' })
      } catch {
        const detail = Buffer.concat(stderr).toString('utf8').trim().slice(0, 400)
        finish({
          ok: false,
          error: detail || 'The sidecar failed. Install Python >= 3.10 and langextract, or stay offline.',
        })
      }
    })

    try {
      stdinStream.write(JSON.stringify(payload))
      stdinStream.end()
    } catch {
      // The close or error handler reports the sidecar failure.
    }
  })
}
