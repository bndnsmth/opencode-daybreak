import type { Plugin } from "@opencode/plugin"

type ModelEditor = Parameters<Parameters<Plugin.Context["model"]["transform"]>[0]>[0]

export function addAliases(
  editor: Pick<ModelEditor, "list" | "get" | "update">,
  upstreamIDs: readonly string[],
) {
  const openAIModels = editor.list("openai")
  for (const upstreamID of upstreamIDs) {
    const base = editor.get("openai", upstreamID) ?? openAIModels.find((model) =>
      model.modelID === upstreamID && !model.id.endsWith("-daybreak"))
    if (!base?.enabled || base.type !== "chat") continue
    const alias = `${upstreamID}-daybreak`
    if (editor.get("openai", alias)) continue

    editor.update("openai", alias, (model) => {
      const { id, providerID } = model
      Object.assign(model, structuredClone(base), {
        id,
        providerID,
        name: `${base.name} (Daybreak Blue)`,
        modelID: upstreamID,
        body: { ...base.body, access_programs: { cyber: "daybreak_blue" } },
      })
      for (const variant of model.variants ?? []) {
        variant.body = { ...variant.body, access_programs: { cyber: "daybreak_blue" } }
      }
    })
  }
}
