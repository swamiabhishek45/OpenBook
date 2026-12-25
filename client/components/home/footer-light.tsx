"use client";

import { useEffect, useRef } from "react";

const word = "OpenBook";
const width = 1200;
const height = 590;

export function FooterLight() {
  const scene = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = scene.current!;
    const canvas = root.querySelector("canvas")!;
    const fallbackWordmark = root.querySelector<SVGTextElement>("[data-wordmark]")!;
    const lamp = root.querySelector<SVGSVGElement>("[data-lamp]")!;
    const cord = root.querySelector<SVGPathElement>("[data-cord]")!;
    const context = canvas.getContext("2d");
    if (!context) return;
    const ctx = context;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const handle = root.querySelector("div")!;
    let frame = 0;
    let previous = 0;
    let position = 0;
    let velocity = 0;
    let stretch = 0;
    let verticalVelocity = 0;
    let trail = 0;
    let trailVelocity = 0;
    let drag: { id: number; x: number; y: number } | null = null;

    function layout() {
      const scale = Math.min(Math.max(devicePixelRatio, 1.5), 2) * root.clientWidth / width;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      const family = getComputedStyle(root).fontFamily;
      ctx.font = `240px ${family}`;
      ctx.letterSpacing = "-10px";
      const size = 240 * 920 / ctx.measureText(word).width;
      ctx.font = `${size}px ${family}`;
      ctx.letterSpacing = `${-size / 24}px`;
      const left = (width - ctx.measureText(word).width) / 2;
      return Array.from(word, (letter, i) => ({
        letter,
        x: left + ctx.measureText(word.slice(0, i)).width,
        half: ctx.measureText(letter).width / 2,
      }));
    }

    let letters = layout();
    function drawCord() {
      const x = 600 + position;
      const y = 198 + stretch;
      // Let the middle of the cord lag behind a change in direction.
      const bend = 215 * Math.tanh((trail - position) / 215);
      const cx = 600 + position / 2 + bend;
      const cy = (40 + y) / 2;
      const angle = -Math.atan2(x - cx, y - cy);
      const zoom = root.clientWidth < 600 ? 1.35 : 1;
      // End at the socket and keep the bulb aligned with the curve's tangent.
      const endX = x + 40 * zoom * Math.sin(angle);
      const endY = y - 40 * zoom * Math.cos(angle);
      cord.setAttribute("d", `M600 40 Q${cx} ${cy} ${endX} ${endY}`);
      lamp.style.transform = `translate(${x / 12}%, ${100 * y / height}%) rotate(${angle}rad) scale(${zoom})`;
    }

    function draw() {
      const x = 600 + position;
      const y = 198 + stretch;
      drawCord();
      handle.style.left = `${100 * x / width}%`;
      handle.style.top = `${100 * y / height}%`;
      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1.45, 1);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 420);
      glow.addColorStop(0, "#ffdb8ec9");
      glow.addColorStop(0.18, "#e6ad535c");
      glow.addColorStop(0.55, "#b58a4426");
      glow.addColorStop(1, "#b58a4400");
      ctx.fillStyle = glow;
      ctx.fillRect(-420, -420, 840, 840);
      ctx.restore();
      // Project each glyph away from the light, fading the far end of its trail.
      ctx.fillStyle = "#0b0b0d";
      for (const glyph of letters) {
        const direction = Math.atan2(glyph.x + glyph.half - x, 380 - y);
        const dx = Math.sin(direction);
        const dy = Math.cos(direction);
        for (let d = 220; d > 0; d -= 2) {
          ctx.globalAlpha = Math.min(1, ((224 - d) / 145) ** 3);
          ctx.fillText(glyph.letter, glyph.x + dx * d, 422 + dy * d);
        }
      }
      ctx.globalAlpha = 1;
      const light = ctx.createRadialGradient(x, y, 40, x, y, 650);
      light.addColorStop(0, "#fff9e8");
      light.addColorStop(0.3, "#e8c58c");
      light.addColorStop(0.72, "#987d57");
      light.addColorStop(1, "#514b43");
      ctx.fillStyle = light;
      for (const glyph of letters) ctx.fillText(glyph.letter, glyph.x, 422);
      fallbackWordmark.style.visibility = "hidden";
    }

    function animate() {
      if (frame) return;
      previous = performance.now();
      frame = requestAnimationFrame(tick);
    }

    function tick(time: number) {
      frame = 0;
      const dt = Math.max(0, Math.min((time - previous) / 1000, 0.032));
      previous = time;
      if (!drag) {
        velocity -= (position * 100 + velocity * 10) * dt;
        verticalVelocity -= (stretch * 100 + verticalVelocity * 10) * dt;
        position += velocity * dt;
        stretch += verticalVelocity * dt;
      }

      trailVelocity += ((position - trail) * 100 - trailVelocity * 10) * dt;
      trail += trailVelocity * dt;
      const settled = Math.hypot(position - trail, trailVelocity) < 0.1;
      if (drag && settled) {
        trail = position;
        trailVelocity = 0;
        drawCord();
        return;
      }
      if (!drag && settled && Math.hypot(position, velocity, stretch, verticalVelocity) < 0.1) {
        reset();
        return;
      }
      // The glow and lettering only need repainting when the bulb moves.
      if (drag) drawCord();
      else draw();
      frame = requestAnimationFrame(tick);
    }

    function reset() {
      cancelAnimationFrame(frame);
      frame = trail = trailVelocity = 0;
      drag = null;
      position = stretch = velocity = verticalVelocity = 0;
      draw();
    }

    function grab(event: PointerEvent) {
      if (drag || !event.isPrimary || event.button !== 0 || !(event.buttons & 1)) return;
      velocity = verticalVelocity = 0;
      handle.setPointerCapture(event.pointerId);
      const scale = width / root.clientWidth;
      drag = {
        id: event.pointerId,
        x: event.clientX * scale - position,
        y: event.clientY * scale - stretch,
      };
    }

    function move(event: PointerEvent) {
      if (event.pointerId !== drag?.id) return;
      if (!(event.buttons & 1) || !handle.hasPointerCapture(event.pointerId)) {
        release(event);
        return;
      }
      const scale = width / root.clientWidth;
      position = Math.max(-300, Math.min(300, event.clientX * scale - drag.x));
      stretch = Math.max(-75, Math.min(145, event.clientY * scale - drag.y));
      if (reduced.matches) trail = position;
      else animate();
      draw();
    }

    function release(event: PointerEvent) {
      if (event.pointerId !== drag?.id) return;
      drag = null;
      if (handle.hasPointerCapture(event.pointerId)) {
        handle.releasePointerCapture(event.pointerId);
      }
      if (reduced.matches) return reset();
      animate();
    }

    const resize = () => {
      if (!root.clientWidth) return;
      letters = layout();
      draw();
    };
    resize();
    const sizes = new ResizeObserver(resize);
    sizes.observe(root);
    document.fonts.addEventListener("loadingdone", resize);
    reduced.addEventListener("change", reset);
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerdown", grab);
    handle.addEventListener("pointerup", release);
    handle.addEventListener("pointercancel", release);
    handle.addEventListener("lostpointercapture", release);
    window.addEventListener("blur", reset);
    return () => {
      cancelAnimationFrame(frame);
      fallbackWordmark.style.visibility = "";
      sizes.disconnect();
      document.fonts.removeEventListener("loadingdone", resize);
      reduced.removeEventListener("change", reset);
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerdown", grab);
      handle.removeEventListener("pointerup", release);
      handle.removeEventListener("pointercancel", release);
      handle.removeEventListener("lostpointercapture", release);
      window.removeEventListener("blur", reset);
    };
  }, []);

  return (
    <div ref={scene} aria-hidden="true" className="relative mx-auto aspect-[1200/590] w-full select-none font-serif">
      <canvas className="absolute inset-0 size-full [mask-image:linear-gradient(transparent,black_30%,black_86%,transparent)]" />
      <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 1200 590">
        <path data-cord="" d="M600 40V158" fill="none" stroke="#f6efe780" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
        <text data-wordmark="" x="600" y="422" textAnchor="middle" textLength="920" lengthAdjust="spacingAndGlyphs" fontSize="240" fill="#e8c58c">
          {word}
        </text>
      </svg>
      <svg data-lamp="" className="pointer-events-none absolute inset-0 size-full origin-top-left [transform:translate(50%,33.56%)]" viewBox="0 0 1200 590" overflow="visible">
        <defs>
          <radialGradient id="bulb" cx="38%" cy="32%" r="70%">
            <stop stopColor="#fffef4" />
            <stop offset=".68" stopColor="#ffe9a9" />
            <stop offset="1" stopColor="#ebb453" />
          </radialGradient>
        </defs>
        <rect x="-12" y="-43" width="24" height="20" rx="6" fill="#514739" stroke="#e6c994" />
        <path d="M-11 -38h22m-22 5h22" stroke="#c3ab83" strokeWidth="2" />
        <circle r="32" fill="url(#bulb)" stroke="#fff2c0" strokeWidth="2" />
        <path d="M-9 -5v6m18 -6v6" stroke="#49361d" strokeWidth="5" strokeLinecap="round" />
        <path d="M-5 8q5 5 10 0" fill="none" stroke="#49361d" strokeWidth="3" strokeLinecap="round" />
      </svg>
      <div className="absolute top-[33.56%] left-1/2 aspect-square w-[6%] min-w-11 -translate-1/2 cursor-grab touch-none rounded-full active:cursor-grabbing" />
    </div>
  );
}
