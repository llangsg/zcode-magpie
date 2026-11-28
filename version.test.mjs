import { test, expect } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { _internal } from "./index.mjs"

const engines = folders => {
  const root = mkdtempSync(join(tmpdir(), "zcode-engines-"))
  for (const [platform, version] of folders) mkdirSync(join(root, platform, version), { recursive: true })
  return root
}

test("the requested version follows the newest installed ZCode engine", () => {
  const root = engines([["windows-x86_64", "3.17.2"], ["darwin-aarch64", "4.1.2"], ["darwin-aarch64", "cache"]])
  try {
    expect(_internal.installedAppVersion(root)).toBe("4.1.2")
    expect(_internal.appVersion(root)).toBe("4.1.2")
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("an absent or older client uses the supported fallback", () => {
  const root = engines([["windows-x86_64", "3.18.2"]])
  try {
    expect(_internal.FALLBACK_APP_VERSION).toBe("4.0.0")
    expect(_internal.appVersion(root)).toBe("4.0.0")
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
  expect(_internal.appVersion(join(tmpdir(), "no-zcode-engines"))).toBe("4.0.0")
})

test("ZCODE_APP_VERSION can explicitly override the detected version", () => {
  process.env.ZCODE_APP_VERSION = "5.6.7"
  try {
    expect(_internal.appVersion(join(tmpdir(), "no-zcode-engines"))).toBe("5.6.7")
  } finally {
    delete process.env.ZCODE_APP_VERSION
  }
})

test("an empty successful response is treated as an unsupported client version", async () => {
  const body = JSON.stringify({ code: 0, msg: "", logid: "test" })
  expect(_internal.refusedEnvelope(body)).toBe(true)
  const response = await _internal.spentSaid(new Response(body, { status: 200, headers: { "content-type": "application/json" } }))
  expect(response.status).toBe(400)
  expect((await response.json()).error.message).toContain(_internal.APP_VERSION)
})
