import React, { useState } from 'react';
import { Upload, Lock, LockOpen, Database, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';
import * as XLSX from 'xlsx';
import { BatchData } from '../types';

interface AdminPanelProps {
  isLoggedIn: boolean;
  onLoginChange: (loggedIn: boolean) => void;
  onScheduleUpdate: (newSchedule: BatchData[]) => void;
  onResetDatabase: () => void;
  currentScheduleCount: number;
}

// Field mapping for Auto-detection
const FIELD_MAPPING: Record<string, keyof BatchData> = {
  batchno: 'batchno',
  batch: 'batchno',
  batchnumber: 'batchno',
  batch_no: 'batchno',
  lot: 'batchno',
  lotno: 'batchno',
  lotnumber: 'batchno',
  dylotno: 'batchno',
  dyelotno: 'batchno',
  customerpo: 'customerpo',
  customer_po: 'customerpo',
  customerp0: 'customerpo',
  po: 'customerpo',
  pono: 'customerpo',
  ponumber: 'customerpo',
  sty: 'customerpo',
  style: 'customerpo',
  styleno: 'customerpo',
  styno: 'customerpo',
  style_no: 'customerpo',
  stylenumber: 'customerpo',
  buyerpo: 'customerpo',
  orderno: 'customerpo',
  color: 'color',
  colour: 'color',
  colur: 'color',
  colr: 'color',
  col: 'color',
  colorname: 'color',
  colourname: 'color',
  count: 'count',
  yarncount: 'count',
  yarn_count: 'count',
  ct: 'count',
  cnt: 'count',
  composition: 'count',
  spec: 'count',
  shadeno: 'shadeno',
  shade_no: 'shadeno',
  shade: 'shadeno',
  shd: 'shadeno',
  shdno: 'shadeno',
  shadenumber: 'shadeno',
  recipeno: 'shadeno',
};

const cleanHeader = (header: string): string => {
  return (header || '').toString().trim().toLowerCase().replace(/[^a-z0-9]/g, '');
};

export const AdminPanel: React.FC<AdminPanelProps> = ({
  isLoggedIn,
  onLoginChange,
  onScheduleUpdate,
  onResetDatabase,
  currentScheduleCount,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [parsedData, setParsedData] = useState<BatchData[] | null>(null);
  const [fileValidationMessage, setFileValidationMessage] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (username.trim() === 'admin' && password === 'dbl') {
      onLoginChange(true);
      setErrorMsg('');
      setSuccessMsg('সফলভাবে লগইন হয়েছে!');
      setTimeout(() => setSuccessMsg(''), 3000);
    } else {
      setErrorMsg('ভুল ইউজারনেম অথবা পাসওয়ার্ড! (User: admin, Pass: dbl)');
    }
  };

  const handleLogout = () => {
    onLoginChange(false);
    setParsedData(null);
    setFileValidationMessage('');
    setSuccessMsg('লগআউট করা হয়েছে।');
    setTimeout(() => setSuccessMsg(''), 3000);
  };

  const detectHeaderRow = (sheet: XLSX.WorkSheet) => {
    const rows = XLSX.utils.sheet_to_json<any[]>(sheet, { header: 1, defval: '' });
    let bestRowIndex = 0;
    let maxMatchCount = -1;

    // Scan the first 12 rows to find which row contains our field headers
    const scanLimit = Math.min(rows.length, 12);
    for (let r = 0; r < scanLimit; r++) {
      const row = rows[r] || [];
      let matchCount = 0;
      row.forEach((cell: any) => {
        const cleanCell = cleanHeader(cell);
        if (FIELD_MAPPING[cleanCell]) {
          matchCount++;
        }
      });
      if (matchCount > maxMatchCount) {
        maxMatchCount = matchCount;
        bestRowIndex = r;
      }
    }
    return { rowIndex: bestRowIndex, score: maxMatchCount };
  };

  const processExcelFile = (file: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];

        const { rowIndex, score } = detectHeaderRow(sheet);
        if (score < 2) {
          setFileValidationMessage('ত্রুটি! এই এক্সেল ফাইলে Batch No বা Customer Po কলামগুলোর মিল পাওয়া যায়নি।');
          setParsedData(null);
          return;
        }

        const rawRows = XLSX.utils.sheet_to_json<any>(sheet, { range: rowIndex, defval: '' });
        if (rawRows.length === 0) {
          setFileValidationMessage('ত্রুটি! এক্সেল ফাইলে কোনো ডেটা পাওয়া যায়নি।');
          setParsedData(null);
          return;
        }

        const cleanedData: BatchData[] = rawRows
          .map((row: any) => {
            const batchRow: BatchData = {
              batchno: '',
              customerpo: '',
              color: '',
              count: '',
              shadeno: '',
            };

            Object.keys(row).forEach((colName) => {
              const cleanCol = cleanHeader(colName);
              const targetField = FIELD_MAPPING[cleanCol];
              if (targetField) {
                batchRow[targetField] = row[colName] !== undefined && row[colName] !== null 
                  ? row[colName].toString().trim() 
                  : '';
              }
            });

            return batchRow;
          })
          .filter((item) => item.batchno);

        if (cleanedData.length === 0) {
          setFileValidationMessage('ত্রুটি! ফাইলে কোনো বৈধ ব্যাচ ডেটা পাওয়া যায়নি।');
          setParsedData(null);
          return;
        }

        setParsedData(cleanedData);
        setFileValidationMessage(`✓ সফলভাবে যাচাই করা হয়েছে! (${cleanedData.length} টি ব্যাচ পাওয়া গেছে)। এখন ফাইলটি সংরক্ষণ করতে নিচের "ডাটাবেজ সংরক্ষণ করুন" বাটনটি প্রেস করুন।`);
      } catch (err) {
        console.error(err);
        setFileValidationMessage('ত্রুটি! ফাইলটি প্রসেস করা যায়নি। দয়া করে সঠিক এক্সেল ফাইল দিন।');
        setParsedData(null);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleSaveData = () => {
    if (parsedData && parsedData.length > 0) {
      onScheduleUpdate(parsedData);
      setParsedData(null);
      setFileValidationMessage('');
      setSuccessMsg('ডাটাবেজ সফলভাবে আপডেট করা হয়েছে!');
      setTimeout(() => setSuccessMsg(''), 4000);
    } else {
      alert('দয়া করে প্রথমে একটি এক্সেল ফাইল আপলোড করুন।');
    }
  };

  return (
    <div className="bg-zinc-950 border-b border-zinc-800/80">
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-zinc-400" />
          <span className="text-xs font-semibold text-zinc-400">
            বর্তমানে মোট <strong className="text-amber-500">{currentScheduleCount}</strong> টি ব্যাচ সংরক্ষিত আছে
          </span>
        </div>
        <button
          onClick={() => setIsOpen(!isOpen)}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
            isLoggedIn 
              ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-800/60' 
              : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300'
          }`}
        >
          {isLoggedIn ? <LockOpen className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-amber-500" />}
          <span>{isLoggedIn ? 'অ্যাডমিন ড্যাশবোর্ড' : 'অ্যাডমিন লগইন'}</span>
        </button>
      </div>

      {isOpen && (
        <div className="border-t border-zinc-800 p-5 bg-zinc-950 shadow-inner animate-in slide-in-from-top-4 duration-200">
          <div className="max-w-xl mx-auto">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-zinc-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-100 flex items-center gap-2">
                <Database className="w-4 h-4 text-brand-accent animate-pulse" />
                অ্যাডমিন প্যানেল কনফিগারেশন (Admin Database Management)
              </h3>
              {isLoggedIn && (
                <button
                  onClick={handleLogout}
                  className="text-rose-400 hover:text-rose-300 font-bold text-xs flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>লগআউট</span>
                </button>
              )}
            </div>

            {isLoggedIn ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-[10px] uppercase font-bold text-zinc-400 tracking-wide">
                    এক্সেল শিডিউল ফাইল আপলোড করুন (Excel Database Sheet Source)
                  </label>
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragging(false);
                      if (e.dataTransfer.files?.length) {
                        processExcelFile(e.dataTransfer.files[0]);
                      }
                    }}
                    onClick={() => document.getElementById('admin-excel-uploader')?.click()}
                    className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition text-xs ${
                      isDragging 
                        ? 'border-brand-accent bg-amber-500/10' 
                        : 'border-zinc-800 hover:border-zinc-700 bg-zinc-900/30'
                    }`}
                  >
                    <input
                      type="file"
                      id="admin-excel-uploader"
                      className="hidden"
                      accept=".xlsx,.xls,.csv"
                      onChange={(e) => {
                        if (e.target.files?.length) {
                          processExcelFile(e.target.files[0]);
                        }
                      }}
                    />
                    <div className="flex flex-col items-center justify-center gap-2 text-zinc-400 py-2">
                      <Upload className="w-8 h-8 text-amber-500 mb-1" />
                      <span className="font-bold text-zinc-200 text-sm">ব্রাউজ বা ড্র্যাগ করে এক্সেল/সিএসভি নির্বাচন করুন</span>
                      <span className="text-[10px] text-zinc-500 font-medium">সমর্থিত ফরম্যাট: .xlsx, .xls, .csv (কলাম হেডার অনুযায়ী স্বয়ংক্রিয় ম্যাপিং করা হবে)</span>
                    </div>
                  </div>
                </div>

                {fileValidationMessage && (
                  <div className={`p-3 rounded-lg text-xs border flex items-start gap-2 ${
                    fileValidationMessage.startsWith('✓') 
                      ? 'bg-emerald-950/30 border-emerald-800 text-emerald-300' 
                      : 'bg-rose-950/30 border-rose-800 text-rose-300'
                  }`}>
                    {fileValidationMessage.startsWith('✓') ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <span>{fileValidationMessage}</span>
                  </div>
                )}

                {successMsg && (
                  <div className="p-3 bg-emerald-950/30 border border-emerald-800 text-emerald-300 text-xs rounded-lg font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>{successMsg}</span>
                  </div>
                )}

                <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-3">
                  <button
                    onClick={onResetDatabase}
                    className="px-4 py-2 border border-zinc-800 text-zinc-400 hover:bg-zinc-900 text-xs font-bold rounded-lg transition cursor-pointer"
                  >
                    ডিফল্ট ডাটাবেজে রিসেট করুন
                  </button>
                  <button
                    onClick={handleSaveData}
                    disabled={!parsedData}
                    className={`text-zinc-950 text-xs font-bold px-5 py-2.5 rounded-lg shadow-md transition cursor-pointer ${
                      parsedData 
                        ? 'bg-brand-accent hover:bg-brand-accent/95 active:scale-[0.98]' 
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed'
                    }`}
                  >
                    ডাটাবেজ সংরক্ষণ করুন (Save Database)
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-3 py-3">
                <div className="text-xs text-zinc-400 text-center mb-1">
                  অ্যাডমিন প্রিপেড শিডিউল এবং ফাইল পাথ কনফিগার করতে নিচে লগইন করুন। <br />
                  <span className="text-brand-accent font-semibold">
                    (ইউজারনেম: <code className="font-mono bg-amber-500/10 px-1 py-0.5 rounded text-amber-400">admin</code>, পাসওয়ার্ড: <code className="font-mono bg-amber-500/10 px-1 py-0.5 rounded text-amber-400">dbl</code>)
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-bold text-zinc-500">ইউজারনেম (Username)</label>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded focus:outline-none focus:border-brand-accent text-xs font-mono text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[10px] uppercase font-bold text-zinc-500">পাসওয়ার্ড (Password)</label>
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••"
                      className="w-full px-3 py-1.5 bg-zinc-900 border border-zinc-700 rounded focus:outline-none focus:border-brand-accent text-xs font-mono text-zinc-100"
                    />
                  </div>
                </div>
                {errorMsg && <p className="text-rose-400 text-xs text-center font-medium">{errorMsg}</p>}
                <button
                  type="submit"
                  className="w-full bg-amber-500 hover:bg-amber-400 text-black font-extrabold py-2 rounded text-xs transition mt-2 flex items-center justify-center gap-1.5 shadow cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-black" />
                  <span>লগইন করুন</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
