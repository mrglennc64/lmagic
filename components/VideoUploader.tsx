'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

// Drag-and-drop chunked uploader for large files (video). Files are sliced
// into 20 MB chunks and sent sequentially to /api/uploads with per-byte
// progress; a failed chunk retries without restarting the whole file.

const CHUNK = 20 * 1024 * 1024;
const RETRIES = 3;

type Status = 'queued' | 'uploading' | 'done' | 'error';
type Item = { key: string; file: File; sent: number; status: Status; error?: string };

const fmtBytes = (n: number) =>
  n >= 1073741824
    ? `${(n / 1073741824).toFixed(2)} GB`
    : n >= 1048576
      ? `${(n / 1048576).toFixed(1)} MB`
      : `${Math.max(1, Math.round(n / 1024))} KB`;

const randomHex = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

function postChunk(
  url: string,
  blob: Blob,
  onProgress: (loaded: number) => void
): Promise<{ status: number; body: { received?: number; done?: boolean; error?: string } }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.response ?? {} });
    xhr.onerror = () => reject(new Error('Network error'));
    xhr.ontimeout = () => reject(new Error('Timed out'));
    xhr.send(blob);
  });
}

export function VideoUploader() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const queueRef = useRef<Item[]>([]);

  const patch = (key: string, p: Partial<Item>) =>
    setItems((list) => list.map((it) => (it.key === key ? { ...it, ...p } : it)));

  const uploadOne = async (item: Item) => {
    patch(item.key, { status: 'uploading', sent: 0, error: undefined });
    const id = randomHex();
    const { file } = item;
    let offset = 0;

    while (offset < file.size) {
      const blob = file.slice(offset, offset + CHUNK);
      const url =
        `/api/uploads?id=${id}&offset=${offset}` +
        `&size=${file.size}&name=${encodeURIComponent(file.name)}`;

      let landed = false;
      for (let attempt = 0; attempt < RETRIES && !landed; attempt++) {
        try {
          const res = await postChunk(url, blob, (loaded) =>
            patch(item.key, { sent: offset + loaded })
          );
          if (res.status === 200) {
            landed = true;
          } else if (res.status === 409 && typeof res.body.received === 'number') {
            offset = res.body.received; // resync to what the server actually has
            landed = true;
            continue;
          } else {
            throw new Error(res.body.error || `Upload failed (${res.status})`);
          }
        } catch (err) {
          if (attempt === RETRIES - 1) {
            patch(item.key, { status: 'error', error: err instanceof Error ? err.message : 'Upload failed' });
            return;
          }
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
      offset = Math.min(offset + blob.size, file.size);
      patch(item.key, { sent: offset });
    }

    patch(item.key, { status: 'done', sent: file.size });
    router.refresh(); // pull the fresh document list from the server
  };

  const pump = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      let next: Item | undefined;
      while ((next = queueRef.current.shift())) await uploadOne(next);
    } finally {
      busyRef.current = false;
    }
  };

  const addFiles = (files: FileList | File[]) => {
    const fresh = Array.from(files)
      .filter((f) => f.size > 0)
      .map((f) => ({ key: randomHex(), file: f, sent: 0, status: 'queued' as Status }));
    if (fresh.length === 0) return;
    setItems((list) => [...list, ...fresh]);
    queueRef.current.push(...fresh);
    pump();
  };

  const retry = (item: Item) => {
    patch(item.key, { status: 'queued', sent: 0, error: undefined });
    queueRef.current.push(item);
    pump();
  };

  const uploading = items.some((it) => it.status === 'uploading' || it.status === 'queued');

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          addFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={`cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition ${
          dragOver
            ? 'border-[#c65a2e] bg-[#c65a2e]/10'
            : 'border-[#1d3557]/30 bg-white hover:border-[#1d3557] hover:bg-[#1d3557]/5'
        }`}
      >
        <p className="text-4xl mb-3">🎬</p>
        <p className="font-bold text-[#111]">Drop video files here</p>
        <p className="text-xs text-[#555] mt-1">
          or <span className="font-bold text-[#1d3557] underline">browse</span> — large files are fine,
          keep this page open until the bar hits 100%
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {uploading && (
        <p className="text-xs font-bold text-[#c65a2e] mc-mono">
          ⚠ Uploading — don&rsquo;t close this tab until every file shows Done.
        </p>
      )}

      {items.length > 0 && (
        <div className="space-y-2">
          {items.map((it) => {
            const pct = it.file.size ? Math.min(100, Math.floor((it.sent / it.file.size) * 100)) : 0;
            return (
              <div key={it.key} className="rounded-xl border border-black/10 bg-white p-4">
                <div className="flex items-center justify-between gap-3 mb-2">
                  <p className="text-sm font-bold text-[#111] truncate">{it.file.name}</p>
                  <span
                    className={`text-[10px] mc-mono font-black uppercase flex-shrink-0 ${
                      it.status === 'done'
                        ? 'text-green-600'
                        : it.status === 'error'
                          ? 'text-red-500'
                          : 'text-[#1d3557]'
                    }`}
                  >
                    {it.status === 'done'
                      ? '✓ Done'
                      : it.status === 'error'
                        ? 'Failed'
                        : it.status === 'uploading'
                          ? `${pct}%`
                          : 'Waiting…'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-black/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      it.status === 'error' ? 'bg-red-400' : pct >= 100 ? 'bg-green-500' : 'bg-[#1d3557]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between mt-1.5">
                  <p className="text-[10px] mc-mono text-[#555]">
                    {fmtBytes(it.sent)} / {fmtBytes(it.file.size)}
                  </p>
                  {it.status === 'error' && (
                    <button
                      onClick={() => retry(it)}
                      className="text-[10px] font-black text-[#c65a2e] hover:underline"
                    >
                      RETRY ↻
                    </button>
                  )}
                </div>
                {it.error && <p className="text-[10px] text-red-500 mt-1">{it.error}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
