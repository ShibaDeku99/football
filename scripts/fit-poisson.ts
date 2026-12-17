export type Sample = { x: number[]; y: number }
// Penalized Poisson regression. Fit both sides with shared coefficients and a home flag.
export function fit(rows: Sample[]) {
  const size = rows[0].x.length
  const mean = Array.from({ length: size }, (_, i) =>
    i ? rows.reduce((s, r) => s + r.x[i], 0) / rows.length : 0,
  )
  const scale = mean.map(
    (m, i) => Math.sqrt(rows.reduce((s, r) => s + (r.x[i] - m) ** 2, 0) / rows.length) || 1,
  )
  const data = rows.map((r) => ({ x: r.x.map((v, i) => (v - mean[i]) / scale[i]), y: r.y }))
  const beta = mean.map(() => 0)
  for (let epoch = 0; epoch < 175; epoch++) {
    const grad = beta.map((b, i) => (i ? 0.025 * b : 0))
    for (const { x, y } of data) {
      let logRate = 0
      for (let j = 0; j < size; j++) logRate += x[j] * beta[j]
      const error = (Math.exp(logRate) - y) / data.length
      for (let j = 0; j < size; j++) grad[j] += error * x[j]
    }
    for (let j = 0; j < size; j++) beta[j] -= 0.095 * grad[j]
  }
  const params = beta.map((b, i) => b / scale[i])
  params[0] -= params.reduce((sum, b, i) => sum + b * mean[i], 0)
  return params.map((p) => +p.toFixed(8))
}
