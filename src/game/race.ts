import {cars} from '../../electron/catalog'
import { Vehicle, physicsStep } from './vehicle'
export type Controls = { gas: boolean; brake: boolean; left: boolean; right: boolean; handbrake?:boolean }
