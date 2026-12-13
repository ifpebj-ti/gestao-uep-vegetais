import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import {
  disposeSceneResources,
  POMAR_SHARED_GEOMETRIES,
  POMAR_HITBOX_MATERIAL,
  resolverDimensoesTerreno3D,
} from './pomarSceneResources';
import { IMAGEM_ALTURA_PX, IMAGEM_LARGURA_PX, PX_PARA_METRO } from '../data/pomarData';

describe('PomarMap - Gerenciamento e Descarte Seguro de Recursos Three.js', () => {
  it('NÃO deve chamar dispose() em geometrias singleton compartilhadas nem em HITBOX_MATERIAL, mas deve descartar recursos exclusivos da instância', () => {
    const root = new THREE.Group();

    const sharedGeos = Array.from(POMAR_SHARED_GEOMETRIES);
    expect(sharedGeos.length).toBe(3);

    const sharedSpies = sharedGeos.map((g) => vi.spyOn(g, 'dispose'));
    const hitboxMatSpy = vi.spyOn(POMAR_HITBOX_MATERIAL, 'dispose');

    // Meshes usando geometrias singleton + material exclusivo da instância
    const instanceMat = new THREE.MeshStandardMaterial({ color: '#386641' });
    const instanceMatSpy = vi.spyOn(instanceMat, 'dispose');

    sharedGeos.forEach((sharedGeo) => {
      root.add(new THREE.Mesh(sharedGeo, instanceMat));
    });

    // Mesh com array de materiais exclusivos
    const multiGeo = new THREE.BoxGeometry(2, 2, 2);
    const multiGeoSpy = vi.spyOn(multiGeo, 'dispose');
    const multiMatA = new THREE.MeshBasicMaterial({ color: '#111111' });
    const multiMatB = new THREE.MeshBasicMaterial({ color: '#222222' });
    const multiMatASpy = vi.spyOn(multiMatA, 'dispose');
    const multiMatBSpy = vi.spyOn(multiMatB, 'dispose');
    root.add(new THREE.Mesh(multiGeo, [multiMatA, multiMatB]));

    // Hitbox usando geometria exclusiva + material compartilhado HITBOX_MATERIAL
    const hitboxGeo = new THREE.BoxGeometry(10, 4, 10);
    const hitboxGeoSpy = vi.spyOn(hitboxGeo, 'dispose');
    root.add(new THREE.Mesh(hitboxGeo, POMAR_HITBOX_MATERIAL));

    // Geometria exclusiva do ambiente + textura em sprite
    const terrainGeo = new THREE.PlaneGeometry(160, 135);
    const terrainGeoSpy = vi.spyOn(terrainGeo, 'dispose');
    const terrainMat = new THREE.MeshBasicMaterial({ color: '#f0ece1' });
    const terrainMatSpy = vi.spyOn(terrainMat, 'dispose');
    root.add(new THREE.Mesh(terrainGeo, terrainMat));

    const texture = new THREE.Texture();
    const textureSpy = vi.spyOn(texture, 'dispose');
    const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const spriteMatSpy = vi.spyOn(spriteMat, 'dispose');
    root.add(new THREE.Sprite(spriteMat));

    disposeSceneResources(root);

    // Singletons NUNCA são descartados (seguro para desmontagem, remontagem e recomposição reativa)
    sharedSpies.forEach((spy) => {
      expect(spy).not.toHaveBeenCalled();
    });
    expect(hitboxMatSpy).not.toHaveBeenCalled();

    // Recursos exclusivos da instância SÃO descartados exatamente uma vez
    expect(hitboxGeoSpy).toHaveBeenCalledTimes(1);
    expect(multiGeoSpy).toHaveBeenCalledTimes(1);
    expect(multiMatASpy).toHaveBeenCalledTimes(1);
    expect(multiMatBSpy).toHaveBeenCalledTimes(1);
    expect(terrainGeoSpy).toHaveBeenCalledTimes(1);
    expect(instanceMatSpy).toHaveBeenCalledTimes(1);
    expect(terrainMatSpy).toHaveBeenCalledTimes(1);
    expect(spriteMatSpy).toHaveBeenCalledTimes(1);
    expect(textureSpy).toHaveBeenCalledTimes(1);
  });

  it('resolve dimensões 3D a partir do terreno persistido, aplica piso mínimo de 20m e fallback quando ausente', () => {
    expect(
      resolverDimensoesTerreno3D({
        uep: 'fruticultura',
        nomeArea: 'Pomar',
        largura: 185,
        comprimento: 150,
        origemX: 0,
        origemZ: 0,
        espacamentoGrade: 1,
        tipoFormato: 'RETANGULAR',
        areaTotalM2: 27750,
        versao: 1,
      })
    ).toEqual({ largura: 185, comprimento: 150 });

    expect(
      resolverDimensoesTerreno3D({
        uep: 'fruticultura',
        nomeArea: 'Pomar Compacto',
        largura: 12,
        comprimento: 15,
        origemX: 0,
        origemZ: 0,
        espacamentoGrade: 1,
        tipoFormato: 'RETANGULAR',
        areaTotalM2: 180,
        versao: 1,
      })
    ).toEqual({ largura: 20, comprimento: 20 });

    expect(resolverDimensoesTerreno3D(null)).toEqual({
      largura: IMAGEM_LARGURA_PX * PX_PARA_METRO + 20,
      comprimento: IMAGEM_ALTURA_PX * PX_PARA_METRO + 20,
    });
  });
});
