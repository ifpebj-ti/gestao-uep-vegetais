import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import gsap from 'gsap';
import { CanteiroData } from '../data/horticulturaData';
import {
  DIMENSOES_TERRENO_PADRAO,
  DimensoesTerreno,
  calcularVerticesTerreno,
  Ponto2D,
} from '../../../services/canteiroLayoutService';

export interface TerrariumMapRef {
  setCameraPreset: (preset: 'isometric' | 'topdown' | 'ground' | 'reset') => void;
  focusCanteiro: (canteiroId: string) => void;
  resetView: () => void;
}

export interface TerrariumMapProps {
  selectedCanteiroId: string | null;
  onSelectCanteiro: (canteiro: CanteiroData | null) => void;
  filterStatus?: string;
  searchQuery?: string;
  isTeacherView?: boolean;
  canteiros?: CanteiroData[];
  terreno?: DimensoesTerreno | null;
  /** Modo ambiente não interativo usado como plano de fundo vivo (ex.: tela de login) */
  ambientMode?: boolean;
  /** Callback opcional acionado assim que o primeiro frame WebGL é renderizado */
  onReady?: () => void;
}

// Shared invisible material for fast raycast hitboxes (mesh.visible = true, material.visible = false)
const HITBOX_MATERIAL = new THREE.MeshBasicMaterial({ visible: false });

export const INFRAESTRUTURA_IDS = ['recepcao', 'composteira', 'agua', 'minhocario'];

export function isSetorInfraestrutura(id?: string, tipo?: string): boolean {
  return Boolean(
    (id && INFRAESTRUTURA_IDS.includes(id)) ||
    (tipo && INFRAESTRUTURA_IDS.includes(tipo))
  );
}

