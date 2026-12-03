import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  BaseplateOption,
  getBaseplateSize,
  getBrickOccupiedCells,
  getBrickStudCells,
  getRotatedPartSpec,
  Rotation90,
} from '../core/nanoblock/catalog';
import { getNanoColorById } from '../core/nanoblock/colors';
import {
  LAYER_HEIGHT_MM,
  STUD_DIAMETER_MM,
  STUD_HEIGHT_MM,
  STUD_PITCH_MM,
} from '../core/nanoblock/constants';
import { TransformedMesh } from '../core/mesh/meshTransform';
import { CropBounds } from '../core/importers/types';
import { getBrickGeometry } from '../core/render/brickGeometries';
import { computeBrickOutlineEdges } from '../core/render/brickSelectionOutline';
import { AssemblyStep, BuildabilityReport, PlacedBrick } from '../core/solver/types';
import { VideoRenderFrameArgs } from '../core/export/videoExporter';
import { useI18n } from '../i18n/I18nContext';

export type AppStage = 'model' | 'convert' | 'brick' | 'assembly';
export type BrickTool = 'select' | 'add' | 'paint' | 'eyedropper' | 'delete';

export interface DraggingPartPayload {
  partId: string;
  colorId: string;
  rotation: Rotation90;
}

export interface ViewportHandle {
  resetCamera: () => void;
  setPresetView: (view: 'iso' | 'front' | 'top' | 'side') => void;
  renderAnimationFrame: (args: VideoRenderFrameArgs) => HTMLCanvasElement | null;
}

interface Viewport3DProps {
  stage: AppStage;
  transformedMesh: TransformedMesh | null;
  cropBounds: CropBounds;
  showWireframe: boolean;
  bricks: PlacedBrick[];
  baseplate: BaseplateOption;
  report: BuildabilityReport | null;
  xrayMode: boolean;
  sliceY: number | null;
  selectedBrickId: string | null;
  brickTool: BrickTool;
  activePartId: string;
  activeColorId: string;
  activeRotation: Rotation90;
  autoReplaceInterference: boolean;
  draggingPart: DraggingPartPayload | null;
  onSelectBrick: (id: string | null) => void;
  onAddBrick: (x: number, y: number, z: number) => void;
  onMoveBrickTo: (id: string, x: number, y: number, z: number) => void;
  onDropBrick: (payload: DraggingPartPayload, x: number, y: number, z: number) => void;
  onDropBrickInvalid: () => void;
  onEndDragPart: () => void;
  onPaintBrick: (id: string) => void;
  onEyedropperBrick: (brick: PlacedBrick) => void;
  onDeleteBrick: (id: string) => void;
  // Assembly animation state
  assemblySteps: AssemblyStep[];
  currentStepIndex: number; // 0..steps.length
  stepDropProgress: number; // 0..1
  showGhost: boolean;
  ghostOpacity: number;
  dimPrevious: boolean;
  turntableActive: boolean;
}

function createBaseplateGroup(
  baseplate: BaseplateOption,
  bricks: PlacedBrick[]
): THREE.Group | null {
  const bpSize = getBaseplateSize(baseplate);
  if (bpSize <= 0) return null;

  let minX = 0, maxX = bpSize - 1, minZ = 0, maxZ = bpSize - 1;
  if (bricks.length > 0) {
    minX = Infinity;
    maxX = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
    for (const b of bricks) {
      for (const c of getBrickOccupiedCells(b)) {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.z < minZ) minZ = c.z;
        if (c.z > maxZ) maxZ = c.z;
      }
    }
  }
  const spanX = maxX - minX + 1;
  const spanZ = maxZ - minZ + 1;
  const startX = minX - Math.floor((bpSize - spanX) / 2);
  const startZ = minZ - Math.floor((bpSize - spanZ) / 2);

  const grp = new THREE.Group();
  const plateThick = 1.6;
  const plateW = bpSize * STUD_PITCH_MM;
  const plateGeo = new THREE.BoxGeometry(plateW, plateThick, plateW);
  const plateMat = new THREE.MeshStandardMaterial({
    color: '#b9bfc7',
    roughness: 0.35,
    metalness: 0.04,
  });
  const plateMesh = new THREE.Mesh(plateGeo, plateMat);
  plateMesh.position.set(
    (startX + bpSize * 0.5) * STUD_PITCH_MM,
    -plateThick * 0.5,
    (startZ + bpSize * 0.5) * STUD_PITCH_MM
  );
  plateMesh.receiveShadow = true;
  grp.add(plateMesh);

  // Baseplate studs as InstancedMesh
  const studGeo = new THREE.CylinderGeometry(
    STUD_DIAMETER_MM * 0.5,
    STUD_DIAMETER_MM * 0.5,
    STUD_HEIGHT_MM * 0.85,
    10
  );
  const studs = new THREE.InstancedMesh(studGeo, plateMat, bpSize * bpSize);
  const dummy = new THREE.Object3D();
  let idx = 0;
  for (let gx = 0; gx < bpSize; gx++) {
    for (let gz = 0; gz < bpSize; gz++) {
      dummy.position.set(
        (startX + gx + 0.5) * STUD_PITCH_MM,
        STUD_HEIGHT_MM * 0.42,
        (startZ + gz + 0.5) * STUD_PITCH_MM
      );
      dummy.updateMatrix();
      studs.setMatrixAt(idx++, dummy.matrix);
    }
  }
  studs.instanceMatrix.needsUpdate = true;
  grp.add(studs);
  return grp;
}

