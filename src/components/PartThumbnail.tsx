import React, { useEffect, useRef } from 'react';
import { drawPartBadge } from '../core/render/brickGeometries';

interface PartThumbnailProps {
  partId: string;
  colorHex: string;
  translucent?: boolean;
  size?: number;
}

export const PartThumbnail: React.FC<PartThumbnailProps> = ({
  partId,
  colorHex,
  translucent = false,
  size = 38,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    drawPartBadge(ctx, partId, colorHex, translucent, 0, 0, size);
  }, [partId, colorHex, translucent, size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size, display: 'block', flexShrink: 0 }}
    />
  );
};
