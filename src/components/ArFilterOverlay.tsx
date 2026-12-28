import React, { useEffect, useRef } from 'react';
import type { ArFilterItem } from '../types';
import type { BeautySettings } from '../data/arFilters';
import { agoraService } from '../services/agoraService';

interface ArFilterOverlayProps {
  filter: ArFilterItem | null;
  beauty: BeautySettings;
  active: boolean;
  mirrored?: boolean;
  videoElRef?: React.RefObject<HTMLVideoElement | null>;
}

interface DetectedFaceBox {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

type BrowserFaceDetectorCtor = new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
  detect: (source: CanvasImageSource) => Promise<Array<{ boundingBox: DOMRectReadOnly }>>;
};

/**
 * Live AR & Beauty overlay rendered on a hardware-accelerated Canvas over the camera feed.
 * Uses native FaceDetector when supported by Chrome/Android WebView to anchor crowns, ears,
 * whiskers, glasses, and wings dynamically, with smooth interpolation and portrait fallback.
 */
export const ArFilterOverlay: React.FC<ArFilterOverlayProps> = ({
  filter,
  beauty,
  active,
  mirrored = true,
  videoElRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const smoothFaceRef = useRef<DetectedFaceBox>({ cx: 0.5, cy: 0.36, w: 0.38, h: 0.32 });
  const targetFaceRef = useRef<DetectedFaceBox>({ cx: 0.5, cy: 0.36, w: 0.38, h: 0.32 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;
    const overlayType = filter?.enabled ? filter.overlayType : 'none';
    const hasBeautyGlow = beauty.glow > 0 || beauty.smooth > 0;
    if (overlayType === 'none' && !hasBeautyGlow) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let disposed = false;
    let lastDetectAt = 0;
    let detecting = false;

    const FaceDetectorCtor = (window as unknown as { FaceDetector?: BrowserFaceDetectorCtor }).FaceDetector;
    let detector: InstanceType<BrowserFaceDetectorCtor> | null = null;
    if (FaceDetectorCtor && filter?.faceAnchored) {
      try {
        detector = new FaceDetectorCtor({ fastMode: true, maxDetectedFaces: 1 });
      } catch {
        detector = null;
      }
    }

    // Seed deterministic particles for snow, sparkles, confetti, stars, butterflies
    const particles = Array.from({ length: 34 }, (_, i) => ({
      x: ((i * 37) % 100) / 100,
      y: ((i * 53) % 100) / 100,
      speed: 0.08 + ((i * 19) % 100) / 500,
      size: 2.5 + (i % 6) * 1.4,
      phase: i * 0.7,
      hue: i % 3 === 0 ? '#38BDF8' : i % 3 === 1 ? '#A855F7' : '#FDE047',
    }));

    const drawSparkle = (x: number, y: number, r: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(r * 0.22, -r * 0.22, r, 0);
      ctx.quadraticCurveTo(r * 0.22, r * 0.22, 0, r);
      ctx.quadraticCurveTo(-r * 0.22, r * 0.22, -r, 0);
      ctx.quadraticCurveTo(-r * 0.22, -r * 0.22, 0, -r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawHeart = (x: number, y: number, s: number, color: string, alpha: number) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, s * 0.35);
      ctx.bezierCurveTo(s, -s * 0.35, s * 0.55, -s * 1.15, 0, -s * 0.4);
      ctx.bezierCurveTo(-s * 0.55, -s * 1.15, -s, -s * 0.35, 0, s * 0.35);
      ctx.fill();
      ctx.restore();
    };

    const drawRoyalCrown = (cx: number, topY: number, span: number, t: number) => {
      const half = span * 0.46;
      const h = span * 0.34;
      const grad = ctx.createLinearGradient(cx - half, topY - h, cx + half, topY);
      grad.addColorStop(0, '#FDE68A');
      grad.addColorStop(0.5, '#F59E0B');
      grad.addColorStop(1, '#D97706');

      ctx.save();
      ctx.shadowColor = 'rgba(250, 204, 21, 0.75)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = grad;
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - half, topY);
      ctx.lineTo(cx - half * 1.08, topY - h * 0.85);
      ctx.lineTo(cx - half * 0.45, topY - h * 0.36);
      ctx.lineTo(cx, topY - h * 1.2);
      ctx.lineTo(cx + half * 0.45, topY - h * 0.36);
      ctx.lineTo(cx + half * 1.08, topY - h * 0.85);
      ctx.lineTo(cx + half, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Jewels
      const jewels = [
        { x: cx - half * 0.52, y: topY - h * 0.16, c: '#38BDF8' },
        { x: cx, y: topY - h * 0.25, c: '#C084FC' },
        { x: cx + half * 0.52, y: topY - h * 0.16, c: '#38BDF8' },
      ];
      jewels.forEach((j, idx) => {
        ctx.fillStyle = j.c;
        ctx.beginPath();
        ctx.arc(j.x, j.y, Math.max(4, span * 0.036), 0, Math.PI * 2);
        ctx.fill();
        drawSparkle(j.x, j.y - h * 0.55, 6 + Math.sin(t * 4 + idx) * 2.5, '#FFFFFF', 0.85);
      });
      ctx.restore();
    };

    const drawEars = (
      cx: number,
      cy: number,
      span: number,
      kind: 'puppy' | 'cat' | 'bunny' | 'fox',
      t: number
    ) => {
      const wobble = Math.sin(t * 2.2) * 0.04;
      const topY = cy - span * 0.52;
      const leftX = cx - span * 0.34;
      const rightX = cx + span * 0.34;

      if (kind === 'puppy') {
        [-1, 1].forEach((dir) => {
          const ex = dir < 0 ? leftX - span * 0.06 : rightX + span * 0.06;
          ctx.save();
          ctx.translate(ex, topY + span * 0.18);
          ctx.rotate(dir * (0.42 + wobble));
          ctx.fillStyle = '#92400E';
          ctx.strokeStyle = '#FCD34D';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(0, span * 0.18, span * 0.16, span * 0.31, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        });
        // Puppy nose
        ctx.save();
        ctx.fillStyle = '#1E1B4B';
        ctx.beginPath();
        ctx.ellipse(cx, cy + span * 0.09, span * 0.085, span * 0.058, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.ellipse(cx, cy + span * 0.18, span * 0.055, span * 0.065 + Math.abs(Math.sin(t * 3)) * 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return;
      }

      if (kind === 'bunny') {
        [-1, 1].forEach((dir) => {
          const ex = dir < 0 ? leftX + span * 0.08 : rightX - span * 0.08;
          ctx.save();
          ctx.translate(ex, topY + span * 0.02);
          ctx.rotate(dir * (0.14 + wobble));
          ctx.fillStyle = '#FFFFFF';
          ctx.shadowColor = 'rgba(244, 114, 182, 0.7)';
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.ellipse(0, -span * 0.25, span * 0.11, span * 0.32, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#F9A8D4';
          ctx.beginPath();
          ctx.ellipse(0, -span * 0.23, span * 0.06, span * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
        return;
      }

      // Cat or Fox pointed ears
      const outerColor = kind === 'cat' ? '#1E1B4B' : '#7C3AED';
      const innerColor = kind === 'cat' ? '#E879F9' : '#38BDF8';
      [-1, 1].forEach((dir) => {
        const bx = dir < 0 ? leftX : rightX;
        ctx.save();
        ctx.translate(bx, topY + span * 0.08);
        ctx.rotate(dir * (0.18 + wobble));
        ctx.fillStyle = outerColor;
        ctx.strokeStyle = innerColor;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = innerColor;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(-span * 0.14, 0);
        ctx.lineTo(0, -span * 0.34);
        ctx.lineTo(span * 0.14, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = innerColor;
        ctx.beginPath();
        ctx.moveTo(-span * 0.07, -span * 0.04);
        ctx.lineTo(0, -span * 0.23);
        ctx.lineTo(span * 0.07, -span * 0.04);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
      if (kind === 'cat') {
        ctx.save();
        ctx.strokeStyle = 'rgba(232, 121, 249, 0.9)';
        ctx.lineWidth = 2;
        [-1, 1].forEach((dir) => {
          [-1, 0, 1].forEach((row) => {
            ctx.beginPath();
            ctx.moveTo(cx + dir * span * 0.12, cy + span * 0.1 + row * 6);
            ctx.lineTo(cx + dir * span * 0.36, cy + span * 0.08 + row * 12);
            ctx.stroke();
          });
        });
        ctx.fillStyle = '#E879F9';
        ctx.beginPath();
        ctx.arc(cx, cy + span * 0.08, span * 0.045, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    const renderFrame = (nowMs: number) => {
      if (disposed) return;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.round(rect.width * dpr));
      const targetH = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const w = canvas.width;
      const h = canvas.height;
      const t = nowMs / 1000;
      ctx.clearRect(0, 0, w, h);

      // Periodic native FaceDetector query (throttled ~120ms)
      if (detector && !detecting && nowMs - lastDetectAt > 120) {
        const videoEl = videoElRef?.current || agoraService.getActiveLiveVideoElement();
        if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
          detecting = true;
          lastDetectAt = nowMs;
          detector
            .detect(videoEl)
            .then((faces) => {
              if (faces && faces.length > 0 && faces[0].boundingBox) {
                const bb = faces[0].boundingBox;
                const vw = videoEl.videoWidth;
                const vh = videoEl.videoHeight;
                const rawCx = (bb.x + bb.width / 2) / vw;
                targetFaceRef.current = {
                  cx: mirrored ? 1 - rawCx : rawCx,
                  cy: (bb.y + bb.height / 2) / vh,
                  w: bb.width / vw,
                  h: bb.height / vh,
                };
              }
            })
            .catch(() => {})
            .finally(() => {
              detecting = false;
            });
        }
      }

      // Smooth LERP toward target face box
      const sf = smoothFaceRef.current;
      const tf = targetFaceRef.current;
      sf.cx += (tf.cx - sf.cx) * 0.22;
      sf.cy += (tf.cy - sf.cy) * 0.22;
      sf.w += (tf.w - sf.w) * 0.22;
      sf.h += (tf.h - sf.h) * 0.22;

      const fx = sf.cx * w;
      const fy = sf.cy * h;
      const fSpan = Math.max(Math.min(w, h) * 0.36, sf.w * w);

      // Subtle Beauty Glow radial aura when beauty sliders are raised
      if (beauty.glow > 0 || beauty.smooth > 0) {
        const bAlpha = Math.min(0.24, (beauty.glow / 100) * 0.18 + (beauty.smooth / 100) * 0.08);
        const bg = ctx.createRadialGradient(fx, fy, fSpan * 0.1, fx, fy, Math.max(w, h) * 0.65);
        bg.addColorStop(0, `rgba(255, 240, 250, ${bAlpha})`);
        bg.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);
      }

      switch (overlayType) {
        case 'puppy':
          drawEars(fx, fy, fSpan, 'puppy', t);
          break;
        case 'cat':
          drawEars(fx, fy, fSpan, 'cat', t);
          break;
        case 'bunny':
          drawEars(fx, fy, fSpan, 'bunny', t);
          break;
        case 'animal_ears':
          drawEars(fx, fy, fSpan, 'fox', t);
          break;
        case 'royal_crown':
          drawRoyalCrown(fx, fy - fSpan * 0.44, fSpan * 1.15, t);
          break;
        case 'funny_face': {
          // Neon shutter glasses
          const gw = fSpan * 0.72;
          const gh = fSpan * 0.22;
          const gy = fy - fSpan * 0.08;
          ctx.save();
          ctx.translate(fx, gy);
          ctx.rotate(Math.sin(t * 2.5) * 0.05);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = Math.max(3, fSpan * 0.025);
          ctx.shadowColor = '#A855F7';
          ctx.shadowBlur = 16;
          ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.beginPath();
          ctx.roundRect(-gw / 2, -gh / 2, gw * 0.44, gh, 10);
          ctx.roundRect(gw * 0.06, -gh / 2, gw * 0.44, gh, 10);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-gw * 0.06, 0);
          ctx.lineTo(gw * 0.06, 0);
          ctx.stroke();
          ctx.restore();
          drawHeart(fx - fSpan * 0.36, fy + fSpan * 0.14, fSpan * 0.075, '#F472B6', 0.85);
          drawHeart(fx + fSpan * 0.36, fy + fSpan * 0.14, fSpan * 0.075, '#38BDF8', 0.85);
          break;
        }
        case 'cartoon_face': {
          // Comic pop starburst border
          ctx.save();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 6 * dpr;
          ctx.strokeRect(10 * dpr, 10 * dpr, w - 20 * dpr, h - 20 * dpr);
          ctx.strokeStyle = '#EC4899';
          ctx.lineWidth = 3 * dpr;
          ctx.setLineDash([12 * dpr, 8 * dpr]);
          ctx.strokeRect(18 * dpr, 18 * dpr, w - 36 * dpr, h - 36 * dpr);
          ctx.setLineDash([]);
          drawSparkle(fx - fSpan * 0.42, fy - fSpan * 0.45, 16 * dpr, '#FDE047', 0.95);
          drawSparkle(fx + fSpan * 0.45, fy - fSpan * 0.25, 12 * dpr, '#38BDF8', 0.9);
          ctx.restore();
          break;
        }
        case 'butterfly': {
          for (let i = 0; i < 6; i++) {
            const ang = t * 1.1 + (i * Math.PI * 2) / 6;
            const bx = fx + Math.cos(ang) * fSpan * 0.62;
            const by = fy - fSpan * 0.22 + Math.sin(ang * 1.4) * fSpan * 0.28;
            const wing = Math.abs(Math.sin(t * 9 + i)) * 10 * dpr + 5 * dpr;
            ctx.save();
            ctx.translate(bx, by);
            ctx.fillStyle = i % 2 === 0 ? 'rgba(56,189,248,0.88)' : 'rgba(217,70,239,0.88)';
            ctx.shadowColor = i % 2 === 0 ? '#38BDF8' : '#D946EF';
            ctx.shadowBlur = 12;
            ctx.beginPath();
            ctx.ellipse(-wing * 0.55, 0, wing, wing * 0.62, -0.35, 0, Math.PI * 2);
            ctx.ellipse(wing * 0.55, 0, wing, wing * 0.62, 0.35, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
          break;
        }
        case 'angel_wings': {
          // Halo + feathered neon wings
          ctx.save();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = Math.max(3, 4.5 * dpr);
          ctx.shadowColor = '#FDE047';
          ctx.shadowBlur = 22;
          ctx.beginPath();
          ctx.ellipse(fx, fy - fSpan * 0.58 + Math.sin(t * 2) * 5, fSpan * 0.34, fSpan * 0.085, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          [-1, 1].forEach((dir) => {
            ctx.save();
            ctx.translate(fx + dir * fSpan * 0.38, fy + fSpan * 0.12);
            ctx.rotate(dir * (Math.sin(t * 2.2) * 0.07));
            ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 2;
            ctx.shadowColor = '#818CF8';
            ctx.shadowBlur = 18;
            for (let f = 0; f < 3; f++) {
              ctx.beginPath();
              ctx.ellipse(
                dir * fSpan * (0.28 + f * 0.08),
                -f * fSpan * 0.14,
                fSpan * (0.34 - f * 0.04),
                fSpan * 0.11,
                dir * (-0.35 - f * 0.18),
                0,
                Math.PI * 2
              );
              ctx.fill();
              ctx.stroke();
            }
            ctx.restore();
          });
          break;
        }
        case 'galaxy_glow':
        case 'fantasy_aura': {
          const g = ctx.createRadialGradient(fx, fy, fSpan * 0.25, fx, fy, Math.max(w, h) * 0.68);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.55, overlayType === 'galaxy_glow' ? 'rgba(59,130,246,0.22)' : 'rgba(124,58,237,0.24)');
          g.addColorStop(1, overlayType === 'galaxy_glow' ? 'rgba(147,51,234,0.48)' : 'rgba(6,182,212,0.4)');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
          particles.slice(0, 18).forEach((p, idx) => {
            const px = ((p.x + t * p.speed * 0.15) % 1) * w;
            const py = ((p.y + Math.sin(t + p.phase) * 0.03 + 1) % 1) * h;
            drawSparkle(px, py, (p.size + Math.sin(t * 3 + idx) * 2) * dpr, p.hue, 0.78);
          });
          break;
        }
        case 'magic_sparkles': {
          particles.forEach((p, idx) => {
            const px = p.x * w + Math.sin(t * 1.4 + p.phase) * 14 * dpr;
            const py = p.y * h + Math.cos(t * 1.1 + p.phase) * 10 * dpr;
            const alpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.8 + idx));
            drawSparkle(px, py, p.size * 1.8 * dpr, idx % 2 === 0 ? '#FFFFFF' : p.hue, alpha);
          });
          break;
        }
        case 'neon_energy':
        case 'neon': {
          ctx.save();
          const r = Math.min(w, h) * 0.44;
          const borderGrad = ctx.createLinearGradient(0, 0, w, h);
          borderGrad.addColorStop(0, '#38BDF8');
          borderGrad.addColorStop(0.5, '#A855F7');
          borderGrad.addColorStop(1, '#22D3EE');
          ctx.strokeStyle = borderGrad;
          ctx.lineWidth = 6 * dpr;
          ctx.shadowColor = '#A855F7';
          ctx.shadowBlur = 24;
          ctx.strokeRect(4 * dpr, 4 * dpr, w - 8 * dpr, h - 8 * dpr);
          // Energy pulse arc
          ctx.beginPath();
          ctx.arc(fx, fy, r * (0.72 + Math.sin(t * 4) * 0.05), t * 2, t * 2 + Math.PI * 0.85);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3 * dpr;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(fx, fy, r * (0.78 + Math.cos(t * 3.5) * 0.05), -t * 1.7, -t * 1.7 + Math.PI * 0.7);
          ctx.strokeStyle = '#C084FC';
          ctx.stroke();
          ctx.restore();
          break;
        }
        case 'soft_lighting':
        case 'natural_glow':
        case 'color_lighting':
        case 'studio_lighting':
        case 'cinematic_lighting': {
          const rim = ctx.createRadialGradient(w * 0.5, h * 0.38, Math.min(w, h) * 0.25, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          if (overlayType === 'color_lighting') {
            const leftWash = ctx.createLinearGradient(0, 0, w, h);
            leftWash.addColorStop(0, 'rgba(34, 211, 238, 0.24)');
            leftWash.addColorStop(0.5, 'rgba(0,0,0,0)');
            leftWash.addColorStop(1, 'rgba(168, 85, 247, 0.26)');
            ctx.fillStyle = leftWash;
            ctx.fillRect(0, 0, w, h);
          } else if (overlayType === 'cinematic_lighting') {
            const dual = ctx.createLinearGradient(0, 0, w, 0);
            dual.addColorStop(0, 'rgba(14, 165, 233, 0.24)');
            dual.addColorStop(0.5, 'rgba(0,0,0,0)');
            dual.addColorStop(1, 'rgba(249, 115, 22, 0.2)');
            ctx.fillStyle = dual;
            ctx.fillRect(0, 0, w, h);
          } else if (overlayType === 'studio_lighting') {
            rim.addColorStop(0, 'rgba(255,255,255,0.12)');
            rim.addColorStop(1, 'rgba(147,197,253,0.18)');
            ctx.fillStyle = rim;
            ctx.fillRect(0, 0, w, h);
          } else {
            rim.addColorStop(0, overlayType === 'natural_glow' ? 'rgba(254,243,199,0.18)' : 'rgba(224,242,254,0.2)');
            rim.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = rim;
            ctx.fillRect(0, 0, w, h);
          }
          break;
        }
        case 'winter': {
          const frost = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.3, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          frost.addColorStop(0, 'rgba(186,230,253,0)');
          frost.addColorStop(1, 'rgba(125,211,252,0.34)');
          ctx.fillStyle = frost;
          ctx.fillRect(0, 0, w, h);
          particles.forEach((p) => {
            const py = ((p.y + t * (p.speed * 1.4)) % 1) * h;
            const px = (p.x * w + Math.sin(t * 1.6 + p.phase) * 18 * dpr + w) % w;
            ctx.fillStyle = 'rgba(255,255,255,0.86)';
            ctx.beginPath();
            ctx.arc(px, py, p.size * dpr * 0.85, 0, Math.PI * 2);
            ctx.fill();
          });
          break;
        }
        case 'summer': {
          const sun = ctx.createRadialGradient(w * 0.88, h * 0.12, 8 * dpr, w * 0.88, h * 0.12, Math.max(w, h) * 0.65);
          sun.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
          sun.addColorStop(0.45, 'rgba(251, 146, 60, 0.16)');
          sun.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sun;
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case 'eid': {
          // Crescent moon & golden hanging lanterns
          ctx.save();
          ctx.fillStyle = '#FDE047';
          ctx.shadowColor = '#F59E0B';
          ctx.shadowBlur = 22;
          const mx = w * 0.82;
          const my = h * 0.16;
          ctx.beginPath();
          ctx.arc(mx, my, 24 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'destination-out';
          ctx.beginPath();
          ctx.arc(mx + 10 * dpr, my - 5 * dpr, 20 * dpr, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          ctx.restore();
          [0.18, 0.88].forEach((lx, idx) => {
            const sx = lx * w + Math.sin(t * 1.4 + idx) * 5 * dpr;
            const sy = h * 0.22;
            ctx.save();
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 1.5 * dpr;
            ctx.beginPath();
            ctx.moveTo(sx, 0);
            ctx.lineTo(sx, sy);
            ctx.stroke();
            ctx.fillStyle = '#F59E0B';
            ctx.shadowColor = '#FDE047';
            ctx.shadowBlur = 16;
            ctx.beginPath();
            ctx.roundRect(sx - 9 * dpr, sy, 18 * dpr, 24 * dpr, 6 * dpr);
            ctx.fill();
            ctx.restore();
          });
          particles.slice(0, 14).forEach((p, idx) => {
            drawSparkle(p.x * w, (p.y * 0.55) * h, (4 + Math.sin(t * 3 + idx) * 2) * dpr, '#FDE047', 0.85);
          });
          break;
        }
        case 'new_year': {
          // Animated radial firework bursts
          [
            { cx: w * 0.22, cy: h * 0.2, offset: 0, color: '#38BDF8' },
            { cx: w * 0.78, cy: h * 0.22, offset: 0.7, color: '#FDE047' },
            { cx: w * 0.5, cy: h * 0.14, offset: 1.4, color: '#C084FC' },
          ].forEach((fw) => {
            const phase = (t * 0.8 + fw.offset) % 1;
            const radius = phase * 62 * dpr;
            const alpha = Math.max(0, 1 - phase);
            for (let k = 0; k < 12; k++) {
              const a = (k * Math.PI * 2) / 12;
              drawSparkle(fw.cx + Math.cos(a) * radius, fw.cy + Math.sin(a) * radius, 4 * dpr, fw.color, alpha);
            }
          });
          break;
        }
        case 'birthday': {
          // Party crown + falling confetti
          drawRoyalCrown(fx, fy - fSpan * 0.44, fSpan * 0.85, t);
          particles.forEach((p) => {
            const py = ((p.y + t * (p.speed * 1.9)) % 1) * h;
            const px = (p.x * w + Math.sin(t * 2 + p.phase) * 16 * dpr + w) % w;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(t * 3 + p.phase);
            ctx.fillStyle = p.hue;
            ctx.fillRect(-4 * dpr, -2 * dpr, 8 * dpr, 4 * dpr);
            ctx.restore();
          });
          break;
        }
        case 'background_blur': {
          const vg = ctx.createRadialGradient(fx, fy, fSpan * 0.52, fx, fy, Math.max(w, h) * 0.65);
          vg.addColorStop(0, 'rgba(0,0,0,0)');
          vg.addColorStop(1, 'rgba(15, 23, 42, 0.52)');
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case 'vintage': {
          const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
          vg.addColorStop(0, 'rgba(120, 53, 15, 0)');
          vg.addColorStop(1, 'rgba(41, 20, 5, 0.55)');
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case 'bw': {
          const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.7);
          vg.addColorStop(0, 'rgba(0,0,0,0)');
          vg.addColorStop(1, 'rgba(0,0,0,0.42)');
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case 'color_effects': {
          const lg = ctx.createLinearGradient(0, 0, w, h);
          lg.addColorStop(0, `rgba(56, 189, 248, ${0.14 + Math.sin(t) * 0.06})`);
          lg.addColorStop(1, `rgba(236, 72, 153, ${0.16 + Math.cos(t) * 0.06})`);
          ctx.fillStyle = lg;
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case 'cinematic': {
          const barH = Math.round(h * 0.09);
          ctx.fillStyle = 'rgba(0, 0, 0, 0.88)';
          ctx.fillRect(0, 0, w, barH);
          ctx.fillRect(0, h - barH, w, barH);
          break;
        }
        default:
          break;
      }

      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
    };
  }, [active, filter, beauty.glow, beauty.smooth, mirrored, videoElRef]);

  if (!active) return null;
  const isBgBlur = filter?.enabled && filter.overlayType === 'background_blur';

  return (
    <div className="absolute inset-0 z-[5] pointer-events-none overflow-hidden">
      {isBgBlur && (
        <div
          className="absolute inset-0 backdrop-blur-[6px]"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 46% 42% at 50% 38%, transparent 55%, black 100%)',
            maskImage:
              'radial-gradient(ellipse 46% 42% at 50% 38%, transparent 55%, black 100%)',
          }}
        />
      )}
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
