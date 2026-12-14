import { useMemo, useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import type { AppConfigState } from '../core/types';
import { decodeLayoutShareCode, encodeLayoutShareCode } from '../core/layoutEncoding';

interface ShareLayoutModalProps {
  state: AppConfigState;
  onImportLayout: (imported: ReturnType<typeof decodeLayoutShareCode>) => void;
  onClose: () => void;
}

export function ShareLayoutModal({ state, onImportLayout, onClose }: ShareLayoutModalProps) {
  const [importText, setImportText] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shareCode = useMemo(() => encodeLayoutShareCode(state, true), [state]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(shareCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `geopulse-layout-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    try {
      setError(null);
      const parsed = decodeLayoutShareCode(importText);
      onImportLayout(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid share code or JSON');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-xl border border-slate-700 bg-[#0d1424] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-slate-100">Share & Export / Import Layout</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-300">Shareable Layout Code (Base64URL)</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1 rounded bg-cyan-600 px-2.5 py-1 font-medium text-white hover:bg-cyan-500 cursor-pointer"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy Code'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-slate-200 hover:bg-slate-700 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </button>
              </div>
            </div>
            <textarea
              readOnly
              value={shareCode}
              rows={3}
              className="w-full rounded-md border border-slate-700 bg-[#080c14] p-2 font-mono text-[11px] text-slate-300 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500">
              Password proxy otomatis disensor dari share code demi keamanan.
            </p>
          </div>

          <div className="space-y-1.5 border-t border-slate-800 pt-3">
            <label className="block font-medium text-slate-300">
              Import Layout (Tempel Share Code atau JSON)
            </label>
            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              rows={4}
              placeholder="Tempel Base64URL share code atau JSON export..."
              className="w-full rounded-md border border-slate-700 bg-[#080c14] p-2 font-mono text-[11px] text-slate-200 placeholder-slate-600 focus:border-cyan-500 focus:outline-none"
            />
            {error && <p className="text-rose-400">{error}</p>}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleImport}
                disabled={!importText.trim()}
                className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-500 disabled:opacity-40 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import & Apply
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
