
import React, { useEffect, useRef } from 'react';
import { SessionStatus } from '../types';

interface VisualizerProps {
  status: SessionStatus;
}

const Visualizer: React.FC<VisualizerProps> = ({ status }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;
    let frame = 0;

    const render = () => {
      frame++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;
      const baseRadius = 140;

      // Draw atmospheric glow
      const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 200);
      if (status === SessionStatus.ACTIVE) {
        gradient.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        gradient.addColorStop(0, 'rgba(50, 50, 50, 0.03)');
        gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      if (status === SessionStatus.ACTIVE || status === SessionStatus.CONNECTING) {
        // Draw multiple oscillating rings
        for (let i = 0; i < 3; i++) {
          const radius = baseRadius + Math.sin(frame * 0.02 + i) * 10;
          ctx.beginPath();
          ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 / (i + 1)})`;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Particle effects on the rings
          const particles = 4;
          for (let p = 0; p < particles; p++) {
            const angle = (frame * 0.01 + (p * Math.PI * 2) / particles) + i;
            const px = centerX + Math.cos(angle) * radius;
            const py = centerY + Math.sin(angle) * radius;
            ctx.beginPath();
            ctx.arc(px, py, 1, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
            ctx.fill();
          }
        }

        // Pulse core
        const coreRadius = 110 + Math.sin(frame * 0.05) * 5;
        const coreGrad = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, coreRadius);
        coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.02)');
        coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Subtle idle pulse
        ctx.beginPath();
        ctx.arc(centerX, centerY, baseRadius, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctx.setLineDash([5, 15]);
        ctx.stroke();
      }

      animationId = requestAnimationFrame(render);
    };

    render();
    return () => cancelAnimationFrame(animationId);
  }, [status]);

  return (
    <canvas 
      ref={canvasRef} 
      width={500} 
      height={500} 
      className="w-full h-full opacity-60 pointer-events-none"
    />
  );
};

export default Visualizer;
