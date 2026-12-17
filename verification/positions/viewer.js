import * as T from "three"
import { makeStadium } from "../../components/stadium"

const { ids, frames } = METRICA
const canvas = document.querySelector("canvas")
const bar = document.querySelector("input")
const play = document.querySelector("button")
const time = document.querySelector("time")
const missing = document.querySelector("#missing")
const { scene, ball, shadow } = makeStadium()
const camera = new T.PerspectiveCamera(35, 1.8, 0.5, 320)
const renderer = new T.WebGLRenderer({ canvas, antialias: true })
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
ball.scale.setScalar(0.81)
ball.material.transparent = true
ball.material.depthTest = false
ball.renderOrder = 5
shadow.scale.setScalar(0.74)
shadow.material.color.set("#ffe653")
const markers = ids.map((id, i) => {
  const badge = document.createElement("canvas")
  badge.width = badge.height = 128
  const c = badge.getContext("2d")
  c.fillStyle = "#0a1623"
  c.beginPath()
  c.arc(64, 64, 63, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = i < 11 ? "#beff63" : "#7dc2ff"
  c.beginPath()
  c.arc(64, 64, 55, 0, Math.PI * 2)
  c.fill()
  c.fillStyle = "#031122"
  c.font = "900 66px Arial"
  c.textAlign = "center"
  c.fillText(String(id), 64, 87)
  const map = new T.CanvasTexture(badge)
  map.colorSpace = T.SRGBColorSpace
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }))
  const base = new T.Mesh(
    new T.CylinderGeometry(0.92, 1.22, 0.58, 24),
    new T.MeshBasicMaterial({ color: i < 11 ? 0x6aae35 : 0x2f79bf }),
  )
  const group = new T.Group()
  base.position.y = 0.31
  sprite.position.y = 1.94
  group.add(sprite, base)
  scene.add(group)
  return { group, sprite }
})
let frame = 1,
  angle = 0,
  playing = false,
  start = 0,
  animation
function draw() {
  const row = frames[frame - 1]
  const sin = Math.sin(angle),
    cos = Math.cos(angle)
  let d = 0
  for (const x of [-54, 54])
    for (const z of [-34, 34]) {
      const depth = x * sin + z * cos
      d = Math.max(
        d,
        0.69 * depth + 3.18 * Math.max(Math.abs(x * cos - z * sin) / 1.68, Math.abs(depth) * 0.85),
      )
    }
  camera.position.set(d * sin * 0.69, d * 0.724, d * cos * 0.69)
  camera.lookAt(0, 0, 0)
  for (const [i, { group, sprite }] of markers.entries()) {
    group.position.set((row[2 * i] - 0.5) * 105, 0, (row[2 * i + 1] - 0.5) * 68)
    sprite.scale.setScalar(canvas.clientWidth < 600 ? 3.85 : 3.13)
  }
  ball.visible = shadow.visible = row[44] !== null && row[45] !== null
  if (ball.visible) {
    ball.position.set((row[44] - 0.5) * 105, 0.81, (row[45] - 0.5) * 68)
    shadow.position.set(ball.position.x, 0.06, ball.position.z)
  }
  missing.hidden = ball.visible
  bar.value = String(frame)
  time.textContent =
    "00:" +
    String(Math.floor(frame / 25)).padStart(2, "0") +
    "." +
    String((frame % 25) * 4).padStart(2, "0") +
    " / 00:40"
  renderer.render(scene, camera)
}
function pause() {
  playing = false
  cancelAnimationFrame(animation)
  play.textContent = frame === frames.length ? "Xem lại" : "Phát"
}
function advance(now) {
  const next = T.MathUtils.clamp(1 + Math.floor((now - start) / 40), 1, frames.length)
  if (next !== frame) {
    frame = next
    draw()
  }
  if (frame === frames.length) pause()
  else animation = requestAnimationFrame(advance)
}
play.onclick = () => {
  if (playing) return pause()
  if (frame === frames.length) frame = 1
  playing = true
  play.textContent = "Tạm dừng"
  start = performance.now() - (frame - 1) * 40
  draw()
  animation = requestAnimationFrame(advance)
}
bar.oninput = () => {
  frame = Number(bar.value)
  pause()
  draw()
}
let drag
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  drag = { x: e.clientX, angle }
}
canvas.onlostpointercapture = () => {
  drag = undefined
}
function rotate(a) {
  angle = T.MathUtils.clamp(a, -0.85, 0.85)
  draw()
}
canvas.onpointermove = (e) => {
  if (drag) rotate(drag.angle + ((drag.x - e.clientX) / canvas.clientWidth) * 2)
}
canvas.onkeydown = (e) => {
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    e.preventDefault()
    rotate(angle + (e.key === "ArrowLeft" ? -0.1 : 0.1))
  }
}
new ResizeObserver(() => {
  renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
  draw()
}).observe(canvas)
draw()
