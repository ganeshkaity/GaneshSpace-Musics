"use client";

import React from 'react';

export function AdminRowsSkeleton({ rows = 6, showRank = false }) {
  return (
    <div className="divide-y divide-white/10" role="status" aria-busy="true">
      <span className="sr-only">Loading admin records...</span>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={`adm-row-sk-${idx}`} className="py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            {showRank && <div className="w-5 h-3.5 rounded bg-white/10 animate-pulse shrink-0" />}
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-48 sm:w-64 max-w-full rounded bg-white/15 animate-pulse" />
              <div className="h-2.5 w-32 sm:w-44 max-w-full rounded bg-white/[0.06] animate-pulse" />
            </div>
          </div>
          <div className="space-y-1.5 text-right shrink-0">
            <div className="h-3.5 w-16 rounded bg-[#1ed760]/25 animate-pulse ml-auto" />
            <div className="h-2.5 w-12 rounded bg-white/[0.06] animate-pulse ml-auto" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminRouteSkeleton({ pathname = '/admin' }) {
  const clean = String(pathname || '/admin').toLowerCase();
  const isDashboard = clean === '/admin' || clean === '/admin/' || clean.startsWith('/admin/dashboard');
  const isTrends = clean.startsWith('/admin/todays-trend');

  return (
    <div className="min-h-screen bg-[#0b0b0b] text-neutral-100 flex flex-col" role="status" aria-busy="true">
      <span className="sr-only">Loading GaneshSpace Admin...</span>

      {/* Sticky Top Header & Navigation Strip Skeleton matching AdminShell */}
      <header className="sticky top-0 z-30 bg-[#0b0b0b] border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-6 h-6 rounded-full bg-[#1ed760]/25 animate-pulse shrink-0" />
            <div className="h-4 w-36 rounded bg-white/15 animate-pulse" />
            <div className="hidden sm:block h-3 w-36 rounded bg-white/[0.07] animate-pulse" />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="h-3.5 w-12 rounded bg-white/10 animate-pulse" />
            <div className="h-3.5 w-14 rounded bg-white/10 animate-pulse" />
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center gap-6 border-t border-white/5 py-3 overflow-hidden">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div
              key={`adm-tab-sk-${idx}`}
              className={`h-3.5 w-20 rounded animate-pulse shrink-0 ${
                idx === 0 ? 'bg-[#1ed760]/30' : 'bg-white/10'
              }`}
            />
          ))}
        </div>
      </header>

      {/* Main Editorial Admin Content Skeleton */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 mb-6 border-b border-white/10">
          <div className="space-y-2">
            <div className="h-7 w-52 rounded bg-white/15 animate-pulse" />
            <div className="h-3.5 w-72 max-w-full rounded bg-white/[0.07] animate-pulse" />
          </div>
          <div className="h-8 w-24 rounded bg-white/10 animate-pulse shrink-0" />
        </div>

        {isDashboard ? (
          <>
            {/* 5-Column Flat KPI Row Skeleton */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-6 gap-x-6 pb-7 border-b border-white/10">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div key={`kpi-sk-${idx}`} className="space-y-2">
                  <div className="h-2.5 w-20 rounded bg-white/10 animate-pulse" />
                  <div
                    className={`h-8 w-20 rounded animate-pulse ${
                      idx === 1 ? 'bg-[#1ed760]/25' : 'bg-white/15'
                    }`}
                  />
                  <div className="h-2.5 w-28 rounded bg-white/[0.06] animate-pulse" />
                </div>
              ))}
            </section>

            {/* Two-Column Tables Skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-10 py-7">
              <div>
                <div className="pb-3 border-b border-white/10 flex items-center justify-between">
                  <div className="h-4 w-36 rounded bg-white/15 animate-pulse" />
                  <div className="h-3 w-20 rounded bg-[#1ed760]/25 animate-pulse" />
                </div>
                <AdminRowsSkeleton rows={5} showRank />
              </div>
              <div>
                <div className="pb-3 border-b border-white/10 flex items-center justify-between">
                  <div className="h-4 w-40 rounded bg-white/15 animate-pulse" />
                  <div className="h-3 w-24 rounded bg-[#1ed760]/25 animate-pulse" />
                </div>
                <AdminRowsSkeleton rows={5} />
              </div>
            </div>
          </>
        ) : isTrends ? (
          <>
            <section className="grid grid-cols-2 sm:grid-cols-4 gap-6 py-6 border-b border-white/10">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={`trend-kpi-sk-${idx}`} className="space-y-2">
                  <div className="h-2.5 w-24 rounded bg-white/10 animate-pulse" />
                  <div
                    className={`h-8 w-24 rounded animate-pulse ${
                      idx === 0 ? 'bg-[#1ed760]/25' : 'bg-white/15'
                    }`}
                  />
                </div>
              ))}
            </section>
            <section className="py-6">
              <div className="h-4 w-44 rounded bg-white/15 animate-pulse mb-4" />
              <AdminRowsSkeleton rows={8} showRank />
            </section>
          </>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
              <div className="h-9 w-full sm:w-80 rounded bg-white/[0.08] animate-pulse" />
              <div className="flex items-center gap-3 overflow-hidden">
                {Array.from({ length: 4 }).map((_, idx) => (
                  <div key={`f-sk-${idx}`} className="h-4 w-16 rounded bg-white/10 animate-pulse shrink-0" />
                ))}
              </div>
            </div>
            <AdminRowsSkeleton rows={8} />
          </div>
        )}
      </main>
    </div>
  );
}
