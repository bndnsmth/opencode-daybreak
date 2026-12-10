# OpenCode Daybreak

Use Daybreak Blue models in OpenCode V2 through its built-in OpenAI provider.
Select a model labeled **Daybreak Blue** in `/models`. Requests use your existing
OpenAI connection, and your default model stays the same.

## GitHub install

```sh
opencode plugin add github:bndnsmth/opencode-daybreak
```

For automatic discovery, sign in to the same ChatGPT account and workspace
with Daybreak Blue access in both Codex and OpenCode. If you don't use Codex,
see [Without Codex](#without-codex).

## Local install

To run the plugin from a local checkout, add its absolute path to `plugins` in
`~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "plugins": ["/absolute/path/to/opencode-daybreak"]
}
```

## Without Codex

Set `options.models` to the OpenAI model IDs you want to use. If you already
installed the plugin, replace its existing entry in `plugins` with this one:

```jsonc
{
  "plugins": [
    {
      "package": "github:bndnsmth/opencode-daybreak",
      "options": { "models": ["gpt-6-sol"] }
    }
  ]
}
```

Use the checkout's absolute path as `package` for a local install. OpenAI
checks Daybreak access when you send a request. This mode also works with an
approved API project; see [OpenAI's model and access table](https://developers.openai.com/api/docs/guides/daybreak#choose-the-model-and-access-program).

## How model discovery works

The plugin reads the signed-in Codex App Server's model catalog and adds aliases
for models that advertise Daybreak Blue and have an enabled base model in
OpenCode. It refreshes every five minutes and when the OpenAI connection
switches. Codex supplies the eligibility list; the plugin does not share
credentials between Codex and OpenCode or verify that the sign-ins match.

An existing alias with the same ID takes precedence. For example, remove a
hand-written `openai/gpt-6-sol-daybreak` alias if you want the plugin to manage it.

## Development

Tested with OpenCode 2.4.6 and Codex CLI 0.174.0. Use the Bun version in
`mise.toml`:

```sh
bun install --frozen-lockfile --ignore-scripts
bun test
bun run typecheck
```
