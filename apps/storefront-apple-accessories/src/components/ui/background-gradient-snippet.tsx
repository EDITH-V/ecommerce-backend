import React from 'react';

export interface BackgroundGradientProps {
  variant?: 'aurora' | 'grid';
}

export function BackgroundGradient({ variant = 'aurora' }: BackgroundGradientProps) {
  if (variant === 'grid') {
    return (
      <div className="fixed inset-0 -z-10 bg-neutral-900" aria-hidden="true">
        <div className="absolute inset-0 bg-[radial-gradient(circle_560px_at_50%_200px,#38bdf8,transparent)] opacity-35" />
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#38bdf820_1px,transparent_1px),linear-gradient(to_bottom,#38bdf820_1px,transparent_1px)] bg-[size:18px_18px]" />
      </div>
    );
  }

  return (
    <div className="fixed inset-0 -z-10 bg-neutral-950" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_40%_-10%,rgba(16,185,129,0.3),transparent)]" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_70%_at_60%_120%,rgba(239,68,68,0.25),transparent)]" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,#ffffff08_1px,transparent_1px),linear-gradient(to_bottom,#ffffff08_1px,transparent_1px)] bg-[size:28px_28px]" />
    </div>
  );
}

export default BackgroundGradient;
