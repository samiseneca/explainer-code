---
name: explain-code
description: Explain how a codebase works through a source-linked interactive guide and live runtime probes. Use for code walkthroughs, runtime tutoring, and questions about concrete behavior or edge cases.
---

# Explain code

Use the conversation as the tutor. Read [the capability contract](references/capability.md) before creating a guide or running a probe.

1. Start with the user's question and the code's entry points. Parse the relevant sources using their language's AST parser. Select the functions, classes, or methods on the execution path and give each topic a stable slide ID. The bundled JavaScript helper inventories symbols, adds `learn:` comments, and emits source locations and excerpts. For other languages, use their native parser and the same anchor convention.
2. In guide-building mode, connect each slide to its annotated declaration. Supply a short explanation, an observable example, and a live operation where relevant. Keep the active slide visible and navigable. In tutoring mode, read the current slide from the running guide when one is available. Resolve explicit and implicit topic changes against slide IDs and titles, navigate to the best match, and carry that topic into follow-ups.
3. For questions about behavior, results, mutations, or edge cases, execute the smallest relevant probe using the real code in a local fixture. Observe its return value or capture before/after state. Use the page's registered bridge for browser-specific behavior. Report the input, concrete observation, and source that explains it. If execution is blocked, say what failed and distinguish any source-based inference from an observed result.
4. For end-to-end verification, check anchor resolution, open the guide in a live preview, test navigation and a baseline plus an edge case, and capture evidence if requested. A static render alone cannot verify runtime behavior.