function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
      // Do NOT dispose cached brick geometries shared across frames; only dispose per-mesh non-cached geometry
      if (!obj.userData.cachedGeo) {
        obj.geometry.dispose();
      }
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else if (obj.material) {
        obj.material.dispose();
      }
    }
  });
}

export const Viewport3D = React.forwardRef<ViewportHandle, Viewport3DProps>((props, ref) => {
  const { t } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const contentGroupRef = useRef<THREE.Group | null>(null);
  const ghostGroupRef = useRef<THREE.Group | null>(null);
  const matHighlightGroupRef = useRef<THREE.Group | null>(null);

  const propsRef = useRef(props);
  propsRef.current = props;

  // Map InstancedMesh instanceId -> brick list for fast raycast picking
  const instancePickMapRef = useRef<Map<THREE.Object3D, PlacedBrick[]>>(new Map());
  const centerTargetRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 20, 0));
  const modelBoundsSizeRef = useRef<number>(60);

  // Track brick occupancy & stud maps for interactive ghost snapping
  const occupancySetRef = useRef<Set<string>>(new Set());
  const studSetRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const occ = new Set<string>();
    const studs = new Set<string>();
    for (const b of props.bricks) {
      for (const c of getBrickOccupiedCells(b)) occ.add(`${c.x},${c.y},${c.z}`);
      for (const s of getBrickStudCells(b)) studs.add(`${s.x},${s.y},${s.z}`);
    }
    occupancySetRef.current = occ;
    studSetRef.current = studs;
  }, [props.bricks]);

  // Initialize Three.js Scene once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c1220');

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      2000
    );
    camera.position.set(110, 95, 120);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true, // Required for MediaRecorder video capture!
    });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 20;
    controls.maxDistance = 600;
    controls.target.set(0, 20, 0);

    // 3-point studio lighting + upward bounce light so brick undersides stay rich & colored
    const hemi = new THREE.HemisphereLight('#e2e8f0', '#949494', 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffffff', 1.65);
    keyLight.position.set(90, 160, 110);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 500;
    const sc = 120;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#93c5fd', 0.65);
    fillLight.position.set(-100, 60, -80);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#fde68a', 0.4);
    rimLight.position.set(0, 80, -130);
    scene.add(rimLight);

    const underLight = new THREE.DirectionalLight('#ffffff', 0.85);
    underLight.position.set(-35, -140, 45);
    scene.add(underLight);

    // Kawada work mat ground plane + 4mm stud grid
    const matPlaneGeo = new THREE.PlaneGeometry(400, 400);
    matPlaneGeo.rotateX(-Math.PI / 2);
    const matPlaneMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.9,
      metalness: 0.05,
    });
    const matPlane = new THREE.Mesh(matPlaneGeo, matPlaneMat);
    matPlane.position.y = -0.05;
    matPlane.receiveShadow = true;
    scene.add(matPlane);

    const gridHelper = new THREE.GridHelper(240, 60, '#334155', '#1e293b'); // 4mm cells
    gridHelper.position.y = 0;
    scene.add(gridHelper);

    const contentGroup = new THREE.Group();
    const ghostGroup = new THREE.Group();
    const highlightGroup = new THREE.Group();
    scene.add(contentGroup, ghostGroup, highlightGroup);

    sceneRef.current = scene;
    cameraRef.current = camera;
    rendererRef.current = renderer;
    controlsRef.current = controls;
    contentGroupRef.current = contentGroup;
    ghostGroupRef.current = ghostGroup;
    matHighlightGroupRef.current = highlightGroup;

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const p = propsRef.current;
      if (p.stage === 'assembly' && p.turntableActive && contentGroupRef.current) {
        controls.autoRotate = true;
        controls.autoRotateSpeed = 1.4;
      } else {
        controls.autoRotate = false;
      }
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Build scene contents whenever relevant props change
  const rebuildSceneContents = (
    overrideAnim?: {
      stepIndex: number;
      dropProgress: number;
      showGhost: boolean;
      dimPrevious: boolean;
    }
  ) => {
    const contentGroup = contentGroupRef.current;
    const highlightGroup = matHighlightGroupRef.current;
    if (!contentGroup || !highlightGroup) return;

    while (contentGroup.children.length > 0) {
      const child = contentGroup.children[0];
      contentGroup.remove(child);
      disposeObject3D(child);
    }
    while (highlightGroup.children.length > 0) {
      const child = highlightGroup.children[0];
      highlightGroup.remove(child);
      disposeObject3D(child);
    }
    instancePickMapRef.current.clear();

    const p = propsRef.current;

    // Mode 1: Model Editor
    if (p.stage === 'model' && !overrideAnim) {
      const tm = p.transformedMesh;
      if (!tm || tm.triangleCount === 0) return;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(tm.positions, 3));
      const colors = new Float32Array(tm.positions.length);
      const tmpColor = new THREE.Color();
      for (let t = 0; t < tm.triangleCount; t++) {
        const slotIdx = tm.triangleSlotIndices[t] ?? 0;
        const hex = tm.slotColorsHex[slotIdx] ?? '#D7282F';
        tmpColor.set(hex);
        for (let v = 0; v < 3; v++) {
          const base = (t * 3 + v) * 3;
          colors[base] = tmpColor.r;
          colors[base + 1] = tmpColor.g;
          colors[base + 2] = tmpColor.b;
        }
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();

      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.42,
        metalness: 0.06,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      contentGroup.add(mesh);

      if (p.showWireframe) {
        const wfMat = new THREE.MeshBasicMaterial({
          color: '#38bdf8',
          wireframe: true,
          transparent: true,
          opacity: 0.35,
        });
        const wfMesh = new THREE.Mesh(geo, wfMat);
        contentGroup.add(wfMesh);
      }

      // Bounding box helper
      const box = new THREE.Box3(
        new THREE.Vector3(...tm.bounds.min),
        new THREE.Vector3(...tm.bounds.max)
      );
      const boxHelper = new THREE.Box3Helper(box, '#60a5fa');
      contentGroup.add(boxHelper);

      const center = new THREE.Vector3();
      box.getCenter(center);
      centerTargetRef.current.copy(center);
      modelBoundsSizeRef.current = Math.max(...tm.bounds.size, 30);
      return;
    }

    // Modes 2, 3, 4: NanoBlock Brick Scene
    const allBricks = p.bricks;
    if (allBricks.length === 0) return;

    // Center bricks around X=0, Z=0 in mm
    let minX = Infinity, maxX = -Infinity, maxY = 0, minZ = Infinity, maxZ = -Infinity;
    for (const b of allBricks) {
      for (const c of getBrickOccupiedCells(b)) {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.y > maxY) maxY = c.y;
        if (c.z < minZ) minZ = c.z;
        if (c.z > maxZ) maxZ = c.z;
      }
    }
    const offsetX = -((minX + maxX + 1) * 0.5) * STUD_PITCH_MM;
    const offsetZ = -((minZ + maxZ + 1) * 0.5) * STUD_PITCH_MM;

    const worldGroup = new THREE.Group();
    worldGroup.position.set(offsetX, 0, offsetZ);
    contentGroup.add(worldGroup);

    const spanXMm = (maxX - minX + 1) * STUD_PITCH_MM;
    const spanZMm = (maxZ - minZ + 1) * STUD_PITCH_MM;
    const heightMm = (maxY + 1) * LAYER_HEIGHT_MM;
    centerTargetRef.current.set(0, heightMm * 0.45, 0);
    modelBoundsSizeRef.current = Math.max(spanXMm, spanZMm, heightMm, 30);

    // Optional baseplate
    const bpGroup = createBaseplateGroup(p.baseplate, allBricks);
    if (bpGroup) {
      const animState = overrideAnim
        ? overrideAnim
        : p.stage === 'assembly'
        ? {
            stepIndex: p.currentStepIndex,
            dropProgress: p.stepDropProgress,
            showGhost: p.showGhost,
            dimPrevious: p.dimPrevious,
          }
        : null;
      if (!animState || animState.stepIndex >= 0) {
        worldGroup.add(bpGroup);
      }
    }

    // Determine visible bricks & animation offsets
    const isAssembly = p.stage === 'assembly' || Boolean(overrideAnim);
    const animStepIdx = overrideAnim ? overrideAnim.stepIndex : p.currentStepIndex;
    const animDrop = overrideAnim ? overrideAnim.dropProgress : p.stepDropProgress;
    const animGhost = overrideAnim ? overrideAnim.showGhost : p.showGhost;
    const animDimPrev = overrideAnim ? overrideAnim.dimPrevious : p.dimPrevious;

    let visibleBricks: PlacedBrick[] = [];
    const activeStepIds = new Set<string>();
    const ghostBricks: PlacedBrick[] = [];

    if (isAssembly && p.assemblySteps.length > 0) {
      const placedSet = new Set<string>();
      for (let i = 0; i < p.assemblySteps.length; i++) {
        const st = p.assemblySteps[i];
        if (i < animStepIdx) {
          for (const id of st.brickIds) placedSet.add(id);
        } else if (i === animStepIdx) {
          for (const id of st.brickIds) {
            placedSet.add(id);
            activeStepIds.add(id);
          }
        }
      }
      for (const b of allBricks) {
        if (placedSet.has(b.id)) {
          visibleBricks.push(b);
        } else if (animGhost) {
          ghostBricks.push(b);
        }
      }
      // Keep only outer-shell ghost bricks so internal seams don't stack into white lines
      if (animGhost && ghostBricks.length > 0) {
        const occAll = new Set<string>();
        for (const b of allBricks) {
          for (const c of getBrickOccupiedCells(b)) {
            occAll.add(`${c.x},${c.y},${c.z}`);
          }
        }
        const shellGhosts = ghostBricks.filter((gb) =>
          getBrickOccupiedCells(gb).some(
            (c) =>
              !occAll.has(`${c.x + 1},${c.y},${c.z}`) ||
              !occAll.has(`${c.x - 1},${c.y},${c.z}`) ||
              !occAll.has(`${c.x},${c.y + 1},${c.z}`) ||
              !occAll.has(`${c.x},${c.y - 1},${c.z}`) ||
              !occAll.has(`${c.x},${c.y},${c.z + 1}`) ||
              !occAll.has(`${c.x},${c.y},${c.z - 1}`)
          )
        );
        ghostBricks.length = 0;
        ghostBricks.push(...shellGhosts);
      }
    } else {
      visibleBricks =
        p.sliceY !== null ? allBricks.filter((b) => b.y <= p.sliceY!) : allBricks;
    }

    // X-ray status sets
    const floatingSet = new Set(p.report?.floatingBrickIds ?? []);
    const unsupportedSet = new Set(p.report?.unsupportedBrickIds ?? []);
    const cantileverSet = new Set(p.report?.unstableCantileverIds ?? []);
    const weakSet = new Set(p.report?.weakJointBrickIds ?? []);

    // Group visible bricks into InstancedMeshes by (partId, rotation, translucent, yOffsetBucket)
    // Active animating bricks render in their own elevated offset group
    const staticGroups = new Map<string, PlacedBrick[]>();
    const activeAnimatingBricks: PlacedBrick[] = [];

    for (const b of visibleBricks) {
      if (isAssembly && activeStepIds.has(b.id) && animDrop < 0.999) {
        activeAnimatingBricks.push(b);
        continue;
      }
      const col = getNanoColorById(b.colorId);
      const key = `${b.partId}:${b.rotation}:${col.translucent ? '1' : '0'}`;
      const arr = staticGroups.get(key) ?? [];
      arr.push(b);
      staticGroups.set(key, arr);
    }

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();

    const addInstancedBatch = (
      partId: string,
      rotation: Rotation90,
      translucent: boolean,
      batch: PlacedBrick[],
      extraYOffsetMm = 0,
      isGhostBatch = false
    ) => {
      const geo = getBrickGeometry(partId, rotation);
      const mat = isGhostBatch
        ? new THREE.MeshBasicMaterial({
            color: '#cbd5e1',
            transparent: true,
            opacity: p.ghostOpacity,
            depthWrite: false,
          })
        : new THREE.MeshStandardMaterial({
            color: '#ffffff', // MUST remain white so instanceColor multiplies accurately!
            roughness: translucent ? 0.14 : 0.26,
            metalness: 0.04,
            transparent: translucent,
            opacity: translucent ? 0.45 : 1.0,
            depthWrite: !translucent,
          });

      const im = new THREE.InstancedMesh(geo, mat, batch.length);
      im.userData.cachedGeo = true;
      im.castShadow = !translucent && !isGhostBatch;
      im.receiveShadow = !isGhostBatch;

      for (let i = 0; i < batch.length; i++) {
        const b = batch[i];
        dummy.position.set(
          b.x * STUD_PITCH_MM,
          b.y * LAYER_HEIGHT_MM + extraYOffsetMm,
          b.z * STUD_PITCH_MM
        );
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);

        if (!isGhostBatch) {
          if (p.xrayMode && !isAssembly) {
            if (floatingSet.has(b.id)) color.set('#ef4444');
            else if (unsupportedSet.has(b.id) || cantileverSet.has(b.id)) color.set('#f97316');
            else if (weakSet.has(b.id)) color.set('#06b6d4');
            else color.set('#475569');
          } else {
            const nc = getNanoColorById(b.colorId);
            color.set(nc.hex);
            if (isAssembly && animDimPrev && !activeStepIds.has(b.id)) {
              color.multiplyScalar(0.62);
            }
          }
          im.setColorAt(i, color);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      if (!isGhostBatch) {
        instancePickMapRef.current.set(im, batch);
      }
      worldGroup.add(im);
    };

    for (const [key, batch] of staticGroups.entries()) {
      const [partId, rotStr, trStr] = key.split(':');
      addInstancedBatch(
        partId,
        parseInt(rotStr, 10) as Rotation90,
        trStr === '1',
        batch,
        0,
        false
      );
    }

    // Active dropping bricks in assembly mode + highlight wireframe
    const dropMm = (1 - animDrop) * 14.0;
    for (const b of activeAnimatingBricks) {
      const col = getNanoColorById(b.colorId);
      addInstancedBatch(b.partId, b.rotation, col.translucent, [b], dropMm, false);
    }
    if (isAssembly) {
      for (const b of visibleBricks) {
        if (!activeStepIds.has(b.id)) continue;
        const spec = getRotatedPartSpec(b.partId, b.rotation);
        const boxGeo = new THREE.BoxGeometry(
          spec.width * STUD_PITCH_MM + 0.3,
          LAYER_HEIGHT_MM + 0.3,
          spec.depth * STUD_PITCH_MM + 0.3
        );
        const edges = new THREE.EdgesGeometry(boxGeo);
        boxGeo.dispose();
        const line = new THREE.LineSegments(
          edges,
          new THREE.LineBasicMaterial({
            color: '#38bdf8',
            transparent: true,
            opacity: animDrop >= 0.999 ? 0.35 : 0.85,
          })
        );
        line.position.set(
          (b.x + spec.width * 0.5) * STUD_PITCH_MM,
          (b.y + 0.5) * LAYER_HEIGHT_MM + dropMm,
          (b.z + spec.depth * 0.5) * STUD_PITCH_MM
        );
        worldGroup.add(line);
      }
    }

    // Ghost remaining bricks
    if (isAssembly && ghostBricks.length > 0) {
      const ghostGroups = new Map<string, PlacedBrick[]>();
      for (const b of ghostBricks) {
        const k = `${b.partId}:${b.rotation}`;
        const arr = ghostGroups.get(k) ?? [];
        arr.push(b);
        ghostGroups.set(k, arr);
      }
      for (const [k, batch] of ghostGroups.entries()) {
        const [partId, rotStr] = k.split(':');
        addInstancedBatch(partId, parseInt(rotStr, 10) as Rotation90, true, batch, 0, true);
      }
    }

    // Selected Brick yellow frame in Brick Editor (bold 3D perimeter + see-through outline + subtle tint)
    if (!isAssembly && p.selectedBrickId) {
      const sb = allBricks.find((b) => b.id === p.selectedBrickId);
      if (sb && (p.sliceY === null || sb.y <= p.sliceY)) {
        const outline = computeBrickOutlineEdges(sb.partId, sb.rotation);
        const pad = 0.16;
        const barThickness = 0.28;
        const baseX = offsetX + sb.x * STUD_PITCH_MM;
        const baseY = sb.y * LAYER_HEIGHT_MM;
        const baseZ = offsetZ + sb.z * STUD_PITCH_MM;
        const yBot = baseY + 0.08;
        const yTop = baseY + LAYER_HEIGHT_MM - 0.08;
        const yMid = baseY + LAYER_HEIGHT_MM * 0.5;

        const frameGroup = new THREE.Group();
        const barMat = new THREE.MeshBasicMaterial({ color: '#fde047' });
        const linePositions: number[] = [];

        // Slightly expand outer horizontal edge coordinates outward from brick interior
        const spec = getRotatedPartSpec(sb.partId, sb.rotation);
        const cellSet = new Set(spec.cells.map((c) => `${c.dx},${c.dz}`));

        for (const edge of outline.horizontalEdges) {
          const isAlongX = edge.z0 === edge.z1;
          let ex0 = edge.x0 * STUD_PITCH_MM;
          let ez0 = edge.z0 * STUD_PITCH_MM;
          let ex1 = edge.x1 * STUD_PITCH_MM;
          let ez1 = edge.z1 * STUD_PITCH_MM;

          if (isAlongX) {
            const gz = edge.z0;
            const hasAbove = cellSet.has(`${edge.x0},${gz - 1}`);
            const outZ = hasAbove ? pad : -pad;
            ez0 += outZ;
            ez1 += outZ;
            ex0 -= pad;
            ex1 += pad;
          } else {
            const gx = edge.x0;
            const hasLeft = cellSet.has(`${gx - 1},${edge.z0}`);
            const outX = hasLeft ? pad : -pad;
            ex0 += outX;
            ex1 += outX;
            ez0 -= pad;
            ez1 += pad;
          }

          const lenX = Math.max(barThickness, Math.abs(ex1 - ex0) + barThickness);
          const lenZ = Math.max(barThickness, Math.abs(ez1 - ez0) + barThickness);
          const midX = baseX + (ex0 + ex1) * 0.5;
          const midZ = baseZ + (ez0 + ez1) * 0.5;

          for (const yBar of [yBot, yTop]) {
            const barGeo = new THREE.BoxGeometry(lenX, barThickness, lenZ);
            const bar = new THREE.Mesh(barGeo, barMat);
            bar.position.set(midX, yBar, midZ);
            bar.renderOrder = 10;
            frameGroup.add(bar);
          }

          linePositions.push(
            baseX + ex0, baseY, baseZ + ez0, baseX + ex1, baseY, baseZ + ez1,
            baseX + ex0, baseY + LAYER_HEIGHT_MM, baseZ + ez0, baseX + ex1, baseY + LAYER_HEIGHT_MM, baseZ + ez1
          );
        }

        // Vertical corner pillars & vertical see-through lines
        for (const corner of outline.cornerVertices) {
          const emptyNW = cellSet.has(`${corner.x - 1},${corner.z - 1}`) ? 0 : 1;
          const emptyNE = cellSet.has(`${corner.x},${corner.z - 1}`) ? 0 : 1;
          const emptySW = cellSet.has(`${corner.x - 1},${corner.z}`) ? 0 : 1;
          const emptySE = cellSet.has(`${corner.x},${corner.z}`) ? 0 : 1;
          const dxSign = emptyNE + emptySE - (emptyNW + emptySW);
          const dzSign = emptySW + emptySE - (emptyNW + emptyNE);
          const cx = baseX + corner.x * STUD_PITCH_MM + dxSign * pad;
          const cz = baseZ + corner.z * STUD_PITCH_MM + dzSign * pad;

          const colGeo = new THREE.BoxGeometry(
            barThickness,
            LAYER_HEIGHT_MM + barThickness * 0.5,
            barThickness
          );
          const colMesh = new THREE.Mesh(colGeo, barMat);
          colMesh.position.set(cx, yMid, cz);
          colMesh.renderOrder = 10;
          frameGroup.add(colMesh);

          linePositions.push(cx, baseY, cz, cx, baseY + LAYER_HEIGHT_MM, cz);
        }

        // See-through yellow perimeter lines so hidden edges still read around adjacent bricks
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePositions, 3));
        const xrayLine = new THREE.LineSegments(
          lineGeo,
          new THREE.LineBasicMaterial({
            color: '#facc15',
            depthTest: false,
            transparent: true,
            opacity: 0.65,
          })
        );
        xrayLine.renderOrder = 12;
        frameGroup.add(xrayLine);

        // Subtle warm yellow highlight tint on the selected brick geometry itself
        const tintGeo = getBrickGeometry(sb.partId, sb.rotation);
        const tintMat = new THREE.MeshBasicMaterial({
          color: '#fde047',
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        });
        const tintMesh = new THREE.Mesh(tintGeo, tintMat);
        tintMesh.userData.cachedGeo = true;
        tintMesh.position.set(baseX, baseY, baseZ);
        tintMesh.renderOrder = 9;
        frameGroup.add(tintMesh);

        highlightGroup.add(frameGroup);
      }
    }
  };

  useEffect(() => {
    rebuildSceneContents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    props.stage,
    props.transformedMesh,
    props.showWireframe,
    props.bricks,
    props.baseplate,
    props.report,
    props.xrayMode,
    props.sliceY,
    props.selectedBrickId,
    props.assemblySteps,
    props.currentStepIndex,
    props.stepDropProgress,
    props.showGhost,
    props.ghostOpacity,
    props.dimPrevious,
  ]);

  // Clear ghost & cursor when leaving add tool / drag / brick stage
  useEffect(() => {
    const gg = ghostGroupRef.current;
    if (gg && (props.stage !== 'brick' || (props.brickTool !== 'add' && !props.draggingPart))) {
      while (gg.children.length > 0) {
        const c = gg.children[0];
        gg.remove(c);
        disposeObject3D(c);
      }
    }
    const dom = rendererRef.current?.domElement;
    if (dom && (props.stage !== 'brick' || props.brickTool !== 'select')) {
      dom.style.cursor = '';
    }
  }, [props.stage, props.brickTool, props.draggingPart]);

  // Helper to compute brick world X/Z offset cleanly
  const getGridOriginOffset = () => {
    const allBricks = propsRef.current.bricks;
    if (allBricks.length === 0) return { offsetX: 0, offsetZ: 0 };
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const b of allBricks) {
      for (const c of getBrickOccupiedCells(b)) {
        if (c.x < minX) minX = c.x;
        if (c.x > maxX) maxX = c.x;
        if (c.z < minZ) minZ = c.z;
        if (c.z > maxZ) maxZ = c.z;
      }
    }
    return {
      offsetX: -((minX + maxX + 1) * 0.5) * STUD_PITCH_MM,
      offsetZ: -((minZ + maxZ + 1) * 0.5) * STUD_PITCH_MM,
    };
  };

  // Mouse pointer interactions in Brick Editor
  useEffect(() => {
    const renderer = rendererRef.current;
    const camera = cameraRef.current;
    if (!renderer || !camera) return;
    const dom = renderer.domElement;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    let downX = 0;
    let downY = 0;
    let pendingAddCoord: { x: number; y: number; z: number; valid: boolean } | null = null;

    interface ActiveBrickDrag {
      brick: PlacedBrick;
      grabDx: number;
      grabDz: number;
      active: boolean;
      otherOcc: Set<string>;
      otherStuds: Set<string>;
      target: { x: number; y: number; z: number; valid: boolean } | null;
    }
    let dragBrickState: ActiveBrickDrag | null = null;

    const getPickResult = (
      clientX: number,
      clientY: number,
      excludeBrickId?: string
    ) => {
      const rect = dom.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const pickables = Array.from(instancePickMapRef.current.keys());
      const hits = raycaster.intersectObjects(pickables, false);
      for (const hit of hits) {
        const batch = instancePickMapRef.current.get(hit.object);
        const brick = batch && hit.instanceId !== undefined ? batch[hit.instanceId] : undefined;
        if (brick && brick.id !== excludeBrickId) {
          return { brick, point: hit.point, normal: hit.face?.normal ?? new THREE.Vector3(0, 1, 0) };
        }
      }
      const planeHit = new THREE.Vector3();
      if (raycaster.ray.intersectPlane(groundPlane, planeHit)) {
        return { brick: null, point: planeHit, normal: new THREE.Vector3(0, 1, 0) };
      }
      return null;
    };

    const clearGhost = () => {
      const gg = ghostGroupRef.current;
      if (!gg) return;
      while (gg.children.length > 0) {
        const c = gg.children[0];
        gg.remove(c);
        disposeObject3D(c);
      }
      pendingAddCoord = null;
    };

    const showGhostMesh = (
      partId: string,
      rotation: Rotation90,
      gx: number,
      gy: number,
      gz: number,
      valid: boolean,
      collision: boolean,
      offsetX: number,
      offsetZ: number
    ) => {
      const ghostColor = !valid ? '#ef4444' : collision ? '#f59e0b' : '#22c55e';
      const geo = getBrickGeometry(partId, rotation);
      const mat = new THREE.MeshStandardMaterial({
        color: ghostColor,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.cachedGeo = true;
      mesh.position.set(
        offsetX + gx * STUD_PITCH_MM,
        gy * LAYER_HEIGHT_MM,
        offsetZ + gz * STUD_PITCH_MM
      );
      ghostGroupRef.current?.add(mesh);
    };

    const updateGhostPreview = (
      clientX: number,
      clientY: number,
      overridePart?: DraggingPartPayload | null
    ) => {
      clearGhost();

      const p = propsRef.current;
      if (p.stage !== 'brick' || (p.brickTool !== 'add' && !overridePart)) return;

      const pick = getPickResult(clientX, clientY);
      if (!pick) return;

      const { offsetX, offsetZ } = getGridOriginOffset();
      const targetPt = pick.point.clone().addScaledVector(pick.normal, 0.5);
      const gx = Math.floor((targetPt.x - offsetX) / STUD_PITCH_MM);
      const gy = Math.max(0, Math.floor(targetPt.y / LAYER_HEIGHT_MM));
      const gz = Math.floor((targetPt.z - offsetZ) / STUD_PITCH_MM);

      const previewPartId = overridePart?.partId ?? p.activePartId;
      const previewRotation = overridePart?.rotation ?? p.activeRotation;

      // Check collision & stud support
      const spec = getRotatedPartSpec(previewPartId, previewRotation);
      const occ = occupancySetRef.current;
      const studs = studSetRef.current;
      let collision = false;
      let hasSupport = gy === 0;
      for (const c of spec.cells) {
        const cx = gx + c.dx;
        const cz = gz + c.dz;
        if (occ.has(`${cx},${gy},${cz}`)) {
          collision = true;
          break;
        }
        if (gy > 0 && studs.has(`${cx},${gy - 1},${cz}`)) {
          hasSupport = true;
        }
      }
      const valid = hasSupport && (!collision || p.autoReplaceInterference);
      pendingAddCoord = { x: gx, y: gy, z: gz, valid };
      showGhostMesh(
        previewPartId,
        previewRotation,
        gx,
        gy,
        gz,
        valid,
        collision,
        offsetX,
        offsetZ
      );
    };

    const updateBrickDragPreview = (clientX: number, clientY: number, drag: ActiveBrickDrag) => {
      clearGhost();
      drag.target = null;

      const p = propsRef.current;
      const pick = getPickResult(clientX, clientY, drag.brick.id);
      if (!pick) return;

      const { offsetX, offsetZ } = getGridOriginOffset();
      const spec = getRotatedPartSpec(drag.brick.partId, drag.brick.rotation);
      const targetPt = pick.point.clone().addScaledVector(pick.normal, 0.5);
      const cellX = Math.floor((targetPt.x - offsetX) / STUD_PITCH_MM);
      const gy = Math.max(0, Math.floor(targetPt.y / LAYER_HEIGHT_MM));
      const cellZ = Math.floor((targetPt.z - offsetZ) / STUD_PITCH_MM);

      let gx = cellX - drag.grabDx;
      let gz = cellZ - drag.grabDz;
      if (Math.abs(pick.normal.y) <= 0.5) {
        if (pick.normal.x > 0.5) gx = cellX;
        else if (pick.normal.x < -0.5) gx = cellX - (spec.width - 1);
        if (pick.normal.z > 0.5) gz = cellZ;
        else if (pick.normal.z < -0.5) gz = cellZ - (spec.depth - 1);
      }

      let collision = false;
      let hasSupport = gy === 0;
      for (const c of spec.cells) {
        const cx = gx + c.dx;
        const cz = gz + c.dz;
        if (drag.otherOcc.has(`${cx},${gy},${cz}`)) {
          collision = true;
        }
        if (gy > 0 && drag.otherStuds.has(`${cx},${gy - 1},${cz}`)) {
          hasSupport = true;
        }
      }

      const valid = hasSupport && (!collision || p.autoReplaceInterference);
      drag.target = { x: gx, y: gy, z: gz, valid };
      showGhostMesh(
        drag.brick.partId,
        drag.brick.rotation,
        gx,
        gy,
        gz,
        valid,
        collision,
        offsetX,
        offsetZ
      );
    };

    const finishBrickDrag = (commitMove: boolean) => {
      if (!dragBrickState) return;
      const drag = dragBrickState;
      dragBrickState = null;
      if (controlsRef.current) controlsRef.current.enabled = true;
      dom.style.cursor = '';
      clearGhost();

      if (commitMove && drag.active && drag.target) {
        const { x, y, z, valid } = drag.target;
        if (x !== drag.brick.x || y !== drag.brick.y || z !== drag.brick.z) {
          if (valid) {
            propsRef.current.onMoveBrickTo(drag.brick.id, x, y, z);
          } else {
            propsRef.current.onDropBrickInvalid();
          }
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      if (e.button !== 0) return;

      const p = propsRef.current;
      if (p.stage === 'brick' && p.brickTool === 'select') {
        const pick = getPickResult(e.clientX, e.clientY);
        if (pick?.brick && (pick.brick.id === p.selectedBrickId || e.shiftKey)) {
          const brick = pick.brick;
          if (e.shiftKey && brick.id !== p.selectedBrickId) {
            p.onSelectBrick(brick.id);
          }
          const { offsetX, offsetZ } = getGridOriginOffset();
          const spec = getRotatedPartSpec(brick.partId, brick.rotation);
          const clickCellX = Math.floor(
            (pick.point.x - pick.normal.x * 0.2 - offsetX) / STUD_PITCH_MM
          );
          const clickCellZ = Math.floor(
            (pick.point.z - pick.normal.z * 0.2 - offsetZ) / STUD_PITCH_MM
          );
          const grabDx = Math.max(0, Math.min(spec.width - 1, clickCellX - brick.x));
          const grabDz = Math.max(0, Math.min(spec.depth - 1, clickCellZ - brick.z));

          const otherOcc = new Set<string>();
          const otherStuds = new Set<string>();
          for (const b of p.bricks) {
            if (b.id === brick.id) continue;
            for (const c of getBrickOccupiedCells(b)) otherOcc.add(`${c.x},${c.y},${c.z}`);
            for (const s of getBrickStudCells(b)) otherStuds.add(`${s.x},${s.y},${s.z}`);
          }

          dragBrickState = {
            brick,
            grabDx,
            grabDz,
            active: false,
            otherOcc,
            otherStuds,
            target: null,
          };
          if (controlsRef.current) controlsRef.current.enabled = false;
          dom.style.cursor = 'grabbing';
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const p = propsRef.current;
      if (dragBrickState) {
        if (!dragBrickState.active && Math.hypot(e.clientX - downX, e.clientY - downY) > 4) {
          dragBrickState.active = true;
        }
        if (dragBrickState.active) {
          updateBrickDragPreview(e.clientX, e.clientY, dragBrickState);
        }
        return;
      }

      if (p.stage === 'brick' && p.brickTool === 'add') {
        updateGhostPreview(e.clientX, e.clientY);
      } else if (p.stage === 'brick' && p.brickTool === 'select' && p.selectedBrickId) {
        const pick = getPickResult(e.clientX, e.clientY);
        dom.style.cursor = pick?.brick?.id === p.selectedBrickId ? 'grab' : '';
      } else if (dom.style.cursor) {
        dom.style.cursor = '';
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (dragBrickState) {
        const wasActiveDrag = dragBrickState.active;
        finishBrickDrag(true);
        if (wasActiveDrag) return;
      }

      if (e.button !== 0) return;
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 5) return; // Was an orbit camera drag

      const p = propsRef.current;
      if (p.stage !== 'brick') return;

      if (p.brickTool === 'add') {
        updateGhostPreview(e.clientX, e.clientY);
        if (pendingAddCoord && pendingAddCoord.valid) {
          p.onAddBrick(pendingAddCoord.x, pendingAddCoord.y, pendingAddCoord.z);
        }
        return;
      }

      const pick = getPickResult(e.clientX, e.clientY);
      if (!pick || !pick.brick) {
        if (p.brickTool === 'select') p.onSelectBrick(null);
        return;
      }

      if (p.brickTool === 'select') p.onSelectBrick(pick.brick.id);
      else if (p.brickTool === 'delete') p.onDeleteBrick(pick.brick.id);
      else if (p.brickTool === 'paint') p.onPaintBrick(pick.brick.id);
      else if (p.brickTool === 'eyedropper') p.onEyedropperBrick(pick.brick);
    };

    const onWindowPointerUp = () => {
      if (dragBrickState) {
        finishBrickDrag(true);
      }
    };
    const onPointerCancel = () => finishBrickDrag(false);

    const onDragOver = (e: DragEvent) => {
      const p = propsRef.current;
      if (p.stage !== 'brick') return;
      const hasMime = Boolean(
        e.dataTransfer && Array.from(e.dataTransfer.types).includes('application/x-nanoblock-part')
      );
      if (!p.draggingPart && !hasMime) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      updateGhostPreview(e.clientX, e.clientY, p.draggingPart);
    };

    const onDragLeave = () => {
      if (propsRef.current.draggingPart) {
        clearGhost();
      }
    };

    const onDrop = (e: DragEvent) => {
      const p = propsRef.current;
      if (p.stage !== 'brick') return;
      let payload = p.draggingPart;
      if (!payload && e.dataTransfer) {
        const raw = e.dataTransfer.getData('application/x-nanoblock-part');
        if (raw) {
          try {
            payload = JSON.parse(raw) as DraggingPartPayload;
          } catch {
            payload = null;
          }
        }
      }
      if (!payload) return;

      e.preventDefault();
      e.stopPropagation();
      updateGhostPreview(e.clientX, e.clientY, payload);
      if (pendingAddCoord && pendingAddCoord.valid) {
        p.onDropBrick(payload, pendingAddCoord.x, pendingAddCoord.y, pendingAddCoord.z);
      } else {
        p.onDropBrickInvalid();
      }
      clearGhost();
      p.onEndDragPart();
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('blur', onPointerCancel);
    dom.addEventListener('dragover', onDragOver);
    dom.addEventListener('dragleave', onDragLeave);
    dom.addEventListener('drop', onDrop);
    return () => {
      finishBrickDrag(false);
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('blur', onPointerCancel);
      dom.removeEventListener('dragover', onDragOver);
      dom.removeEventListener('dragleave', onDragLeave);
      dom.removeEventListener('drop', onDrop);
    };
  }, []);

  const setCameraView = (view: 'iso' | 'front' | 'top' | 'side') => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;
    const c = centerTargetRef.current;
    const d = Math.max(45, modelBoundsSizeRef.current * 1.9);

    if (view === 'iso') camera.position.set(c.x + d * 0.72, c.y + d * 0.55, c.z + d * 0.78);
    else if (view === 'front') camera.position.set(c.x, c.y + d * 0.15, c.z + d);
    else if (view === 'side') camera.position.set(c.x + d, c.y + d * 0.15, c.z);
    else camera.position.set(c.x, c.y + d * 1.2, c.z + 0.01);

    controls.target.copy(c);
    controls.update();
  };

  useImperativeHandle(ref, () => ({
    resetCamera: () => setCameraView('iso'),
    setPresetView: (v) => setCameraView(v),
    renderAnimationFrame: (args: VideoRenderFrameArgs) => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      const contentGroup = contentGroupRef.current;
      if (!renderer || !scene || !camera || !controls || !contentGroup) return null;

      const p = propsRef.current;
      rebuildSceneContents({
        stepIndex: args.stepIndex,
        dropProgress: args.dropProgress,
        showGhost: p.showGhost,
        dimPrevious: p.dimPrevious,
      });

      const savedPos = camera.position.clone();
      const savedTarget = controls.target.clone();
      const savedRotY = contentGroup.rotation.y;

      contentGroup.rotation.y = args.orbitYawOffset;
      const c = centerTargetRef.current;
      const d = Math.max(50, modelBoundsSizeRef.current * 1.85);

      // Smoothly elevate camera slightly as assembly builds upwards
      const stepFraction =
        args.totalSteps > 0 && args.stepIndex >= 0
          ? Math.min(1, args.stepIndex / args.totalSteps)
          : 0.5;
      const targetY = c.y * (0.35 + 0.65 * stepFraction);
      camera.position.set(d * 0.72, targetY + d * 0.52, d * 0.78);
      camera.lookAt(0, targetY, 0);

      renderer.render(scene, camera);

      // Restore interactive camera & rotation after frame capture
      contentGroup.rotation.y = savedRotY;
      camera.position.copy(savedPos);
      controls.target.copy(savedTarget);
      controls.update();

      return renderer.domElement;
    },
  }));

  return (
    <div
      ref={containerRef}
      className={`viewport-canvas-wrap ${
        props.stage === 'brick' && props.draggingPart ? 'drag-active' : ''
      }`}
    >
      <div className="viewport-camera-bar">
        <button onClick={() => setCameraView('iso')} title={t.viewport.isoTitle}>{t.viewport.iso}</button>
        <button onClick={() => setCameraView('front')} title={t.viewport.frontTitle}>{t.viewport.front}</button>
        <button onClick={() => setCameraView('side')} title={t.viewport.sideTitle}>{t.viewport.side}</button>
        <button onClick={() => setCameraView('top')} title={t.viewport.topTitle}>{t.viewport.top}</button>
      </div>
    </div>
  );
});
