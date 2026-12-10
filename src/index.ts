import { Plugin } from "@opencode/plugin"
import { discoverModels, isModelID } from "./catalog.js"
import { addAliases } from "./models.js"

const refreshIntervalMs = 5 * 60_000

export default Plugin.define({
  id: "opencode-daybreak",
  async setup(ctx) {
    const configured = ctx.options.models
    if (configured !== undefined) {
      if (!Array.isArray(configured) || !configured.every(isModelID)) {
        throw new Error("opencode-daybreak: options.models must be an array of OpenAI model IDs")
      }
      const models = [...new Set<string>(configured)]
      await ctx.model.transform((editor) => addAliases(editor, models))
      return
    }

    const stop = new AbortController()
    let models: string[] = []
    let connectionID: string | undefined
    let refreshInProgress = false
    let refreshAgain = false
    let warned = false

    async function activeConnectionID() {
      const connection = await ctx.integration.connection.active("openai")
      return connection?.type === "credential" ? connection.id : undefined
    }

    async function updateModels(next: string[]) {
      if (next.length === models.length && next.every((id, index) => id === models[index])) return
      const previous = models
      models = next
      try {
        await ctx.model.reload()
      } catch (error) {
        models = previous
        throw error
      }
    }

    async function refresh() {
      if (refreshInProgress) {
        refreshAgain = true
        return
      }
      refreshInProgress = true
      try {
        do {
          refreshAgain = false
          try {
            const active = await activeConnectionID()
            if (active !== connectionID) {
              await updateModels([])
              connectionID = active
            }
            if (!active || stop.signal.aborted) continue
            const next = await discoverModels(stop.signal)
            if (stop.signal.aborted) break
            if (active !== await activeConnectionID()) {
              await updateModels([])
              refreshAgain = true
              continue
            }
            await updateModels(next)
            warned = false
          } catch {
            if (!stop.signal.aborted && !warned) {
              console.warn("opencode-daybreak: model discovery failed. Check Codex ChatGPT sign-in or configure options.models.")
              warned = true
            }
          }
        } while (refreshAgain && !stop.signal.aborted)
      } finally {
        refreshInProgress = false
      }
    }

    await ctx.model.transform((editor) => addAliases(editor, models))
    await refresh()
    const timer = setInterval(() => void refresh(), refreshIntervalMs)
    timer.unref()

    async function watchConnection() {
      const events = await ctx.event.subscribe({ types: ["credential.switched"], signal: stop.signal })
      for await (const event of events) {
        if (event.type === "credential.switched" && event.data.integrationID === "openai") void refresh()
      }
    }
    void watchConnection().catch(() => {
      if (!stop.signal.aborted) console.warn("opencode-daybreak: account switch watcher stopped; periodic refresh is still active.")
    })

    return () => {
      clearInterval(timer)
      stop.abort()
    }
  },
})
