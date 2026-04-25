'use client';

import { useState, useRef, useCallback, useEffect } from 'react';

// ─── Types ────────────────────────────────────────────────────────────────────
type Stage = 'idle' | 'uploading' | 'analyzing' | 'generating' | 'done' | 'error';

interface GenerateResult {
  script: string;
  videoDescription: string;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5" stroke="currentColor" strokeWidth={2}>
      <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth={2}>
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth={2}>
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

function RefreshIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth={2}>
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 11-2.12-9.36L23 10" />
    </svg>
  );
}

function UploadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="w-10 h-10" stroke="currentColor" strokeWidth={1.5}>
      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
      <polyline points="17 8 12 3 7 8" />
      <line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  );
}

function Spinner({ size = 20 }: { size?: number }) {
  return (
    <svg
      width={size} height={size} viewBox="0 0 24 24" fill="none"
      className="animate-spin"
      style={{ animation: 'spin 0.8s linear infinite' }}
    >
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.2" />
      <path d="M12 2a10 10 0 0110 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 2500);
    return () => clearTimeout(t);
  }, [onClose]);

  return (
    <div className="toast fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl glass-card border"
      style={{ borderColor: 'var(--border-bright)', boxShadow: '0 0 30px var(--accent-glow)' }}>
      <span style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-body)' }} className="text-sm font-medium">
        ✓ {message}
      </span>
    </div>
  );
}

// Stage labels and sub-labels
const STAGE_INFO: Record<string, { label: string; sub: string }> = {
  uploading: { label: 'Uploading video...', sub: 'Sending your video to the server' },
  analyzing: { label: 'Analyzing frames...', sub: 'AI is watching your video frame by frame' },
  generating: { label: 'Writing viral script...', sub: 'Crafting hooks, suspense & payoff' },
};

