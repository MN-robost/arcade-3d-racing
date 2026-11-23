import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js'
import world from '../../public/assets/world.json'
import type { Race } from './race'
import { gates, racingCourse } from './track'

export async function createScene(canvas: HTMLCanvasElement, file: string) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(61, 1, 0.12, 2400)
  const loader = new GLTFLoader()
  const base = 'assets/coastal-sprint/'
  const [track, model, gantry, sky] = await Promise.all([
    loader.loadAsync(base + 'coastal.glb'),
    loader.loadAsync(file),
    loader.loadAsync('assets/' + world.gantry),
    new EXRLoader().loadAsync(base + 'lighting/vignaioli_night_2k.exr')
  ])
  const renderer = new T.WebGLRenderer({ canvas, antialias: true })
  sky.mapping = T.EquirectangularReflectionMapping
  scene.environment = sky
  scene.environmentIntensity = 0.04
  scene.background = new T.Color(0x162544)
  scene.fog = new T.FogExp2(0x162544, 0.004)

  const car = new T.Group()
  model.scene.position.y = -0.57
  car.add(model.scene)
  scene.add(car)
  scene.add(track.scene, new T.HemisphereLight(0xfffaff, 0x726f88, 1.1))

  // Стартовая позиция находится за началом модели дороги.
  const start = racingCourse.at(-9)
  const grid = new T.Mesh(new T.BoxGeometry(start.width + 6, 0.1, 19), new T.MeshStandardMaterial({ color: 0x403b39 }))
  grid.position.set(start.x, start.y - 0.07, -start.z)
  grid.rotation.y = -Math.atan2(start.fx, start.fz)
  scene.add(grid)

  const finish = gates[gates.length - 1]
  const arch = gantry.scene
  arch.scale.x *= finish.width / new T.Box3().setFromObject(arch).getSize(new T.Vector3()).x
  arch.position.set(finish.x, finish.y, -finish.z)
  arch.rotation.y = -Math.atan2(finish.fx, finish.fz)
  scene.add(arch)

  const light = new T.SpotLight(0xfff2d9, 500, 48, 0.5, 0.65)
  light.position.set(0, 0.12, -1.9)
  light.target.position.set(0, -0.65, -16)
  car.add(light, light.target)

  const line = new T.Mesh(new T.BoxGeometry(1, 0.08, 0.45), new T.MeshBasicMaterial({ color: 0x7ef5d6 }))
  scene.add(line)
  const forward = new T.Vector3()

  function render(race: Race) {
    const { position, quaternion } = race.vehicle.body
    car.position.set(position.x, position.y, position.z)
    car.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w)
    const gate = gates[race.next]
    line.visible = !!gate
    if (gate) {
      line.position.set(gate.x, gate.y + 0.08, -gate.z)
      line.rotation.y = -Math.atan2(gate.fx, gate.fz)
      line.scale.x = gate.width
    }
    forward.set(Math.sin(race.vehicle.heading), 0, -Math.cos(race.vehicle.heading))
    camera.position.copy(car.position).addScaledVector(forward, -6)
    camera.position.y += 1.6
    camera.lookAt(car.position.clone().addScaledVector(forward, 6))
    resize()
    renderer.render(scene, camera)
  }

  function resize() {
    if (canvas.width !== canvas.clientWidth || canvas.height !== canvas.clientHeight) {
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
      camera.aspect = canvas.width / canvas.height
      camera.updateProjectionMatrix()
    }
  }

  function dispose() {
    // У каждого заезда свой canvas. При выходе освобождаем весь его контекст.
    sky.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  return { render, dispose }
}
