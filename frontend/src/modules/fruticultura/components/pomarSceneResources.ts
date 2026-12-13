import * as THREE from 'three';
import { IMAGEM_ALTURA_PX, IMAGEM_LARGURA_PX, PX_PARA_METRO } from '../data/pomarData';
import { TerrenoPomarApi } from '../../../types/fruticultura';

// Material invisível compartilhado para hitboxes de raycast (mesmo padrão do Terrarium da olericultura)
export const POMAR_HITBOX_MATERIAL = new THREE.MeshBasicMaterial({ visible: false });

// Geometrias singleton reutilizáveis de modelos low-poly (NUNCA descartadas por disposeSceneResources)
export const POMAR_UNIT_SPHERE = new THREE.DodecahedronGeometry(1, 1);
export const POMAR_UNIT_CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 7);
export const POMAR_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

export const POMAR_SHARED_GEOMETRIES = new Set<THREE.BufferGeometry>([
  POMAR_UNIT_SPHERE,
  POMAR_UNIT_CYLINDER,
  POMAR_UNIT_BOX,
]);

export function resolverDimensoesTerreno3D(terreno?: TerrenoPomarApi | null): {
  largura: number;
  comprimento: number;
} {
  if (terreno && Number.isFinite(terreno.largura) && Number.isFinite(terreno.comprimento)) {
    return {
      largura: Math.max(20, terreno.largura),
      comprimento: Math.max(20, terreno.comprimento),
    };
  }
  return {
    largura: IMAGEM_LARGURA_PX * PX_PARA_METRO + 20,
    comprimento: IMAGEM_ALTURA_PX * PX_PARA_METRO + 20,
  };
}

function disposeMaterial(material: THREE.Material) {
  if (material === POMAR_HITBOX_MATERIAL) return;
  const record = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const value = record[key];
    if (value instanceof THREE.Texture) value.dispose();
  }
  material.dispose();
}

export function disposeSceneResources(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry && !POMAR_SHARED_GEOMETRIES.has(obj.geometry)) {
        geometries.add(obj.geometry);
      }
      if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
      else if (obj.material) materials.add(obj.material);
    } else if (obj instanceof THREE.Sprite) {
      materials.add(obj.material);
    }
  });

  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => disposeMaterial(m));
}
