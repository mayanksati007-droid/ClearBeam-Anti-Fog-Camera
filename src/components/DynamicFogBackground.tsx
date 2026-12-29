import {useEffect, useRef} from 'react';

interface DynamicFogBackgroundProps {
  /** Visual density of drifting fog clouds and particles */
  intensity?: 'high' | 'subtle';
}

interface MistParticle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

export function DynamicFogBackground({intensity = 'high'}: DynamicFogBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const puffCount = intensity === 'high' ? 16 : 10;
    const speckCount = intensity === 'high' ? 38 : 22;

    // Soft drifting volumetric fog puffs
    const puffs: MistParticle[] = Array.from({length: puffCount}, (_, i) => ({
      x: ((i * 197) % 100) / 100 * width,
      y: (0.12 + ((i * 61) % 82) / 100) * height,
      radius: 170 + (i % 5) * 65,
      vx: (i % 2 === 0 ? 1 : -1) * (0.16 + (i % 4) * 0.06),
      vy: (i % 3 === 0 ? -1 : 1) * 0.03,
      alpha: (intensity === 'high' ? 0.07 : 0.04) + (i % 3) * 0.018,
      phase: i * 1.1,
    }));

    // Fine glowing atmospheric moisture particles
    const specks: MistParticle[] = Array.from({length: speckCount}, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      radius: 1 + (i % 4) * 0.85,
      vx: 0.08 + Math.random() * 0.18,
      vy: -0.06 - Math.random() * 0.14,
      alpha: (intensity === 'high' ? 0.16 : 0.1) + Math.random() * 0.25,
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let time = 0;

    const drawFrame = () => {
      time += 0.01;
      ctx.clearRect(0, 0, width, height);

      const isDark = document.documentElement.classList.contains('dark');

      // Render volumetric fog clouds
      for (const p of puffs) {
        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy + Math.sin(time + p.phase) * 0.05;
          if (p.x - p.radius > width) p.x = -p.radius;
          if (p.x + p.radius < 0) p.x = width + p.radius;
          if (p.y < -p.radius * 0.5) p.y = height + p.radius * 0.3;
          if (p.y > height + p.radius * 0.5) p.y = -p.radius * 0.3;
        }

        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
        if (isDark) {
          grad.addColorStop(0, `rgba(148, 206, 255, ${p.alpha})`);
          grad.addColorStop(0.55, `rgba(56, 130, 198, ${p.alpha * 0.4})`);
          grad.addColorStop(1, 'rgba(10, 28, 52, 0)');
        } else {
          grad.addColorStop(0, `rgba(255, 255, 255, ${p.alpha * 3.1})`);
          grad.addColorStop(0.55, `rgba(186, 224, 253, ${p.alpha * 1.4})`);
          grad.addColorStop(1, 'rgba(219, 234, 254, 0)');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // Render delicate glowing mist particles
      for (const s of specks) {
        if (!prefersReducedMotion) {
          s.x += s.vx + Math.sin(time * 1.4 + s.phase) * 0.1;
          s.y += s.vy;
          if (s.x > width + 10) s.x = -10;
          if (s.y < -10) s.y = height + 10;
        }
        const twinkle = 0.65 + 0.35 * Math.sin(time * 2.2 + s.phase);
        ctx.fillStyle = isDark
          ? `rgba(186, 230, 253, ${s.alpha * twinkle})`
          : `rgba(255, 255, 255, ${s.alpha * twinkle * 1.4})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', handleVisibility);
    drawFrame();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [intensity]);

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden bg-[#DCE8F6] dark:bg-[#040B16]"
      aria-hidden="true"
    >
      {/* Atmospheric midnight-navy / cool daylight base gradients */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_15%,rgba(191,219,254,0.75),transparent_70%)] dark:bg-[radial-gradient(ellipse_85%_60%_at_50%_12%,rgba(23,78,136,0.52),transparent_72%)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_65%_55%_at_80%_80%,rgba(125,211,252,0.35),transparent_65%)] dark:bg-[radial-gradient(ellipse_70%_55%_at_82%_78%,rgba(14,116,144,0.28),transparent_68%)]" />

      {/* Compositor-animated drifting fog banks */}
      <div className="animate-fog-slow absolute -left-[15%] top-[8%] h-[42vh] w-[130vw] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.65)_0%,rgba(186,230,253,0.18)_48%,transparent_75%)] blur-[48px] dark:bg-[radial-gradient(ellipse_at_center,rgba(125,211,252,0.16)_0%,rgba(30,88,150,0.09)_50%,transparent_76%)]" />
      <div className="animate-fog-reverse absolute -right-[20%] top-[42%] h-[48vh] w-[135vw] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.62)_0%,rgba(147,197,253,0.16)_48%,transparent_76%)] blur-[56px] dark:bg-[radial-gradient(ellipse_at_center,rgba(186,230,253,0.13)_0%,rgba(14,74,126,0.1)_48%,transparent_76%)]" />
      <div className="animate-fog-band absolute -left-[10%] bottom-[-6%] h-[36vh] w-[120vw] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.58)_0%,rgba(186,230,253,0.15)_45%,transparent_75%)] blur-[44px] dark:bg-[radial-gradient(ellipse_at_center,rgba(125,211,252,0.14)_0%,rgba(12,48,88,0.08)_50%,transparent_75%)]" />

      {/* Soft live mist & moisture particles canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
