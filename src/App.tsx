import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  computeBom,
  exportBomCsv,
  exportHtmlInstructions,
  exportProjectJson,
  parseProjectJson,
} from './core/export/bomExporter';
import { exportAssemblyVideo } from './core/export/videoExporter';
import { createSampleModel, SampleModelId } from './core/importers/sampleModels';
import { parseStlBuffer } from './core/importers/stlParser';
import { parse3mfBuffer } from './core/importers/threemfParser';
import {
  createDefaultModelEditState,
  ImportedMeshData,
  ModelEditState,
} from './core/importers/types';
import { applyModelEdits } from './core/mesh/meshTransform';
import { BaseplateOption, Rotation90 } from './core/nanoblock/catalog';
import { buildAssemblyPlan } from './core/solver/assemblyPlanner';
import {
  BrickClipboardData,
  duplicateBrickSmart,
  moveBrickWithAutoResolve,
  pasteBrickSmart,
  resolveAllCollisions,
  splitBrickTo1x1,
  updateBrickWithAutoResolve,
  upsertBrickWithAutoResolve,
} from './core/solver/brickEditorOps';
import {
  retileSingleLayer,
  solveBricksFromVoxels,
  SolveResult,
} from './core/solver/brickSolver';
import { validateBuildability } from './core/solver/buildability';
import {
  AssemblyGroupingMode,
  createDefaultSolverOptions,
  PlacedBrick,
  SolverOptions,
} from './core/solver/types';
import { voxelizeMesh } from './core/solver/voxelizer';
import { AssemblyPanel } from './components/AssemblyPanel';
import { BrickEditorPanel } from './components/BrickEditorPanel';
import { BuildabilityAuditDrawer } from './components/BuildabilityAuditDrawer';
import { ConvertPanel } from './components/ConvertPanel';
import { HeaderBar } from './components/HeaderBar';
import { ModelEditorPanel } from './components/ModelEditorPanel';
import { PartsCatalogModal } from './components/PartsCatalogModal';
import {
  AppStage,
  BrickTool,
  DraggingPartPayload,
  Viewport3D,
  ViewportHandle,
} from './components/Viewport3D';
import { useI18n } from './i18n/I18nContext';
import { getColorName, getPartName } from './i18n/translations';

function computeSolvedPipeline(
  mesh: ImportedMeshData,
  editState: ModelEditState,
  solverOptions: SolverOptions
): SolveResult {
  const transformed = applyModelEdits(mesh, editState);
  const grid = voxelizeMesh(transformed, solverOptions);
  return solveBricksFromVoxels(grid, solverOptions);
}

