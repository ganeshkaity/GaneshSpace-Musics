"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { Play, Pause, Heart, Plus, Trash2, ArrowUp, ArrowDown, Disc3, ListStart, Check } from 'lucide-react';
import { useMusicPlayer } from '../../../context/MusicPlayerContext';
import { formatDurationCompact } from '../../../lib/music/matchers';

export default function TrackRow({
  song,
  index,
  queueContext = null,
  useRadioQueue = false,
  showArtwork = true,
  onRemove = null,
  onMoveUp = null,
  onMoveDown = null,
}) {
  const {
    currentTrack,
    isPlaying,
    playSong,
    playSongNext,
    togglePlayPause,
    favoriteIds,
    toggleFavorite,
    openPlaylistPicker,
  } = useMusicPlayer();
  const [queuedNext, setQueuedNext] = useState(false);

  if (!song) return null;
  const isCurrent = currentTrack?.id === song.id;
  const isFav = favoriteIds.has(song.id);

  return (
    <div
      className={`group flex items-center justify-between gap-2 sm:gap-3 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl transition ${
        isCurrent
          ? 'bg-sky-500/15 border border-sky-400/30'
          : 'hover:bg-white/[0.05] border border-transparent'
      }`}
    >
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        <button
          type="button"
          onClick={() =>
            isCurrent
              ? togglePlayPause()
              : playSong(song, useRadioQueue ? null : queueContext, { useRadioQueue })
          }
          className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 text-[11px] sm:text-xs font-mono text-gray-400 hover:text-black hover:bg-sky-400 transition cursor-pointer"
          title={isCurrent && isPlaying ? 'Pause' : 'Play'}
        >
          {isCurrent && isPlaying ? (
            <Pause size={14} className="text-sky-400 group-hover:text-black" fill="currentColor" />
          ) : (
            <>
              <span className={isCurrent ? 'text-sky-400 font-bold group-hover:hidden' : 'group-hover:hidden'}>
                {index + 1}
              </span>
              <Play size={14} fill="currentColor" className="hidden group-hover:block ml-0.5" />
            </>
          )}
        </button>

        {showArtwork && (
          <Link
            href={`/musics/song/${encodeURIComponent(song.id)}`}
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg overflow-hidden bg-[#10141e] shrink-0 border border-white/5"
          >
            {song.image ? (
              <img src={song.image} alt={song.title} loading="lazy" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Disc3 size={18} className="text-sky-400/50" />
              </div>
            )}
          </Link>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Link
              href={`/musics/song/${encodeURIComponent(song.id)}`}
              className={`text-xs sm:text-sm font-bold truncate transition-colors ${
                isCurrent ? 'text-sky-400' : 'text-white hover:text-sky-300'
              }`}
            >
              {song.title}
            </Link>
            {song.isPreviewOnly && (
              <span className="px-1.5 py-0.2 rounded bg-amber-400/90 text-black text-[8px] font-black uppercase shrink-0">
                Preview
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-400 truncate">
            {song.primaryArtistsText}
            {song.albumName ? ` • ${song.albumName}` : ''}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
        {song.durationSec > 0 && (
          <span className="hidden sm:inline text-xs font-mono text-gray-500 mr-1">
            {formatDurationCompact(song.durationSec)}
          </span>
        )}
        <button
          type="button"
          onClick={() => {
            playSongNext(song);
            setQueuedNext(true);
            setTimeout(() => setQueuedNext(false), 1400);
          }}
          className={`p-1.5 rounded-full transition cursor-pointer ${
            queuedNext ? 'text-[#1ed760]' : 'text-gray-400 hover:text-[#1ed760]'
          }`}
          title={queuedNext ? 'Added to Play Next' : 'Play Next'}
          aria-label={`Play ${song.title} next`}
        >
          {queuedNext ? <Check size={15} /> : <ListStart size={15} />}
        </button>
        <button
          type="button"
          onClick={() => toggleFavorite(song)}
          className={`p-1.5 rounded-full transition cursor-pointer ${
            isFav ? 'text-rose-500' : 'text-gray-400 hover:text-white'
          }`}
          title="Favorite"
        >
          <Heart size={15} fill={isFav ? 'currentColor' : 'none'} />
        </button>
        <button
          type="button"
          onClick={() => openPlaylistPicker(song)}
          className="p-1.5 rounded-full text-gray-400 hover:text-sky-400 transition cursor-pointer"
          title="Add to Playlist"
        >
          <Plus size={16} />
        </button>
        {onMoveUp && (
          <button
            type="button"
            onClick={onMoveUp}
            className="p-1 rounded text-gray-400 hover:text-white cursor-pointer"
            title="Move Up"
          >
            <ArrowUp size={14} />
          </button>
        )}
        {onMoveDown && (
          <button
            type="button"
            onClick={onMoveDown}
            className="p-1 rounded text-gray-400 hover:text-white cursor-pointer"
            title="Move Down"
          >
            <ArrowDown size={14} />
          </button>
        )}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="p-1.5 rounded-full text-gray-500 hover:text-rose-400 cursor-pointer"
            title="Remove Track"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