export const TerrariumMap = forwardRef<TerrariumMapRef, TerrariumMapProps>(
  (
    {
      selectedCanteiroId,
      onSelectCanteiro,
      filterStatus,
      searchQuery,
      canteiros,
      terreno,
      ambientMode = false,
      onReady,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const tooltipRef = useRef<HTMLDivElement>(null);
    const onSelectCanteiroRef = useRef(onSelectCanteiro);
    const onReadyRef = useRef(onReady);

    useEffect(() => {
      onReadyRef.current = onReady;
    }, [onReady]);

    const listaCanteirosAtual = canteiros ?? [];
    const terrenoAtual = terreno ?? DIMENSOES_TERRENO_PADRAO;
    const canteirosRef = useRef<CanteiroData[]>(listaCanteirosAtual);
    const terrenoRef = useRef<DimensoesTerreno>(terrenoAtual);
    const selectedCanteiroIdRef = useRef<string | null>(selectedCanteiroId);
    const hasMountedCanteirosRef = useRef(false);
    const hasMountedTerrenoRef = useRef(false);

    useEffect(() => {
      canteirosRef.current = canteiros ?? [];
    }, [canteiros]);

    useEffect(() => {
      terrenoRef.current = terreno ?? DIMENSOES_TERRENO_PADRAO;
    }, [terreno]);

    useEffect(() => {
      selectedCanteiroIdRef.current = selectedCanteiroId;
    }, [selectedCanteiroId]);

    useEffect(() => {
      onSelectCanteiroRef.current = onSelectCanteiro;
    }, [onSelectCanteiro]);

    // Three.js internal references
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const animationFrameRef = useRef<number | null>(null);
    const interactiveMeshesRef = useRef<Map<string, THREE.Group>>(new Map());
    const hitboxMeshesRef = useRef<THREE.Mesh[]>([]);
    const waterMeshRef = useRef<THREE.Mesh | null>(null);
    const environmentGroupRef = useRef<THREE.Group | null>(null);

    // Hover and Selection tracking refs
    const selectedGroupRef = useRef<THREE.Group | null>(null);
    const hoveredGroupRef = useRef<THREE.Group | null>(null);
    const hoveredCanteiroIdRef = useRef<string | null>(null);
    const tooltipCoordsRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
    const isFirstFilterRunRef = useRef(true);

    // Hover tooltip state (only updates when hovered canteiro changes)
    const [hoveredCanteiro, setHoveredCanteiro] = useState<CanteiroData | null>(null);

    // Initial camera configurations
    const DEFAULT_CAM_POS = new THREE.Vector3(14, 25, 26);
    const DEFAULT_CAM_TARGET = new THREE.Vector3(2.5, 0, 3.5);

    const markShadowDirty = () => {
      if (rendererRef.current) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
    };

    // Expose methods to parent component (MapaPage)
    useImperativeHandle(ref, () => ({
      setCameraPreset(preset: 'isometric' | 'topdown' | 'ground' | 'reset') {
        if (!cameraRef.current || !controlsRef.current) return;
        const camera = cameraRef.current;
        const controls = controlsRef.current;

        let targetPos = DEFAULT_CAM_POS.clone();
        let targetLookAt = DEFAULT_CAM_TARGET.clone();

        if (preset === 'topdown') {
          targetPos = new THREE.Vector3(2.5, 48, 3.5);
          targetLookAt = new THREE.Vector3(2.5, 0, 3.5);
        } else if (preset === 'ground') {
          targetPos = new THREE.Vector3(2.5, 2.2, -18);
          targetLookAt = new THREE.Vector3(2.5, 1.2, 5);
        } else if (preset === 'isometric') {
          targetPos = new THREE.Vector3(16, 26, 28);
          targetLookAt = new THREE.Vector3(2.5, 0, 3.5);
        }

        gsap.killTweensOf([camera.position, controls.target]);

        gsap.to(camera.position, {
          x: targetPos.x,
          y: targetPos.y,
          z: targetPos.z,
          duration: 1.2,
          ease: 'power3.inOut',
        });

        gsap.to(controls.target, {
          x: targetLookAt.x,
          y: targetLookAt.y,
          z: targetLookAt.z,
          duration: 1.2,
          ease: 'power3.inOut',
        });
      },

      focusCanteiro(canteiroId: string) {
        const item = canteirosRef.current.find((c) => c.id === canteiroId);
        if (!item || !cameraRef.current || !controlsRef.current) return;

        const posX = item.posicao.x;
        const posZ = item.posicao.z;

        const camera = cameraRef.current;
        const controls = controlsRef.current;

        gsap.killTweensOf([camera.position, controls.target]);

        gsap.to(controls.target, {
          x: posX,
          y: 0.6,
          z: posZ,
          duration: 1.0,
          ease: 'power2.inOut',
        });

        gsap.to(camera.position, {
          x: posX + 6,
          y: 6.5,
          z: posZ + 7,
          duration: 1.0,
          ease: 'power2.inOut',
        });

        const isInfra = isSetorInfraestrutura(item.id, item.tipo);
        if (!isInfra) {
          const targetGroup = interactiveMeshesRef.current.get(canteiroId);
          if (targetGroup) {
            if (selectedGroupRef.current && selectedGroupRef.current !== targetGroup) {
              applyVisualState(selectedGroupRef.current, 'normal', markShadowDirty);
            }
            applyVisualState(targetGroup, 'selected', markShadowDirty);
            selectedGroupRef.current = targetGroup;
          }

          onSelectCanteiroRef.current?.(item);
        }
      },

      resetView() {
        if (!cameraRef.current || !controlsRef.current) return;
        const camera = cameraRef.current;
        const controls = controlsRef.current;

        gsap.killTweensOf([camera.position, controls.target]);

        gsap.to(camera.position, {
          x: DEFAULT_CAM_POS.x,
          y: DEFAULT_CAM_POS.y,
          z: DEFAULT_CAM_POS.z,
          duration: 1.0,
          ease: 'power2.inOut',
        });

        gsap.to(controls.target, {
          x: DEFAULT_CAM_TARGET.x,
          y: DEFAULT_CAM_TARGET.y,
          z: DEFAULT_CAM_TARGET.z,
          duration: 1.0,
          ease: 'power2.inOut',
        });

        if (selectedGroupRef.current) {
          applyVisualState(selectedGroupRef.current, 'normal', markShadowDirty);
          selectedGroupRef.current = null;
        }
      },
    }));

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 600;

      // 0. WEBGL GUARD (Antes de criar cena/refs para evitar cena órfã sem cleanup)
      if (typeof WebGLRenderingContext === 'undefined') {
        return;
      }
      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        return;
      }

      // 1. SCENE (Clean warm cream background, no grayish fog)
      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#f5f8f3');
      sceneRef.current = scene;

      // 2. CAMERA
      const camera = new THREE.PerspectiveCamera(ambientMode ? 40 : 42, width / height, 0.5, 350);
      camera.position.copy(DEFAULT_CAM_POS);
      cameraRef.current = camera;

      // Calcula enquadramento simétrico no modo ambiente para o card centralizado,
      // mantendo canteiros, árvores, caminhos e estruturas visíveis em torno do formulário
      const getAmbientFraming = (viewportW: number) => {
        const isDesktop = viewportW >= 1280;
        const isTablet = viewportW >= 768;

        const distanceScale = isDesktop ? 0.92 : isTablet ? 0.98 : 1.08;

        const baseTarget = new THREE.Vector3(
          DEFAULT_CAM_TARGET.x,
          0.2,
          DEFAULT_CAM_TARGET.z - 1.2
        );
        const offset = new THREE.Vector3(11.5, 24.0, 22.5).multiplyScalar(distanceScale);
        const basePosition = baseTarget.clone().add(offset);

        return { baseTarget, basePosition };
      };

      let ambientFraming = ambientMode ? getAmbientFraming(width) : null;
      if (ambientFraming) {
        camera.position.copy(ambientFraming.basePosition);
        camera.lookAt(ambientFraming.baseTarget);
      }

      // 3. RENDERER (NoToneMapping prevents ACES grayish desaturation)
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ambientMode ? 1.5 : 1.75));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.toneMapping = THREE.NoToneMapping;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.cursor = ambientMode ? 'default' : 'grab';
      rendererRef.current = renderer;

      // 4. CONTROLS
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enabled = !ambientMode;
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.rotateSpeed = 0.85;
      controls.zoomSpeed = 1.0;
      controls.panSpeed = 0.85;
      controls.maxPolarAngle = Math.PI / 2.08;
      controls.minDistance = 6;
      controls.maxDistance = 75;
      controls.target.copy(ambientFraming ? ambientFraming.baseTarget : DEFAULT_CAM_TARGET);
      controls.update();
      controlsRef.current = controls;

      // 5. LIGHTING (Bright, natural daylight without gray cast)
      const ambientLight = new THREE.AmbientLight('#ffffff', 1.15);
      scene.add(ambientLight);

      const hemiLight = new THREE.HemisphereLight('#ffffff', '#f5f8f3', 0.55);
      hemiLight.position.set(0, 50, 0);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight('#fffdf7', 1.35);
      sunLight.position.set(30, 45, 25);
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.width = 1024;
      sunLight.shadow.mapSize.height = 1024;
      sunLight.shadow.camera.near = 0.5;
      sunLight.shadow.camera.far = 120;
      sunLight.shadow.bias = -0.0005;
      const d = 32;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      scene.add(sunLight);

      // 6. ENVIRONMENT & GROUND
      environmentGroupRef.current = buildEnvironment(scene, terrenoRef.current);

      // 7. BUILD ALL HORTICULTURE SECTORS & CANTEIROS
      interactiveMeshesRef.current.clear();
      hitboxMeshesRef.current = [];
      buildHorticultureSectors(
        scene,
        interactiveMeshesRef.current,
        hitboxMeshesRef.current,
        canteirosRef.current,
        (waterMesh) => {
          waterMeshRef.current = waterMesh;
        }
      );

      renderer.shadowMap.needsUpdate = true;

      // 8. RAYCASTING & INTERACTION (Skipped while rotating/dragging camera for 0 lag)
      const raycaster = new THREE.Raycaster();
      const mouse = new THREE.Vector2();
      let isDragging = false;
      let pointerMovedWhileDown = false;
      let downX = 0;
      let downY = 0;
      let lastRaycastTime = 0;

      const updateTooltipPosition = (x: number, y: number) => {
        tooltipCoordsRef.current = { x, y };
        if (tooltipRef.current) {
          tooltipRef.current.style.transform = `translate3d(${x + 16}px, ${y + 16}px, 0)`;
        }
      };

      const handlePointerDown = (e: MouseEvent) => {
        isDragging = true;
        pointerMovedWhileDown = false;
        downX = e.clientX;
        downY = e.clientY;
        container.style.cursor = 'grabbing';
        renderer.domElement.style.cursor = 'grabbing';
      };

      const handlePointerUp = () => {
        isDragging = false;
        const nextCursor = hoveredGroupRef.current ? 'pointer' : 'grab';
        container.style.cursor = nextCursor;
        renderer.domElement.style.cursor = nextCursor;
      };

      const handlePointerMove = (e: MouseEvent) => {
        if (isDragging) {
          if (Math.abs(e.clientX - downX) > 4 || Math.abs(e.clientY - downY) > 4) {
            pointerMovedWhileDown = true;
            if (hoveredCanteiroIdRef.current !== null) {
              hoveredCanteiroIdRef.current = null;
              setHoveredCanteiro(null);
            }
          }
          return;
        }

        const rect = container.getBoundingClientRect();
        const localX = e.clientX - rect.left;
        const localY = e.clientY - rect.top;

        if (hoveredCanteiroIdRef.current) {
          updateTooltipPosition(localX, localY);
        }

        // Throttle raycast to ~30Hz while hovering so mouse move never blocks rendering
        const now = performance.now();
        if (now - lastRaycastTime < 32) return;
        lastRaycastTime = now;

        mouse.x = (localX / rect.width) * 2 - 1;
        mouse.y = -(localY / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(hitboxMeshesRef.current, false);

        if (intersects.length > 0) {
          const hitMesh = intersects[0].object;
          const foundCanteiroId = hitMesh.userData.canteiroId as string | undefined;
          const rootGroup = hitMesh.userData.rootGroup as THREE.Group | undefined;

          if (foundCanteiroId && rootGroup) {
            updateTooltipPosition(localX, localY);
            if (hoveredCanteiroIdRef.current !== foundCanteiroId) {
              hoveredCanteiroIdRef.current = foundCanteiroId;
              const canteiro = canteirosRef.current.find((c) => c.id === foundCanteiroId) || null;
              setHoveredCanteiro(canteiro);
            }

            const isInfra = isSetorInfraestrutura(foundCanteiroId);
            container.style.cursor = isInfra ? 'default' : 'pointer';
            renderer.domElement.style.cursor = isInfra ? 'default' : 'pointer';

            if (hoveredGroupRef.current !== rootGroup) {
              if (hoveredGroupRef.current && hoveredGroupRef.current !== selectedGroupRef.current) {
                applyVisualState(hoveredGroupRef.current, 'normal', markShadowDirty);
              }
              if (rootGroup !== selectedGroupRef.current) {
                applyVisualState(rootGroup, 'hover', markShadowDirty);
              }
              hoveredGroupRef.current = rootGroup;
            }
            return;
          }
        }

        if (hoveredGroupRef.current) {
          if (hoveredGroupRef.current !== selectedGroupRef.current) {
            applyVisualState(hoveredGroupRef.current, 'normal', markShadowDirty);
          }
          hoveredGroupRef.current = null;
        }

        if (hoveredCanteiroIdRef.current !== null) {
          hoveredCanteiroIdRef.current = null;
          setHoveredCanteiro(null);
        }
        container.style.cursor = 'grab';
        renderer.domElement.style.cursor = 'grab';
      };

      const handleClick = (e: MouseEvent) => {
        // Ignore clicks that were actually camera drags
        if (pointerMovedWhileDown) return;

        const rect = container.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(hitboxMeshesRef.current, false);

        if (intersects.length > 0) {
          const hitMesh = intersects[0].object;
          const foundCanteiroId = hitMesh.userData.canteiroId as string | undefined;
          const clickedGroup = hitMesh.userData.rootGroup as THREE.Group | undefined;

          if (foundCanteiroId && clickedGroup) {
            const canteiro = canteirosRef.current.find((c) => c.id === foundCanteiroId);
            if (canteiro) {
              if (isSetorInfraestrutura(canteiro.id, canteiro.tipo)) {
                // Setores de infraestrutura (Recepção, Composteira, Água, Minhocário)
                // exibem exclusivamente o tooltip ao passar o mouse, sem disparar seleção nem abrir card de detalhes.
                return;
              }

              const posX = canteiro.posicao.x;
              const posZ = canteiro.posicao.z;

              gsap.killTweensOf([camera.position, controls.target]);

              gsap.to(controls.target, {
                x: posX,
                y: 0.6,
                z: posZ,
                duration: 1.0,
                ease: 'power2.inOut',
              });

              gsap.to(camera.position, {
                x: posX + 5.5,
                y: 5.5,
                z: posZ + 6.5,
                duration: 1.0,
                ease: 'power2.inOut',
              });

              if (selectedGroupRef.current && selectedGroupRef.current !== clickedGroup) {
                applyVisualState(selectedGroupRef.current, 'normal', markShadowDirty);
              }

              applyVisualState(clickedGroup, 'selected', markShadowDirty);
              selectedGroupRef.current = clickedGroup;

              onSelectCanteiroRef.current?.(canteiro);
            }
          }
        }
      };

      if (!ambientMode) {
        container.addEventListener('mousemove', handlePointerMove, { passive: true });
        container.addEventListener('mousedown', handlePointerDown, { passive: true });
        window.addEventListener('mouseup', handlePointerUp, { passive: true });
        container.addEventListener('click', handleClick);
      }

      // 9. SMOOTH ANIMATION LOOP (Single controls.update() per frame for fluid rotation)
      const prefersReducedMotion =
        ambientMode &&
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const startTime = performance.now();
      let readyNotified = false;
      const notifyReadyOnce = () => {
        if (!readyNotified) {
          readyNotified = true;
          onReadyRef.current?.();
        }
      };

      const renderAmbientFrame = (now: number) => {
        if (!ambientFraming) return;
        const elapsedSec = (now - startTime) * 0.001;
        const swayX = prefersReducedMotion ? 0 : Math.sin(elapsedSec * 0.22) * 1.15;
        const swayZ = prefersReducedMotion ? 0 : Math.cos(elapsedSec * 0.16) * 0.75;
        camera.position.set(
          ambientFraming.basePosition.x + swayX,
          ambientFraming.basePosition.y,
          ambientFraming.basePosition.z + swayZ
        );
        camera.lookAt(ambientFraming.baseTarget);
        renderer.render(scene, camera);
        notifyReadyOnce();
      };

      if (ambientMode && prefersReducedMotion) {
        renderAmbientFrame(startTime);
      } else {
        const animate = (now = performance.now()) => {
          animationFrameRef.current = requestAnimationFrame(animate);
          if (document.hidden) return;

          if (ambientMode) {
            renderAmbientFrame(now);
          } else {
            controls.update();
            renderer.render(scene, camera);
            notifyReadyOnce();
          }
        };
        animate(startTime);
      }

      // 10. RESIZE LISTENER (Supports both window resize and container breakpoint changes)
      let lastWidth = width;
      let lastHeight = height;
      const handleResize = () => {
        if (!container || !renderer || !camera) return;
        const newW = container.clientWidth;
        const newH = container.clientHeight;
        if (newW === 0 || newH === 0 || (newW === lastWidth && newH === lastHeight)) return;
        lastWidth = newW;
        lastHeight = newH;
        camera.aspect = newW / newH;
        camera.updateProjectionMatrix();
        renderer.setSize(newW, newH);
        if (ambientMode) {
          ambientFraming = getAmbientFraming(newW);
          renderAmbientFrame(performance.now());
        }
      };
      window.addEventListener('resize', handleResize);
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);
      }

      // 11. FULL GPU / VRAM CLEANUP ON UNMOUNT
      return () => {
        window.removeEventListener('resize', handleResize);
        resizeObserver?.disconnect();
        if (!ambientMode) {
          window.removeEventListener('mouseup', handlePointerUp);
          container.removeEventListener('mousemove', handlePointerMove);
          container.removeEventListener('mousedown', handlePointerDown);
          container.removeEventListener('click', handleClick);
        }

        if (animationFrameRef.current !== null) {
          cancelAnimationFrame(animationFrameRef.current);
        }

        gsap.killTweensOf([camera.position, controls.target]);
        interactiveMeshesRef.current.forEach((group) => {
          gsap.killTweensOf(group.position);
          gsap.killTweensOf(group.scale);
        });

        disposeSceneResources(scene);
        controls.dispose();
        renderer.dispose();
        scene.clear();
        interactiveMeshesRef.current.clear();
        hitboxMeshesRef.current = [];
      };
    }, [ambientMode]);

    // Synchronize selected canteiro from prop
    useEffect(() => {
      const targetGroup = selectedCanteiroId
        ? interactiveMeshesRef.current.get(selectedCanteiroId) || null
        : null;

      if (selectedGroupRef.current && selectedGroupRef.current !== targetGroup) {
        if (selectedGroupRef.current !== hoveredGroupRef.current) {
          applyVisualState(selectedGroupRef.current, 'normal', markShadowDirty);
        } else {
          applyVisualState(selectedGroupRef.current, 'hover', markShadowDirty);
        }
      }

      if (targetGroup) {
        applyVisualState(targetGroup, 'selected', markShadowDirty);
      }
      selectedGroupRef.current = targetGroup;
    }, [selectedCanteiroId]);

    // Filter/Search visual effects (skipped on initial mount when no filter is active)
    useEffect(() => {
      const hasActiveFilter =
        (Boolean(filterStatus) && filterStatus !== 'todos') ||
        Boolean(searchQuery && searchQuery.trim() !== '');

      if (isFirstFilterRunRef.current && !hasActiveFilter) {
        isFirstFilterRunRef.current = false;
        return;
      }
      isFirstFilterRunRef.current = false;

      interactiveMeshesRef.current.forEach((group, id) => {
        const canteiro = canteirosRef.current.find((c) => c.id === id);
        if (!canteiro) return;

        let visible = true;
        if (filterStatus && filterStatus !== 'todos') {
          if (canteiro.status !== filterStatus && canteiro.tipo !== filterStatus) {
            visible = false;
          }
        }

        if (searchQuery && searchQuery.trim() !== '') {
          const query = searchQuery.toLowerCase().trim();
          const match =
            canteiro.nome.toLowerCase().includes(query) ||
            canteiro.codigo.toLowerCase().includes(query) ||
            canteiro.cultura.toLowerCase().includes(query) ||
            canteiro.setor.toLowerCase().includes(query);
          if (!match) visible = false;
        }

        gsap.to(group.scale, {
          x: visible ? 1 : 0.82,
          y: visible ? 1 : 0.4,
          z: visible ? 1 : 0.82,
          duration: 0.35,
          ease: 'power2.out',
          onComplete: markShadowDirty,
        });

        group.traverse((child) => {
          if (child instanceof THREE.Mesh && child.material && child.material !== HITBOX_MATERIAL) {
            const mat = child.material as THREE.MeshStandardMaterial;
            if (mat.transparent !== undefined) {
              mat.transparent = !visible || Boolean(child.userData.alwaysTransparent);
              gsap.to(mat, {
                opacity: visible ? (child.userData.baseOpacity ?? 1) : 0.25,
                duration: 0.35,
              });
            }
          }
        });
      });
    }, [filterStatus, searchQuery]);

    // Recompõe os canteiros procedurais quando a lista dinâmica da API sofrer alterações,
    // descartando recursos GPU antigos e ressincronizando hitboxes e seleção.
    useEffect(() => {
      if (!sceneRef.current) return;
      if (!hasMountedCanteirosRef.current) {
        hasMountedCanteirosRef.current = true;
        return;
      }
      const scene = sceneRef.current;

      interactiveMeshesRef.current.forEach((group) => {
        gsap.killTweensOf(group.position);
        gsap.killTweensOf(group.scale);
        scene.remove(group);
        disposeSceneResources(group);
      });
      interactiveMeshesRef.current.clear();
      hitboxMeshesRef.current = [];
      waterMeshRef.current = null;
      selectedGroupRef.current = null;
      hoveredGroupRef.current = null;
      hoveredCanteiroIdRef.current = null;
      setHoveredCanteiro(null);

      const proximosCanteiros = canteiros ?? [];
      canteirosRef.current = proximosCanteiros;

      buildHorticultureSectors(
        scene,
        interactiveMeshesRef.current,
        hitboxMeshesRef.current,
        proximosCanteiros,
        (waterMesh) => {
          waterMeshRef.current = waterMesh;
        }
      );

      if (selectedCanteiroIdRef.current) {
        const rebuiltSelected = interactiveMeshesRef.current.get(selectedCanteiroIdRef.current) || null;
        if (rebuiltSelected) {
          applyVisualState(rebuiltSelected, 'selected', markShadowDirty);
          selectedGroupRef.current = rebuiltSelected;
        }
      }

      if (rendererRef.current) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
    }, [canteiros]);

    // Atualiza a cerca, solo e árvores perimetrais quando as dimensões do terreno vindas da API mudarem
    useEffect(() => {
      if (!sceneRef.current) return;
      if (!hasMountedTerrenoRef.current) {
        hasMountedTerrenoRef.current = true;
        return;
      }
      const scene = sceneRef.current;
      const proximoTerreno = terreno ?? DIMENSOES_TERRENO_PADRAO;
      terrenoRef.current = proximoTerreno;

      if (environmentGroupRef.current) {
        scene.remove(environmentGroupRef.current);
        disposeSceneResources(environmentGroupRef.current);
      }
      environmentGroupRef.current = buildEnvironment(scene, proximoTerreno);
      if (rendererRef.current) {
        rendererRef.current.shadowMap.needsUpdate = true;
      }
    }, [terreno]);

    return (
      <div className="relative w-full h-full overflow-hidden select-none bg-[#f5f8f3]">
        {/* Three.js canvas container */}
        <div
          ref={containerRef}
          className={`w-full h-full ${ambientMode ? 'pointer-events-none cursor-default' : 'cursor-grab'}`}
        />

        {/* Dynamic 3D Follow Tooltip */}
        {!ambientMode && hoveredCanteiro && (
          <div
            ref={tooltipRef}
            style={{
              left: 0,
              top: 0,
              transform: `translate3d(${tooltipCoordsRef.current.x + 16}px, ${tooltipCoordsRef.current.y + 16}px, 0)`,
              willChange: 'transform',
            }}
            className="pointer-events-none absolute z-40 rounded-2xl border border-emerald-900/15 bg-white/95 px-3.5 py-2.5 shadow-2xl backdrop-blur-md transition-opacity duration-75 animate-in fade-in zoom-in-95"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#27633b] text-xs font-bold text-white shadow-sm shrink-0">
                {hoveredCanteiro.codigo}
              </span>
              <div className="pr-1">
                <h4 className="text-sm font-bold text-slate-900 leading-tight">
                  {hoveredCanteiro.nome}
                </h4>
                <p className="text-xs font-semibold text-emerald-800 leading-tight mt-0.5">
                  {hoveredCanteiro.cultura}
                </p>
              </div>
              <span
                style={{ backgroundColor: `${hoveredCanteiro.statusColor}18`, color: hoveredCanteiro.statusColor }}
                className="rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wide whitespace-nowrap ml-1"
              >
                {hoveredCanteiro.statusLabel}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  }
);

TerrariumMap.displayName = 'TerrariumMap';

// ==========================================
// GPU RESOURCE CLEANUP HELPER
// ==========================================

function disposeMaterial(material: THREE.Material) {
  if (material === HITBOX_MATERIAL) return;
  const matRecord = material as unknown as Record<string, unknown>;
  for (const key of Object.keys(matRecord)) {
    const value = matRecord[key];
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

function disposeSceneResources(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      if (obj.geometry) {
        geometries.add(obj.geometry);
      }
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => materials.add(m));
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });

  geometries.forEach((geo) => geo.dispose());
  materials.forEach((mat) => disposeMaterial(mat));
}

