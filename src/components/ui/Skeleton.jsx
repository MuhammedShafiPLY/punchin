import React from 'react';

export function SkeletonCard() {
  return (
    <div className="bg-[#151515] border border-[#292929] rounded-xl p-4 animate-pulse space-y-3">
      <div className="h-3 w-24 bg-[#1C1C1C] rounded"></div>
      <div className="h-7 w-16 bg-[#1C1C1C] rounded"></div>
      <div className="h-2.5 w-32 bg-[#1C1C1C] rounded"></div>
    </div>
  );
}

export function SkeletonTable({ rows = 6, cols = 7 }) {
  return (
    <div className="bg-[#151515] border border-[#292929] rounded-xl overflow-hidden animate-pulse">
      <div className="h-11 bg-[#1C1C1C] border-b border-[#292929]"></div>
      <div className="divide-y divide-[#292929]">
        {Array.from({ length: rows }).map((_, r) => (
          <div key={r} className="flex items-center gap-4 px-4 py-3">
            {Array.from({ length: cols }).map((__, c) => (
              <div key={c} className="h-3.5 flex-1 bg-[#1C1C1C] rounded"></div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
