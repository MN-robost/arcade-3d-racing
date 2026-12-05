import { Body, Box, Vec3 } from 'cannon-es'

const modelWidth = 17.4
const modelHeightScale = 0.72
const footCenterX = 8
const footWidth = 1.4

export function portalWidth(roadWidth, start) {
  if (!start) return roadWidth + 2
  // Put the inner face of each concrete foot outside the starting grid rail.
  const footInnerEdge = footCenterX - footWidth / 2
  const railClearance = 0.5
  return ((roadWidth / 2 + railClearance) * modelWidth) / footInnerEdge
}
export function makePortalBody(track, station, rail, obstacleLayer) {
  const p = track.at(station)
  const xScale = portalWidth(p.width, station === 0) / modelWidth
  const portal = new Body({ mass: 0, material: rail, collisionFilterGroup: obstacleLayer })
  portal.position.set(p.x, p.y, -p.z)
  portal.quaternion.setFromEuler(0, -Math.atan2(p.fx, p.fz), 0)
  function box(x, y, z, w, h, d) {
    portal.addShape(
      new Box(new Vec3((w * xScale) / 2, (h * modelHeightScale) / 2, d / 2)),
      new Vec3(x * xScale, y * modelHeightScale, z)
    )
  }
  for (const sign of [-1, 1]) {
    box(sign * footCenterX, 0.2, 0, footWidth, 0.4, 1.4)
    box(sign * footCenterX, 3.54, 0, 0.78, 6.3, 0.78)
  }
  box(0, 7.0, 0, 16.78, 0.78, 0.78)
  box(0, 5.63, 0.47, 4.4, 1.65, 0.43)
  return portal
}
