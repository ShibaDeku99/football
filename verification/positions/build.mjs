// Run from project root with node verification/positions/build.mjs
import { build } from "esbuild"
import { writeFile } from "node:fs/promises"
import assert from "node:assert/strict"

const base =
  "https://raw.githubusercontent.com/metrica-sports/sample-data/master/data/Sample_Game_1/Sample_Game_1_RawTrackingData_"
async function team(side) {
  const res = await fetch(base + side + "_Team.csv", { headers: { Range: "bytes=0-499999" } })
  assert.equal(res.status, 206)
  const lines = (await res.text())
    .split(/\r?\n/)
    .slice(2, 1003)
    .map((s) => s.split(","))
  const names = lines.shift()
  const indices = names.flatMap((v, i) => (v.startsWith("Player") && lines[0][i] !== "NaN" ? [i] : []))
  assert.equal(indices.length, 11)
  const value = (x) => (x.trim() !== "" && Number.isFinite(Number(x)) ? Number(x) : null)
  const rows = lines.map((r, i) => {
    assert.equal(r.length, names.length)
    assert.equal(Number(r[0]), 1)
    assert.equal(Number(r[1]), i + 1)
    assert.equal(Number(r[2]), (i + 1) / 25)
    const players = indices.flatMap((k) => [value(r[k]), value(r[k + 1])])
    assert.ok(players.every(Number.isFinite))
    return { players, ball: r.slice(-2).map(value) }
  })
  assert.equal(rows.length, 1000)
  return { ids: indices.map((i) => Number(names[i].slice(6))), rows }
}
const [home, away] = await Promise.all([team("Home"), team("Away")])
const frames = home.rows.map((r, i) => {
  const other = away.rows[i]
  assert.deepEqual(r.ball, other.ball)
  return [...r.players, ...other.players, ...r.ball]
})
const ids = home.ids.concat(away.ids)
assert.equal(new Set(ids).size, 22)
console.log({
  ids,
  frames: frames.length,
  missingBall: frames.flatMap((r, i) => (r[44] === null || r[45] === null ? [i + 1] : [])),
})
const js = await build({
  entryPoints: ["verification/positions/viewer.js"],
  bundle: true,
  write: false,
  minify: true,
  define: { METRICA: JSON.stringify({ ids, frames }) },
})
const html = `<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Xem lại 3D · Metrica Sports</title>
<style>
*{box-sizing:border-box} body{margin:0;background:#090e13;color:#f6f8fb;font:14px/1.5 system-ui,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:960px;margin:clamp(14px,4vh,48px) auto;padding:0 14px}
section{background:#141b22;border:1px solid #29343d;border-radius:18px;overflow:hidden;box-shadow:0 15px 60px #0004}
header,footer,.teams,.controls{display:flex;gap:14px;align-items:center;justify-content:space-between;padding:14px 20px}
header{border-bottom:1px solid #29343d}h1{font-size:clamp(16px,3vw,22px);margin:0;letter-spacing:-.025em}
small,footer{font-size:13px;color:#a5b6c2}
em{font:700 11px system-ui;letter-spacing:.09em;white-space:nowrap;background:#273934;padding:7px 12px;border-radius:20px;color:#a2edcb}
.teams{font-weight:700;font-size:13px}.teams span{color:#befd65}.teams span:last-child{color:#78beff}
#field{position:relative}canvas{display:block;width:100%;aspect-ratio:1.8;cursor:grab;touch-action:pan-y}canvas:active{cursor:grabbing}
#missing{position:absolute;bottom:6%;left:50%;transform:translateX(-50%);white-space:nowrap;background:#0d141eee;padding:6px;border-radius:6px}
button{color:#131b1c;background:#b5fb58;font:700 13px system-ui;padding:10px;border-radius:9px;border:0;min-width:74px;cursor:pointer}
input{min-width:45px;flex:1;accent-color:#b5fb58;cursor:pointer}time{font-weight:600}footer{flex-wrap:wrap;gap:4px 16px}a{color:#a8cdfa}
@media(max-width:560px){header,footer,.teams,.controls{padding:11px;gap:7px}footer,small,.teams,.controls{font-size:11px}button{min-width:58px;font-size:11px}em{font-size:9px}}
</style>
<main><section><header><div><h1>Chuyển động của 22 cầu thủ</h1><small>Metrica Sports · Trận mẫu 1 · Hiệp một</small></div><em>XEM LẠI 3D</em></header>
<div class="teams"><span>● Chủ nhà · 11</span><small>25 khung hình/giây</small><span>Đội khách · 11 ●</span></div>
<div id="field"><canvas tabindex="0" aria-label="Sân 3D. Kéo hoặc dùng mũi tên trái và phải để xoay."></canvas><span id="missing" hidden>Thiếu tọa độ bóng</span></div>
<div class="controls"><button>Phát</button><input type="range" min="1" max="1000" value="1" aria-label="Khung hình"><time></time></div></section>
<footer><span>Nguồn <a href="https://github.com/metrica-sports/sample-data/tree/master/data/Sample_Game_1">Metrica Sports</a> · Dữ liệu đã ẩn danh</span><span>Kéo để xoay sân · Số trên sân là mã cầu thủ</span></footer>
</main><script>${js.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script></html>`
await writeFile(new URL("./replay.html", import.meta.url), html)
