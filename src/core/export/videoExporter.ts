import { getPartById } from '../nanoblock/catalog';
import { getNanoColorById } from '../nanoblock/colors';
import { drawPartBadge } from '../render/brickGeometries';
import { AssemblyStep } from '../solver/types';
import { Locale } from '../../i18n/types';

export interface VideoRenderFrameArgs {
  stepIndex: number; // -1 for intro, steps.length for outro showcase
  dropProgress: number; // 0..1
  orbitYawOffset: number; // radians
  totalSteps: number;
}

export interface VideoExportOptions {
  modelName: string;
  steps: AssemblyStep[];
  totalBricks: number;
  width: number;
  height: number;
  fps: number;
  framesPerStep: number;
  turntableRotation: boolean;
  renderViewportFrame: (args: VideoRenderFrameArgs) => HTMLCanvasElement | null;
  onProgress: (progress: number, statusText: string) => void;
  abortSignal?: AbortSignal;
  locale?: Locale;
}

function chooseSupportedMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

function nextFrameTick(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Exports a crystal-clear HD assembly animation video with burned-in Japanese step instructions,
 * per-step visual part badges, progress bar, and 360-degree completed showcase.
 */
export async function exportAssemblyVideo(opts: VideoExportOptions): Promise<string> {
  const isEn = opts.locale === 'en';
  if (typeof MediaRecorder === 'undefined') {
    throw new Error(
      isEn
        ? 'Your browser does not support MediaRecorder video export.'
        : 'お使いのブラウザは MediaRecorder 動画出力に対応していません。'
    );
  }

  const { mimeType, ext } = chooseSupportedMimeType();
  const compCanvas = document.createElement('canvas');
  compCanvas.width = opts.width;
  compCanvas.height = opts.height;
  const ctx = compCanvas.getContext('2d');
  if (!ctx) {
    throw new Error(
      isEn ? 'Failed to initialize 2D canvas.' : '2Dキャンバスの初期化に失敗しました。'
    );
  }

  const stream = compCanvas.captureStream(opts.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: opts.width >= 1920 ? 8_000_000 : 4_500_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType }));
    };
    recorder.onerror = () => {
      reject(
        new Error(
          isEn ? 'An error occurred while encoding video.' : '動画エンコード中にエラーが発生しました。'
        )
      );
    };
  });

  recorder.start(200);

  const introFrames = Math.round(opts.fps * 0.9);
  const outroFrames = Math.round(opts.fps * 2.4);
  const totalStepFrames = opts.steps.length * opts.framesPerStep;
  const totalFrames = introFrames + totalStepFrames + outroFrames;
  const frameDelayMs = Math.max(12, Math.floor(1000 / opts.fps));
  let frameCursor = 0;

  const drawHudAndComposite = (
    srcCanvas: HTMLCanvasElement,
    stepIdx: number,
    phase: 'intro' | 'build' | 'outro'
  ) => {
    const W = opts.width;
    const H = opts.height;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, W, H);

    // Draw Three.js render fitted cleanly
    const srcAspect = srcCanvas.width / Math.max(1, srcCanvas.height);
    const dstAspect = W / H;
    let drawW = W;
    let drawH = H;
    let dx = 0;
    let dy = 0;
    if (srcAspect > dstAspect) {
      drawH = W / srcAspect;
      dy = (H - drawH) * 0.5;
    } else {
      drawW = H * srcAspect;
      dx = (W - drawW) * 0.5;
    }
    ctx.drawImage(srcCanvas, dx, dy, drawW, drawH);

    // Top Header Banner
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    drawRoundedRect(ctx, 24, 20, W - 48, 62, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${Math.round(W * 0.017)}px "Segoe UI", "Hiragino Sans", sans-serif`;
    ctx.fillText(`NanoBlockConverter — ${opts.modelName}`, 44, 57);

    const step = stepIdx >= 0 && stepIdx < opts.steps.length ? opts.steps[stepIdx] : null;
    ctx.textAlign = 'right';
    ctx.fillStyle = '#60a5fa';
    ctx.font = `700 ${Math.round(W * 0.016)}px "Segoe UI", "Hiragino Sans", sans-serif`;
    if (phase === 'intro') {
      ctx.fillText(
        isEn
          ? `${opts.totalBricks} Parts / ${opts.steps.length} Steps`
          : `全 ${opts.totalBricks} パーツ / ${opts.steps.length} ステップ`,
        W - 44,
        57
      );
    } else if (phase === 'outro') {
      ctx.fillStyle = '#34d399';
      ctx.fillText(
        isEn ? `Complete! (${opts.totalBricks} Parts)` : `完成！ (全 ${opts.totalBricks} パーツ)`,
        W - 44,
        57
      );
    } else if (step) {
      const layerLabel = step.isBaseplate
        ? isEn
          ? 'Baseplate'
          : '土台準備'
        : isEn
        ? `Layer ${step.layerY + 1}`
        : `第 ${step.layerY + 1} 段`;
      const cumText = isEn
        ? `Total ${step.cumulativeBricks} / ${opts.totalBricks} pcs`
        : `累計 ${step.cumulativeBricks} / ${opts.totalBricks} 個`;
      ctx.fillText(
        `STEP ${step.stepNumber} / ${opts.steps.length}   |   ${layerLabel}   |   ${cumText}`,
        W - 44,
        57
      );
    }
    ctx.restore();

    // Intro center badge
    if (phase === 'intro') {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      drawRoundedRect(ctx, W * 0.25, H * 0.4, W * 0.5, H * 0.2, 16);
      ctx.fill();
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.font = `800 ${Math.round(W * 0.025)}px "Segoe UI", "Hiragino Sans", sans-serif`;
      ctx.fillText(opts.modelName, W * 0.5, H * 0.49);
      ctx.fillStyle = '#93c5fd';
      ctx.font = `600 ${Math.round(W * 0.015)}px "Segoe UI", "Hiragino Sans", sans-serif`;
      ctx.fillText(
        isEn
          ? `Starting NanoBlock Assembly (${opts.totalBricks} parts)`
          : `ナノブロック組立アニメーション開始 (${opts.totalBricks}パーツ)`,
        W * 0.5,
        H * 0.55
      );
      ctx.restore();
    }

    // Current Step Parts Panel (bottom-left)
    if (phase === 'build' && step) {
      const items = step.partsSummary.slice(0, 4);
      const cardW = Math.round(W * 0.28);
      const cardH = 44 + items.length * 46;
      const cardX = 24;
      const cardY = H - cardH - 34;

      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#93c5fd';
      ctx.font = `700 ${Math.round(W * 0.012)}px "Segoe UI", "Hiragino Sans", sans-serif`;
      ctx.fillText(
        isEn ? 'Parts Used in This Step' : 'このステップで使うパーツ',
        cardX + 16,
        cardY + 26
      );

      items.forEach((item, idx) => {
        const iy = cardY + 38 + idx * 46;
        const col = getNanoColorById(item.colorId);
        const partName =
          item.partId === 'bp10x10'
            ? isEn
              ? 'Baseplate 10×10'
              : 'ベースプレート 10×10'
            : item.partId === 'bp20x20'
            ? isEn
              ? 'Baseplate 20×20'
              : 'ベースプレート 20×20'
            : isEn
            ? getPartById(item.partId).nameEn
            : getPartById(item.partId).nameJa;

        drawPartBadge(ctx, item.partId, col.hex, col.translucent, cardX + 12, iy, 40);

        ctx.fillStyle = '#f1f5f9';
        ctx.font = `600 ${Math.round(W * 0.0115)}px "Segoe UI", "Hiragino Sans", sans-serif`;
        ctx.fillText(partName, cardX + 60, iy + 18);

        ctx.fillStyle = '#94a3b8';
        ctx.font = `500 ${Math.round(W * 0.01)}px "Segoe UI", "Hiragino Sans", sans-serif`;
        ctx.fillText(isEn ? col.nameEn : col.nameJa, cardX + 60, iy + 35);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#fbbf24';
        ctx.font = `800 ${Math.round(W * 0.014)}px "Segoe UI", "Hiragino Sans", sans-serif`;
        ctx.fillText(`×${item.count}`, cardX + cardW - 16, iy + 27);
        ctx.textAlign = 'left';
      });
      ctx.restore();
    }

    // Bottom Progress Bar
    const ratio =
      phase === 'intro'
        ? 0
        : phase === 'outro'
        ? 1
        : (stepIdx + 1) / Math.max(1, opts.steps.length);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
    ctx.fillRect(24, H - 18, W - 48, 8);
    ctx.fillStyle = phase === 'outro' ? '#10b981' : '#3b82f6';
    ctx.fillRect(24, H - 18, (W - 48) * ratio, 8);
  };

  const cancelMsg = isEn
    ? 'Video export was cancelled.'
    : '動画書き出しがキャンセルされました。';

  try {
    // 1. Intro frames
    for (let f = 0; f < introFrames; f++) {
      if (opts.abortSignal?.aborted) throw new Error(cancelMsg);
      const src = opts.renderViewportFrame({
        stepIndex: -1,
        dropProgress: 1,
        orbitYawOffset: 0,
        totalSteps: opts.steps.length,
      });
      if (src) drawHudAndComposite(src, -1, 'intro');
      frameCursor++;
      opts.onProgress(
        frameCursor / totalFrames,
        isEn ? 'Rendering title frame...' : 'タイトルフレーム描画中...'
      );
      await nextFrameTick(frameDelayMs);
    }

    // 2. Step-by-step build frames
    for (let s = 0; s < opts.steps.length; s++) {
      for (let f = 0; f < opts.framesPerStep; f++) {
        if (opts.abortSignal?.aborted) throw new Error(cancelMsg);
        const t = opts.framesPerStep <= 1 ? 1 : f / (opts.framesPerStep - 1);
        // Smooth ease-out cubic drop
        const eased = 1 - Math.pow(1 - Math.min(1, t * 1.15), 3);
        const yaw = opts.turntableRotation
          ? (frameCursor / Math.max(1, totalFrames)) * Math.PI * 1.2
          : 0;
        const src = opts.renderViewportFrame({
          stepIndex: s,
          dropProgress: eased,
          orbitYawOffset: yaw,
          totalSteps: opts.steps.length,
        });
        if (src) drawHudAndComposite(src, s, 'build');
        frameCursor++;
        if (f === 0 || f === opts.framesPerStep - 1) {
          opts.onProgress(
            frameCursor / totalFrames,
            isEn
              ? `Recording STEP ${s + 1} / ${opts.steps.length}...`
              : `STEP ${s + 1} / ${opts.steps.length} を録画中...`
          );
        }
        await nextFrameTick(frameDelayMs);
      }
    }

    // 3. Outro 360 showcase spin
    const baseOutroYaw = opts.turntableRotation
      ? (frameCursor / Math.max(1, totalFrames)) * Math.PI * 1.2
      : 0;
    for (let f = 0; f < outroFrames; f++) {
      if (opts.abortSignal?.aborted) throw new Error(cancelMsg);
      const spin = (f / Math.max(1, outroFrames - 1)) * Math.PI * 2;
      const src = opts.renderViewportFrame({
        stepIndex: opts.steps.length,
        dropProgress: 1,
        orbitYawOffset: baseOutroYaw + spin,
        totalSteps: opts.steps.length,
      });
      if (src) drawHudAndComposite(src, opts.steps.length - 1, 'outro');
      frameCursor++;
      opts.onProgress(
        frameCursor / totalFrames,
        isEn
          ? 'Recording 360° finished preview...'
          : '完成モデル360°プレビュー録画中...'
      );
      await nextFrameTick(frameDelayMs);
    }
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
  }

  const blob = await stopPromise;
  const safeName = opts.modelName.replace(/[^\w\u3000-\u9FFF-]+/g, '_');
  const filename = `${safeName}_nanoblock_assembly.${ext}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);

  return filename;
}
