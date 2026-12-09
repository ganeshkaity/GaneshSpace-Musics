"use client";

import React from 'react';

export function MusicCardSkeletonItem() {
  return (
    <div className="w-[158px] sm:w-[180px] shrink-0 rounded-xl bg-[#181818] border border-white/[0.04] p-3 space-y-3">
      <div className="aspect-square w-full rounded-lg bg-white/10 animate-pulse" />
      <div className="space-y-2">
        <div className="h-3.5 w-4/5 rounded bg-white/10 animate-pulse" />
        <div className="h-2.5 w-3/5 rounded bg-white/5 animate-pulse" />
      </div>
      <div className="pt-2 border-t border-white/[0.06] flex justify-between">
        <div className="h-2.5 w-8 rounded bg-white/5 animate-pulse" />
        <div className="h-2.5 w-10 rounded bg-white/5 animate-pulse" />
      </div>
    </div>
  );
}

export function MusicArtistSkeletonItem() {
  return (
    <div className="w-[124px] sm:w-[144px] shrink-0 flex flex-col items-center gap-2.5 p-2">
      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white/10 animate-pulse" />
      <div className="h-3 w-20 rounded bg-white/10 animate-pulse" />
      <div className="h-2 w-12 rounded bg-white/5 animate-pulse" />
    </div>
  );
}

export function MusicCarouselSkeleton({ count = 6 }) {
  return (
    <div className="flex gap-3 sm:gap-4 overflow-hidden pb-2">
      {Array.from({ length: count }).map((_, idx) => (
        <MusicCardSkeletonItem key={idx} />
      ))}
    </div>
  );
}

export function MusicArtistRowSkeleton({ count = 8 }) {
  return (
    <div className="flex gap-4 overflow-hidden pb-2">
      {Array.from({ length: count }).map((_, idx) => (
        <MusicArtistSkeletonItem key={idx} />
      ))}
    </div>
  );
}

export function MusicDetailSkeleton() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row gap-6 items-start">
        <div className="w-56 h-56 sm:w-64 sm:h-64 rounded-3xl bg-white/10 animate-pulse shrink-0" />
        <div className="flex-1 space-y-4 w-full pt-2">
          <div className="h-4 w-24 rounded-full bg-sky-500/20 animate-pulse" />
          <div className="h-9 w-2/3 rounded-xl bg-white/10 animate-pulse" />
          <div className="h-4 w-1/3 rounded bg-white/10 animate-pulse" />
          <div className="flex gap-3 pt-2">
            <div className="h-11 w-32 rounded-full bg-sky-500/20 animate-pulse" />
            <div className="h-11 w-32 rounded-full bg-white/10 animate-pulse" />
          </div>
        </div>
      </div>
      <MusicCarouselSkeleton count={6} />
    </div>
  );
}