// ==========================================
// PRECISE VISUAL STATE HANDLER
// ONLY the selected or hovered canteiro changes!
// ==========================================

function applyVisualState(
  group: THREE.Group,
  state: 'normal' | 'hover' | 'selected',
  onShadowDirty?: () => void
) {
  const borderMat = group.userData.borderMat as THREE.MeshStandardMaterial | undefined;
  const ringMesh = group.userData.ringMesh as THREE.Mesh | undefined;
  const originalColorHex = (group.userData.originalColorHex as string) || '#654321';

  gsap.killTweensOf(group.position);

  if (state === 'normal') {
    gsap.to(group.position, {
      y: 0,
      duration: 0.25,
      ease: 'power2.out',
      onComplete: onShadowDirty,
    });
    if (borderMat) {
      borderMat.color.set(originalColorHex);
      borderMat.emissive.set(0x000000);
      borderMat.emissiveIntensity = 0;
    }
    if (ringMesh) {
      ringMesh.visible = false;
    }
  } else if (state === 'hover') {
    gsap.to(group.position, {
      y: 0.15,
      duration: 0.2,
      ease: 'power2.out',
      onComplete: onShadowDirty,
    });
    if (borderMat) {
      borderMat.color.set('#2e7d32');
      borderMat.emissive.set('#4caf50');
      borderMat.emissiveIntensity = 0.35;
    }
    if (ringMesh) {
      ringMesh.visible = true;
      const rMat = ringMesh.material as THREE.MeshStandardMaterial;
      rMat.color.set('#4caf50');
      rMat.emissive.set('#4caf50');
      rMat.emissiveIntensity = 0.6;
    }
  } else if (state === 'selected') {
    gsap.to(group.position, {
      y: 0.25,
      duration: 0.25,
      ease: 'power2.out',
      onComplete: onShadowDirty,
    });
    if (borderMat) {
      borderMat.color.set('#1b5e20');
      borderMat.emissive.set('#22c55e');
      borderMat.emissiveIntensity = 0.65;
    }
    if (ringMesh) {
      ringMesh.visible = true;
      const rMat = ringMesh.material as THREE.MeshStandardMaterial;
      rMat.color.set('#22c55e');
      rMat.emissive.set('#22c55e');
      rMat.emissiveIntensity = 0.95;
    }
  }
}

