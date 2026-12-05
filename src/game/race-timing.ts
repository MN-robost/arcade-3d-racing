import { sectors, type TimingEvent } from '../../shared/course'

type ClockSample = {
  readyIn: number
  elapsed: number
  finished: boolean
  progress: number
  x: number
  z: number
}

/** Converts the local race clock into ordered events for one ranked run. */
export class RaceTiming {
  private began = false
  private nextSector = 0
  private paused = false

  constructor(private send: (event: TimingEvent) => void) {}

  pause(stopped: boolean, race: ClockSample) {
    if (!this.began || race.finished || stopped === this.paused) return
    this.paused = stopped
    this.send({ kind: stopped ? 'pause' : 'resume', ms: Math.floor(race.elapsed * 1000) })
  }

  update(race: ClockSample) {
    if (race.readyIn > 0) return
    if (!this.began) {
      this.began = true
      this.send({ kind: 'begin', ms: 0 })
    }
    const index = this.nextSector
    const sector = sectors[index]
    if (!sector) return

    // The last sector is confirmed when the car crosses the finish line.
    const final = index === sectors.length - 1
    const reachedSector = final ? race.finished : race.progress >= sector.s
    if (!reachedSector) return

    this.nextSector++
    this.send({
      kind: 'sector',
      index,
      x: race.x,
      z: race.z,
      ms: Math.floor(race.elapsed * 1000)
    })
  }
}
