import type { TrailPoint, Vec } from './model'

// Both inputs are chronological. Each body has its own sampling interval.
export function relativeTrail(points: TrailPoint[], anchor: TrailPoint[]): TrailPoint[] {
  if (!anchor.length) return []
  const result: TrailPoint[] = []
  const last = anchor[anchor.length - 1]
  let index = 0
  for (const point of points) {
    if (point.day < anchor[0].day) continue
    if (point.day > last.day) break
    while (index + 1 < anchor.length && anchor[index + 1].day <= point.day) index++
    const left = anchor[index], right = anchor[index + 1] ?? left
    const t = right.day === left.day ? 0 : (point.day - left.day) / (right.day - left.day)
    const offset: Vec = [0,0,0]
    for (let k = 0; k < 3; k++) {
      const origin = left.position[k] + (right.position[k] - left.position[k]) * t
      offset[k] = point.position[k] - origin
    }
    result.push({day:point.day, position:offset})
  }
  return result
}
