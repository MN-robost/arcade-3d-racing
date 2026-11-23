import type { Powertrain } from './powertrain'

// Один канал воспроизводит одну запись по кругу.
function channel(output: GainNode) {
  const ctx = output.context
  const source = ctx.createBufferSource()
  const gain = ctx.createGain()
  source.loop = true
  source.connect(gain)
  gain.connect(output)

  async function load(file: string) {
    const response = await fetch(file)
    if (!response.ok) throw Error(file)
    source.buffer = await ctx.decodeAudioData(await response.arrayBuffer())
    source.start()
  }
  return { load, rate: source.playbackRate, gain: gain.gain }
}

export function engineAudio(engine: Powertrain) {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const bank = engine.spec.cylinders === 8 ? '765lt' : 'turbos'
  const path = 'assets/race-audio/' + bank + '/'
  const gas = channel(master)
  const coast = channel(master)

  async function prepare() {
    await Promise.all([gas.load(path + 'on_4000.wav'), coast.load(path + 'off_4000.wav')])
  }

  return {
    prepare,
    enable() {
      if (ctx.state === 'suspended') void ctx.resume()
      master.gain.setTargetAtTime(0.38, ctx.currentTime, 0.03)
    },
    quiet() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    },
    update() {
      // Обе записи сделаны при 4000 об/мин. Нагрузка определяет их громкость.
      gas.rate.value = engine.rpm / 4000
      coast.rate.value = engine.rpm / 4000
      gas.gain.setTargetAtTime(engine.load, ctx.currentTime, 0.03)
      coast.gain.setTargetAtTime(1 - engine.load, ctx.currentTime, 0.03)
    },
    dispose() {
      void ctx.close()
    }
  }
}
