import React, { useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Check, Loader2, Shield } from "lucide-react";
import { CodeSentryLogo } from "../common/Logo";

function hasWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("webgl2"))
    );
  } catch {
    return false;
  }
}

class CanvasErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { failed: boolean }
> {
  constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function createShieldShape(scale = 1): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 1.35 * scale);
  s.lineTo(1.05 * scale, 0.92 * scale);
  s.lineTo(1.05 * scale, 0.05 * scale);
  s.bezierCurveTo(
    1.05 * scale,
    -0.68 * scale,
    0.55 * scale,
    -1.15 * scale,
    0,
    -1.4 * scale
  );
  s.bezierCurveTo(
    -0.55 * scale,
    -1.15 * scale,
    -1.05 * scale,
    -0.68 * scale,
    -1.05 * scale,
    0.05 * scale
  );
  s.lineTo(-1.05 * scale, 0.92 * scale);
  s.closePath();
  return s;
}

function ShieldMeshGroup({ reducedMotion }: { reducedMotion: boolean }) {
  const groupRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Mesh>(null);
  const scanLightRef = useRef<THREE.PointLight>(null);
  const scanBeamRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const shieldGeo = useMemo(() => {
    const shape = createShieldShape(0.85);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.22,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3,
    });
    geo.center();
    return geo;
  }, []);

  const rimGeo = useMemo(() => {
    const outer = createShieldShape(0.92);
    const inner = createShieldShape(0.84);
    outer.holes.push(inner);
    const geo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.26,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    geo.center();
    return geo;
  }, []);

  const particlePositions = useMemo(() => {
    const count = 56;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 1.6 + (i % 4) * 0.24;
      arr[i * 3] = Math.cos(angle) * radius;
      arr[i * 3 + 1] = ((i % 7) - 3) * 0.34;
      arr[i * 3 + 2] = Math.sin(angle) * radius;
    }
    return arr;
  }, []);

  useFrame((state, delta) => {
    if (reducedMotion) return;
    const t = state.clock.getElapsedTime();
    if (groupRef.current) {
      groupRef.current.rotation.y = -0.35 + Math.sin(t * 0.9) * 0.45;
      groupRef.current.position.y = Math.sin(t * 1.6) * 0.05;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z -= delta * 0.65;
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z += delta * 0.4;
    }
    const scanY = Math.sin(t * 2.2) * 0.95;
    if (scanLightRef.current) {
      scanLightRef.current.position.y = scanY;
      scanLightRef.current.position.x = Math.cos(t * 1.4) * 0.65;
    }
    if (scanBeamRef.current) {
      scanBeamRef.current.position.y = scanY;
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y -= delta * 0.25;
    }
  });

  return (
    <>
      <ambientLight intensity={0.75} />
      <directionalLight position={[3, 4, 5]} intensity={1.25} color="#e2e8f0" />
      <directionalLight position={[-3, -2, 3]} intensity={0.45} color="#60a5fa" />
      <pointLight
        ref={scanLightRef}
        position={[0, 0.5, 2.2]}
        intensity={2.2}
        distance={6}
        color="#60a5fa"
      />

      <group ref={groupRef} rotation={[0.08, -0.35, 0]}>
        {/* Main navy metallic shield */}
        <mesh geometry={shieldGeo}>
          <meshStandardMaterial
            color="#102a43"
            metalness={0.62}
            roughness={0.28}
          />
        </mesh>

        {/* Brushed steel-blue bevel rim */}
        <mesh geometry={rimGeo}>
          <meshStandardMaterial
            color="#3b82f6"
            metalness={0.75}
            roughness={0.22}
          />
        </mesh>

        {/* Code bracket bars < / > on front face */}
        <group position={[0, 0, 0.19]}>
          {/* Left bracket < */}
          <mesh position={[-0.36, 0.11, 0]} rotation={[0, 0, 0.72]}>
            <boxGeometry args={[0.26, 0.055, 0.04]} />
            <meshStandardMaterial color="#93c5fd" metalness={0.4} roughness={0.2} />
          </mesh>
          <mesh position={[-0.36, -0.05, 0]} rotation={[0, 0, -0.72]}>
            <boxGeometry args={[0.26, 0.055, 0.04]} />
            <meshStandardMaterial color="#93c5fd" metalness={0.4} roughness={0.2} />
          </mesh>

          {/* Center slash / */}
          <mesh position={[0, 0.03, 0]} rotation={[0, 0, -0.35]}>
            <boxGeometry args={[0.055, 0.44, 0.04]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.4} roughness={0.2} />
          </mesh>

          {/* Right bracket > */}
          <mesh position={[0.36, 0.11, 0]} rotation={[0, 0, -0.72]}>
            <boxGeometry args={[0.26, 0.055, 0.04]} />
            <meshStandardMaterial color="#93c5fd" metalness={0.4} roughness={0.2} />
          </mesh>
          <mesh position={[0.36, -0.05, 0]} rotation={[0, 0, 0.72]}>
            <boxGeometry args={[0.26, 0.055, 0.04]} />
            <meshStandardMaterial color="#93c5fd" metalness={0.4} roughness={0.2} />
          </mesh>
        </group>

        {/* Subtle horizontal scanning bar across shield */}
        <mesh ref={scanBeamRef} position={[0, 0, 0.24]}>
          <boxGeometry args={[1.65, 0.022, 0.015]} />
          <meshBasicMaterial color="#60a5fa" transparent opacity={0.65} />
        </mesh>
      </group>

      {/* Primary orbital analysis ring */}
      <mesh ref={ringRef} rotation={[Math.PI / 2.6, 0.22, 0]}>
        <torusGeometry args={[1.52, 0.022, 16, 72]} />
        <meshStandardMaterial
          color="#60a5fa"
          transparent
          opacity={0.6}
          metalness={0.6}
          roughness={0.3}
        />
      </mesh>

      {/* Secondary tilted telemetry ring */}
      <mesh ref={outerRingRef} rotation={[-Math.PI / 3.1, -0.35, 0]}>
        <torusGeometry args={[1.72, 0.014, 12, 72]} />
        <meshStandardMaterial
          color="#93c5fd"
          transparent
          opacity={0.32}
          metalness={0.5}
          roughness={0.35}
        />
      </mesh>

      {/* Subtle orbiting telemetry particles */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={particlePositions.length / 3}
            array={particlePositions}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial size={0.045} color="#93c5fd" transparent opacity={0.75} />
      </points>
    </>
  );
}

