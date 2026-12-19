import React, { useState } from 'react';
import { Upload, X } from 'lucide-react';
import type { IndexSymbol, OptionChainPayload } from '../lib/ltpEngine';

interface ImportNseModalProps {
  symbol: IndexSymbol;
  onClose: () => void;
  onImported: (payload: OptionChainPayload) => void;
}

export const ImportNseModal: React.FC<ImportNseModalProps> = ({ symbol, onClose, onImported }) => {
  const [rawText, setRawText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      setError('Invalid JSON syntax. Paste the complete response from NSE option-chain-indices.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/nse/parse-json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol, rawJson: parsed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not parse NSE JSON payload.');
        return;
      }
      onImported(data as OptionChainPayload);
      onClose();
    } catch {
      setError('Failed to send payload to parser endpoint.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
      <div className="bg-[#111722] border border-slate-800 rounded-lg max-w-2xl w-full overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white">Import Raw NSE Option Chain JSON ({symbol})</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Paste JSON copied from{' '}
              <span className="font-mono text-slate-300">
                nseindia.com/api/option-chain-indices?symbol={symbol}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={10}
            placeholder='{"records": {"expiryDates": [...], "underlyingValue": 24350, "data": [...]}}'
            className="w-full bg-[#0B0F17] border border-slate-800 focus:border-emerald-500 focus:outline-none rounded-md p-3 text-xs font-mono text-slate-200"
          />

          {error && (
            <div className="text-xs text-rose-300 bg-rose-950/30 border border-rose-900/60 rounded px-3 py-2">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-white bg-[#0B0F17] border border-slate-800 rounded-md"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || !rawText.trim()}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-md inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {submitting ? 'Parsing...' : 'Load into Calculator'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
