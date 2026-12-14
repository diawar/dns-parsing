'use strict'
process.chdir(__dirname)
const fs = require('node:fs')
const key =
  process.argv[2] ||
  fs
    .readdirSync('runs')
    .filter((x) => /^\d{4}-\d\d-\d\d-(06|18)$/.test(x))
    .sort()
    .at(-1)
if (!key) throw Error('No runs')
const db = require('./catalog.cjs')(key)
const { done, remaining, lists } = db.status()
const prices = new Map(),
  conflicts = new Set()
for (const p of db.pages.values())
  for (const [uid, , price] of p.rows || []) {
    if (prices.has(uid) && prices.get(uid) !== price) conflicts.add(uid)
    prices.set(uid, price)
  }
console.log({
  key,
  done,
  remaining,
  lists,
  products: prices.size,
  conflicts: conflicts.size,
  archive: fs.existsSync(db.out + '.zip'),
})
if (process.argv.includes('--details')) {
  console.log(db.left().slice(0, 10))
  for (const p of db.pages.values())
    if (p.rows?.some((r) => conflicts.has(r[0])))
      console.log(
        p.url,
        p.rows.filter((r) => conflicts.has(r[0])),
      )
}
