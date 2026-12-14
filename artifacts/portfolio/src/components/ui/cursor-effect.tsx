import { useEffect, useRef, useState } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";

export function CursorEffect() {
  const cursorX = useMotionValue(-200);
  const cursorY = useMotionValue(-200);
  const [clicked, setClicked] = useState(false);
  const [isVisible, setIsVisible] = useState(false);

  // Smooth spring for the large glow orb (lags behind)
  const springConfig = { damping: 28, stiffness: 180 };
  const glowX = useSpring(cursorX, springConfig);
  const glowY = useSpring(cursorY, springConfig);

  // Slower spring for trail orb
  const trailConfig = { damping: 40, stiffness: 90 };
  const trailX = useSpring(cursorX, trailConfig);
  const trailY = useSpring(cursorY, trailConfig);

  useEffect(() => {
    // Only show on non-touch devices
    if (window.matchMedia("(pointer: coarse)").matches) return;

    const move = (e: MouseEvent) => {
      cursorX.set(e.clientX);
      cursorY.set(e.clientY);
      if (!isVisible) setIsVisible(true);
    };

    const down = () => setClicked(true);
    const up = () => setClicked(false);
    const leave = () => setIsVisible(false);
    const enter = () => setIsVisible(true);

    window.addEventListener("mousemove", move);
    window.addEventListener("mousedown", down);
    window.addEventListener("mouseup", up);
    document.addEventListener("mouseleave", leave);
    document.addEventListener("mouseenter", enter);

    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mousedown", down);
      window.removeEventListener("mouseup", up);
      document.removeEventListener("mouseleave", leave);
      document.removeEventListener("mouseenter", enter);
    };
  }, [cursorX, cursorY, isVisible]);

  if (!isVisible) return null;

  return (
    <>
      {/* Large glow orb — follows with spring lag */}
      <motion.div
        className="pointer-events-none fixed z-[9999] rounded-full mix-blend-screen"
        style={{
          x: glowX,
          y: glowY,
          translateX: "-50%",
          translateY: "-50%",
          width: clicked ? 180 : 320,
          height: clicked ? 180 : 320,
          background:
            "radial-gradient(circle, rgba(241,90,36,0.18) 0%, rgba(201,71,28,0.10) 40%, transparent 70%)",
          filter: "blur(8px)",
          transition: "width 0.3s ease, height 0.3s ease",
        }}
      />

      {/* Medium trail orb */}
      <motion.div
        className="pointer-events-none fixed z-[9999] rounded-full mix-blend-screen"
        style={{
          x: trailX,
          y: trailY,
          translateX: "-50%",
          translateY: "-50%",
          width: 80,
          height: 80,
          background:
            "radial-gradient(circle, rgba(241,90,36,0.14) 0%, transparent 70%)",
          filter: "blur(4px)",
        }}
      />

      {/* Small sharp dot */}
      <motion.div
        className="pointer-events-none fixed z-[9999] rounded-full"
        style={{
          x: cursorX,
          y: cursorY,
          translateX: "-50%",
          translateY: "-50%",
          width: clicked ? 6 : 8,
          height: clicked ? 6 : 8,
          background: "rgba(241,90,36,0.95)",
          boxShadow: "0 0 8px 2px rgba(241,90,36,0.55)",
          transition: "width 0.15s ease, height 0.15s ease",
        }}
      />

      {/* Ring around dot */}
      <motion.div
        className="pointer-events-none fixed z-[9999] rounded-full border border-primary/40"
        style={{
          x: cursorX,
          y: cursorY,
          translateX: "-50%",
          translateY: "-50%",
          width: clicked ? 24 : 36,
          height: clicked ? 24 : 36,
          transition: "width 0.2s ease, height 0.2s ease",
        }}
      />
    </>
  );
}
