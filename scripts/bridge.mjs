// An adapter for synchronous operations against a bounded local fixture.
export function createBridge({ slides, active, navigate, inspect, operations }) {
  const catalog = slides.map(({ id, title }) => ({ id, title }));
  const ids = new Set(catalog.map(({ id }) => id));
  const registered = new Map(Object.entries(operations));

  return Object.freeze({
    active,
    slides: () => structuredClone(catalog),
    navigate(id) {
      if (!ids.has(id)) throw new TypeError("Unknown slide");
      navigate(id);
      return active();
    },
    run(name, args = {}) {
      const operation = registered.get(name);
      if (!operation) return { ok: false, error: "Unknown operation" };
      if (!args || Object.getPrototypeOf(args) !== Object.prototype) {
        return { ok: false, error: "Arguments must be a JSON object" };
      }

      let before;
      try {
        operation.validate(args);
        before = structuredClone(inspect());
        const result = operation.execute(args);
        if (typeof result?.then === "function") {
          throw new TypeError("Fixture operations must be synchronous");
        }
        return { ok: true, before, result: structuredClone(result), after: structuredClone(inspect()) };
      } catch (error) {
        const failure = { ok: false, error: String(error.message ?? error).slice(0, 400) };
        if (before !== undefined) {
          failure.before = before;
          try {
            failure.after = structuredClone(inspect());
          } catch {
            failure.inspectionError = "Could not capture the final state";
          }
        }
        return failure;
      }
    },
  });
}
