<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowReactive } from 'vue'
import { cars, track } from '../electron/catalog'
import { Race, timeText } from './game/race'
import { engineAudio } from './game/engine-audio'
import { physicsStep } from './game/vehicle'
import { createScene } from './game/scene'

const props = defineProps<{ car: typeof cars[number] }>()
const emit = defineEmits<{ menu: [] }>()
const canvas = ref<HTMLCanvasElement>()
const race = shallowReactive(new Race(props.car.physics))
const sound = engineAudio(race.vehicle.engine)
const error = ref('')
const loaded = ref(false)
const keys = new Set<string>()
let scene: Awaited<ReturnType<typeof createScene>> | undefined
let frame = 0
let previous = 0
let accumulator = 0

function key(e: KeyboardEvent) {
  if (e.repeat || race.finished) return
  if (e.type === 'keydown') {
    keys.add(e.code)
    if (e.code === 'KeyR') race.recover()
    sound.enable()
  } else keys.delete(e.code)
}

function clear() {
  sound.quiet()
  keys.clear()
  previous = 0
  accumulator = 0
}

function animate(now: number) {
  const dt = previous ? (now - previous) / 1000 : 0
  previous = now
  const input = {
    gas: keys.has('KeyW') || keys.has('ArrowUp'),
    brake: keys.has('KeyS') || keys.has('ArrowDown'),
    left: keys.has('KeyA') || keys.has('ArrowLeft'),
    right: keys.has('KeyD') || keys.has('ArrowRight'),
    handbrake: keys.has('Space')
  }

  // Физика работает с постоянным шагом независимо от частоты кадров.
  accumulator += Math.min(dt, 0.25)
  while (accumulator >= physicsStep) {
    race.step(input)
    accumulator -= physicsStep
  }
  scene?.render(race)
  sound.update()
  if (race.finished) sound.quiet()
  else frame = requestAnimationFrame(animate)
}

onMounted(async () => {
  try {
    const preparation = sound.prepare().catch((e) => console.warn('Race recordings unavailable', e))
    scene = await createScene(canvas.value!, props.car.file)
    await preparation
  } catch {
    error.value = 'Не удалось загрузить модель или открыть 3D-сцену.'
    return
  }
  loaded.value = true
  window.addEventListener('keydown', key)
  window.addEventListener('keyup', key)
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  frame = requestAnimationFrame(animate)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  scene?.dispose()
  sound.dispose()
  race.vehicle.sections.dispose()
  window.removeEventListener('keydown', key)
  window.removeEventListener('keyup', key)
  window.removeEventListener('blur', clear)
  document.removeEventListener('visibilitychange', clear)
})
</script>

<template>
  <canvas ref="canvas"></canvas>
  <aside>
    <span v-if="error">{{ error }}</span>
    <span v-else-if="!loaded">Подготовка трассы…</span>
    <span v-else-if="race.finished">Финиш · {{ timeText(race.elapsed) }}</span>
    <span v-else>
      {{ Math.round(race.vehicle.speed * 3.6) }} км/ч · {{ timeText(race.elapsed) }} ·
      <span v-if="race.readyIn > 0">{{ Math.ceil(race.readyIn) }}</span>
      <span v-else-if="race.missed">Нажмите R</span>
      <span v-else-if="race.next === track.checkpoints">Финиш</span>
      <span v-else>Ворота {{ race.next + 1 }}</span>
    </span>
    <button v-if="loaded || error" @click="emit('menu')">В меню</button>
  </aside>
</template>
