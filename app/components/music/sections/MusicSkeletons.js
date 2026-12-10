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
    <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4 md:pt-6 space-y-8">
      {/* Top Bar: Back + Home + Actions */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-lg bg-white/10 animate-pulse" />
          <div className="h-8 w-16 rounded-lg bg-white/10 animate-pulse" />
        </div>
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-lg bg-white/10 animate-pulse" />
          <div className="w-9 h-9 rounded-lg bg-white/10 animate-pulse" />
        </div>
      </div>

      {/* 2-Column Editorial Detail Layout (Cover/Meta Left | Open Tracklist Right) */}
      <div className="flex flex-col md:grid md:grid-cols-12 md:gap-10 gap-6 items-start">
        <div className="md:col-span-5 w-full space-y-5">
          <div className="flex justify-center md:justify-start">
            <div className="w-56 h-56 sm:w-64 sm:h-64 md:w-full md:max-w-[330px] aspect-square rounded-xl bg-white/10 animate-pulse" />
          </div>

          <div className="space-y-3">
            <div className="h-8 w-4/5 rounded-lg bg-white/15 animate-pulse" />
            <div className="flex items-center gap-2">
              <div className="w-5 h-5 rounded-full bg-[#1ed760]/30 animate-pulse" />
              <div className="h-3.5 w-40 rounded bg-white/10 animate-pulse" />
            </div>
            <div className="h-3 w-1/2 rounded bg-white/[0.07] animate-pulse" />
          </div>

          {/* Icon Toolbar Left + Green Play Circle Right */}
          <div className="flex items-center justify-between py-1">
            <div className="flex items-center gap-4">
              <div className="w-8 h-10 rounded-md bg-white/10 animate-pulse" />
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
            </div>
            <div className="flex items-center gap-4">
              <div className="w-6 h-6 rounded-md bg-white/10 animate-pulse" />
              <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-full bg-[#1ed760]/30 animate-pulse" />
            </div>
          </div>
        </div>

        <div className="md:col-span-7 w-full space-y-2.5">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={`det-sk-${idx}`} className="flex items-center gap-3.5 py-2 px-2">
              <div className="w-12 h-12 rounded-md bg-white/10 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2 min-w-0">
                <div className="h-3.5 w-3/5 rounded bg-white/10 animate-pulse" />
                <div className="h-2.5 w-2/5 rounded bg-white/[0.06] animate-pulse" />
              </div>
              <div className="w-8 h-3 rounded bg-white/[0.06] animate-pulse shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
