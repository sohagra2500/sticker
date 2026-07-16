import { useState, useEffect } from 'react';
import { 
  Printer, 
  Settings, 
  RefreshCw, 
  Database, 
  Check, 
  AlertCircle, 
  ExternalLink,
  HelpCircle,
  FileCode,
  ListFilter,
  Loader2
} from 'lucide-react';
import { 
  BatchData, 
  PrinterMode, 
  FieldKey, 
  LabelTemplate 
} from './types';
import { 
  INITIAL_SCHEDULE, 
  INITIAL_POSITIONS, 
  INITIAL_FONT_SIZES, 
  INITIAL_FONT_WEIGHTS 
} from './data/schedule';
import { 
  generateLabelZpl, 
  zebraPrintApi, 
  ZebraDevice,
  getChordLimits
} from './utils/zebraPrint';
import { AdminPanel } from './components/AdminPanel';
import { BatchSearch } from './components/BatchSearch';
import { LabelEditor } from './components/LabelEditor';

export default function App() {
  // --- Persistent States (LocalStorage) ---
  const [schedule, setSchedule] = useState<BatchData[]>(() => {
    try {
      const saved = localStorage.getItem('dbl_label_schedule_data_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return INITIAL_SCHEDULE;
  });

  const [selectedBatch, setSelectedBatch] = useState<BatchData | null>(() => {
    return schedule.length > 0 ? schedule[0] : null;
  });

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem('dbl_admin_logged_in_v3') === 'true';
  });

  const [is3UpActive, setIs3UpActive] = useState(() => {
    const saved = localStorage.getItem('dbl_label_3up_active_v3');
    return saved !== null ? saved === 'true' : true;
  });

  const [threeUpMode, setThreeUpMode] = useState<'same' | 'sequential'>(() => {
    return (localStorage.getItem('dbl_label_3up_mode_v3') as 'same' | 'sequential') || 'same';
  });

  const [leftOffsetIn, setLeftOffsetIn] = useState<number>(() => {
    const saved = localStorage.getItem('dbl_label_3up_left_offset_v3');
    return saved !== null ? parseFloat(saved) : 0;
  });

  const [gapIn, setGapIn] = useState<number>(() => {
    const saved = localStorage.getItem('dbl_label_3up_gap_v3');
    return saved !== null ? parseFloat(saved) : 0.118; // ~3mm gap
  });

  const [topOffsetIn, setTopOffsetIn] = useState<number>(() => {
    const saved = localStorage.getItem('dbl_label_3up_top_offset_v3');
    return saved !== null ? parseFloat(saved) : 0;
  });

  const [drawBorder, setDrawBorder] = useState(() => {
    const saved = localStorage.getItem('dbl_label_3up_border_v3');
    return saved !== null ? saved === 'true' : true;
  });

  const [printerMode, setPrinterMode] = useState<PrinterMode>(() => {
    return (localStorage.getItem('dbl_printer_mode_v1') as PrinterMode) || 'browser';
  });

  const [printerDpi, setPrinterDpi] = useState<number>(() => {
    const saved = localStorage.getItem('dbl_printer_dpi_v1');
    return saved !== null ? parseInt(saved) : 203; // ZT230 standard is 203 DPI, higher-res is 300 DPI
  });

  const [savedFormats, setSavedFormats] = useState<Record<string, LabelTemplate>>(() => {
    try {
      const saved = localStorage.getItem('dbl_batch_formats_v1');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // --- Printing / Batch Selection States ---
  const [printQtyText, setPrintQtyText] = useState('6');
  const [zplCode, setZplCode] = useState('');
  const [isZplPreviewOpen, setIsZplPreviewOpen] = useState(false);
  const [printStatus, setPrintStatus] = useState<'idle' | 'sending' | 'success' | 'error'>('idle');
  const [printErrorMessage, setPrintErrorMessage] = useState('');

  // --- Zebra Printer Discovery ---
  const [availablePrinters, setAvailablePrinters] = useState<ZebraDevice[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState<string>('');
  const [printerStatus, setPrinterStatus] = useState<'checking' | 'online' | 'offline'>('checking');

  // --- Dynamic Layout Configuration State ---
  const [textConfigs, setTextConfigs] = useState<Record<FieldKey, string>>({
    sty: '',
    count: '',
    col: '',
    shade: '',
    batch: '',
  });
  const [fontSizes, setFontSizes] = useState<Record<FieldKey, number>>(INITIAL_FONT_SIZES);
  const [positions, setPositions] = useState<Record<FieldKey, { x: number; y: number }>>(INITIAL_POSITIONS);

  // Sync state with LocalStorage
  useEffect(() => {
    localStorage.setItem('dbl_label_schedule_data_v3', JSON.stringify(schedule));
  }, [schedule]);

  useEffect(() => {
    localStorage.setItem('dbl_admin_logged_in_v3', isLoggedIn ? 'true' : 'false');
  }, [isLoggedIn]);

  useEffect(() => {
    localStorage.setItem('dbl_label_3up_active_v3', is3UpActive ? 'true' : 'false');
    localStorage.setItem('dbl_label_3up_mode_v3', threeUpMode);
    localStorage.setItem('dbl_label_3up_left_offset_v3', leftOffsetIn.toString());
    localStorage.setItem('dbl_label_3up_gap_v3', gapIn.toString());
    localStorage.setItem('dbl_label_3up_top_offset_v3', topOffsetIn.toString());
    localStorage.setItem('dbl_label_3up_border_v3', drawBorder ? 'true' : 'false');
    localStorage.setItem('dbl_printer_mode_v1', printerMode);
    localStorage.setItem('dbl_printer_dpi_v1', printerDpi.toString());
  }, [is3UpActive, threeUpMode, leftOffsetIn, gapIn, topOffsetIn, drawBorder, printerMode, printerDpi]);

  // Load formatting configurations (saved templates) for the active batch
  useEffect(() => {
    if (selectedBatch) {
      const format = savedFormats[selectedBatch.batchno];
      if (format) {
        setTextConfigs(format.texts);
        setPositions(format.positions);
        setFontSizes(format.fontSizes);
      } else {
        // Fallback to default fields mapping
        setTextConfigs({
          sty: `Sty: ${selectedBatch.customerpo || '-'}`,
          count: `COUNT: ${selectedBatch.count || '-'}`,
          col: `Col: ${selectedBatch.color || '-'}`,
          shade: `Shade: ${selectedBatch.shadeno || '-'}`,
          batch: `Batch: ${selectedBatch.batchno || '-'}`,
        });
        setPositions(INITIAL_POSITIONS);
        setFontSizes(INITIAL_FONT_SIZES);
      }
    }
  }, [selectedBatch, savedFormats]);

  // Discover Zebra printers when Direct ZPL mode is selected or on component mount
  useEffect(() => {
    if (printerMode === 'zpl') {
      discoverZebraPrinters();
    }
  }, [printerMode]);

  const discoverZebraPrinters = async () => {
    setPrinterStatus('checking');
    try {
      const defaultPrinter = await zebraPrintApi.getDefaultPrinter();
      const printers = await zebraPrintApi.discoverPrinters();
      setAvailablePrinters(printers);
      setPrinterStatus('online');
      
      // Auto-select discovered default printer
      if (defaultPrinter && defaultPrinter.name) {
        setSelectedPrinter(defaultPrinter.name);
      } else if (printers.length > 0) {
        setSelectedPrinter(printers[0].name);
      }
    } catch (err: any) {
      console.warn("Zebra direct printer offline/error:", err);
      setPrinterStatus('offline');
    }
  };

  const handleTextConfigChange = (key: FieldKey, text: string) => {
    setTextConfigs((prev) => ({ ...prev, [key]: text }));
  };

  const handleFontSizeChange = (key: FieldKey, increment: boolean) => {
    setFontSizes((prev) => {
      const current = prev[key];
      const next = increment ? Math.min(14, current + 0.5) : Math.max(3, current - 0.5);
      return { ...prev, [key]: Math.round(next * 10) / 10 };
    });
  };

  const handlePositionChange = (key: FieldKey, pos: { x: number; y: number }) => {
    setPositions((prev) => ({ ...prev, [key]: pos }));
  };

  const handleResetPositions = () => {
    setPositions(INITIAL_POSITIONS);
  };

  const handleResetFonts = () => {
    setFontSizes(INITIAL_FONT_SIZES);
  };

  const handleSaveLayoutFormat = (batchNo: string) => {
    const updated = {
      ...savedFormats,
      [batchNo]: {
        texts: textConfigs,
        positions,
        fontSizes,
      },
    };
    setSavedFormats(updated);
    localStorage.setItem('dbl_batch_formats_v1', JSON.stringify(updated));
    alert('লেআউট ফরম্যাটটি সফলভাবে সংরক্ষণ করা হয়েছে!');
  };

  const handleResetDatabase = () => {
    if (window.confirm('আপনি কি সত্যিই ডাটাবেজ রিসেট করে ডিফল্ট ডেমো ব্যাচ তালিকায় ফিরে যেতে চান?')) {
      setSchedule(INITIAL_SCHEDULE);
      setSelectedBatch(INITIAL_SCHEDULE[0]);
      setSavedFormats({});
      localStorage.removeItem('dbl_batch_formats_v1');
    }
  };

  // Convert quantity input cleanly
  const parsePrintQty = (text: string): number => {
    const bengaliToEnglish: Record<string, string> = {
      '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
      '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
    };
    let cleaned = text.trim();
    let parsed = '';
    for (let i = 0; i < cleaned.length; i++) {
      const char = cleaned[i];
      if (bengaliToEnglish[char]) {
        parsed += bengaliToEnglish[char];
      } else {
        parsed += char;
      }
    }
    const val = parseInt(parsed, 10);
    return isNaN(val) ? 0 : val;
  };

  const labelQty = parsePrintQty(printQtyText);
  // In 3-up mode, the rows count is ceil(qty / 3)
  const rowsCount = is3UpActive ? Math.max(0, Math.ceil(labelQty / 3)) : Math.max(0, labelQty);

  // Generate ZPL for print
  const getZplCode = (batch: BatchData | null, qty: number): string => {
    if (!batch) return '';
    const activeTexts = savedFormats[batch.batchno]?.texts || {
      sty: `Sty: ${batch.customerpo || '-'}`,
      count: `COUNT: ${batch.count || '-'}`,
      col: `Col: ${batch.color || '-'}`,
      shade: `Shade: ${batch.shadeno || '-'}`,
      batch: `Batch: ${batch.batchno || '-'}`,
    };
    const activePositions = savedFormats[batch.batchno]?.positions || INITIAL_POSITIONS;
    const activeFontSizes = savedFormats[batch.batchno]?.fontSizes || INITIAL_FONT_SIZES;

    return generateLabelZpl(
      activeTexts,
      activePositions,
      activeFontSizes,
      INITIAL_FONT_WEIGHTS,
      printerDpi,
      drawBorder,
      qty
    );
  };

  const handleDirectZebraPrint = async () => {
    if (!selectedBatch) return;
    if (labelQty <= 0) {
      alert('দয়া করে সঠিক লেবেল সংখ্যা ইনপুট দিন!');
      return;
    }

    setPrintStatus('sending');
    setPrintErrorMessage('');

    try {
      if (is3UpActive && threeUpMode === 'sequential') {
        // Sequential mode prints different batches in columns.
        // We'll generate separate ZPL streams for each row of 3-up.
        const activeIdx = schedule.findIndex(b => b.batchno === selectedBatch.batchno);
        let finalZpl = '';
        
        for (let r = 0; r < rowsCount; r++) {
          // Columns in this row
          const b1 = schedule[activeIdx + r * 3] || selectedBatch;
          const b2 = schedule[activeIdx + r * 3 + 1];
          const b3 = schedule[activeIdx + r * 3 + 2];

          // Generate ZPL specifically for each, combined into the 3-up layout format in ZPL
          // Since standard ZPL doesn't automatically arrange columns for separate continuous labels inside ^XA, 
          // we position them manually on the X axis with offset!
          let rowZpl = `^XA\n^CI28\n^PW${printerDpi * 3.24}\n^LL${printerDpi}\n`;
          if (drawBorder) {
            rowZpl += `^FO0,0^GC${printerDpi * 3.24},2,B^FS\n`;
          }

          // Render first label
          rowZpl += generateSingleRowColumnZpl(b1, leftOffsetIn, printerDpi);
          // Render second label (if exists)
          if (b2) {
            rowZpl += generateSingleRowColumnZpl(b2, leftOffsetIn + 1.0 + gapIn, printerDpi);
          }
          // Render third label (if exists)
          if (b3) {
            rowZpl += generateSingleRowColumnZpl(b3, leftOffsetIn + 2.0 + gapIn * 2, printerDpi);
          }

          rowZpl += `^PQ1\n^XZ\n`;
          finalZpl += rowZpl;
        }

        await zebraPrintApi.printZpl(selectedPrinter, finalZpl);
      } else {
        // Standard same label printing
        const code = getZplCode(selectedBatch, labelQty);
        await zebraPrintApi.printZpl(selectedPrinter, code);
      }
      setPrintStatus('success');
      setTimeout(() => setPrintStatus('idle'), 3000);
    } catch (err: any) {
      console.error(err);
      setPrintStatus('error');
      setPrintErrorMessage(
        err.message === 'ZEBRA_SERVICE_OFFLINE' 
          ? 'Zebra Browser Print সার্ভিসটি আপনার পিসিতে চালু নেই অথবা সংযুক্ত করা যায়নি।' 
          : 'প্রিন্ট করতে ব্যর্থ হয়েছে। দয়া করে ক্যাবল ও কানেকশন চেক করুন।'
      );
    }
  };

  // Helper to generate coordinates offset ZPL for 3-Up rows
  const generateSingleRowColumnZpl = (batch: BatchData, offsetIn: number, dpi: number): string => {
    const offsetDots = Math.round(offsetIn * dpi);
    const activeTexts = savedFormats[batch.batchno]?.texts || {
      sty: `Sty: ${batch.customerpo || '-'}`,
      count: `COUNT: ${batch.count || '-'}`,
      col: `Col: ${batch.color || '-'}`,
      shade: `Shade: ${batch.shadeno || '-'}`,
      batch: `Batch: ${batch.batchno || '-'}`,
    };
    const activePositions = savedFormats[batch.batchno]?.positions || INITIAL_POSITIONS;
    const activeFontSizes = savedFormats[batch.batchno]?.fontSizes || INITIAL_FONT_SIZES;

    let subZpl = '';
    
    // Draw sub-circle border if requested
    if (drawBorder) {
      subZpl += `^FO${offsetDots},0^GC${dpi},2,B^FS\n`;
    }

    (Object.keys(activePositions) as FieldKey[]).forEach((key) => {
      const pos = activePositions[key];
      const text = activeTexts[key];
      const size = activeFontSizes[key];
      const weight = INITIAL_FONT_WEIGHTS[key];
      
      const lineHeightPercent = (size / 72) * 100 * 1.25;
      const lines = text.split('\n');

      lines.forEach((line, index) => {
        const currentYPercent = pos.y + index * lineHeightPercent;
        const limits = getChordLimits(currentYPercent);

        const xDots = offsetDots + Math.max(0, Math.round((limits.left / 100) * dpi));
        const blockWidthDots = Math.max(10, Math.round(((limits.right - limits.left) / 100) * dpi));
        const targetYDots = Math.round((currentYPercent / 100) * dpi);
        
        const fontHeightDots = Math.max(10, Math.round((size / 72) * dpi));
        const fontWidthDots = Math.round(fontHeightDots * (weight >= 800 ? 0.92 : 0.82));
        const topYDots = Math.max(0, Math.round(targetYDots - fontHeightDots / 2));
        
        const sanitized = line.replace(/[\^~]/g, '').replace(/[^\x00-\x7F]/g, '?');
        if (sanitized) {
          subZpl += `^FO${xDots},${topYDots}^A0N,${fontHeightDots},${fontWidthDots}^FB${blockWidthDots},1,0,C,0^FD${sanitized}^FS\n`;
        }
      });
    });

    return subZpl;
  };

  const handlePrintAction = () => {
    if (!selectedBatch) return;
    if (labelQty <= 0) {
      alert("প্রিন্ট করতে দয়া করে সঠিক পিস সংখ্যা ইনপুট দিন!");
      return;
    }

    if (printerMode === 'zpl') {
      handleDirectZebraPrint();
    } else {
      // Standard GDI window.print() triggers stylesheet
      window.print();
    }
  };

  const handleShowZplCode = () => {
    if (!selectedBatch) return;
    const code = getZplCode(selectedBatch, labelQty);
    setZplCode(code);
    setIsZplPreviewOpen(true);
  };

  // Helper index for batch tracking in list
  const activeBatchIndex = selectedBatch ? schedule.findIndex(b => b.batchno === selectedBatch.batchno) : -1;

  // Build the helper array of rendering data for standard circle fields
  const renderCircleTexts = (batch: BatchData, key: FieldKey) => {
    const text = (savedFormats[batch.batchno]?.texts || {
      sty: `Sty: ${batch.customerpo || '-'}`,
      count: `COUNT: ${batch.count || '-'}`,
      col: `Col: ${batch.color || '-'}`,
      shade: `Shade: ${batch.shadeno || '-'}`,
      batch: `Batch: ${batch.batchno || '-'}`,
    })[key] || '';
    const pos = (savedFormats[batch.batchno]?.positions || INITIAL_POSITIONS)[key];
    const size = (savedFormats[batch.batchno]?.fontSizes || INITIAL_FONT_SIZES)[key];
    const weight = INITIAL_FONT_WEIGHTS[key];
    const lines = text.split('\n');
    const lineHeightPercent = (size / 72) * 100 * 1.25;

    return lines.map((line, index) => {
      const lineY = pos.y + index * lineHeightPercent;
      return {
        text: line,
        x: pos.x,
        y: lineY,
        fontSizePt: size,
        fontWeight: weight,
      };
    });
  };

  return (
    <>
      {/* --- Main Dashboard Container --- */}
      <div className="no-print min-h-screen bg-[#050505] flex flex-col items-center justify-start p-3 sm:p-5 font-sans">
        <div className="w-full max-w-4xl bg-zinc-950 rounded-2xl border border-zinc-800 shadow-2xl overflow-hidden">
          
          {/* Header */}
          <header className="bg-zinc-900/40 px-5 py-4 text-zinc-100 flex flex-col sm:flex-row items-center justify-between gap-3 border-b border-zinc-800 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500 rounded-xl flex items-center justify-center text-black shadow-lg shadow-amber-500/25">
                <Printer className="w-5.5 h-5.5" />
              </div>
              <div>
                <h1 className="text-lg font-black tracking-tight flex items-center gap-2 text-zinc-100">
                  জেব্রা ZT230 ব্যাচ লেবেল প্রিন্ট
                  <span className="text-[10px] font-mono tracking-widest font-bold bg-amber-500/10 text-amber-500 px-2 py-0.5 rounded border border-amber-500/20">
                    ZT230 PRO
                  </span>
                </h1>
                <p className="text-[10px] text-zinc-400 font-medium">Batch Yarn & Dyeing Label Direct Printing Utility</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-zinc-300">DBL Group, Bangladesh</p>
              <p className="text-[9px] font-mono text-zinc-500">ZT230 Thermal Transfer Labeling</p>
            </div>
          </header>

          {/* Admin Database Setup */}
          <AdminPanel 
            isLoggedIn={isLoggedIn}
            onLoginChange={setIsLoggedIn}
            onScheduleUpdate={(newSchedule) => {
              setSchedule(newSchedule);
              setSelectedBatch(newSchedule[0]);
            }}
            onResetDatabase={handleResetDatabase}
            currentScheduleCount={schedule.length}
          />

          {/* Sidebar & Canvas layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-zinc-800">
            
            {/* Sidebar Controller */}
            <div className="md:col-span-4 p-5 space-y-5 bg-zinc-900/10">
              {/* Auto-complete Search */}
              <BatchSearch 
                schedule={schedule}
                selectedBatch={selectedBatch}
                onSelectBatch={setSelectedBatch}
              />

              {/* Printing Controls */}
              {selectedBatch ? (
                <div className="space-y-4 pt-3 border-t border-zinc-800">
                  
                  {/* Quantity input */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <label className="block text-[10px] font-bold text-zinc-500 uppercase">প্রিন্ট সংখ্যা (Quantity)</label>
                      {is3UpActive && labelQty > 0 && (
                        <span className="text-[10px] text-amber-500 font-bold">
                          {rowsCount} টি রো প্রিন্ট হবে
                        </span>
                      )}
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="পিস সংখ্যা (যেমন: ৩, ৬, ৯)"
                      value={printQtyText}
                      onChange={(e) => setPrintQtyText(e.target.value)}
                      className="w-full text-xs font-bold font-mono text-zinc-100 bg-zinc-900 border border-zinc-800 rounded-xl p-2.5 focus:outline-none focus:ring-4 focus:ring-brand-accent/10 transition"
                    />
                  </div>

                  {/* 3-Up Layout Settings */}
                  <div className="bg-zinc-900/40 p-3 rounded-xl border border-zinc-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-zinc-300">৩-কলাম স্টিকার প্রিন্ট (3-Up Row)</span>
                      <button
                        onClick={() => setIs3UpActive(!is3UpActive)}
                        className={`w-10 h-5 rounded-full p-0.5 transition-colors cursor-pointer ${
                          is3UpActive ? 'bg-amber-500' : 'bg-zinc-700'
                        }`}
                      >
                        <div className={`w-4 h-4 rounded-full bg-zinc-950 transition-transform ${
                          is3UpActive ? 'translate-x-5' : 'translate-x-0'
                        }`} />
                      </button>
                    </div>

                    {is3UpActive && (
                      <div className="pt-2 border-t border-zinc-800 space-y-2.5 text-xs animate-in fade-in duration-200">
                        <div className="space-y-1">
                          <span className="text-[9px] uppercase font-bold text-zinc-500">স্টিকার কলাম মোড</span>
                          <div className="grid grid-cols-2 gap-1.5">
                            <button
                              onClick={() => setThreeUpMode('same')}
                              className={`py-1 px-2 rounded-lg border text-[10.5px] font-bold transition cursor-pointer ${
                                threeUpMode === 'same' 
                                  ? 'bg-amber-500 text-black border-amber-500 font-extrabold' 
                                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border-zinc-700'
                              }`}
                            >
                              একই লেবেল (Same)
                            </button>
                            <button
                              onClick={() => setThreeUpMode('sequential')}
                              className={`py-1 px-2 rounded-lg border text-[10.5px] font-bold transition cursor-pointer ${
                                threeUpMode === 'sequential' 
                                  ? 'bg-amber-500 text-black border-amber-500 font-extrabold' 
                                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border-zinc-700'
                              }`}
                            >
                              পরপর ব্যাচ (Seq)
                            </button>
                          </div>
                        </div>

                        {/* Fine Tuning offsets */}
                        <div className="grid grid-cols-2 gap-2 text-[10px] font-medium text-zinc-400">
                          <div>
                            <span className="block mb-0.5">গ্যাপ ইঞ্চি (Gap In):</span>
                            <input
                              type="number"
                              step="0.01"
                              value={gapIn}
                              onChange={(e) => setGapIn(parseFloat(e.target.value) || 0)}
                              className="w-full font-mono border border-zinc-800 rounded p-1 bg-zinc-950 text-[10.5px] font-bold text-zinc-200"
                            />
                          </div>
                          <div>
                            <span className="block mb-0.5">টপ অফসেট (Top In):</span>
                            <input
                              type="number"
                              step="0.01"
                              value={topOffsetIn}
                              onChange={(e) => setTopOffsetIn(parseFloat(e.target.value) || 0)}
                              className="w-full font-mono border border-zinc-800 rounded p-1 bg-zinc-950 text-[10.5px] font-bold text-zinc-200"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Print Border Circle Toggle */}
                  <div className="flex items-center justify-between px-1.5 py-1 text-xs text-zinc-400">
                    <span className="font-medium">গোল বাউন্ডারি বর্ডার দেখান</span>
                    <input
                      type="checkbox"
                      checked={drawBorder}
                      onChange={(e) => setDrawBorder(e.target.checked)}
                      className="w-4 h-4 text-amber-500 border-zinc-700 rounded focus:ring-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Printer Mode Selection */}
                  <div className="bg-zinc-900/40 p-3 rounded-xl border border-zinc-800 space-y-2">
                    <span className="text-xs font-bold text-zinc-300 block">প্রিন্টার কানেকশন মোড</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={() => setPrinterMode('browser')}
                        className={`py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                          printerMode === 'browser' 
                            ? 'bg-amber-500 text-black border-amber-500 font-bold' 
                            : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border-zinc-700'
                        }`}
                      >
                        ব্রাউজার প্রিন্ট (GDI)
                      </button>
                      <button
                        onClick={() => setPrinterMode('zpl')}
                        className={`py-1.5 rounded-lg border text-[11px] font-bold transition cursor-pointer ${
                          printerMode === 'zpl' 
                            ? 'bg-amber-500 text-black border-amber-500 font-bold' 
                            : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700 border-zinc-700'
                        }`}
                      >
                        Zebra ZPL (Direct)
                      </button>
                    </div>

                    {printerMode === 'browser' && (
                      <div className="space-y-2 pt-2.5 border-t border-zinc-800/60 text-left animate-in fade-in duration-200">
                        <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-2.5 space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400">
                            <span className="flex h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                            <span>ক্লায়েন্টদের জন্য সরাসরি সহজ প্রিন্ট! (No Software Needed)</span>
                          </div>
                          <p className="text-[10px] text-zinc-400 leading-normal">
                            আপনার বা আপনার ক্লায়েন্টের পিসিতে কোনো আলাদা অ্যাপ বা সফটওয়্যার ইনস্টল করার <strong>কোনো প্রয়োজন নেই!</strong>
                          </p>
                          <div className="text-[9.5px] text-zinc-300 space-y-1 bg-zinc-950/40 p-2 rounded-md border border-zinc-900">
                            <p className="font-bold text-zinc-300">কিভাবে প্রিন্ট করবেন (How to Print):</p>
                            <ol className="list-decimal pl-3.5 space-y-1 text-zinc-400 font-medium">
                              <li>নিচের হলুদ <strong className="text-zinc-200">লেবেল প্রিন্ট করুন (Print Label)</strong> বাটনে ক্লিক করুন।</li>
                              <li>প্রিন্ট উইন্ডো ওপেন হলে আপনার কানেক্টেড স্টিকার প্রিন্টারটি (<strong className="text-amber-400">SATO CG408 / Zebra / Epson / PDF</strong>) সিলেক্ট করুন।</li>
                              <li>পেপার সাইজে আপনার স্টিকারের সাইজ সিলেক্ট করুন (যেমন: ৩-আপ রোলের জন্য <strong className="text-zinc-200">3.29" x 1.00"</strong> অথবা ১-আপের জন্য <strong className="text-zinc-200">1.00" x 1.00"</strong>)।</li>
                              <li>মার্জিন (Margins) <strong className="text-zinc-200 font-bold">None</strong> এবং স্কেল (Scale) <strong className="text-zinc-200 font-bold">100%</strong> বা Default সেট করুন। তারপর প্রিন্ট বাটনে চাপ দিন!</li>
                            </ol>
                          </div>
                        </div>
                      </div>
                    )}

                    {printerMode === 'zpl' && (
                      <div className="space-y-2 pt-2 border-t border-zinc-800 text-xs animate-in fade-in duration-200">
                        {/* Printer DPI toggle */}
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-zinc-500 uppercase">প্রিন্টার DPI</span>
                          <div className="flex gap-1.5">
                            {[203, 300].map((dpi) => (
                              <button
                                key={`dpi-btn-${dpi}`}
                                onClick={() => setPrinterDpi(dpi)}
                                className={`text-[10.5px] font-bold px-2.5 py-1 rounded-md border cursor-pointer ${
                                  printerDpi === dpi 
                                    ? 'bg-zinc-100 text-black border-zinc-100' 
                                    : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700 border-zinc-700'
                                }`}
                              >
                                {dpi} DPI
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Discovered Zebra list */}
                        <div className="space-y-1">
                          <div className="flex justify-between items-center text-[10px] font-bold text-zinc-500 uppercase">
                            <span>ডিভাইস নির্বাচন করুন</span>
                            <button
                              onClick={discoverZebraPrinters}
                              className="text-[9px] text-zinc-400 hover:underline font-bold flex items-center gap-0.5 cursor-pointer"
                            >
                              <RefreshCw className="w-2.5 h-2.5 text-zinc-400" /> রিফ্রেশ
                            </button>
                          </div>
                          {printerStatus === 'checking' ? (
                            <div className="flex items-center gap-1.5 p-2 bg-zinc-950 border border-zinc-800 rounded-lg text-[10.5px] font-medium text-zinc-400">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400 shrink-0" />
                              <span>লোকাল কানেকশন চেক করা হচ্ছে...</span>
                            </div>
                          ) : printerStatus === 'online' && availablePrinters.length > 0 ? (
                            <select
                              value={selectedPrinter}
                              onChange={(e) => setSelectedPrinter(e.target.value)}
                              className="w-full bg-zinc-900 border border-zinc-800 text-zinc-100 rounded-lg p-2 text-xs font-bold font-mono focus:outline-none focus:ring-1 focus:ring-zinc-700"
                            >
                              {availablePrinters.map((pr) => (
                                <option key={pr.uid} value={pr.name} className="bg-zinc-900 text-zinc-100">{pr.name}</option>
                              ))}
                            </select>
                          ) : (
                            <div className="p-3 bg-amber-500/5 border border-amber-500/20 rounded-xl space-y-2.5">
                              <div className="flex items-center gap-1 text-[11px] font-bold text-amber-400">
                                <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                                <span>জেব্রা সার্ভিস অফলাইন! (Zebra Service Offline)</span>
                              </div>
                              <p className="text-[10px] text-zinc-300 font-medium leading-normal">
                                <strong className="text-amber-400 font-bold block mb-1">💡 'localhost refused to connect' দেখাচ্ছে?</strong>
                                এর মানে আপনার কম্পিউটারে <strong className="text-zinc-100 font-bold">Zebra Browser Print</strong> সফটওয়্যারটি চালু নেই বা ইনস্টল করা নেই।
                              </p>

                              <div className="text-[9.5px] text-zinc-400 space-y-1.5 bg-zinc-950/40 p-2 rounded-lg border border-zinc-800 text-left">
                                <p className="font-bold text-zinc-300">সমাধানের ধাপসমূহ (How to Fix):</p>
                                <ol className="list-decimal pl-4 space-y-1 text-zinc-400 font-medium">
                                  <li>প্রথমে আপনার কম্পিউটারে জেব্রার অফিশিয়াল <strong className="text-zinc-200">Zebra Browser Print</strong> অ্যাপটি ইনস্টল করুন।</li>
                                  <li>ইনস্টল করার পর পিসির টাস্কবার (System Tray) বা স্টার্ট মেনু থেকে অ্যাপটি <strong className="text-zinc-200 font-bold">চালু (Run)</strong> করুন।</li>
                                  <li>অ্যাপটি রানিং হলে নিচের লিংকে ক্লিক করুন অথবা লিংকটি কপি করে ব্রাউজারের নতুন ট্যাবে ওপেন করে <strong className="text-zinc-200">Advanced -&gt; Proceed to localhost (unsafe)</strong> দিয়ে সার্টিফিকেটটি ট্রাস্ট করুন।</li>
                                </ol>
                              </div>
                              <div className="mt-2 flex gap-1 items-center bg-zinc-950 p-1.5 rounded-lg border border-zinc-800">
                                <input 
                                  type="text" 
                                  readOnly 
                                  value="https://localhost:9101/ssl_support" 
                                  className="w-full bg-transparent text-[9px] font-mono text-zinc-400 focus:outline-none px-1 select-all" 
                                  onClick={(e) => (e.target as HTMLInputElement).select()}
                                />
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigator.clipboard.writeText("https://localhost:9101/ssl_support");
                                    alert("✓ SSL لینکটি কপি করা হয়েছে! ব্রাউজারে নতুন ট্যাবে পেস্ট করুন।");
                                  }}
                                  className="bg-amber-500 hover:bg-amber-400 text-black px-2 py-1 rounded text-[9px] font-extrabold cursor-pointer shrink-0"
                                >
                                  কপি করুন
                                </button>
                              </div>
                              <div className="text-center pt-2 border-t border-zinc-800/40">
                                <a 
                                  href="https://localhost:9101/ssl_support" 
                                  target="_blank" 
                                  rel="noreferrer" 
                                  className="inline-block text-[10.5px] text-amber-400 hover:text-amber-300 underline font-bold"
                                >
                                  👉 সরাসরি SSL পেজ ওপেন করুন (Open SSL Page)
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Print Action Trigger */}
                  <button
                    onClick={handlePrintAction}
                    className="w-full flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-black font-extrabold py-2.5 rounded-xl shadow-[0_0_20px_rgba(245,158,11,0.25)] transition duration-150 text-sm cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-black" />
                    <span>
                      {printerMode === 'zpl' ? 'জেব্রা প্রিন্টারে পাঠান (ZPL Direct)' : 'লেবেল প্রিন্ট করুন (Print Label)'}
                    </span>
                  </button>

                  {/* ZPL Raw Preview Button */}
                  {printerMode === 'zpl' && (
                    <button
                      onClick={handleShowZplCode}
                      className="w-full flex items-center justify-center gap-1.5 border border-zinc-800 text-zinc-400 hover:bg-zinc-900 text-[11px] font-bold py-1.5 rounded-lg cursor-pointer"
                    >
                      <FileCode className="w-3.5 h-3.5 text-zinc-500" />
                      <span>ZPL কোড কপি / প্রিভিউ করুন</span>
                    </button>
                  )}

                  {/* Connection / Success Messages */}
                  {printStatus === 'sending' && (
                    <div className="text-[11px] font-bold text-center text-zinc-500 animate-pulse">
                      প্রিন্টারে পাঠানো হচ্ছে...
                    </div>
                  )}
                  {printStatus === 'success' && (
                    <div className="p-2.5 bg-emerald-950/40 border border-emerald-800 text-emerald-400 text-[11px] font-bold rounded-lg text-center">
                      ✓ সফলভাবে জেব্রা প্রিন্টারে ডাটা পাঠানো হয়েছে!
                    </div>
                  )}
                  {printStatus === 'error' && (
                    <div className="p-2.5 bg-rose-950/40 border border-rose-800 text-rose-300 text-[11.5px] font-bold rounded-lg text-center space-y-1">
                      <p>⚠️ প্রিন্ট করতে ত্রুটি হয়েছে!</p>
                      <p className="text-[9.5px] text-rose-400 leading-normal font-medium">{printErrorMessage}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-8 text-zinc-500 font-medium text-xs">
                  দয়া করে কোনো ব্যাচ নির্বাচন করুন।
                </div>
              )}
            </div>

            {/* Canvas / Editor Space */}
            <div className="md:col-span-8">
              <LabelEditor
                selectedBatch={selectedBatch}
                textConfigs={textConfigs}
                fontSizes={fontSizes}
                positions={positions}
                fontWeights={INITIAL_FONT_WEIGHTS}
                onTextConfigChange={handleTextConfigChange}
                onFontSizeChange={handleFontSizeChange}
                onPositionChange={handlePositionChange}
                onResetPositions={handleResetPositions}
                onResetFonts={handleResetFonts}
                onSaveLayoutFormat={handleSaveLayoutFormat}
                drawBorder={drawBorder}
              />
            </div>
          </div>

          {/* Schedule Table Footer */}
          <div className="bg-zinc-900/10 border-t border-zinc-800 p-5">
            <div className="flex items-center gap-2 mb-3">
              <ListFilter className="w-4 h-4 text-zinc-400" />
              <h3 className="text-xs font-black uppercase tracking-wider text-zinc-100">সংরক্ষিত ডেইলি শিডিউল তালিকা (Saved Daily Schedule)</h3>
            </div>
            <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-zinc-900/30">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-zinc-900 text-zinc-100 font-bold border-b border-zinc-800">
                    <th className="p-3">Batch No</th>
                    <th className="p-3">Customer PO / Style</th>
                    <th className="p-3">Yarn Count</th>
                    <th className="p-3">Color</th>
                    <th className="p-3">Shade No</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/60">
                  {schedule.map((bRow) => {
                    const isSelected = selectedBatch?.batchno === bRow.batchno;
                    return (
                      <tr 
                        key={bRow.batchno}
                        onClick={() => setSelectedBatch(bRow)}
                        className={`hover:bg-zinc-800/40 transition cursor-pointer ${
                          isSelected ? 'bg-amber-500/10 font-bold border-l-2 border-l-amber-500' : ''
                        }`}
                      >
                        <td className="p-3 font-mono font-bold text-zinc-100">{bRow.batchno}</td>
                        <td className="p-3 text-zinc-300">{bRow.customerpo || '-'}</td>
                        <td className="p-3 text-zinc-400 font-mono">{bRow.count || '-'}</td>
                        <td className="p-3 text-zinc-300">{bRow.color || '-'}</td>
                        <td className="p-3 text-zinc-400 font-semibold font-mono">{bRow.shadeno || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Technical Guidelines Card is hidden per user request */}
      </div>

      {/* --- Print-Only Hidden Node (Invisible in normal browser, visible on Ctrl+P) --- */}
      <div id="print-section">
        {is3UpActive ? (
          // Renders rows of 3 stickers side-by-side
          Array.from({ length: rowsCount }).map((_, rIdx) => {
            const b1 = threeUpMode === 'same' ? selectedBatch : schedule[activeBatchIndex + rIdx * 3] || selectedBatch;
            const b2 = threeUpMode === 'same' ? selectedBatch : schedule[activeBatchIndex + rIdx * 3 + 1];
            const b3 = threeUpMode === 'same' ? selectedBatch : schedule[activeBatchIndex + rIdx * 3 + 2];

            return (
              <div key={`print-row-${rIdx}`} className="print-sticker-row-3up">
                {b1 && (
                  <div 
                    className="print-sticker-circle-3up-col" 
                    style={{ 
                      left: `${leftOffsetIn}in`,
                      top: `${topOffsetIn}in`,
                      border: drawBorder ? '1.5px solid #000000' : 'none'
                    }}
                  >
                    {(['sty', 'count', 'col', 'shade', 'batch'] as FieldKey[]).flatMap((key) => 
                      renderCircleTexts(b1, key).map((line, lIdx) => (
                        <div 
                          key={`text-c1-${rIdx}-${key}-${lIdx}`} 
                          className="print-text-line"
                          style={{
                            left: `${line.x}%`,
                            top: `${line.y}%`,
                            fontSize: `${line.fontSizePt}pt`,
                            fontWeight: line.fontWeight
                          }}
                        >
                          {line.text}
                        </div>
                      ))
                    )}
                  </div>
                )}
                {b2 && (
                  <div 
                    className="print-sticker-circle-3up-col" 
                    style={{ 
                      left: `${leftOffsetIn + 1.0 + gapIn}in`,
                      top: `${topOffsetIn}in`,
                      border: drawBorder ? '1.5px solid #000000' : 'none'
                    }}
                  >
                    {(['sty', 'count', 'col', 'shade', 'batch'] as FieldKey[]).flatMap((key) => 
                      renderCircleTexts(b2, key).map((line, lIdx) => (
                        <div 
                          key={`text-c2-${rIdx}-${key}-${lIdx}`} 
                          className="print-text-line"
                          style={{
                            left: `${line.x}%`,
                            top: `${line.y}%`,
                            fontSize: `${line.fontSizePt}pt`,
                            fontWeight: line.fontWeight
                          }}
                        >
                          {line.text}
                        </div>
                      ))
                    )}
                  </div>
                )}
                {b3 && (
                  <div 
                    className="print-sticker-circle-3up-col" 
                    style={{ 
                      left: `${leftOffsetIn + 2.0 + gapIn * 2}in`,
                      top: `${topOffsetIn}in`,
                      border: drawBorder ? '1.5px solid #000000' : 'none'
                    }}
                  >
                    {(['sty', 'count', 'col', 'shade', 'batch'] as FieldKey[]).flatMap((key) => 
                      renderCircleTexts(b3, key).map((line, lIdx) => (
                        <div 
                          key={`text-c3-${rIdx}-${key}-${lIdx}`} 
                          className="print-text-line"
                          style={{
                            left: `${line.x}%`,
                            top: `${line.y}%`,
                            fontSize: `${line.fontSizePt}pt`,
                            fontWeight: line.fontWeight
                          }}
                        >
                          {line.text}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })
        ) : (
          // Renders individual 1-up labels sequentially
          selectedBatch && Array.from({ length: labelQty }).map((_, qIdx) => (
            <div 
              key={`print-sticker-1up-${qIdx}`} 
              className="print-sticker-circle-1up"
              style={{
                border: drawBorder ? '1.5px solid #000000' : 'none'
              }}
            >
              {(['sty', 'count', 'col', 'shade', 'batch'] as FieldKey[]).flatMap((key) => 
                renderCircleTexts(selectedBatch, key).map((line, lIdx) => (
                  <div 
                    key={`text-1up-${qIdx}-${key}-${lIdx}`} 
                    className="print-text-line"
                    style={{
                      left: `${line.x}%`,
                      top: `${line.y}%`,
                      fontSize: `${line.fontSizePt}pt`,
                      fontWeight: line.fontWeight
                    }}
                  >
                    {line.text}
                  </div>
                ))
              )}
            </div>
          ))
        )}
      </div>

      {/* --- ZPL RAW Preview Modal --- */}
      {isZplPreviewOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-zinc-950 rounded-2xl shadow-2xl max-w-lg w-full p-5 space-y-3.5 border border-zinc-800">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <h3 className="font-extrabold text-zinc-100 text-sm">ZPL র কোড প্রিভিউ (Zebra ZPL Raw Code)</h3>
              <button 
                onClick={() => setIsZplPreviewOpen(false)}
                className="text-zinc-500 hover:text-zinc-300 text-xl leading-none cursor-pointer font-bold select-none"
              >
                ×
              </button>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed font-medium">
              এই ZPL কোডটি কপি করে যেকোনো USB প্রিন্টার টার্মিনাল বা <a href="https://labelary.com/viewer.html" target="_blank" rel="noreferrer" className="text-amber-500 font-bold underline">Labelary.com</a> ভিউয়ারে পেস্ট করে যাচাই করতে পারেন (লেবেল সাইজ: 1x1 inch, {printerDpi === 300 ? "12 dpmm" : "8 dpmm"} সিলেক্ট করুন)।
            </p>
            <textarea
              readOnly
              value={zplCode}
              onClick={(e) => (e.target as HTMLTextAreaElement).select()}
              className="w-full h-56 text-[10.5px] font-mono bg-zinc-900 text-emerald-400 p-3 rounded-xl border border-zinc-800 shadow-inner"
            />
            <div className="flex gap-2.5 pt-1.5">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(zplCode);
                  alert('✓ ZPL কোড ক্লিপবোর্ডে কপি করা হয়েছে!');
                }}
                className="flex-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-750 text-xs font-bold py-2.5 rounded-xl cursor-pointer"
              >
                ক্লিপবোর্ডে কপি করুন (Copy Code)
              </button>
              <button
                onClick={handleDirectZebraPrint}
                className="flex-1 bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold py-2.5 rounded-xl cursor-pointer shadow-md shadow-amber-500/25"
              >
                এখনই প্রিন্ট করুন (Print Now)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
