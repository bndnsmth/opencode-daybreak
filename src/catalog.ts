import { homedir } from "node:os"

const requestTimeoutMs = 10_000
const maxMessageLength = 2_000_000

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function isModelID(value: unknown): value is string {
  return typeof value === "string" && /^[a-z0-9][a-z0-9.-]{0,127}$/.test(value)
}

export function readModelPage(value: unknown): { models: string[]; nextCursor?: string } {
  if (!record(value) || !Array.isArray(value.data)) throw new Error("Invalid Codex model catalog page")
  const nextCursor = value.nextCursor
  if (nextCursor != null && (typeof nextCursor !== "string" || !nextCursor)) {
    throw new Error("Invalid Codex model catalog cursor")
  }
  const models: string[] = []
  for (const item of value.data) {
    if (!record(item) || !isModelID(item.model) || item.hidden === true) continue
    const programs = item.availableAccessPrograms
    if (record(programs) && Array.isArray(programs.cyber) && programs.cyber.includes("daybreakBlue")) {
      models.push(item.model)
    }
  }
  return { models, nextCursor: nextCursor ?? undefined }
}

async function* readMessages(stream: ReadableStream<Uint8Array>): AsyncGenerator<unknown> {
  const reader = stream.getReader()
  const decoder = new TextDecoder()
  let pending = ""
  try {
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      pending += decoder.decode(chunk.value, { stream: true })
      let end = pending.indexOf("\n")
      while (end !== -1) {
        if (end > maxMessageLength) throw new Error("Codex catalog response is too large")
        const line = pending.slice(0, end).trim()
        pending = pending.slice(end + 1)
        if (line) yield JSON.parse(line)
        end = pending.indexOf("\n")
      }
      if (pending.length > maxMessageLength) throw new Error("Codex catalog response is too large")
    }
  } finally {
    reader.releaseLock()
  }
}

export async function discoverModels(signal: AbortSignal): Promise<string[]> {
  const codex = Bun.spawn(["codex", "app-server", "--listen", "stdio://"], {
    cwd: homedir(),
    stdin: "pipe",
    stdout: "pipe",
    stderr: "ignore",
    timeout: requestTimeoutMs,
    killSignal: "SIGKILL",
    signal,
  })
  const messages = readMessages(codex.stdout)
  let nextID = 0

  function send(message: object) {
    codex.stdin.write(`${JSON.stringify(message)}\n`)
    codex.stdin.flush()
  }

  async function request(method: string, params: object): Promise<unknown> {
    const id = ++nextID
    send({ id, method, params })
    for (;;) {
      const message = await messages.next()
      if (message.done) throw new Error(`Codex closed before answering ${method}`)
      const reply = message.value
      if (!record(reply) || reply.id !== id) continue
      if (!Object.hasOwn(reply, "result")) throw new Error(`Codex rejected ${method}`)
      return reply.result
    }
  }

  try {
    await request("initialize", {
      clientInfo: { name: "opencode-daybreak", version: "0.1.0" },
      capabilities: { experimentalApi: true },
    })
    send({ method: "initialized" })
    const account = await request("account/read", { refreshToken: false })
    if (!record(account) || !record(account.account) || account.account.type !== "chatgpt") {
      throw new Error("Sign into Codex with an approved ChatGPT account for discovery")
    }

    const models = new Set<string>()
    const cursors = new Set<string>()
    let cursor: string | undefined
    do {
      const page = readModelPage(await request("model/list", { cursor, includeHidden: false }))
      for (const model of page.models) models.add(model)
      cursor = page.nextCursor
      if (cursor) {
        if (cursors.has(cursor)) throw new Error("Codex returned a repeated catalog cursor")
        cursors.add(cursor)
      }
    } while (cursor)
    return [...models].sort()
  } finally {
    codex.stdin.end()
    codex.kill()
    await messages.return(undefined)
    await codex.exited
  }
}
