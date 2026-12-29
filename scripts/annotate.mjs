import { parse } from "acorn";
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { basename, dirname, relative, resolve } from "node:path";

function analyze(source, sourceType) {
  const comments = [];
  const tree = parse(source, { ecmaVersion: "latest", sourceType, locations: true, onComment: comments });
  const symbols = [];

  function add(name, kind, node, declaration = node) {
    symbols.push({ name, kind, start: declaration.start, end: node.end, line: declaration.loc.start.line });
  }

  function addClass(name, node, declaration) {
    add(name, "class", node, declaration);
    for (const method of node.body.body) {
      if (method.type !== "MethodDefinition") continue;
      const key = method.key;
      const label = key.type === "Identifier" && !method.computed ? key.name
        : key.type === "PrivateIdentifier" ? "#" + key.name
        : key.type === "Literal" ? String(key.value) : null;
      if (label !== null) add(name + (method.static ? "::" : ".") + label, "method", method);
    }
  }

  for (const statement of tree.body) {
    const node = statement.declaration ?? statement;
    if (node.type === "FunctionDeclaration") {
      add(node.id?.name ?? "default", "function", node, statement);
    }
    if (node.type === "ClassDeclaration") {
      addClass(node.id?.name ?? "default", node, statement);
    }
    if (node.type === "VariableDeclaration") {
      for (const declarator of node.declarations) {
        const value = declarator.init;
        if (declarator.id.type !== "Identifier" || !value) continue;
        const declaration = node.declarations.length === 1 ? statement : declarator;
        if (value.type === "ArrowFunctionExpression" || value.type === "FunctionExpression") {
          add(declarator.id.name, "function", declarator, declaration);
        }
        if (value.type === "ClassExpression") addClass(declarator.id.name, value, declaration);
      }
    }
  }

  return { symbols, comments };
}

const marker = /^\s*learn:([a-z][a-z0-9-]*)\b/;

function leadingComments(source, comments, start) {
  const leading = [];
  let end = start;
  for (const comment of [...comments].reverse()) {
    if (comment.end > end) continue;
    if (source.slice(comment.end, end).trim()) break;
    leading.unshift(comment);
    end = comment.start;
  }
  return leading;
}

function findSymbol(symbols, name) {
  const matches = symbols.filter(symbol => symbol.name === name);
  if (matches.length !== 1) throw new Error("Expected one declaration for " + name + ", found " + matches.length);
  return matches[0];
}

function annotate(source, analysis, spec, sourceType, file) {
  if (!Array.isArray(spec) || !spec.length) throw new Error("Guide spec must be a nonempty array");
  const ids = new Set();
  const names = new Set();
  const existing = new Map();
  for (const comment of analysis.comments) {
    const id = marker.exec(comment.value)?.[1];
    if (!id) continue;
    if (existing.has(id)) throw new Error("Duplicate existing anchor " + id);
    existing.set(id, comment);
  }

  const edits = [];
  for (const entry of spec) {
    const { id, symbol, summary } = entry ?? {};
    if (typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id) || ids.has(id)) {
      throw new Error("Invalid or duplicate slide ID: " + id);
    }
    if (typeof symbol !== "string" || names.has(symbol)) throw new Error("Invalid or repeated symbol: " + symbol);
    if (typeof summary !== "string" || !summary.trim() || /[\r\n]|\*\//.test(summary)) {
      throw new Error("Expected a single-line comment-safe summary for " + id);
    }
    ids.add(id);
    names.add(symbol);

    const target = findSymbol(analysis.symbols, symbol);
    const leading = leadingComments(source, analysis.comments, target.start);
    const attached = leading.find(comment => marker.test(comment.value));
    const prior = existing.get(id);
    const value = "/* learn:" + id + " — " + summary + " */";
    if (attached && attached !== prior) throw new Error("Conflicting anchor on " + symbol);
    if (prior && prior !== attached) throw new Error("Anchor already belongs to another declaration: " + id);
    if (prior) {
      edits.push({ start: prior.start, end: prior.end, value });
    } else {
      const start = leading.find(comment => comment.value.startsWith("*"))?.start ?? target.start;
      const lineStart = source.lastIndexOf("\n", start - 1) + 1;
      const indent = source.slice(lineStart, start);
      const separator = /^[\t ]*$/.test(indent) ? (source.includes("\r\n") ? "\r\n" : "\n") + indent : " ";
      edits.push({ start, end: start, value: value + separator });
    }
  }

  let output = source;
  for (const { start, end, value } of edits.sort((left, right) => right.start - left.start)) {
    output = output.slice(0, start) + value + output.slice(end);
  }

  const updated = analyze(output, sourceType);
  const manifest = spec.map(({ id, symbol, summary }) => {
    const target = findSymbol(updated.symbols, symbol);
    const anchor = leadingComments(output, updated.comments, target.start)
      .find(comment => marker.exec(comment.value)?.[1] === id);
    if (!anchor) throw new Error("Could not resolve anchor " + id);
    const excerpt = output.slice(target.start, target.end).split(/\r?\n/).slice(0, 20).join("\n");
    return { id, symbol, summary, file, line: target.line, excerpt };
  });
  return { output, manifest };
}

try {
  const [command, sourcePath, specPath, outputPath] = process.argv.slice(2);
  if (!sourcePath || !["inspect", "annotate"].includes(command) ||
      (command === "annotate" && (!specPath || !outputPath))) {
    throw new Error("Usage: node annotate.mjs inspect <source> | annotate <source> <spec.json> <manifest.json>");
  }
  const source = readFileSync(sourcePath, "utf8");
  const sourceType = sourcePath.toLowerCase().endsWith(".cjs") ? "script" : "module";
  const analysis = analyze(source, sourceType);
  if (command === "inspect") {
    console.log(JSON.stringify(analysis.symbols.map(({ name, kind, line }) => ({ name, kind, line })), null, 2));
  } else {
    const spec = JSON.parse(readFileSync(specPath, "utf8"));
    const manifestPath = resolve(outputPath);
    const sourceFile = realpathSync(sourcePath);
    const specFile = realpathSync(specPath);
    let manifestFile = manifestPath;
    try {
      manifestFile = realpathSync(manifestFile);
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    if ([sourceFile, specFile].includes(manifestFile)) throw new Error("Manifest must use a separate path");
    const file = relative(dirname(manifestPath), sourceFile).replaceAll("\\", "/") || basename(sourcePath);
    const { output, manifest } = annotate(source, analysis, spec, sourceType, file);
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
    if (output !== source) writeFileSync(sourcePath, output);
    console.log("Resolved " + manifest.length + " learn anchors in " + sourcePath);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
