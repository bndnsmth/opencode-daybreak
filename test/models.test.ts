import { Model, Provider } from "@opencode/plugin"
import { expect, test } from "bun:test"
import { addAliases } from "../src/models.js"

type Editor = Parameters<typeof addAliases>[0]
type Draft = NonNullable<ReturnType<Editor["get"]>>

function openAIModel(id: string): Draft {
  return structuredClone(Model.Info.default(Provider.ID.make("openai"), Model.ID.make(id))) as Draft
}

function editorWith(...models: Draft[]) {
  const entries = new Map(models.map((model) => [String(model.id), model]))
  const editor: Editor = {
    list: () => [...entries.values()],
    get: (_, id) => entries.get(id),
    update: (_, id, edit) => {
      const model = entries.get(id) ?? openAIModel(id)
      edit(model)
      entries.set(id, model)
    },
  }
  return editor
}

test("adds an isolated alias with the base model's capabilities and limits", () => {
  const base = openAIModel("gpt-6-sol")
  base.name = "GPT-6 Sol"
  base.enabled = true
  base.type = "chat"
  base.capabilities.tools = true
  base.limit = { context: 400_000, input: 272_000, output: 128_000 }
  base.body = { store: false }
  const editor = editorWith(base)
  addAliases(editor, ["gpt-6-sol"])

  const alias = editor.get("openai", "gpt-6-sol-daybreak")
  expect(alias?.modelID).toBe(Model.ID.make("gpt-6-sol"))
  expect(alias?.name).toBe("GPT-6 Sol (Daybreak Blue)")
  expect(alias?.body).toEqual({ store: false, access_programs: { cyber: "daybreak_blue" } })
  expect(alias?.limit).toEqual(base.limit)
  expect(alias?.capabilities.tools).toBe(true)
  expect(base.body).toEqual({ store: false })
})

test("preserves existing aliases and skips unavailable models", () => {
  const base = openAIModel("gpt-6-sol")
  base.enabled = true
  base.type = "chat"
  const alias = openAIModel("gpt-6-sol-daybreak")
  alias.name = "My custom model"
  const disabled = openAIModel("gpt-6.2-sol")
  disabled.enabled = false
  const editor = editorWith(base, alias, disabled)

  addAliases(editor, ["gpt-6-sol", "gpt-6-luna", "gpt-6.2-sol"])

  expect(editor.list("openai")).toHaveLength(3)
  expect(editor.get("openai", "gpt-6-sol-daybreak")?.name).toBe("My custom model")
})
