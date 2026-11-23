import { Body, Box, Sphere, RaycastResult, ContactMaterial, Material, SAPBroadphase, RaycastVehicle, Vec3, World } from 'cannon-es'
import {racingCourse} from './track'
import {coastalColliders,roadLayer} from './coastal-collisions'
import {Powertrain} from './powertrain'
import {cars} from '../../electron/catalog'
import type { Controls } from './race'

export const physicsStep = 1 / 120
const wheelRadius = 0.35
const restLength = 0.30
const forwardAxis = new Vec3(0, 0, -1)
const rightAxis = new Vec3(1, 0, 0)
const idleHeight = wheelRadius + restLength - 9.81 / (4 * 32)

// RaycastVehicle calls World.rayTest for suspension. Roadside geometry receives chassis impacts.
class DrivingWorld extends World {
  override rayTest(from:Vec3,to:Vec3,result:Parameters<World['rayTest']>[2]){
    if(result instanceof RaycastResult)this.raycastClosest(from,to,{skipBackfaces:true,collisionFilterMask:roadLayer},result)
    else super.rayTest(from,to,result)
  }
}

export class Vehicle {
  readonly world = new DrivingWorld({ gravity: new Vec3(0, -9.81, 0) })
  readonly body = new Body({
    mass: 1250,
    position: new Vec3(0, idleHeight, 0),
    angularDamping: 0.24,
    linearDamping: 0.014
  })
  readonly controller = new RaycastVehicle({
    chassisBody: this.body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2
  })
  private readonly forward = new Vec3()
  private readonly lateral = new Vec3()
  private readonly hub = new Vec3()
  readonly engine:Powertrain
  private brakePedal=0
  private steering = 0
  private reverse = false

  speed = 0
  heading = 0
  slipDegrees = 0

  readonly sections:ReturnType<typeof coastalColliders>
  progress=0
  constructor(private readonly route=racingCourse,private readonly spec=cars[0].physics) {
    this.engine=new Powertrain(spec.transmission,spec.rearRadius)
    const broadphase = new SAPBroadphase(this.world)
    broadphase.axisIndex = 2
    broadphase.useBoundingBoxes=true
    this.world.broadphase = broadphase
    const chassis = new Material('chassis'), rail = new Material('rail')
    this.body.material = chassis
    this.world.addContactMaterial(new ContactMaterial(chassis, rail, {friction:.035,restitution:0,contactEquationStiffness:5e6,contactEquationRelaxation:7}))
    this.sections=coastalColliders(this.world,rail)
    this.body.mass=spec.mass
    this.body.addShape(new Box(new Vec3(spec.width*.48,.24,spec.length*.49)),new Vec3(0,-.08,0))
    this.body.addShape(new Box(new Vec3(spec.width*.36,(spec.height-.74)/2,spec.length*.23)),new Vec3(0,(spec.height+.74)/2-idleHeight,0))
    // Cannon supports sphere–Trimesh contacts. These pads are inside the bodywork and
    // support the underside and roof when the four suspension rays lose the ground.
    for(const roof of [false,true])for(const x of [-1,1])for(const z of [-1,1]){
      const pad=new Sphere(roof?.15:.14)
      pad.collisionFilterMask=roadLayer
      this.body.addShape(pad,new Vec3(x*spec.width*(roof?.26:.38),
        roof?spec.height-idleHeight-.15:-.18,z*spec.length*(roof?.16:.36)))
    }
    this.body.updateMassProperties()
    for (const z of [spec.frontZ,spec.rearZ]) {
      const radius=z<0?spec.frontRadius:spec.rearRadius
      const halfTrack=z<0?spec.frontX:spec.rearX
      for (const x of [-halfTrack,halfTrack]) {
        this.controller.addWheel({
          chassisConnectionPointLocal: new Vec3(x,radius-wheelRadius,z),
          directionLocal: new Vec3(0, -1, 0),
          axleLocal: new Vec3(1, 0, 0),
          radius,
          suspensionRestLength: restLength,
          suspensionStiffness: 32,
          dampingCompression: z<0?4.25:4.0,
          dampingRelaxation: z<0?5.0:5.25,
          maxSuspensionTravel: 0.18,
          rollInfluence: spec.mass>1400?.18:.15,
          frictionSlip: 1.35,
          isFrontWheel: z < 0
        })
      }
    }
    this.controller.addToWorld(this.world)
    this.updatePose()
  }

