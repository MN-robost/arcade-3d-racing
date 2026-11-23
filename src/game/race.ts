import { Vec3 } from 'cannon-es'
import { cars } from '../../electron/catalog'
import { Vehicle, physicsStep } from './vehicle'

import { racingCourse } from './track'

export type Controls = {
  gas: boolean
  brake: boolean
  left: boolean
  right: boolean
  handbrake?: boolean
}

export class Race {
  readyIn = 3
  elapsed = 0
  next = 0
  missed = false
  readonly vehicle: Vehicle
  private safeProgress = -4.5
  private countdownTicks = Math.round(this.readyIn / physicsStep)
  private tippedTime = 0

  constructor(spec = cars[0].physics, readonly route = racingCourse) {
    this.vehicle = new Vehicle(route, spec)
    this.recover()
  }

  get finished() {
    return this.next === this.route.gates.length
  }

  recover() {
    if (this.finished) return
    const p = this.route.at(this.safeProgress)
    const heading = Math.atan2(p.fx, p.fz)
    this.vehicle.reset(p.x, p.z, heading, p.y, this.safeProgress)
    this.tippedTime = 0
    this.missed = false
  }

  countdown() {
    if (this.countdownTicks === 0) return false
    this.readyIn = --this.countdownTicks * physicsStep
    return true
  }

  step(input: Controls) {
    if (this.finished) return
    if (this.countdown()) return
    this.vehicle.step(input)
    this.elapsed += physicsStep
    this.checkProgress()
  }

  private checkProgress() {
    const body = this.vehicle.body
    const progress = this.vehicle.progress
    // У маршрута и физического движка противоположные направления оси Z.
    const z = -body.position.z
    const pos = this.route.locate(body.position.x, z, body.position.y - 0.57, progress)
    const height = body.position.y - pos.y
    // У стоящей ровно машины вертикаль направлена вверх, у перевёрнутой — вниз.
    const up = body.vectorToWorldFrame(Vec3.UNIT_Y).y
    const upsideDown = up < 0.48
    this.tippedTime = upsideDown ? this.tippedTime + physicsStep : 0
    if (this.tippedTime > 0.55 || pos.s < -14 || height < -0.5 || height > 3.4 || pos.dist > pos.width / 2 + 8) {
      this.recover()
      return
    }

    this.vehicle.progress = pos.s
    const gate = this.route.gates[this.next]
    const grounded = this.vehicle.controller.wheelInfos.filter((wheel) => wheel.isInContact).length >= 2
    if (grounded && up > 0.85 && pos.dist < pos.width / 3 && pos.s < gate.s - 5) {
      this.safeProgress = pos.s
    }

    // Ворота засчитываются только при движении вперёд по дороге.
    if (progress < gate.s && pos.s >= gate.s) {
      this.missed = !grounded || up < 0.6 || pos.dist > gate.width / 2
      if (!this.missed) this.next++
    }
  }
}

export function timeText(seconds: number) {
  const ms = Math.round(seconds * 1000)
  const minutes = Math.floor(ms / 60000)
  const rest = ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
  return String(minutes).padStart(2, '0') + ':' + rest
}
