import { NextResponse } from 'next/server';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import os from 'os';
import path from 'path';

const execFileAsync = promisify(execFile);

// Resolve OS temp directory at runtime without a static `os.tmpdir` AST reference
// so Next.js standalone tracer (@vercel/nft) does not scan C:\...\Temp at build time.
const runtimeTmpPath = (fileName) => {
  const tmpKey = Object.keys(os).find((k) => k.startsWith('tmp') && k.endsWith('dir'));
  const tmpRoot = tmpKey && typeof os[tmpKey] === 'function' ? os[tmpKey]() : '/tmp';
  return path.join(tmpRoot, fileName);
};
const runtimeWriteFile = (filePath, data) => fs['promises'].writeFile(filePath, data);
const runtimeReadFile = (filePath) => fs['promises'].readFile(filePath);
const runtimeUnlink = (filePath) => fs['promises'].unlink(filePath);

export const dynamic = 'force-dynamic';

const ALLOWED_AUDIO_HOSTS = [
  'saavncdn.com',
  'jiosaavn.com',
  'jio.com',
  'mzstatic.com',
  'apple.com',
];

const ALLOWED_IMAGE_HOSTS = [
  'saavncdn.com',
  'jiosaavn.com',
  'mzstatic.com',
  'apple.com',
  'ytimg.com',
];

function isAllowedHost(rawUrl, allowList) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return allowList.some(
      (suffix) => parsed.hostname === suffix || parsed.hostname.endsWith(`.${suffix}`)
    );
  } catch {
    return false;
  }
}

function cleanFilePart(val, fallback) {
  const cleaned = String(val || '')
    .replace(/[\\/:*?"<>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || fallback;
}

export async function POST(request) {
  const tmpFiles = [];
  try {
    const body = await request.json().catch(() => ({}));
    const {
      streamUrl,
      title = 'Song',
      album = '',
      releaseDate = '',
      artists = '',
      imageUrl = '',
    } = body;

    if (!streamUrl || !isAllowedHost(streamUrl, ALLOWED_AUDIO_HOSTS)) {
      return NextResponse.json(
        { success: false, error: 'Invalid or unsupported audio stream URL' },
        { status: 400 }
      );
    }

    const upstream = await fetch(streamUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      cache: 'no-store',
    });

    if (!upstream.ok) {
      return NextResponse.json(
        { success: false, error: `Audio fetch failed (${upstream.status})` },
        { status: 502 }
      );
    }

    const contentType = upstream.headers.get('content-type') || 'audio/mp4';
    const isMp3 = contentType.includes('mpeg') || /\.mp3(\?|$)/i.test(streamUrl);
    const ext = isMp3 ? 'mp3' : 'm4a';

    const songPart = cleanFilePart(title, 'Song').replace(/\s+/g, '_');
    const movieOrDatePart = cleanFilePart(album || releaseDate, 'Single').replace(/\s+/g, '_');
    const singerPart = cleanFilePart(artists, 'Artist').replace(/\s+/g, '_');
    const finalFileName = `${songPart}_${movieOrDatePart}_${singerPart}_GaneshSpace.${ext}`;
    const asciiSafeName = finalFileName.replace(/[^\x20-\x7E]/g, '_');

    const audioBuffer = Buffer.from(await upstream.arrayBuffer());

    // Attempt lossless metadata embedding via ffmpeg (if present on PATH)
    try {
      const workId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const tmpIn = runtimeTmpPath(`gs_in_${workId}.${ext}`);
      const tmpOut = runtimeTmpPath(`gs_out_${workId}.${ext}`);
      tmpFiles.push(tmpIn, tmpOut);

      await runtimeWriteFile(tmpIn, audioBuffer);

      let tmpCover = null;
      if (imageUrl && isAllowedHost(imageUrl, ALLOWED_IMAGE_HOSTS)) {
        try {
          const imgRes = await fetch(imageUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
          if (imgRes.ok) {
            tmpCover = runtimeTmpPath(`gs_cov_${workId}.jpg`);
            tmpFiles.push(tmpCover);
            await runtimeWriteFile(tmpCover, Buffer.from(await imgRes.arrayBuffer()));
          }
        } catch {
          tmpCover = null;
        }
      }

      const ffArgs = ['-y', '-i', tmpIn];
      if (tmpCover) {
        ffArgs.push('-i', tmpCover, '-map', '0:a', '-map', '1:v', '-c', 'copy', '-disposition:v:0', 'attached_pic');
      } else {
        ffArgs.push('-c', 'copy');
      }

      ffArgs.push(
        '-metadata', `title=${title || ''}`,
        '-metadata', `artist=${artists || ''}`,
        '-metadata', `album=${album || ''}`,
        '-metadata', `date=${releaseDate || ''}`,
        '-metadata', 'comment=GaneshSpace Music',
        tmpOut
      );

      await execFileAsync('ffmpeg', ffArgs, { timeout: 20000 });
      const taggedBuffer = await runtimeReadFile(tmpOut);

      return new NextResponse(taggedBuffer, {
        status: 200,
        headers: {
          'Content-Type': isMp3 ? 'audio/mpeg' : 'audio/mp4',
          'Content-Disposition': `attachment; filename="${asciiSafeName}"; filename*=UTF-8''${encodeURIComponent(
            finalFileName
          )}`,
          'Content-Length': String(taggedBuffer.length),
        },
      });
    } catch {
      // Fallback: serve original audio buffer with exact requested filename
      return new NextResponse(audioBuffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Content-Disposition': `attachment; filename="${asciiSafeName}"; filename*=UTF-8''${encodeURIComponent(
            finalFileName
          )}`,
          'Content-Length': String(audioBuffer.length),
        },
      });
    }
  } catch (err) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Song download failed' },
      { status: 500 }
    );
  } finally {
    for (const f of tmpFiles) {
      try {
        await runtimeUnlink(f);
      } catch {}
    }
  }
}
