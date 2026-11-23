import type {Material, World} from 'cannon-es';
export function addCoastalRoad(world: World, route: {rows:number[][]}, options?: {material?: Material; collisionFilterGroup?: number}): {
  update(station: number): void;
  dispose(): void;
};

export function staticSurface(vertices:number[],indices:number[]): import('cannon-es').Trimesh;