// ==========================================
// 3D SCENE CONSTRUCTION HELPERS
// ==========================================

function buildEnvironment(scene: THREE.Scene, dimensoes: DimensoesTerreno): THREE.Group {
  const envGroup = new THREE.Group();
  envGroup.name = 'terrarium-environment-group';

  const vertices = calcularVerticesTerreno(dimensoes);
  const TERRENO_Z_MIN = (dimensoes.origemZ ?? -19.0) - 2.0;

  // Seamless ground shadow receiver on top of warm #f5f8f3 background (no grayish slab!)
  const floorDim = Math.max(300, Math.max(dimensoes.largura, dimensoes.comprimento) * 3);
  const shadowFloorGeo = new THREE.PlaneGeometry(floorDim, floorDim);
  const shadowFloorMat = new THREE.ShadowMaterial({ opacity: 0.12 });
  const shadowFloor = new THREE.Mesh(shadowFloorGeo, shadowFloorMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.set(0, -0.02, 5);
  shadowFloor.receiveShadow = true;
  envGroup.add(shadowFloor);

  // Pathways / Caminhos de terra batida suave e circulação entre os setores
  const pathMat = new THREE.MeshBasicMaterial({
    color: '#e6dec8',
  });

  // Main central road between columns (corredor central)
  const centralAisleLength = Math.max(30, dimensoes.comprimento - 12);
  const centralAisle = new THREE.Mesh(new THREE.PlaneGeometry(1.8, centralAisleLength), pathMat);
  centralAisle.rotation.x = -Math.PI / 2;
  centralAisle.position.set(8.5, 0.005, TERRENO_Z_MIN + 3 + centralAisleLength / 2);
  envGroup.add(centralAisle);

  // Crossway towards composteira and water tank
  const westCrossway = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), pathMat);
  westCrossway.rotation.x = -Math.PI / 2;
  westCrossway.position.set(-1.5, 0.005, 0);
  envGroup.add(westCrossway);

  // Road in front of composteira
  const compostRoad = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 38), pathMat);
  compostRoad.rotation.x = -Math.PI / 2;
  compostRoad.position.set(-4.5, 0.005, 2);
  envGroup.add(compostRoad);

  // Cerca Perimetral Poligonal Ecológica (mourões contornando o formato real do terreno)
  const postGeo = new THREE.CylinderGeometry(0.08, 0.09, 1.4, 6);
  const postMat = new THREE.MeshStandardMaterial({ color: '#5c4033', roughness: 0.9 });
  const fenceGroup = new THREE.Group();

  for (let i = 0; i < vertices.length; i++) {
    const p1 = vertices[i];
    const p2 = vertices[(i + 1) % vertices.length];
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const dist = Math.hypot(dx, dz);
    const passos = Math.max(1, Math.round(dist / 3.8));
    for (let step = 0; step < passos; step++) {
      const t = step / passos;
      const x = p1.x + t * dx;
      const z = p1.z + t * dz;
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(x, 0.7, z);
      post.castShadow = true;
      fenceGroup.add(post);
    }
  }
  envGroup.add(fenceGroup);

  // Trees and windbreak shrubs: SEMPRE posicionadas APÓS a cerca delimitadora (vetor normal externo)
  createPerimeterFlora(envGroup, vertices);

  scene.add(envGroup);
  return envGroup;
}