  reset(x:number, z:number, heading:number,groundY=0,progress=0) {
    this.progress=progress;this.sections.update(progress,true)
    this.body.position.set(x,idleHeight+groundY,-z)
    this.body.quaternion.setFromEuler(0,-heading,0)
    this.body.previousPosition.copy(this.body.position)
    this.body.interpolatedPosition.copy(this.body.position)
    this.body.previousQuaternion.copy(this.body.quaternion)
    this.body.interpolatedQuaternion.copy(this.body.quaternion)
    this.body.velocity.setZero(); this.body.angularVelocity.setZero()
    this.body.force.setZero(); this.body.torque.setZero()
    this.body.aabbNeedsUpdate = true
    this.body.wakeUp()
    this.engine.reset()
    this.brakePedal = 0
    this.steering = 0
    this.reverse = false
    for (const wheel of this.controller.wheelInfos) {
      wheel.rotation = wheel.deltaRotation = wheel.steering = wheel.engineForce = wheel.brake = 0
      wheel.suspensionLength = restLength
    }
    this.updatePose()
  }

  private updatePose() {
    this.body.vectorToWorldFrame(forwardAxis, this.forward)
    this.body.vectorToWorldFrame(rightAxis, this.lateral)
    const longitudinal = this.body.velocity.dot(this.forward)
    this.heading = Math.atan2(this.forward.x, -this.forward.z)
    this.speed = Math.hypot(this.body.velocity.x, this.body.velocity.z)
    this.slipDegrees = Math.atan2(this.body.velocity.dot(this.lateral), Math.max(0.5, Math.abs(longitudinal))) * 180 / Math.PI
  }

  step(input: Controls) {
    this.sections.update(this.progress)
    const v = this.body.velocity.dot(this.forward)
    const parkingLimit=0.65/(1+Math.abs(v)*.035)
    const wheelbase=this.spec.rearZ-this.spec.frontZ
    // At speed a saturated front tire needs only a small steering angle.
    const fastTurn=Math.max(0,Math.min(1,(v-19)/22))
    const gripLimit=.095+.034*fastTurn+Math.atan(wheelbase*this.spec.grip*9.81/Math.max(1,v*v))
    const steerLimit=input.handbrake ? parkingLimit : Math.min(parkingLimit,gripLimit)
    const target = (Number(input.left) - Number(input.right)) * steerLimit
    const catching=this.slipDegrees*target<0 && Math.abs(this.slipDegrees)>7
    const delta = physicsStep*(catching?5.6:target===0?3.9:3.65)/(1+Math.abs(v)*.011)
    this.steering += Math.max(-delta, Math.min(delta, target - this.steering))

    // One pedal brakes to a walking pace, then engages the opposite gear.
    // Latch the gear so contact solver jitter cannot repeatedly reapply the brakes.
    if(Math.hypot(this.body.velocity.x,this.body.velocity.z)<.85){
      if(input.brake)this.reverse=true
      else if(input.gas)this.reverse=false
    }
    const braking=input.brake?!this.reverse:input.gas && this.reverse
    const grounded=this.controller.wheelInfos[2].isInContact || this.controller.wheelInfos[3].isInContact
    let drive=this.engine.force(v,this.reverse,!braking && (this.reverse?input.brake:input.gas),grounded,physicsStep)
    if(this.reverse)drive*=Math.max(0,1-Math.max(0,-v)/16)
    this.brakePedal+=Math.max(-physicsStep*15,Math.min(physicsStep*12,Number(braking)-this.brakePedal))
    const handbrake=Boolean(input.handbrake)
    const rearBrake = handbrake ? 11200 : 0
    for (const [i, wheel] of this.controller.wheelInfos.entries()) {
      // Classify each tyre independently when the car straddles the verge.
      const point = this.body.pointToWorldFrame(wheel.chassisConnectionPointLocal, this.hub)
      const surface=this.route.locate(point.x,-point.z,point.y-.55,this.progress)
      const asphalt=surface.dist<=surface.width/2
      wheel.frictionSlip = (asphalt ? this.spec.grip : .73) * (i >= 2 ? (handbrake ? .65 : 1.4) : 1.16)
      this.controller.setSteeringValue(i < 2 ? this.steering : 0, i)
      const rollingResistance = (asphalt ? 24 : 460) * Math.max(-1, Math.min(1, v))
      this.controller.applyEngineForce((i >= 2 ? drive / 2 : 0) - rollingResistance, i)
      // cannon-es expects brake impulse per step, engine force in newtons.
      const brakeForce = (this.brakePedal * (i < 2 ? 4400 : 2470))+(i>=2 ? rearBrake : 0)
      this.controller.setBrake(brakeForce * this.spec.brakes * physicsStep, i)
    }
    // Aerodynamic load acts through the chassis and the existing tire solver.
    if(v>12 && this.controller.wheelInfos.some(w=>w.isInContact)){
      this.body.force.y-=this.spec.mass*Math.min(7,.0021*v*v)
    }
    const drag=.43*this.speed
    this.body.force.x-=drag*this.body.velocity.x
    this.body.force.z-=drag*this.body.velocity.z
    this.world.step(physicsStep)
    this.updatePose()
  }
}
