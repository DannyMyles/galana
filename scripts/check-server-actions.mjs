#!/usr/bin/env node
/**
 * Fails if a server action can throw an error to the browser. In a production build Next.js replaces a thrown
 * error's message with "Minified React error #441", so users never see why something failed. Every exported
 * function in a "use server" file must return its error instead: run its body through runAction()
 * (src/lib/actions/result.ts) or catch errors itself and return them as part of its result.
 *
 * Run: npm run check:actions   (also part of npm run lint)
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : /\.(ts|tsx)$/.test(name) ? [path] : []
  })
}

const problems = []
for (const file of files("src")) {
  const source = readFileSync(file, "utf8")
  if (!/^\s*["']use server["']/.test(source)) continue
  const exports = [...source.matchAll(/^export async function (\w+)\(/gm)]
  exports.forEach((match, i) => {
    const end = exports[i + 1]?.index ?? source.length
    const body = source.slice(match.index, end)
    if (!/runAction\(/.test(body) && !/try\s*\{[\s\S]*\}\s*catch/.test(body)) {
      problems.push(`${file}: ${match[1]} can throw to the browser (wrap it with runAction() or return its errors)`)
    }
  })
}

if (problems.length) {
  console.error("Server actions that would show React error #441 in production:\n  " + problems.join("\n  "))
  process.exit(1)
}
console.log("Server actions: all return their errors (no React error #441).")