function createPerimeterFlora(
  parentGroup: THREE.Group,
  vertices: Ponto2D[]
) {
  const treeTrunkGeo = new THREE.CylinderGeometry(0.2, 0.35, 3.2, 6);
  const canopyGeos = [
    new THREE.DodecahedronGeometry(1.8, 1),
    new THREE.DodecahedronGeometry(2.1, 1),
    new THREE.DodecahedronGeometry(2.4, 1),
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3525', roughness: 0.9 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: '#2d6a4f', roughness: 0.85, flatShading: true });
  const ipeMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.85, flatShading: true });

  const treePositions: Array<{ x: number; z: number; isIpe: boolean }> = [];
  const distAfasta = 3.8;

  // Percorre cada aresta do polígono e posiciona árvores do lado externo usando normal
  vertices.forEach((p1, i) => {
    const p2 = vertices[(i + 1) % vertices.length];
    const dx = p2.x - p1.x;
    const dz = p2.z - p1.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 2.0) return;

    // Vetor normal apontando para fora do polígono no plano X-Z
    const nx = dz / dist;
    const nz = -dx / dist;

    // Preserva a passagem do portão da entrada principal
    const isEntradaSul = p1.z > 37 && p2.z > 37 && Math.abs(dx) < 14;
    if (isEntradaSul) return;

    const numArvores = Math.max(1, Math.round(dist / 11));
    for (let j = 1; j <= numArvores; j++) {
      const t = j / (numArvores + 1);
      const px = p1.x + t * dx;
      const pz = p1.z + t * dz;
      const varOffset = j % 2 === 0 ? 0.4 : -0.2;
      treePositions.push({
        x: px + (distAfasta + varOffset) * nx,
        z: pz + (distAfasta + varOffset) * nz,
        isIpe: (i + j) % 2 === 1,
      });
    }
  });

  treePositions.forEach((pos, idx) => {
    const treeGroup = new THREE.Group();
    const trunk = new THREE.Mesh(treeTrunkGeo, trunkMat);
    trunk.position.y = 1.6;
    trunk.castShadow = true;
    treeGroup.add(trunk);

    const canopy = new THREE.Mesh(canopyGeos[idx % 3], pos.isIpe ? ipeMat : canopyMat);
    canopy.position.y = 3.6;
    canopy.castShadow = true;
    canopy.receiveShadow = true;
    treeGroup.add(canopy);

    treeGroup.position.set(pos.x, 0, pos.z);
    parentGroup.add(treeGroup);
  });
}

