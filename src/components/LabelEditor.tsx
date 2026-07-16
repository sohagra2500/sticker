import React, { useRef, useState } from 'react';
import { SlidersVertical, Type, RefreshCw, Save } from 'lucide-react';
import { FieldKey, BatchData } from '../types';
import { getChordLimits } from '../utils/zebraPrint';

interface LabelEditorProps {
  selectedBatch: BatchData | null;
  textConfigs: Record<FieldKey, string>;
  fontSizes: Record<FieldKey, number>;
  positions: Record<FieldKey, { x: number; y: number }>;
  fontWeights: Record<FieldKey, number>;
  onTextConfigChange: (key: FieldKey, text: string) => void;
  onFontSizeChange: (key: FieldKey, increment: boolean) => void;
  onPositionChange: (key: FieldKey, pos: { x: number; y: number }) => void;
  onResetPositions: () => void;
  onResetFonts: () => void;
  onSaveLayoutFormat: (batchNo: string) => void;
  drawBorder: boolean;
}

export const LabelEditor: React.FC<LabelEditorProps> = ({
  selectedBatch,
  textConfigs,
  fontSizes,
  positions,
  fontWeights,
  onTextConfigChange,
  onFontSizeChange,
  onPositionChange,
  onResetPositions,
  onResetFonts,
  onSaveLayoutFormat,
  drawBorder,
}) => {
  const previewRef = useRef<HTMLDivElement>(null);
  const [activeDragKey, setActiveDragKey] = useState<FieldKey | null>(null);

  // Parse lines of a specific field to get rendering blocks
  const getRenderLinesForField = (key: FieldKey, multiplier = 1.9) => {
    const text = textConfigs[key] || '';
    const pos = positions[key];
    const size = fontSizes[key];
    const weight = fontWeights[key];
    const lines = text.split('\n');
    const lineHeightPercent = (size / 72) * 100 * 1.25;

    return lines.map((line, index) => {
      const lineY = pos.y + index * lineHeightPercent;
      return {
        text: line,
        x: pos.x,
        y: lineY,
        fontSize: size * multiplier,
        fontWeight: weight,
        isFirstLine: index === 0,
      };
    });
  };

  // Pointer drag handler for positioning elements on the circle canvas
  const handlePointerDown = (key: FieldKey, e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const previewEl = previewRef.current;
    if (!previewEl) return;

    setActiveDragKey(key);
    const rect = previewEl.getBoundingClientRect();

    const onPointerMove = (moveEvent: PointerEvent) => {
      let xPercent = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      let yPercent = ((moveEvent.clientY - rect.top) / rect.height) * 100;

      // Restrict Y coordinates to circles boundaries
      yPercent = Math.max(2, Math.min(98, yPercent));
      const limits = getChordLimits(yPercent);

      // Bound X coordinate within circle boundaries at current Y height
      xPercent = Math.max(limits.left + 1, Math.min(limits.right - 1, xPercent));

      onPositionChange(key, { x: xPercent, y: yPercent });
    };

    const onPointerUp = () => {
      setActiveDragKey(null);
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
  };

  // Translate labels for our UI
  const getFieldLabel = (key: FieldKey) => {
    switch (key) {
      case 'sty': return 'Style / PO';
      case 'count': return 'Count (Yarn)';
      case 'col': return 'Color Name';
      case 'shade': return 'Shade No';
      case 'batch': return 'Batch Number';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-zinc-800">
      {/* Left side: Text Input Editors */}
      <div className="lg:col-span-5 p-5 flex flex-col justify-between space-y-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="block text-[10px] uppercase font-bold tracking-wider text-zinc-500">
              ১. লেবেলের লেখা পরিবর্তন ও ম্যানুয়াল লাইন ব্রেক (Edit Texts)
            </label>
            <div className="space-y-2.5 bg-zinc-900/40 p-3 rounded-xl border border-zinc-850 text-xs">
              {(Object.keys(textConfigs) as FieldKey[]).map((key) => {
                const textVal = textConfigs[key] || '';
                const lineCount = textVal.split('\n').length;
                return (
                  <div key={`edit-field-${key}`} className="space-y-1">
                    <div className="flex items-center justify-between font-bold text-zinc-400 text-[10px] uppercase">
                      <span>{getFieldLabel(key)}</span>
                      <span className="text-[9px] text-zinc-500 font-normal">
                        Enter চাপলে নতুন লাইন তৈরি হবে
                      </span>
                    </div>
                    <textarea
                      rows={3}
                      value={textVal}
                      onChange={(e) => onTextConfigChange(key, e.target.value)}
                      className="w-full text-sm font-semibold font-mono p-2.5 h-20 border border-zinc-800 focus:ring-1 focus:ring-brand-accent/35 focus:border-brand-accent rounded bg-zinc-950 text-zinc-100 shadow-sm focus:outline-none resize-none leading-normal"
                      placeholder={`Enter text for ${getFieldLabel(key)}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {selectedBatch && (
          <div className="pt-4 border-t border-zinc-800 flex items-center justify-end">
            <button
              onClick={() => onSaveLayoutFormat(selectedBatch.batchno)}
              className="flex items-center gap-1.5 px-3 py-2 bg-zinc-800 text-zinc-200 rounded-lg border border-zinc-700 hover:bg-zinc-700 hover:text-white transition duration-150 text-xs font-bold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-amber-500" />
              <span>এই ব্যাচের লেআউট ফরম্যাট সেভ করুন</span>
            </button>
          </div>
        )}
      </div>

      {/* Right side: Circular Canvas & Typography Controls */}
      <div className="lg:col-span-7 p-5 flex flex-col items-center justify-center bg-zinc-900/10">
        <div className="w-full flex items-center justify-between mb-4">
          <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 flex items-center gap-1">
            <SlidersVertical className="w-3.5 h-3.5 text-brand-accent" />
            গোল বৃত্তাকার শেপ (মাউস দিয়ে টেনে পজিশন করুন)
          </span>
          <button
            onClick={onResetPositions}
            className="text-[10.5px] font-bold text-zinc-400 hover:text-brand-accent hover:underline cursor-pointer"
          >
            রিসেট পজিশন
          </button>
        </div>

        {selectedBatch ? (
          <div className="w-full space-y-4">
            {/* Font sizes controller */}
            <div className="bg-zinc-900/40 p-4 rounded-xl border border-zinc-850 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-500 flex items-center gap-1">
                  <Type className="w-3.5 h-3.5 text-zinc-400" />
                  ফন্ট সাইজ অ্যাডজাস্টমেন্ট (Font Size in pt)
                </span>
                <button
                  onClick={onResetFonts}
                  className="text-[10px] font-bold text-zinc-400 hover:text-brand-accent hover:underline cursor-pointer"
                >
                  রিসেট ফন্ট
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(fontSizes) as FieldKey[]).map((key) => (
                  <div
                    key={`font-ctrl-${key}`}
                    className="flex flex-col items-center justify-center p-2 border border-zinc-800 rounded-lg bg-zinc-950/40 hover:bg-zinc-900/40 transition text-center"
                  >
                    <span className="text-[10px] font-bold uppercase font-mono text-zinc-500 mb-1.5 truncate w-full">
                      {key === 'sty' ? 'Sty' : key === 'count' ? 'Count' : key === 'col' ? 'Col' : key === 'shade' ? 'Shade' : 'Batch'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onFontSizeChange(key, false)}
                        className="w-4.5 h-4.5 rounded border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center font-bold text-xs cursor-pointer select-none"
                      >
                        -
                      </button>
                      <span className="w-7 text-center text-[10px] font-mono font-bold text-zinc-100">
                        {fontSizes[key]}
                      </span>
                      <button
                        onClick={() => onFontSizeChange(key, true)}
                        className="w-4.5 h-4.5 rounded border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 flex items-center justify-center font-bold text-xs cursor-pointer select-none"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Circular canvas display */}
            <div className="flex flex-col items-center py-4 bg-zinc-950/40 rounded-2xl border border-zinc-850 p-4">
              <div
                ref={previewRef}
                className="relative w-[190px] h-[190px] rounded-full bg-white shadow-xl overflow-hidden select-none cursor-crosshair"
                style={{
                  border: drawBorder ? '3px solid #000000' : '3px dashed #a1a1aa',
                }}
              >
                {/* Visual Guides */}
                <div className="absolute left-1/2 top-0 bottom-0 border-l border-dashed border-zinc-200/50 pointer-events-none" />
                <div className="absolute top-1/2 left-0 right-0 border-t border-dashed border-zinc-200/50 pointer-events-none" />
                <div className="absolute inset-2 border border-zinc-100 rounded-full pointer-events-none" />

                {/* Render each text block */}
                {(Object.keys(positions) as FieldKey[]).map((key) => {
                  const renderedLines = getRenderLinesForField(key, 1.9);
                  const isDraggingThis = activeDragKey === key;

                  return renderedLines.map((line, lIdx) => (
                    <div
                      key={`canvas-line-${key}-${lIdx}`}
                      onPointerDown={line.isFirstLine ? (e) => handlePointerDown(key, e) : undefined}
                      className={`absolute text-black leading-tight select-none ${
                        line.isFirstLine 
                          ? 'cursor-move hover:text-brand-accent hover:scale-105 active:scale-100 transition-transform duration-75 font-bold' 
                          : 'pointer-events-none'
                      } ${isDraggingThis && line.isFirstLine ? 'text-brand-accent font-black' : ''}`}
                      style={{
                        left: `${line.x}%`,
                        top: `${line.y}%`,
                        fontSize: `${line.fontSize}pt`,
                        fontWeight: line.fontWeight,
                        transform: 'translate(-50%, -50%)',
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                        zIndex: isDraggingThis ? 10 : 1,
                      }}
                      title={line.isFirstLine ? `টেনে সরাতে ক্লিক করে ড্র্যাগ করুন (${getFieldLabel(key)})` : undefined}
                    >
                      {line.text}
                    </div>
                  ));
                })}
              </div>
              <p className="text-[10px] text-zinc-500 text-center max-w-[340px] leading-relaxed mt-4">
                ১" x ১" গোল স্টিকারের ম্যাগনিফাইড প্রিভিউ। টেক্সটের শুরুর পয়েন্ট ধরে টেনে যেকোনো পজিশনে সরাতে পারেন।
              </p>
            </div>
          </div>
        ) : (
          <div className="text-center py-16 text-zinc-600 flex flex-col items-center justify-center">
            <RefreshCw className="w-10 h-10 text-zinc-700 mb-2 animate-spin-slow" />
            <p className="text-xs font-semibold">কোনো ব্যাচ সার্চ করে সিলেক্ট করুন</p>
          </div>
        )}
      </div>
    </div>
  );
};
