# Explain code

Explain code is a Codex skill for walking through a codebase and answering questions with observed runtime behavior. It can build interactive lessons linked to `learn:` comments beside source declarations, or tutor you through an existing application in chat.

## Install

Clone the repository into your Codex skills directory under the name `explain-code`. If you set `CODEX_HOME`, use its `skills` directory instead.

```sh
git clone https://github.com/samiseneca/explainer-code.git ~/.codex/skills/explain-code
```

To use the bundled JavaScript annotator, install its dependencies with Node.js and npm.

```sh
cd ~/.codex/skills/explain-code/scripts
npm ci --ignore-scripts
```

## Use in Codex

> Use $explain-code to walk me through the checkout flow. Run the empty-cart case and show what the function returns.

| Mode | What it does |
| --- | --- |
| `tutor` | Follow the active topic, run a focused probe, and explain the result with source references. |
| `guide` | Add source anchors and build a navigable walkthrough. |
| `verify` | Check source links, navigation, and baseline and edge-case behavior in a running application. |

## JavaScript annotation

Run these commands from the installed skill's `scripts` directory. The first inventories declarations. The second updates the source in place and writes the slide manifest.

```sh
node annotate.mjs inspect /path/to/cart.mjs
node annotate.mjs annotate /path/to/cart.mjs /path/to/slides.json /path/to/manifest.json
```

Example `slides.json` for a class with a `total` method.

```json
[
  {
    "id": "cart-total",
    "symbol": "Cart.total",
    "summary": "Compute the total from the current cart items."
  }
]
```

The manifest records each slide's source file, line, and excerpt. For languages other than JavaScript, use the appropriate language parser and the same anchor convention.

## Runtime tutoring

For an app you control, use the [bridge module](scripts/bridge.mjs) to expose named operations and capture before-and-after state in a local fixture. The tutor uses the conversation for questions and guidance. On a third-party page without a bridge, it can discuss live state visible in the browser. In-app coaching requires a host integration.

See [SKILL.md](SKILL.md) for the workflow and the [capability contract](references/capability.md) for parameters, the manifest and bridge schemas, and execution guardrails.