function buildHorticultureSectors(
  scene: THREE.Scene,
  interactiveMap: Map<string, THREE.Group>,
  hitboxMeshes: THREE.Mesh[],
  canteirosLista: CanteiroData[],
  onWaterCreated: (waterMesh: THREE.Mesh) => void
) {
  canteirosLista.forEach((canteiro) => {
    const group = new THREE.Group();
    group.userData = { canteiroId: canteiro.id };

    if (canteiro.tipo === 'hortalica') {
      createStandardCanteiro(group, canteiro);
    } else if (canteiro.tipo === 'medicinal') {
      createMedicinalBed(group, canteiro);
    } else if (canteiro.tipo === 'composteira') {
      createComposteraSector(group, canteiro);
    } else if (canteiro.tipo === 'agua') {
      createWaterReservoirSector(group, canteiro, onWaterCreated);
    } else if (canteiro.tipo === 'minhocario') {
      createMinhocarioSector(group, canteiro);
    } else if (canteiro.tipo === 'recepcao') {
      createReceptionSector(group, canteiro);
    }

    // Add single lightweight bounding hitbox per sector for O(1) raycasting
    const hitboxHeight = canteiro.tipo === 'recepcao' ? 2.3 : 1.1;
    const hitboxGeo = new THREE.BoxGeometry(
      canteiro.posicao.largura + 0.2,
      hitboxHeight,
      canteiro.posicao.comprimento + 0.2
    );
    const hitbox = new THREE.Mesh(hitboxGeo, HITBOX_MATERIAL);
    hitbox.position.set(0, hitboxHeight / 2, 0);
    hitbox.userData = { canteiroId: canteiro.id, rootGroup: group };
    group.add(hitbox);
    hitboxMeshes.push(hitbox);

    group.position.set(canteiro.posicao.x, 0, canteiro.posicao.z);
    if (canteiro.posicao.rotacao) {
      group.rotation.y = canteiro.posicao.rotacao;
    }

    scene.add(group);
    interactiveMap.set(canteiro.id, group);
  });
}

// 1. STANDARD ELEVATED CANTEIRO (C01 to C24)
function createStandardCanteiro(group: THREE.Group, data: CanteiroData) {
  const { largura, comprimento } = data.posicao;
  const height = 0.45;
  const wallThick = 0.14;

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#654321',
    roughness: 0.88,
    metalness: 0.05,
  });
  group.userData.borderMat = woodMat;
  group.userData.originalColorHex = '#654321';

  const soilMat = new THREE.MeshStandardMaterial({
    color: '#2a1d15',
    roughness: 0.96,
    metalness: 0.02,
  });
  group.userData.soilMat = soilMat;

  const borderZGeo = new THREE.BoxGeometry(largura, height, wallThick);
  const borderXGeo = new THREE.BoxGeometry(wallThick, height, comprimento);

  // Left border
  const borderZ1 = new THREE.Mesh(borderZGeo, woodMat);
  borderZ1.position.set(0, height / 2, -comprimento / 2 + wallThick / 2);
  borderZ1.castShadow = true;
  borderZ1.receiveShadow = true;
  group.add(borderZ1);

  // Right border
  const borderZ2 = new THREE.Mesh(borderZGeo, woodMat);
  borderZ2.position.set(0, height / 2, comprimento / 2 - wallThick / 2);
  borderZ2.castShadow = true;
  borderZ2.receiveShadow = true;
  group.add(borderZ2);

  // Top border
  const borderX1 = new THREE.Mesh(borderXGeo, woodMat);
  borderX1.position.set(-largura / 2 + wallThick / 2, height / 2, 0);
  borderX1.castShadow = true;
  borderX1.receiveShadow = true;
  group.add(borderX1);

  // Bottom border
  const borderX2 = new THREE.Mesh(borderXGeo, woodMat);
  borderX2.position.set(largura / 2 - wallThick / 2, height / 2, 0);
  borderX2.castShadow = true;
  borderX2.receiveShadow = true;
  group.add(borderX2);

  // Soil interior
  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(largura - wallThick * 1.5, height - 0.08, comprimento - wallThick * 1.5),
    soilMat
  );
  soil.position.set(0, (height - 0.08) / 2, 0);
  soil.receiveShadow = true;
  group.add(soil);

  // Selection / Highlight accent ring on top edge
  const ringGeo = new THREE.BoxGeometry(largura + 0.06, 0.06, comprimento + 0.06);
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.userData = { alwaysTransparent: true, baseOpacity: 0.85 };
  ring.position.set(0, height + 0.03, 0);
  ring.visible = false;
  group.add(ring);
  group.userData.ringMesh = ring;

  // 3D Procedural Plants planted in orderly agronomic rows
  populateCropsInBed(group, data, largura - 0.4, comprimento - 0.4, height - 0.04);

  // Physical identification plaque with code (e.g. C01, C02)
  createSignpost(group, data.codigo, -largura / 2 + 0.3, -comprimento / 2 - 0.25);
}

// 2. MEDICINAL & AROMATIC BEDS
function createMedicinalBed(group: THREE.Group, data: CanteiroData) {
  const { largura, comprimento } = data.posicao;
  const height = 0.4;

  const woodMat = new THREE.MeshStandardMaterial({
    color: '#5c4033',
    roughness: 0.88,
    metalness: 0.05,
  });
  group.userData.borderMat = woodMat;
  group.userData.originalColorHex = '#5c4033';

  const soilMat = new THREE.MeshStandardMaterial({
    color: '#2a1d15',
    roughness: 0.96,
    metalness: 0.02,
  });
  group.userData.soilMat = soilMat;

  const border = new THREE.Mesh(new THREE.BoxGeometry(largura, height, comprimento), woodMat);
  border.position.set(0, height / 2, 0);
  border.castShadow = true;
  border.receiveShadow = true;
  group.add(border);

  const soil = new THREE.Mesh(
    new THREE.BoxGeometry(largura - 0.25, height + 0.02, comprimento - 0.25),
    soilMat
  );
  soil.position.set(0, (height + 0.02) / 2, 0);
  soil.receiveShadow = true;
  group.add(soil);

  const ringGeo = new THREE.BoxGeometry(largura + 0.06, 0.06, comprimento + 0.06);
  const ringMat = new THREE.MeshStandardMaterial({
    color: '#22c55e',
    emissive: '#22c55e',
    emissiveIntensity: 0.8,
    transparent: true,
    opacity: 0.85,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.userData = { alwaysTransparent: true, baseOpacity: 0.85 };
  ring.position.set(0, height + 0.03, 0);
  ring.visible = false;
  group.add(ring);
  group.userData.ringMesh = ring;

  // Shared geometries & materials per bed for aromatic herbal bushes
  const herbColors = ['#15803d', '#166534', '#3f6212', '#4d7c0f', '#047857'];
  const herbMats = herbColors.map(
    (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: true })
  );
  const flowerPurpleMat = new THREE.MeshStandardMaterial({ color: '#c084fc', roughness: 0.6 });
  const flowerYellowMat = new THREE.MeshStandardMaterial({ color: '#fde047', roughness: 0.6 });
  const unitBushGeo = new THREE.DodecahedronGeometry(1, 1);
  const unitFlowerGeo = new THREE.SphereGeometry(0.3, 6, 6);

  const numClusters = Math.floor(largura * 1.8);

  for (let i = 0; i < numClusters; i++) {
    const px = -largura / 2 + 0.7 + Math.random() * (largura - 1.4);
    const pz = -comprimento / 2 + 0.4 + Math.random() * (comprimento - 0.8);
    const scale = 0.3 + Math.random() * 0.25;

    const bush = new THREE.Mesh(unitBushGeo, herbMats[i % herbMats.length]);
    bush.scale.setScalar(scale);
    bush.position.set(px, height + scale * 0.7, pz);
    group.add(bush);

    if (i % 3 === 0) {
      const flower = new THREE.Mesh(unitFlowerGeo, i % 2 === 0 ? flowerPurpleMat : flowerYellowMat);
      flower.scale.setScalar(scale);
      flower.position.set(px, height + scale * 1.4, pz);
      group.add(flower);
    }
  }

  createSignpost(group, data.codigo, -largura / 2 + 0.4, -comprimento / 2 - 0.3);
}

// 3. COMPOSTEIRA SECTOR (4 Baias de compostagem com biomassa)
function createComposteraSector(group: THREE.Group, data: CanteiroData) {
  const { largura, comprimento } = data.posicao;
  const numBaias = 4;
  const baiaLen = comprimento / numBaias;
  const slatMat = new THREE.MeshStandardMaterial({ color: '#582f0e', roughness: 0.9 });
  group.userData.borderMat = slatMat;
  group.userData.originalColorHex = '#582f0e';

  const compostMatActive = new THREE.MeshStandardMaterial({ color: '#3d2612', roughness: 0.95 });
  const compostMatStraw = new THREE.MeshStandardMaterial({ color: '#b08968', roughness: 0.9 });
  const dividerGeo = new THREE.BoxGeometry(largura, 1.2, 0.1);

  for (let b = 0; b < numBaias; b++) {
    const bz = -comprimento / 2 + (b + 0.5) * baiaLen;

    const divider = new THREE.Mesh(dividerGeo, slatMat);
    divider.position.set(0, 0.6, bz - baiaLen / 2);
    divider.castShadow = true;
    group.add(divider);

    const moundMat = b === 1 ? compostMatActive : compostMatStraw;
    const mound = new THREE.Mesh(
      new THREE.CylinderGeometry(largura * 0.35, largura * 0.44, 0.9 - b * 0.1, 8),
      moundMat
    );
    mound.rotation.x = Math.PI / 2;
    mound.rotation.z = Math.PI / 2;
    mound.position.set(0, 0.4, bz);
    mound.castShadow = true;
    mound.receiveShadow = true;
    group.add(mound);
  }

  const endDivider = new THREE.Mesh(dividerGeo, slatMat);
  endDivider.position.set(0, 0.6, comprimento / 2);
  endDivider.castShadow = true;
  group.add(endDivider);

  const probePole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 1.6, 6),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.8 })
  );
  probePole.position.set(0.6, 1.2, -comprimento / 4);
  group.add(probePole);

  const probeHead = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.18, 0.18),
    new THREE.MeshStandardMaterial({ color: '#ef4444' })
  );
  probeHead.position.set(0.6, 1.95, -comprimento / 4);
  group.add(probeHead);

  createSignpost(group, 'COMPOSTEIRA', -largura / 2 - 0.4, -comprimento / 2);
}

