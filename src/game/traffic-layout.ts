import shapes from './race-objects/traffic-models.json'
import { racingCourse as route } from './track'

export const civilianModels = shapes.slice(0, 4)
export function civilianType(index: number) {
  if (index === 14) return 3
  if (index <= 3 || index >= 17) return index % 3 === 2 ? 1 : 0
  if (index <= 10) return 1
  return 2
}
const delineatorPost = 4
const woodenBarrier = 5
const placements: { type: number; station: number; side: number }[] = []
for (let s = 6350; s < 9200; s += 32) {
  const a = route.at(s - 14)
  const b = route.at(s + 14)
  // Compare the road directions on either side to place the post on the outside of a bend.
  const bend = b.fx * a.fz - b.fz * a.fx
  if (Math.abs(bend) > 0.047) placements.push({ type: delineatorPost, station: s, side: -Math.sign(bend) })
}
for (const s of [9780, 9784, 10430, 10434]) placements.push({ type: woodenBarrier, station: s, side: 1 })
export const roadsideProps = placements.map(({ station, side, type }) => {
  const p = route.at(station)
  const offset = side * (p.width / 2 + (type === delineatorPost ? 3.5 : 3.85))
  let headingOffset = side > 0 ? 0 : Math.PI
  if (type === woodenBarrier) headingOffset = Math.PI / 2
  return {
    type,
    spec: shapes[type],
    station,
    x: p.x + p.fz * offset,
    y: p.y,
    z: -p.z + p.fx * offset,
    yaw: -Math.atan2(p.fx, p.fz) + headingOffset
  }
})