export const App: React.FC = () => {
  const { locale, t } = useI18n();
  const initialMesh = useMemo(() => createSampleModel('shiba'), []);
  const initialEdit = useMemo(() => createDefaultModelEditState('#C78A4B'), []);
  const initialOptions = useMemo(() => createDefaultSolverOptions(), []);
  const initialSolve = useMemo(
    () => computeSolvedPipeline(initialMesh, initialEdit, initialOptions),
    [initialMesh, initialEdit, initialOptions]
  );

  const [stage, setStage] = useState<AppStage>('convert');
  const [sourceMesh, setSourceMesh] = useState<ImportedMeshData>(initialMesh);
  const [editState, setEditState] = useState<ModelEditState>(initialEdit);
  const [modelDirty, setModelDirty] = useState(false);
  const [showWireframe, setShowWireframe] = useState(false);

  const [solverOptions, setSolverOptions] = useState<SolverOptions>(initialOptions);
  const [solveResult, setSolveResult] = useState<SolveResult | null>(initialSolve);
  const [isConverting, setIsConverting] = useState(false);

  // Editable Brick State & Undo/Redo
  const [bricks, setBricks] = useState<PlacedBrick[]>(initialSolve.bricks);
  const [pastHistory, setPastHistory] = useState<PlacedBrick[][]>([]);
  const [futureHistory, setFutureHistory] = useState<PlacedBrick[][]>([]);

  // Brick Editor Tooling
  const [brickTool, setBrickTool] = useState<BrickTool>('select');
  const [activePartId, setActivePartId] = useState<string>('b2x2');
  const [activeColorId, setActiveColorId] = useState<string>('red');
  const [activeRotation, setActiveRotation] = useState<Rotation90>(0);
  const [autoReplaceInterference, setAutoReplaceInterference] = useState(true);
  const [copiedBrick, setCopiedBrick] = useState<BrickClipboardData | null>(null);
  const [draggingPart, setDraggingPart] = useState<DraggingPartPayload | null>(null);
  const [selectedBrickId, setSelectedBrickId] = useState<string | null>(null);
  const [sliceY, setSliceY] = useState<number | null>(null);
  const [xrayMode, setXrayMode] = useState(false);

  // Assembly Animation State
  const [groupingMode, setGroupingMode] = useState<AssemblyGroupingMode>('smart');
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [stepDropProgress, setStepDropProgress] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showGhost, setShowGhost] = useState(true);
  const [ghostOpacity, setGhostOpacity] = useState(0.04);
  const [dimPrevious, setDimPrevious] = useState(false);
  const [turntableActive, setTurntableActive] = useState(false);

  // Video Export State
  const [videoResolution, setVideoResolution] = useState<'720p' | '1080p'>('720p');
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoStatus, setVideoStatus] = useState('');
  const videoAbortRef = useRef<AbortController | null>(null);

  const [catalogOpen, setCatalogOpen] = useState(false);
  const [toast, setToast] = useState<{ text: string; type: 'info' | 'error' } | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);

  const viewportRef = useRef<ViewportHandle | null>(null);

  const showToast = useCallback((text: string, type: 'info' | 'error' = 'info') => {
    setToast({ text, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(t);
  }, [toast]);

  // Derived transformed mesh for Stage 1
  const transformedMesh = useMemo(
    () => applyModelEdits(sourceMesh, editState),
    [sourceMesh, editState]
  );

  // Live Buildability Report & BOM (updates immediately on manual brick edits!)
  const liveReport = useMemo(
    () => validateBuildability(bricks, solverOptions.baseplate),
    [bricks, solverOptions.baseplate]
  );

  const liveBom = useMemo(
    () => computeBom(bricks, solverOptions.baseplate),
    [bricks, solverOptions.baseplate]
  );

  const assemblySteps = useMemo(
    () => buildAssemblyPlan(bricks, groupingMode, solverOptions.baseplate),
    [bricks, groupingMode, solverOptions.baseplate]
  );

  const maxLayerY = useMemo(() => {
    let m = 0;
    for (const b of bricks) if (b.y > m) m = b.y;
    return m;
  }, [bricks]);

  // Clamp assembly step index when steps change
  useEffect(() => {
    if (assemblySteps.length === 0) {
      setCurrentStepIndex(0);
    } else if (currentStepIndex >= assemblySteps.length) {
      setCurrentStepIndex(assemblySteps.length - 1);
    }
  }, [assemblySteps.length, currentStepIndex]);

  // Helper to commit a brick mutation onto undo stack
  const commitBricks = useCallback((nextBricks: PlacedBrick[]) => {
    setPastHistory((prev) => [...prev.slice(-39), bricks]);
    setFutureHistory([]);
    setBricks(nextBricks);
  }, [bricks]);

  const handleUndo = useCallback(() => {
    if (pastHistory.length === 0) return;
    const prev = pastHistory[pastHistory.length - 1];
    setPastHistory((h) => h.slice(0, -1));
    setFutureHistory((f) => [bricks, ...f]);
    setBricks(prev);
    setSelectedBrickId(null);
  }, [pastHistory, bricks]);

  const handleRedo = useCallback(() => {
    if (futureHistory.length === 0) return;
    const next = futureHistory[0];
    setFutureHistory((f) => f.slice(1));
    setPastHistory((h) => [...h, bricks]);
    setBricks(next);
    setSelectedBrickId(null);
  }, [futureHistory, bricks]);

  const runConversion = useCallback(
    (meshOverride?: ImportedMeshData, editOverride?: ModelEditState, optsOverride?: SolverOptions) => {
      const m = meshOverride ?? sourceMesh;
      const e = editOverride ?? editState;
      const o = optsOverride ?? solverOptions;
      setIsConverting(true);
      setTimeout(() => {
        try {
          const res = computeSolvedPipeline(m, e, o);
          setSolveResult(res);
          setBricks(res.bricks);
          setPastHistory([]);
          setFutureHistory([]);
          setSelectedBrickId(null);
          setSliceY(null);
          setCurrentStepIndex(0);
          setStepDropProgress(1);
          setIsPlaying(false);
          setModelDirty(false);
          showToast(t.app.toastConverted(res.bricks.length, res.report.score));
        } catch (err) {
          showToast(t.app.toastConvertError((err as Error).message), 'error');
        } finally {
          setIsConverting(false);
        }
      }, 20);
    },
    [sourceMesh, editState, solverOptions, showToast, t]
  );

  // Import STL / 3MF file
  const handleImportMeshFile = useCallback(
    async (file: File) => {
      try {
        const buf = await file.arrayBuffer();
        const lower = file.name.toLowerCase();
        let imported: ImportedMeshData;
        if (lower.endsWith('.stl')) {
          imported = parseStlBuffer(buf, file.name);
        } else if (lower.endsWith('.3mf')) {
          imported = parse3mfBuffer(buf, file.name);
        } else {
          showToast(t.app.toastInvalidFile, 'error');
          return;
        }
        if (imported.triangleSlotIndices.length === 0) {
          showToast(t.app.toastNoTriangles, 'error');
          return;
        }
        const nextEdit = createDefaultModelEditState(
          imported.materialSlots[0]?.colorHex ?? '#D7282F'
        );
        setSourceMesh(imported);
        setEditState(nextEdit);
        setStage('model');
        runConversion(imported, nextEdit, solverOptions);
        setTimeout(() => viewportRef.current?.resetCamera(), 50);
      } catch (err) {
        showToast(t.app.toastFileLoadError((err as Error).message), 'error');
      }
    },
    [runConversion, solverOptions, showToast, t]
  );

  const handleLoadSample = useCallback(
    (id: SampleModelId) => {
      const imported = createSampleModel(id);
      const nextEdit = createDefaultModelEditState(
        imported.materialSlots[0]?.colorHex ?? '#D7282F'
      );
      setSourceMesh(imported);
      setEditState(nextEdit);
      runConversion(imported, nextEdit, solverOptions);
      setTimeout(() => viewportRef.current?.resetCamera(), 50);
    },
    [runConversion, solverOptions]
  );

  const handleLoadProjectFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const proj = parseProjectJson(text, locale);
        setSourceMesh((prev) => ({ ...prev, name: proj.modelName, nameEn: undefined }));
        setSolverOptions((prev) => ({ ...prev, baseplate: proj.baseplate }));
        setBricks(proj.bricks);
        setPastHistory([]);
        setFutureHistory([]);
        setSelectedBrickId(null);
        setStage('brick');
        showToast(t.app.toastProjectLoaded(proj.modelName, proj.bricks.length));
      } catch (err) {
        showToast(t.app.toastProjectLoadError((err as Error).message), 'error');
      }
    },
    [locale, showToast, t]
  );

  // Brick editor actions
  const handleAddBrick = useCallback(
    (x: number, y: number, z: number) => {
      const id = `nb_user_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const newBrick: PlacedBrick = {
        id,
        partId: activePartId,
        x,
        y,
        z,
        rotation: activeRotation,
        colorId: activeColorId,
      };
      const res = upsertBrickWithAutoResolve(bricks, newBrick, {
        autoReplace: autoReplaceInterference,
        useCornerBricks: solverOptions.useCornerBricks,
      });
      commitBricks(res.bricks);
      setSelectedBrickId(res.targetBrickId);
      if (res.replacedBrickCount > 0) {
        showToast(
          t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
        );
      }
    },
    [
      activePartId,
      activeRotation,
      activeColorId,
      autoReplaceInterference,
      solverOptions.useCornerBricks,
      bricks,
      commitBricks,
      showToast,
      t,
    ]
  );

  const handleDropBrick = useCallback(
    (payload: DraggingPartPayload, x: number, y: number, z: number) => {
      const id = `nb_drop_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const newBrick: PlacedBrick = {
        id,
        partId: payload.partId,
        x,
        y,
        z,
        rotation: payload.rotation,
        colorId: payload.colorId,
      };
      const res = upsertBrickWithAutoResolve(bricks, newBrick, {
        autoReplace: autoReplaceInterference,
        useCornerBricks: solverOptions.useCornerBricks,
      });
      commitBricks(res.bricks);
      setSelectedBrickId(res.targetBrickId);
      setActivePartId(payload.partId);
      setActiveColorId(payload.colorId);
      setActiveRotation(payload.rotation);
      if (res.replacedBrickCount > 0) {
        showToast(
          t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
        );
      }
    },
    [
      bricks,
      autoReplaceInterference,
      solverOptions.useCornerBricks,
      commitBricks,
      showToast,
      t,
    ]
  );

  const handleDropBrickInvalid = useCallback(() => {
    showToast(t.app.toastDropUnsupported, 'error');
  }, [showToast, t]);

  const handlePaintBrick = useCallback(
    (id: string) => {
      commitBricks(
        bricks.map((b) => (b.id === id ? { ...b, colorId: activeColorId } : b))
      );
    },
    [bricks, activeColorId, commitBricks]
  );

  const handleEyedropperBrick = useCallback(
    (b: PlacedBrick) => {
      setActivePartId(b.partId);
      setActiveColorId(b.colorId);
      setActiveRotation(b.rotation);
      setBrickTool('add');
      showToast(t.app.toastEyedropper(b.partId, b.colorId));
    },
    [showToast, t]
  );

  const handleDeleteBrick = useCallback(
    (id: string) => {
      commitBricks(bricks.filter((b) => b.id !== id));
      if (selectedBrickId === id) setSelectedBrickId(null);
    },
    [bricks, selectedBrickId, commitBricks]
  );

  const handleUpdateBrick = useCallback(
    (id: string, patch: Partial<PlacedBrick>) => {
      const res = updateBrickWithAutoResolve(bricks, id, patch, {
        autoReplace: autoReplaceInterference,
        useCornerBricks: solverOptions.useCornerBricks,
      });
      if (!res) return;
      commitBricks(res.bricks);
      if (res.replacedBrickCount > 0) {
        showToast(
          t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
        );
      }
    },
    [
      bricks,
      autoReplaceInterference,
      solverOptions.useCornerBricks,
      commitBricks,
      showToast,
      t,
    ]
  );

  const handleMoveSelectedBrick = useCallback(
    (dx: number, dy: number, dz: number) => {
      if (!selectedBrickId) return;
      const res = moveBrickWithAutoResolve(bricks, selectedBrickId, dx, dy, dz, {
        autoReplace: autoReplaceInterference,
        useCornerBricks: solverOptions.useCornerBricks,
      });
      if (!res) return;
      commitBricks(res.bricks);
      if (res.replacedBrickCount > 0) {
        showToast(
          t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
        );
      }
    },
    [
      bricks,
      selectedBrickId,
      autoReplaceInterference,
      solverOptions.useCornerBricks,
      commitBricks,
      showToast,
      t,
    ]
  );

  const handleMoveBrickTo = useCallback(
    (id: string, x: number, y: number, z: number) => {
      const res = updateBrickWithAutoResolve(bricks, id, { x, y, z }, {
        autoReplace: autoReplaceInterference,
        useCornerBricks: solverOptions.useCornerBricks,
      });
      if (!res) return;
      commitBricks(res.bricks);
      setSelectedBrickId(id);
      if (res.replacedBrickCount > 0) {
        showToast(
          t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
        );
      }
    },
    [
      bricks,
      autoReplaceInterference,
      solverOptions.useCornerBricks,
      commitBricks,
      showToast,
      t,
    ]
  );

  const handleDuplicateSelectedBrick = useCallback(() => {
    if (!selectedBrickId) return;
    const res = duplicateBrickSmart(bricks, selectedBrickId, {
      autoReplace: autoReplaceInterference,
      useCornerBricks: solverOptions.useCornerBricks,
    });
    if (!res) return;
    commitBricks(res.bricks);
    setSelectedBrickId(res.targetBrickId);
    if (res.replacedBrickCount > 0) {
      showToast(
        t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
      );
    } else {
      showToast(t.app.toastDuplicated);
    }
  }, [
    bricks,
    selectedBrickId,
    autoReplaceInterference,
    solverOptions.useCornerBricks,
    commitBricks,
    showToast,
    t,
  ]);

  const handleSplitSelectedBrick = useCallback(() => {
    if (!selectedBrickId) return;
    const res = splitBrickTo1x1(bricks, selectedBrickId);
    if (!res) return;
    commitBricks(res.bricks);
    setSelectedBrickId(res.newSelectedId);
    showToast(t.app.toastSplitBrick(res.pieceCount));
  }, [bricks, selectedBrickId, commitBricks, showToast, t]);

  const handleResolveAllCollisions = useCallback(() => {
    const res = resolveAllCollisions(bricks, solverOptions.useCornerBricks);
    if (res.resolvedCount === 0) return;
    commitBricks(res.bricks);
    showToast(t.app.toastResolvedCollisions(res.resolvedCount));
  }, [bricks, solverOptions.useCornerBricks, commitBricks, showToast, t]);

  const handleOptimizeLayer = useCallback(
    (layerY: number) => {
      const updated = retileSingleLayer(bricks, layerY, {
        useCornerBricks: solverOptions.useCornerBricks,
      });
      commitBricks(updated);
      showToast(t.app.toastOptimizeLayer(layerY + 1));
    },
    [bricks, solverOptions.useCornerBricks, commitBricks, showToast, t]
  );

  // Assembly animation playback loop
  useEffect(() => {
    if (!isPlaying || stage !== 'assembly' || assemblySteps.length === 0) return;

    let rafId = 0;
    let lastTime = performance.now();
    let localDrop = stepDropProgress >= 1 ? 0 : stepDropProgress;
    let localStep = currentStepIndex;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const stepDurationSec = 0.65 / playbackSpeed;
      localDrop += dt / stepDurationSec;

      if (localDrop >= 1) {
        if (localStep < assemblySteps.length - 1) {
          localStep += 1;
          localDrop = 0;
          setCurrentStepIndex(localStep);
          setStepDropProgress(0);
        } else {
          setStepDropProgress(1);
          setIsPlaying(false);
          return;
        }
      } else {
        setStepDropProgress(localDrop);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, stage, playbackSpeed, assemblySteps.length]);

  const handleSelectStepIndex = useCallback((idx: number) => {
    setIsPlaying(false);
    setCurrentStepIndex(idx);
    setStepDropProgress(0.05);
    setTimeout(() => setStepDropProgress(1), 220);
  }, []);

  const displayModelName = useMemo(
    () => (locale === 'en' ? (sourceMesh.nameEn ?? sourceMesh.name) : sourceMesh.name),
    [locale, sourceMesh.name, sourceMesh.nameEn]
  );

  // Video export handler
  const handleExportVideo = useCallback(async () => {
    if (!viewportRef.current || assemblySteps.length === 0) return;
    setIsPlaying(false);
    setIsExportingVideo(true);
    setVideoProgress(0);
    setVideoStatus(t.app.toastVideoInit);

    const abort = new AbortController();
    videoAbortRef.current = abort;

    const w = videoResolution === '1080p' ? 1920 : 1280;
    const h = videoResolution === '1080p' ? 1080 : 720;
    const fps = 30;
    // Scale framesPerStep nicely so long builds stay crisp and compact
    const framesPerStep = assemblySteps.length > 90 ? 10 : assemblySteps.length > 40 ? 14 : 20;

    try {
      const filename = await exportAssemblyVideo({
        modelName: displayModelName,
        steps: assemblySteps,
        totalBricks: bricks.length,
        width: w,
        height: h,
        fps,
        framesPerStep,
        turntableRotation: turntableActive,
        renderViewportFrame: (args) => viewportRef.current?.renderAnimationFrame(args) ?? null,
        onProgress: (p, text) => {
          setVideoProgress(p);
          setVideoStatus(text);
        },
        abortSignal: abort.signal,
        locale,
      });
      showToast(t.app.toastVideoSaved(filename));
    } catch (err) {
      if (abort.signal.aborted) {
        showToast(t.app.toastVideoCancelled);
      } else {
        showToast(t.app.toastVideoError((err as Error).message), 'error');
      }
    } finally {
      setIsExportingVideo(false);
      videoAbortRef.current = null;
    }
  }, [assemblySteps, bricks.length, displayModelName, locale, turntableActive, videoResolution, showToast, t]);

  const selectedBrick = useMemo(
    () => bricks.find((b) => b.id === selectedBrickId) ?? null,
    [bricks, selectedBrickId]
  );

  const handleCopySelectedBrick = useCallback(() => {
    if (!selectedBrick) return;
    setCopiedBrick({
      partId: selectedBrick.partId,
      colorId: selectedBrick.colorId,
      rotation: selectedBrick.rotation,
      sourceX: selectedBrick.x,
      sourceY: selectedBrick.y,
      sourceZ: selectedBrick.z,
    });
    showToast(
      t.app.toastCopiedBrick(
        getPartName(selectedBrick.partId, locale),
        getColorName(selectedBrick.colorId, locale)
      )
    );
  }, [selectedBrick, locale, showToast, t]);

  const handlePasteBrick = useCallback(() => {
    if (!copiedBrick) return;
    const anchor = selectedBrick
      ? { x: selectedBrick.x, y: selectedBrick.y, z: selectedBrick.z }
      : null;
    const res = pasteBrickSmart(bricks, copiedBrick, anchor, {
      autoReplace: autoReplaceInterference,
      useCornerBricks: solverOptions.useCornerBricks,
    });
    commitBricks(res.bricks);
    setSelectedBrickId(res.targetBrickId);
    setBrickTool('select');
    if (res.replacedBrickCount > 0) {
      showToast(
        t.app.toastAutoReplaced(res.replacedBrickCount, res.generatedReplacementCount)
      );
    } else {
      showToast(t.app.toastPastedBrick);
    }
  }, [
    copiedBrick,
    selectedBrick,
    bricks,
    autoReplaceInterference,
    solverOptions.useCornerBricks,
    commitBricks,
    showToast,
    t,
  ]);

  const handlePlaceCopiedBrick = useCallback(() => {
    if (!copiedBrick) return;
    setActivePartId(copiedBrick.partId);
    setActiveColorId(copiedBrick.colorId);
    setActiveRotation(copiedBrick.rotation);
    setBrickTool('add');
  }, [copiedBrick]);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (
        stage === 'brick' &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'c' &&
        selectedBrick &&
        !window.getSelection()?.toString()
      ) {
        e.preventDefault();
        handleCopySelectedBrick();
      } else if (
        stage === 'brick' &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'v' &&
        copiedBrick
      ) {
        e.preventDefault();
        handlePasteBrick();
      } else if (stage === 'brick' && e.key.toLowerCase() === 'r') {
        if (brickTool === 'select' && selectedBrick) {
          handleUpdateBrick(selectedBrick.id, {
            rotation: (((selectedBrick.rotation + 1) % 4) as Rotation90),
          });
        } else {
          setActiveRotation((r) => ((r + 1) % 4) as Rotation90);
        }
      } else if (stage === 'brick' && (e.key === 'Delete' || e.key === 'Backspace') && selectedBrickId) {
        e.preventDefault();
        handleDeleteBrick(selectedBrickId);
      } else if (stage === 'assembly' && e.code === 'Space') {
        e.preventDefault();
        if (currentStepIndex >= assemblySteps.length - 1 && !isPlaying) {
          setCurrentStepIndex(0);
          setStepDropProgress(0);
        }
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    stage,
    brickTool,
    selectedBrick,
    selectedBrickId,
    copiedBrick,
    handleUndo,
    handleRedo,
    handleCopySelectedBrick,
    handlePasteBrick,
    handleUpdateBrick,
    handleDeleteBrick,
    currentStepIndex,
    assemblySteps.length,
    isPlaying,
  ]);

  return (
    <div
      className="app-shell"
      onDragOver={(e) => {
        const types = Array.from(e.dataTransfer?.types ?? []);
        if (
          draggingPart ||
          types.includes('application/x-nanoblock-part') ||
          !types.includes('Files')
        ) {
          return;
        }
        e.preventDefault();
        setIsDraggingFile(true);
      }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={(e) => {
        setIsDraggingFile(false);
        const types = Array.from(e.dataTransfer?.types ?? []);
        if (draggingPart || types.includes('application/x-nanoblock-part')) {
          return;
        }
        const f = e.dataTransfer.files?.[0];
        if (f) {
          e.preventDefault();
          handleImportMeshFile(f);
        }
      }}
    >
      <HeaderBar
        stage={stage}
        onChangeStage={(next) => {
          setIsPlaying(false);
          if (next === 'convert' && (stage === 'model' || modelDirty)) {
            setStage('convert');
            runConversion();
            return;
          }
          setStage(next);
        }}
        modelName={displayModelName}
        hasBricks={bricks.length > 0}
        onImportMeshFile={handleImportMeshFile}
        onLoadSample={handleLoadSample}
        onSaveProject={() =>
          exportProjectJson(displayModelName, bricks, solverOptions.baseplate)
        }
        onLoadProjectFile={handleLoadProjectFile}
        onOpenCatalog={() => setCatalogOpen(true)}
      />

      <main className="workbench">
        <aside className="left-panel">
          {stage === 'model' && (
            <ModelEditorPanel
              mesh={sourceMesh}
              transformedMesh={transformedMesh}
              editState={editState}
              showWireframe={showWireframe}
              onChangeEditState={(updater) => {
                setModelDirty(true);
                setEditState(updater);
              }}
              onResetEditState={() => {
                setModelDirty(true);
                setEditState(
                  createDefaultModelEditState(
                    sourceMesh.materialSlots[0]?.colorHex ?? '#D7282F'
                  )
                );
              }}
              onToggleWireframe={() => setShowWireframe((w) => !w)}
            />
          )}

          {stage === 'convert' && (
            <ConvertPanel
              options={solverOptions}
              onChangeOptions={setSolverOptions}
              onReconvert={() => runConversion()}
              solveResult={solveResult}
              isConverting={isConverting}
              onGoToBrickEditor={() => setStage('brick')}
              onGoToAssembly={() => {
                setCurrentStepIndex(0);
                setStepDropProgress(0);
                setStage('assembly');
                setIsPlaying(true);
              }}
            />
          )}

          {stage === 'brick' && (
            <BrickEditorPanel
              bricks={bricks}
              maxLayerY={maxLayerY}
              sliceY={sliceY}
              onChangeSliceY={setSliceY}
              xrayMode={xrayMode}
              onToggleXray={() => setXrayMode((x) => !x)}
              tool={brickTool}
              onChangeTool={setBrickTool}
              activePartId={activePartId}
              onChangeActivePartId={(id) => {
                setActivePartId(id);
                if (brickTool === 'select' && selectedBrickId) {
                  handleUpdateBrick(selectedBrickId, { partId: id });
                } else {
                  setBrickTool('add');
                }
              }}
              activeColorId={activeColorId}
              onChangeActiveColorId={(id) => {
                setActiveColorId(id);
                if (brickTool === 'select' && selectedBrickId) {
                  handleUpdateBrick(selectedBrickId, { colorId: id });
                }
              }}
              activeRotation={activeRotation}
              onRotateActive={() => setActiveRotation((r) => ((r + 1) % 4) as Rotation90)}
              autoReplaceInterference={autoReplaceInterference}
              onToggleAutoReplace={() => setAutoReplaceInterference((v) => !v)}
              collisionCount={liveReport.collisionCount}
              copiedBrick={copiedBrick}
              selectedBrick={selectedBrick}
              onUpdateBrick={handleUpdateBrick}
              onMoveSelectedBrick={handleMoveSelectedBrick}
              onDeleteBrick={handleDeleteBrick}
              onCopySelectedBrick={handleCopySelectedBrick}
              onPasteBrick={handlePasteBrick}
              onPlaceCopiedBrick={handlePlaceCopiedBrick}
              onStartDragPart={setDraggingPart}
              onEndDragPart={() => setDraggingPart(null)}
              onDuplicateSelectedBrick={handleDuplicateSelectedBrick}
              onSplitSelectedBrick={handleSplitSelectedBrick}
              onResolveAllCollisions={handleResolveAllCollisions}
              onOptimizeCurrentLayer={handleOptimizeLayer}
              canUndo={pastHistory.length > 0}
              canRedo={futureHistory.length > 0}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onResetBricks={() => {
                if (solveResult) {
                  commitBricks(solveResult.bricks);
                  setSelectedBrickId(null);
                  showToast(t.app.toastResetBricks);
                }
              }}
            />
          )}

          {stage === 'assembly' && (
            <AssemblyPanel
              groupingMode={groupingMode}
              onChangeGroupingMode={(m) => {
                setIsPlaying(false);
                setGroupingMode(m);
                setCurrentStepIndex(0);
                setStepDropProgress(1);
              }}
              steps={assemblySteps}
              currentStepIndex={currentStepIndex}
              onChangeStepIndex={handleSelectStepIndex}
              isPlaying={isPlaying}
              onTogglePlay={() => {
                if (currentStepIndex >= assemblySteps.length - 1 && !isPlaying) {
                  setCurrentStepIndex(0);
                  setStepDropProgress(0);
                }
                setIsPlaying((p) => !p);
              }}
              playbackSpeed={playbackSpeed}
              onChangePlaybackSpeed={setPlaybackSpeed}
              showGhost={showGhost}
              onToggleShowGhost={() => setShowGhost((g) => !g)}
              ghostOpacity={ghostOpacity}
              onChangeGhostOpacity={setGhostOpacity}
              dimPrevious={dimPrevious}
              onToggleDimPrevious={() => setDimPrevious((d) => !d)}
              turntableActive={turntableActive}
              onToggleTurntable={() => setTurntableActive((t) => !t)}
              videoResolution={videoResolution}
              onChangeVideoResolution={setVideoResolution}
              isExportingVideo={isExportingVideo}
              videoProgress={videoProgress}
              videoStatus={videoStatus}
              onExportVideo={handleExportVideo}
              onCancelVideo={() => videoAbortRef.current?.abort()}
              onExportHtml={() =>
                exportHtmlInstructions(
                  displayModelName,
                  bricks,
                  assemblySteps,
                  liveBom,
                  solverOptions.baseplate,
                  locale
                )
              }
              onExportCsv={() => exportBomCsv(liveBom, displayModelName, locale)}
            />
          )}
        </aside>

        <section className="center-stage">
          <Viewport3D
            ref={viewportRef}
            stage={stage}
            transformedMesh={transformedMesh}
            cropBounds={editState.crop}
            showWireframe={showWireframe}
            bricks={bricks}
            baseplate={solverOptions.baseplate}
            report={liveReport}
            xrayMode={xrayMode}
            sliceY={sliceY}
            selectedBrickId={selectedBrickId}
            brickTool={brickTool}
            activePartId={activePartId}
            activeColorId={activeColorId}
            activeRotation={activeRotation}
            autoReplaceInterference={autoReplaceInterference}
            draggingPart={draggingPart}
            onSelectBrick={setSelectedBrickId}
            onAddBrick={handleAddBrick}
            onMoveBrickTo={handleMoveBrickTo}
            onDropBrick={handleDropBrick}
            onDropBrickInvalid={handleDropBrickInvalid}
            onEndDragPart={() => setDraggingPart(null)}
            onPaintBrick={handlePaintBrick}
            onEyedropperBrick={handleEyedropperBrick}
            onDeleteBrick={handleDeleteBrick}
            assemblySteps={assemblySteps}
            currentStepIndex={currentStepIndex}
            stepDropProgress={stepDropProgress}
            showGhost={showGhost}
            ghostOpacity={ghostOpacity}
            dimPrevious={dimPrevious}
            turntableActive={turntableActive}
          />

          {/* Floating Stage Guide Pill */}
          <div className="viewport-hud-pill">
            {stage === 'model' && t.app.hudModel}
            {stage === 'convert' && t.app.hudConvert}
            {stage === 'brick' && t.app.hudBrick}
            {stage === 'assembly' &&
              (assemblySteps[currentStepIndex]
                ? t.app.hudAssemblyStep(
                    currentStepIndex + 1,
                    assemblySteps.length,
                    assemblySteps[currentStepIndex].isBaseplate
                      ? t.app.hudAssemblyBaseplate
                      : t.app.hudAssemblyLayer(assemblySteps[currentStepIndex].layerY + 1)
                  )
                : t.app.hudAssemblyEmpty)}
          </div>
        </section>

        <BuildabilityAuditDrawer
          report={liveReport}
          bom={liveBom}
          recommendedBaseplate={solveResult?.recommendedBaseplate}
          onEnableRecommendedBaseplate={(bp: BaseplateOption) => {
            const nextOpts = { ...solverOptions, baseplate: bp };
            setSolverOptions(nextOpts);
            showToast(t.app.toastEnableBaseplate(bp));
          }}
          onHighlightBrickIds={(ids) => {
            if (ids.length > 0) {
              setSelectedBrickId(ids[0]);
              setXrayMode(true);
              setStage('brick');
            }
          }}
          onExportCsv={() => exportBomCsv(liveBom, displayModelName, locale)}
        />
      </main>

      <PartsCatalogModal open={catalogOpen} onClose={() => setCatalogOpen(false)} />

      {isDraggingFile && (
        <div className="drop-overlay">
          <div className="drop-box">
            <strong>{t.app.dropTitle}</strong>
            <span>{t.app.dropSub}</span>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'toast-error' : ''}`}>
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default App;