// 4. WATER RESERVOIR & IRRIGATION HUB
function createWaterReservoirSector(
  group: THREE.Group,
  data: CanteiroData,
  onWaterCreated: (m: THREE.Mesh) => void
) {
  const { largura, comprimento } = data.posicao;

  const tankMat = new THREE.MeshStandardMaterial({
    color: '#cbd5e1',
    roughness: 0.6,
    metalness: 0.35,
    side: THREE.DoubleSide,
  });
  group.userData.borderMat = tankMat;
  group.userData.originalColorHex = '#cbd5e1';

  const tankGeo = new THREE.CylinderGeometry(largura / 2, largura / 2, 1.1, 24, 1, true);
  const tankWall = new THREE.Mesh(tankGeo, tankMat);
  tankWall.position.y = 0.55;
  tankWall.castShadow = true;
  tankWall.receiveShadow = true;
  group.add(tankWall);

  const floorGeo = new THREE.CircleGeometry(largura / 2 - 0.05, 24);
  const floorMat = new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.8 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = 0.05;
  group.add(floor);

  const waterGeo = new THREE.CircleGeometry(largura / 2 - 0.08, 24);
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.15,
    metalness: 0.2,
    transparent: true,
    opacity: 0.88,
  });
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.userData = { alwaysTransparent: true, baseOpacity: 0.88 };
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.55;
  group.add(water);
  onWaterCreated(water);

  const pipeMat = new THREE.MeshStandardMaterial({ color: '#0284c7', metalness: 0.6, roughness: 0.3 });
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 5, 8), pipeMat);
  pipe.rotation.z = Math.PI / 2;
  pipe.position.set(2.5, 0.2, 0);
  pipe.castShadow = true;
  group.add(pipe);

  createSignpost(group, 'ÁGUA', -largura / 2 - 0.3, -comprimento / 2 - 0.2);
}

// 5. MINHOCÁRIO SECTOR (Vermicompostagem)
function createMinhocarioSector(group: THREE.Group, data: CanteiroData) {
  const { largura, comprimento } = data.posicao;
  const woodMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.85 });
  group.userData.borderMat = woodMat;
  group.userData.originalColorHex = '#78350f';

  const humusMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.98 });
  const numTiers = 3;
  const tierGeo = new THREE.BoxGeometry(largura * 0.9, 0.32, (comprimento / numTiers) * 0.9);
  const humusGeo = new THREE.BoxGeometry(largura * 0.8, 0.08, (comprimento / numTiers) * 0.78);

  for (let i = 0; i < numTiers; i++) {
    const tier = new THREE.Mesh(tierGeo, woodMat);
    const zOffset = -comprimento / 3 + i * (comprimento / numTiers);
    tier.position.set(0, 0.2 + i * 0.06, zOffset);
    tier.castShadow = true;
    tier.receiveShadow = true;
    group.add(tier);

    const humus = new THREE.Mesh(humusGeo, humusMat);
    humus.position.set(0, 0.37 + i * 0.06, zOffset);
    group.add(humus);
  }

  const roofMat = new THREE.MeshStandardMaterial({ color: '#a16207', roughness: 0.7 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(largura * 1.15, 0.05, comprimento * 1.05), roofMat);
  roof.position.set(0, 0.95, 0);
  roof.rotation.x = 0.12;
  roof.castShadow = true;
  group.add(roof);

  createSignpost(group, 'MINHOCÁRIO', -largura / 2 - 0.3, -comprimento / 2);
}

// 6. RECEPÇÃO DE MATERIAIS SECTOR
function createReceptionSector(group: THREE.Group, data: CanteiroData) {
  const { largura, comprimento } = data.posicao;

  const floorMat = new THREE.MeshStandardMaterial({ color: '#e2d5c3', roughness: 0.9 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(largura, 0.1, comprimento), floorMat);
  floor.position.y = 0.05;
  floor.receiveShadow = true;
  group.add(floor);

  const postMat = new THREE.MeshStandardMaterial({ color: '#7c4a27', roughness: 0.8 });
  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, 2.2, 8);

  const corners = [
    { x: -largura / 2 + 0.2, z: -comprimento / 2 + 0.2 },
    { x: largura / 2 - 0.2, z: -comprimento / 2 + 0.2 },
    { x: -largura / 2 + 0.2, z: comprimento / 2 - 0.2 },
    { x: largura / 2 - 0.2, z: comprimento / 2 - 0.2 },
  ];

  corners.forEach((c) => {
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(c.x, 1.1, c.z);
    post.castShadow = true;
    group.add(post);
  });

  const roofMat = new THREE.MeshStandardMaterial({
    color: '#27633b',
    roughness: 0.9,
    transparent: true,
    opacity: 0.85,
  });
  group.userData.borderMat = roofMat;
  group.userData.originalColorHex = '#27633b';

  const roof = new THREE.Mesh(new THREE.BoxGeometry(largura + 0.4, 0.06, comprimento + 0.4), roofMat);
  roof.userData = { alwaysTransparent: true, baseOpacity: 0.85 };
  roof.position.y = 2.22;
  roof.castShadow = true;
  group.add(roof);

  const tableMat = new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.8 });
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.7, 0.8), tableMat);
  table.position.set(0, 0.4, 0);
  table.castShadow = true;
  group.add(table);

  createSignpost(group, 'RECEPÇÃO', -largura / 2 - 0.4, -comprimento / 2);
}

