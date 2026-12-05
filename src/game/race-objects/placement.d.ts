import type { Group } from 'three'
import type { racingCourse } from '../track'
import type sites from './worksites.json'
export function buildSites(
  track: typeof racingCourse,
  spec: typeof sites,
  base: URL
): Promise<{ root: Group }>
