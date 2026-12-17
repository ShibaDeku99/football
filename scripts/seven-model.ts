import { columns } from "./seven-features"

export type Sample = { input?: (number | undefined)[]; base: number[]; outcome: number }
export type Fitted = {
  mean: number[]
  scale: number[]
  count: number[]
  weights: number[][]
  ridge: number
}
function standardize(x: NonNullable<Sample["input"]>, model: Fitted) {
  return x.map((v, i) =>
    v == null || !model.scale[i] ? 0 : Math.min(3, Math.max(-3, (v - model.mean[i]) / model.scale[i])),
  )
}

// Multinomial logistic regression with the original 1X2 log probabilities as fixed offsets.
function softmax(base: number[], z: number[], weights: number[][]) {
  const logits = weights.map((w, k) => {
    let shift = 0
    for (let j = 0; j < w.length; j++) shift += w[j] * z[j]
    return Math.log(base[k]) + shift
  })
  const max = Math.max(...logits)
  const values = logits.map((v) => Math.exp(v - max))
  const sum = values[0] + values[1] + values[2]
  return values.map((v) => v / sum)
}
export function predict(row: Sample, model: Fitted) {
  if (!row.input) return row.base
  return softmax(row.base, standardize(row.input, model), model.weights)
}
export function learn(rows: Sample[], ridge: number): Fitted {
  const train = rows.filter((r) => r.input)
  if (!train.length) throw Error("No complete training samples")
  const fields = columns.map((_, i) => train.flatMap((r) => r.input![i] ?? []))
  const count = fields.map((a) => a.length)
  const mean = fields.map((a) => a.reduce((s, v) => s + v, 0) / (a.length || 1))
  const scale = fields.map((a, i) =>
    Math.sqrt(a.reduce((s, v) => s + (v - mean[i]) ** 2, 0) / (a.length || 1)),
  )
  const zeros = () => [0, 1, 2].map(() => columns.map(() => 0))
  const weights = zeros()
  const model = { count, mean, scale, weights, ridge }
  const data = train.map((r) => ({ z: standardize(r.input!, model), base: r.base, y: r.outcome }))
  const step = 1 / (ridge + 5)
  for (let epoch = 0; epoch < 400; epoch++) {
    const grad = zeros()
    for (const { base, z, y } of data) {
      const p = softmax(base, z, weights)
      for (let k = 0; k < 3; k++) {
        const error = p[k] - Number(y === k)
        for (let j = 0; j < z.length; j++) grad[k][j] += error * z[j]
      }
    }
    let delta = 0
    for (let k = 0; k < 3; k++)
      for (let j = 0; j < columns.length; j++) {
        const change = step * (grad[k][j] / data.length + ridge * weights[k][j])
        weights[k][j] -= change
        delta = Math.max(delta, Math.abs(change))
      }
    if (delta < 1e-7) break
  }
  return model
}
export function metrics(rows: Sample[], model?: Fitted) {
  if (!rows.length) throw Error("Empty evaluation")
  let correct = 0,
    brier = 0,
    loss = 0
  for (const r of rows) {
    const p = model ? predict(r, model) : r.base
    const best = Math.max(...p)
    if (p[r.outcome] === best) correct += 1 / p.filter((v) => v === best).length
    brier += p.reduce((s, v, k) => s + (v - Number(k === r.outcome)) ** 2, 0)
    loss -= Math.log(p[r.outcome])
  }
  return {
    correct,
    accuracy: +((100 * correct) / rows.length).toFixed(2),
    brier: +(brier / rows.length).toFixed(6),
    logLoss: +(loss / rows.length).toFixed(6),
  }
}