// ─── Main Page ────────────────────────────────────────────────────────────────
export default function Home() {
  const [stage, setStage] = useState<Stage>('idle');
  const [dragOver, setDragOver] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string>('');
  const [toast, setToast] = useState<string>('');
  const [uploadedFilename, setUploadedFilename] = useState<string>('');
  const [showDescription, setShowDescription] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const isProcessing = ['uploading', 'analyzing', 'generating'].includes(stage);

  // ── File handling ──────────────────────────────────────────────────────────

  const acceptFile = (f: File) => {
    const allowed = ['video/mp4', 'video/quicktime', 'video/webm'];
    if (!allowed.includes(f.type)) {
      setError('Please upload an MP4, MOV, or WebM file.');
      return;
    }
    if (f.size > 50 * 1024 * 1024) {
      setError('Video must be under 50 MB.');
      return;
    }
    setError('');
    setResult(null);
    setStage('idle');
    setFile(f);
    setVideoUrl(URL.createObjectURL(f));
  };

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) acceptFile(f);
  }, []);

  const onDragOver = (e: React.DragEvent) => { e.preventDefault(); setDragOver(true); };
  const onDragLeave = () => setDragOver(false);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) acceptFile(f);
  };

  // ── Generate flow ──────────────────────────────────────────────────────────

  const generate = async (existingFilename?: string) => {
    if (!file && !existingFilename) return;
    setError('');
    setResult(null);

    try {
      let filename = existingFilename || uploadedFilename;

      // Step 1: Upload (only if new file)
      if (!existingFilename) {
        setStage('uploading');
        const fd = new FormData();
        fd.append('video', file!);
        const upRes = await fetch('/api/upload', { method: 'POST', body: fd });
        if (!upRes.ok) {
          const j = await upRes.json().catch(() => ({}));
          throw new Error(j.error || 'Upload failed');
        }
        const upData = await upRes.json();
        filename = upData.filename;
        setUploadedFilename(filename);
      }

      // Step 2: Analyze + generate
      setStage('analyzing');
      await new Promise(r => setTimeout(r, 600)); // UX pause

      setStage('generating');
      const genRes = await fetch('/api/generate-script', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filename }),
      });

      if (!genRes.ok) {
        const j = await genRes.json().catch(() => ({}));
        throw new Error(j.error || 'Script generation failed');
      }

      const data = await genRes.json();
      setResult(data);
      setStage('done');

      // Scroll to result
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Something went wrong';
      setError(msg);
      setStage('error');
    }
  };

  const copyScript = () => {
    if (!result?.script) return;
    navigator.clipboard.writeText(result.script);
    setToast('Script copied to clipboard!');
  };

  const downloadScript = () => {
    if (!result?.script) return;
    const blob = new Blob([result.script], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'viral-script.txt';
    a.click();
    URL.revokeObjectURL(url);
    setToast('Script downloaded!');
  };

  const reset = () => {
    setFile(null);
    setVideoUrl(null);
    setResult(null);
    setStage('idle');
    setError('');
    setUploadedFilename('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ── Render ─────────────────────────────────────────────────────────────────

  const currentStageInfo = STAGE_INFO[stage];

  return (
    <main className="relative min-h-screen" style={{ background: 'var(--bg)' }}>
      <div className="ambient-glow" />

      {/* Nav */}
      <nav className="relative z-10 flex items-center justify-between px-6 py-5 max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center btn-primary">
            <SparkIcon />
          </div>
          <span className="font-display font-bold text-sm tracking-wide" style={{ color: 'var(--text-primary)' }}>
            ViralScript<span style={{ color: 'var(--accent)' }}>.ai</span>
          </span>
        </div>
        <div className="text-xs px-3 py-1.5 rounded-full glass-card" style={{ color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
          Powered by GPT-4o Vision
        </div>
      </nav>

      <div className="relative z-10 max-w-3xl mx-auto px-4 pb-24">

        {/* Hero */}
        <div className="text-center pt-12 pb-14">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full mb-6 glass-card text-xs font-medium tracking-wider"
            style={{ color: 'var(--accent)', border: '1px solid rgba(249,115,22,0.25)' }}>
            <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-pulse-fast" />
            FREE BETA — NO ACCOUNT NEEDED
          </div>
          <h1 className="font-display font-extrabold leading-none mb-4"
            style={{ fontSize: 'clamp(2.2rem, 6vw, 3.5rem)', color: 'var(--text-primary)' }}>
            Turn Any Video Into a<br />
            <span style={{ color: 'var(--accent)' }}>Viral Script</span> in Seconds
          </h1>
          <p className="max-w-md mx-auto text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Upload your short video. Our AI watches every frame and writes an addictive, hook-first script ready for YouTube Shorts or TikTok.
          </p>
        </div>

        {/* Step badges */}
        <div className="flex items-center justify-center gap-3 mb-10 flex-wrap">
          {[
            { n: '01', label: 'Upload Video' },
            { n: '02', label: 'AI Analyzes' },
            { n: '03', label: 'Get Script' },
          ].map((s, i) => (
            <div key={s.n} className="flex items-center gap-3">
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-full glass-card text-xs"
                style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>{s.n}</span>
                {s.label}
              </div>
              {i < 2 && <span style={{ color: 'var(--border)' }}>→</span>}
            </div>
          ))}
        </div>

        {/* Upload zone */}
        {!videoUrl ? (
          <div
            className={`relative rounded-2xl border-2 border-dashed transition-all duration-300 cursor-pointer p-12 text-center ${dragOver ? 'drop-zone-active' : ''}`}
            style={{ borderColor: dragOver ? 'var(--accent)' : 'rgba(255,255,255,0.12)', background: dragOver ? 'rgba(249,115,22,0.04)' : 'rgba(255,255,255,0.02)' }}
            onDrop={onDrop}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm"
              className="hidden"
              onChange={onFileChange}
            />

            <div className="flex flex-col items-center gap-4">
              <div className="p-5 rounded-2xl" style={{ background: 'rgba(249,115,22,0.1)', color: 'var(--accent)' }}>
                <UploadIcon />
              </div>
              <div>
                <p className="font-display font-bold text-lg mb-1" style={{ color: 'var(--text-primary)' }}>
                  Drop your video here
                </p>
                <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                  or <span style={{ color: 'var(--accent)' }}>click to browse</span>
                </p>
              </div>
              <div className="flex gap-2 flex-wrap justify-center">
                {['MP4', 'MOV', 'WebM'].map(f => (
                  <span key={f} className="px-2 py-0.5 rounded text-xs font-mono glass-card"
                    style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                    {f}
                  </span>
                ))}
                <span className="px-2 py-0.5 rounded text-xs font-mono glass-card"
                  style={{ border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
                  Max 50MB
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Video preview */
          <div className="rounded-2xl overflow-hidden glass-card animate-fade-in" style={{ border: '1px solid var(--border)' }}>
            <div className="relative" style={{ background: '#000' }}>
              <video
                src={videoUrl}
                controls
                className="w-full max-h-64 object-contain"
              />
            </div>
            <div className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-green-400" />
                <span className="text-sm font-medium truncate max-w-xs" style={{ color: 'var(--text-primary)' }}>
                  {file?.name}
                </span>
                <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {file ? (file.size / (1024 * 1024)).toFixed(1) + ' MB' : ''}
                </span>
              </div>
              <button
                onClick={reset}
                className="text-xs px-3 py-1.5 rounded-lg btn-ghost"
                style={{ fontFamily: 'var(--font-body)' }}
              >
                Change
              </button>
            </div>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="mt-4 p-4 rounded-xl text-sm animate-slide-up"
            style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', color: '#fca5a5' }}>
            ⚠ {error}
          </div>
        )}

        {/* Generate button */}
        {videoUrl && !isProcessing && (
          <button
            onClick={() => generate()}
            disabled={isProcessing}
            className="btn-primary w-full mt-6 py-4 rounded-2xl font-display font-bold text-lg flex items-center justify-center gap-3 text-white animate-slide-up"
          >
            <SparkIcon />
            Generate Viral Script
          </button>
        )}

        {/* Processing state */}
        {isProcessing && currentStageInfo && (
          <div className="mt-6 glass-card rounded-2xl p-8 text-center animate-slide-up"
            style={{ border: '1px solid rgba(249,115,22,0.2)' }}>
            {/* Animated icon */}
            <div className="w-16 h-16 rounded-full mx-auto mb-6 flex items-center justify-center relative"
              style={{ background: 'rgba(249,115,22,0.1)' }}>
              <div className="absolute inset-0 rounded-full" style={{ border: '2px solid rgba(249,115,22,0.15)' }} />
              <div className="absolute inset-0 rounded-full"
                style={{
                  border: '2px solid transparent',
                  borderTopColor: 'var(--accent)',
                  animation: 'spin 1s linear infinite',
                }} />
              <SparkIcon />
            </div>

            <p className="font-display font-bold text-xl mb-1" style={{ color: 'var(--text-primary)' }}>
              {currentStageInfo.label}
            </p>
            <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
              {currentStageInfo.sub}
            </p>

            {/* Progress track */}
            <div className="relative h-1.5 rounded-full overflow-hidden mb-6" style={{ background: 'rgba(255,255,255,0.06)' }}>
              <div
                className="progress-bar absolute top-0 left-0 h-full rounded-full transition-all duration-700"
                style={{ width: stage === 'uploading' ? '30%' : stage === 'analyzing' ? '65%' : '90%' }}
              />
            </div>

            {/* Steps */}
            <div className="flex justify-center gap-6">
              {[
                { key: 'uploading', label: 'Upload' },
                { key: 'analyzing', label: 'Analyze' },
                { key: 'generating', label: 'Write' },
              ].map((s) => {
                const done = (
                  (s.key === 'uploading' && ['analyzing', 'generating', 'done'].includes(stage)) ||
                  (s.key === 'analyzing' && ['generating', 'done'].includes(stage))
                );
                const active = stage === s.key;
                return (
                  <div key={s.key} className="flex flex-col items-center gap-1.5">
                    <div className={`w-2 h-2 rounded-full transition-all duration-300 ${done ? 'bg-green-400' : active ? 'step-active' : ''}`}
                      style={{ background: done ? '#4ade80' : active ? 'var(--accent)' : 'rgba(255,255,255,0.15)' }} />
                    <span className="text-xs" style={{ color: active ? 'var(--accent)' : done ? 'rgba(74,222,128,0.8)' : 'var(--text-secondary)' }}>
                      {s.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Result */}
        {stage === 'done' && result && (
          <div ref={resultRef} className="mt-8 animate-slide-up">

            {/* Description toggle */}
            {result.videoDescription && (
              <div className="mb-4">
                <button
                  onClick={() => setShowDescription(v => !v)}
                  className="text-xs flex items-center gap-1.5 transition-colors"
                  style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-body)' }}
                >
                  <span>{showDescription ? '▾' : '▸'}</span>
                  {showDescription ? 'Hide' : 'Show'} AI video analysis
                </button>
                {showDescription && (
                  <div className="mt-3 p-4 rounded-xl text-sm italic animate-fade-in"
                    style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border)', color: 'var(--text-secondary)', fontFamily: 'var(--font-body)' }}>
                    "{result.videoDescription}"
                  </div>
                )}
              </div>
            )}

            {/* Script card */}
            <div className="glass-card rounded-2xl overflow-hidden" style={{ border: '1px solid rgba(249,115,22,0.2)' }}>
              {/* Card header */}
              <div className="flex items-center justify-between px-5 py-4"
                style={{ borderBottom: '1px solid var(--border)', background: 'rgba(249,115,22,0.04)' }}>
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full bg-orange-500" />
                  <span className="font-display font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                    Your Viral Script
                  </span>
                </div>
                <span className="text-xs font-mono px-2 py-0.5 rounded"
                  style={{ background: 'rgba(249,115,22,0.1)', color: 'var(--accent)' }}>
                  {result.script.split(' ').length} words
                </span>
              </div>

              {/* Script body */}
              <div className="p-6">
                <div className="script-text whitespace-pre-wrap" style={{ fontFamily: 'var(--font-body)' }}>
                  {result.script}
                </div>
              </div>

              {/* Actions */}
              <div className="px-5 pb-5 flex flex-wrap gap-3">
                <button
                  onClick={copyScript}
                  className="btn-primary flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-medium text-white"
                >
                  <CopyIcon />
                  Copy Script
                </button>
                <button
                  onClick={downloadScript}
                  className="btn-ghost flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium"
                  style={{ fontFamily: 'var(--font-body)' }}
                >
                  <DownloadIcon />
                  Download .txt
                </button>
                <button
                  onClick={() => generate(uploadedFilename)}
                  className="btn-ghost flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium"
                  style={{ fontFamily: 'var(--font-body)' }}
                >
                  <RefreshIcon />
                  Regenerate
                </button>
                <button
                  onClick={reset}
                  className="ml-auto text-sm"
                  style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-body)' }}
                >
                  New video →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Footer info */}
        {stage === 'idle' && (
          <div className="mt-16 text-center">
            <p className="text-xs" style={{ color: 'rgba(255,255,255,0.2)' }}>
              Videos are processed temporarily and deleted after script generation.
            </p>
          </div>
        )}
      </div>

      {/* Toast */}
      {toast && <Toast message={toast} onClose={() => setToast('')} />}
    </main>
  );
}
