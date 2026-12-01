/** Small immutable helpers for reading and writing nested content by dot path. Pure. */

export type Json = Record<string, unknown>;

const isObj = (v: unknown): v is Json => Boolean(v) && typeof v === "object" && !Array.isArray(v);

export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split(".")) {
    if (cur === null || cur === undefined) return undefined;
    cur = (cur as Json)[key];
  }
  return cur;
}

/** Returns a copy of `obj` with `path` set; untouched branches keep their identity. */
export function setPath<T>(obj: T, path: string, value: unknown): T {
  const keys = path.split(".");
  const walk = (node: unknown, i: number): unknown => {
    if (i === keys.length) return value;
    const key = keys[i];
    if (Array.isArray(node)) {
      const copy = [...node];
      copy[Number(key)] = walk(node[Number(key)], i + 1);
      return copy;
    }
    const base = isObj(node) ? node : {};
    return { ...base, [key]: walk(base[key], i + 1) };
  };
  return walk(obj, 0) as T;
}

/** Deep equality for JSON-like content; a missing key equals an `undefined` one. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((v, i) => isEqual(v, b[i]));
  }
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) if (!isEqual(a[k], b[k])) return false;
    return true;
  }
  return false;
}

/** The part of a section one editor page owns (`scopes` empty = all of it). */
export function pickScopes<T>(value: T, scopes: string[]): Partial<T> {
  if (!scopes.length) return value;
  const out: Json = {};
  for (const k of scopes) out[k] = (value as Json)[k];
  return out as Partial<T>;
}

/** `base` with only the scoped keys taken from `from` (`scopes` empty = all of `from`). */
export function mergeScopes<T>(base: T, from: T, scopes: string[]): T {
  if (!scopes.length) return from;
  const out: Json = { ...(base as Json) };
  for (const k of scopes) out[k] = (from as Json)[k];
  return out as T;
}

export function moveItem<T>(arr: T[], idx: number, dir: -1 | 1): T[] {
  const next = idx + dir;
  if (next < 0 || next >= arr.length) return arr;
  const copy = [...arr];
  [copy[idx], copy[next]] = [copy[next], copy[idx]];
  return copy;
}