function CssFallbackShield({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative w-36 h-36 flex items-center justify-center">
      <div
        className={`absolute inset-2 rounded-full border border-blue-500/35 ${
          reducedMotion ? "" : "animate-spin"
        }`}
        style={{ animationDuration: "8s" }}
      />
      <div className="relative w-20 h-24 flex items-center justify-center rounded-xl bg-navy-900 border border-blue-500/50 shadow-lg">
        <CodeSentryLogo size={42} showText={false} />
      </div>
    </div>
  );
}

export function Shield3DVisual({
  size = 180,
  reducedMotion = false,
}: {
  size?: number;
  reducedMotion?: boolean;
}) {
  const [webglOk] = useState(() => hasWebGLSupport());

  if (!webglOk) {
    return <CssFallbackShield reducedMotion={reducedMotion} />;
  }

  return (
    <div style={{ width: size, height: size }} className="mx-auto">
      <CanvasErrorBoundary fallback={<CssFallbackShield reducedMotion={reducedMotion} />}>
        <Canvas
          camera={{ position: [0, 0, 4.3], fov: 42 }}
          dpr={[1, 1.75]}
          gl={{ alpha: true, antialias: true }}
        >
          <ShieldMeshGroup reducedMotion={reducedMotion} />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}

export function InitialLoadingScreen({
  message = "Preparing CodeSentry...",
  reducedMotion = false,
  fadingOut = false,
}: {
  message?: string;
  reducedMotion?: boolean;
  fadingOut?: boolean;
}) {
  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-50 dark:bg-navy-950 px-6 transition-opacity duration-300 ${
        fadingOut ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="w-full max-w-sm text-center space-y-5">
        <Shield3DVisual size={216} reducedMotion={reducedMotion} />
        <div className="flex justify-center">
          <CodeSentryLogo size={28} subtitle="Write Better. Build Safer." />
        </div>
        <div className="space-y-2.5">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {message}
          </p>
          <div className="h-1 w-52 mx-auto rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full w-2/5 rounded-full bg-navy-900 dark:bg-blue-400 ${
                reducedMotion ? "w-full opacity-60" : "cs-progress-bar"
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export const ANALYSIS_STAGES = [
  "Validating source code",
  "Detecting language & checks",
  "Running static & security analyzers",
  "Calculating complexity & metrics",
  "Preparing structured report",
] as const;

export function AnalysisProgressOverlay({
  open,
  activeStageIndex,
  filename,
  reducedMotion = false,
}: {
  open: boolean;
  activeStageIndex: number;
  filename: string;
  reducedMotion?: boolean;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[1px] p-4"
      role="status"
      aria-live="polite"
    >
      <div className="cs-panel w-full max-w-md p-6 shadow-2xl space-y-4">
        <div className="flex items-center gap-4">
          <div className="shrink-0">
            <Shield3DVisual size={96} reducedMotion={reducedMotion} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Static Analysis Active
            </div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
              {filename}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Analyzing code safely without executing submitted source.
            </p>
          </div>
        </div>

        {/* Honest indeterminate progress bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full w-2/3 rounded-full bg-navy-900 dark:bg-blue-500 ${
              reducedMotion ? "" : "animate-pulse"
            }`}
          />
        </div>

        <ul className="space-y-2 text-xs">
          {ANALYSIS_STAGES.map((stage, idx) => {
            const done = idx < activeStageIndex;
            const current = idx === activeStageIndex;
            return (
              <li
                key={stage}
                className={`flex items-center gap-2.5 ${
                  done
                    ? "text-emerald-700 dark:text-emerald-400"
                    : current
                    ? "text-slate-900 dark:text-slate-100 font-medium"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {done ? (
                  <Check className="w-3.5 h-3.5 shrink-0" />
                ) : current ? (
                  <Loader2
                    className={`w-3.5 h-3.5 shrink-0 text-blue-600 dark:text-blue-400 ${
                      reducedMotion ? "" : "animate-spin"
                    }`}
                  />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full border border-current shrink-0 opacity-40" />
                )}
                <span>{stage}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

export function MiniShieldSpinner({ label = "Loading..." }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
      <Shield className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 animate-pulse" />
      <span>{label}</span>
    </span>
  );
}