// 7. VEGETAL POPULATION (Procedural Plant Models with shared geometries per bed)
function populateCropsInBed(
  group: THREE.Group,
  data: CanteiroData,
  bedW: number,
  bedL: number,
  soilTopY: number
) {
  const crop = data.cultura.toLowerCase();

  // Canteiro vazio / em preparação: exibir apenas a terra escura preparada sem plantas
  if (
    data.status === 'preparacao' ||
    data.diasPlantio === 0 ||
    crop.includes('vazio') ||
    crop.includes('sem cultura')
  ) {
    return;
  }

  if (crop.includes('alface') || crop.includes('rúcula') || crop.includes('espinafre') || crop.includes('mostarda')) {
    const isPurple = crop.includes('roxa');
    const leafMat = new THREE.MeshStandardMaterial({
      color: isPurple ? '#701a75' : '#22c55e',
      roughness: 0.75,
      flatShading: true,
    });
    const leafInnerMat = new THREE.MeshStandardMaterial({
      color: isPurple ? '#a21caf' : '#4ade80',
      roughness: 0.65,
    });
    const outerGeo = new THREE.DodecahedronGeometry(0.18, 1);
    const heartGeo = new THREE.SphereGeometry(0.11, 6, 6);

    const rows = 2;
    const cols = 7;
    const dx = bedW / (cols + 1);
    const dz = bedL / (rows + 1);

    for (let c = 1; c <= cols; c++) {
      for (let r = 1; r <= rows; r++) {
        const px = -bedW / 2 + c * dx;
        const pz = -bedL / 2 + r * dz;

        const head = new THREE.Group();
        const outerLeaves = new THREE.Mesh(outerGeo, leafMat);
        outerLeaves.scale.set(1.1, 0.65, 1.1);
        head.add(outerLeaves);

        const heart = new THREE.Mesh(heartGeo, leafInnerMat);
        heart.position.y = 0.05;
        head.add(heart);

        head.position.set(px, soilTopY + 0.1, pz);
        group.add(head);
      }
    }
  } else if (crop.includes('cenoura') || crop.includes('beterraba') || crop.includes('rabanete')) {
    const fernMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.8, flatShading: true });
    const rootCrownColor = crop.includes('cenoura') ? '#ea580c' : crop.includes('beterraba') ? '#831843' : '#dc2626';
    const rootMat = new THREE.MeshStandardMaterial({ color: rootCrownColor, roughness: 0.7 });
    const crownGeo = new THREE.CylinderGeometry(0.05, 0.03, 0.08, 6);
    const foliageGeo = new THREE.ConeGeometry(0.12, 0.28, 6);

    const rows = 2;
    const cols = 8;
    const dx = bedW / (cols + 1);
    const dz = bedL / (rows + 1);

    for (let c = 1; c <= cols; c++) {
      for (let r = 1; r <= rows; r++) {
        const px = -bedW / 2 + c * dx;
        const pz = -bedL / 2 + r * dz;

        const crown = new THREE.Mesh(crownGeo, rootMat);
        crown.position.set(px, soilTopY + 0.04, pz);
        group.add(crown);

        const foliage = new THREE.Mesh(foliageGeo, fernMat);
        foliage.position.set(px, soilTopY + 0.18, pz);
        group.add(foliage);
      }
    }
  } else if (crop.includes('tomate') || crop.includes('pimentão') || crop.includes('berinjela') || crop.includes('quiabo')) {
    const stakeMat = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.9 });
    const vineMat = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.8, flatShading: true });
    const fruitColor = crop.includes('tomate') ? '#ef4444' : crop.includes('berinjela') ? '#581c87' : '#15803d';
    const fruitMat = new THREE.MeshStandardMaterial({ color: fruitColor, roughness: 0.4 });
    const stakeGeo = new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6);
    const bushGeo = new THREE.DodecahedronGeometry(0.28, 1);
    const fruitGeo = new THREE.SphereGeometry(0.06, 6, 6);

    const cols = 5;
    const dx = bedW / (cols + 1);

    for (let c = 1; c <= cols; c++) {
      const px = -bedW / 2 + c * dx;

      const stake = new THREE.Mesh(stakeGeo, stakeMat);
      stake.position.set(px, soilTopY + 0.6, 0);
      group.add(stake);

      const bush = new THREE.Mesh(bushGeo, vineMat);
      bush.scale.set(0.9, 1.4, 0.9);
      bush.position.set(px, soilTopY + 0.55, 0);
      bush.castShadow = true;
      group.add(bush);

      for (let f = 0; f < 3; f++) {
        const fruit = new THREE.Mesh(fruitGeo, fruitMat);
        const ang = (f * Math.PI * 2) / 3;
        fruit.position.set(px + Math.cos(ang) * 0.22, soilTopY + 0.4 + f * 0.12, Math.sin(ang) * 0.22);
        group.add(fruit);
      }
    }
  } else if (crop.includes('couve') || crop.includes('repolho') || crop.includes('brócolis')) {
    const brassicaMat = new THREE.MeshStandardMaterial({ color: '#047857', roughness: 0.8, flatShading: true });
    const rosetteGeo = new THREE.DodecahedronGeometry(0.26, 1);
    const cols = 5;
    const dx = bedW / (cols + 1);

    for (let c = 1; c <= cols; c++) {
      const px = -bedW / 2 + c * dx;
      const rosette = new THREE.Mesh(rosetteGeo, brassicaMat);
      rosette.scale.set(1.4, 0.6, 1.4);
      rosette.position.set(px, soilTopY + 0.16, 0);
      group.add(rosette);
    }
  } else {
    const sproutMat = new THREE.MeshStandardMaterial({ color: '#84cc16', roughness: 0.6 });
    const sproutGeo = new THREE.ConeGeometry(0.05, 0.12, 5);
    const cols = 8;
    const dx = bedW / (cols + 1);

    for (let c = 1; c <= cols; c++) {
      const px = -bedW / 2 + c * dx;
      const sprout = new THREE.Mesh(sproutGeo, sproutMat);
      sprout.position.set(px, soilTopY + 0.06, 0);
      group.add(sprout);
    }
  }
}

// 8. SIGNPOST LABEL MAKER
function createSignpost(group: THREE.Group, text: string, x: number, z: number) {
  const postMat = new THREE.MeshStandardMaterial({ color: '#451a03', roughness: 0.9 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), postMat);
  post.position.set(x, 0.35, z);
  group.add(post);

  const boardGeo = new THREE.BoxGeometry(0.65, 0.32, 0.05);
  const boardMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 });
  const board = new THREE.Mesh(boardGeo, boardMat);
  board.position.set(x, 0.65, z);
  board.castShadow = true;
  group.add(board);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#1e3a1e';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  const textMat = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
  const textPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.28), textMat);
  textPlane.userData = { alwaysTransparent: true, baseOpacity: 1 };
  textPlane.position.set(x, 0.65, z + 0.03);
  group.add(textPlane);
}
