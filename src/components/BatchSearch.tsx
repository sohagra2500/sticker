import React, { useState, useEffect, useRef } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { BatchData } from '../types';

interface BatchSearchProps {
  schedule: BatchData[];
  selectedBatch: BatchData | null;
  onSelectBatch: (batch: BatchData) => void;
}

export const BatchSearch: React.FC<BatchSearchProps> = ({
  schedule,
  selectedBatch,
  onSelectBatch,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState<BatchData[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!searchTerm.trim()) {
      setSuggestions([]);
      return;
    }
    const term = searchTerm.toLowerCase().trim();
    const filtered = schedule.filter(
      (item) =>
        item.batchno.toLowerCase().includes(term) ||
        item.customerpo.toLowerCase().includes(term) ||
        item.color.toLowerCase().includes(term)
    );
    setSuggestions(filtered);
  }, [searchTerm, schedule]);

  // Handle click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative w-full">
      <label className="block text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-1.5">
        ব্যাচ নাম্বার বা বায়ার পিও দিয়ে সার্চ করুন (Search Batch / PO)
      </label>
      <div className="relative">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-zinc-500">
          <Search className="w-4 h-4" />
        </div>
        <input
          type="text"
          placeholder="যেমন: 2466818 বা deep black..."
          value={searchTerm}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setSearchTerm(e.target.value);
            setIsOpen(true);
          }}
          className="w-full pl-9 pr-4 py-2.5 bg-zinc-900 border border-zinc-800 focus:border-brand-accent rounded-xl focus:outline-none focus:ring-4 focus:ring-brand-accent/10 transition text-sm font-bold tracking-wide text-zinc-100 placeholder-zinc-500 shadow-sm"
        />
        {searchTerm.trim() && (
          <button
            onClick={() => setSearchTerm('')}
            className="absolute inset-y-0 right-0 pr-3 flex items-center text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            ক্লিয়ার
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 mt-1 border border-zinc-800 rounded-xl overflow-hidden max-h-[220px] overflow-y-auto bg-zinc-900 shadow-lg z-50 animate-in fade-in duration-150">
          {searchTerm.trim() === '' ? (
            <div className="p-3 text-xs text-zinc-500 text-center font-medium bg-zinc-950/50">
              টাইপ করা শুরু করুন... অথবা নিচের যেকোনো ব্যাচ তালিকা থেকে বেছে নিন।
            </div>
          ) : suggestions.length > 0 ? (
            suggestions.map((item, index) => {
              const isActive = selectedBatch?.batchno === item.batchno;
              return (
                <button
                  key={`${item.batchno}-${index}`}
                  onClick={() => {
                    onSelectBatch(item);
                    setSearchTerm('');
                    setIsOpen(false);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 text-xs border-b border-zinc-800 last:border-0 hover:bg-zinc-850 transition flex flex-col gap-0.5 cursor-pointer ${
                    isActive ? 'bg-amber-500/10 font-bold border-l-2 border-l-brand-accent' : 'bg-zinc-900'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-200 font-mono tracking-wide">
                      Batch: {item.batchno}
                    </span>
                    <span className="text-[10px] text-amber-500 font-bold">
                      PO: {item.customerpo || '-'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span className="truncate max-w-[200px]">{item.color}</span>
                    <span className="truncate max-w-[150px] font-mono text-zinc-500">{item.count}</span>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="p-4 text-center text-xs text-zinc-500 font-medium">
              কোনো ম্যাচিং ব্যাচ পাওয়া যায়নি।
            </div>
          )}
        </div>
      )}
    </div>
  );
};
