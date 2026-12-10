import { expect, test } from "bun:test"
import { readModelPage } from "../src/catalog.js"

test("uses upstream model IDs that advertise Daybreak Blue", () => {
  expect(readModelPage({
    data: [
      { id: "picker-alias", model: "gpt-6-sol", availableAccessPrograms: { cyber: ["standard", "daybreakBlue"] } },
      { model: "gpt-6-cyber", availableAccessPrograms: { cyber: ["daybreakRed"] } },
      { model: "gpt-6-luna", hidden: true, availableAccessPrograms: { cyber: ["daybreakBlue"] } },
      { model: "gpt-6.2-sol" },
    ],
    nextCursor: "next",
  })).toEqual({ models: ["gpt-6-sol"], nextCursor: "next" })
})

test("accepts an empty final page but rejects malformed catalog replies", () => {
  expect(readModelPage({ data: [], nextCursor: null }).models).toEqual([])
  expect(() => readModelPage({ nextCursor: "next" })).toThrow("Invalid Codex model catalog page")
  expect(() => readModelPage({ data: [], nextCursor: 1 })).toThrow("Invalid Codex model catalog cursor")
})
