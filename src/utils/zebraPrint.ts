import { FieldKey } from '../types';

// Helper to calculate the chord of a circle at height 't' (0 to 100 percentage)
export const getChordLimits = (t: number) => {
  const r = t - 50;
  if (Math.abs(r) >= 50) {
    return { left: 50, right: 50 };
  }
  const l = Math.sqrt(2500 - r * r);
  return { left: 50 - l, right: 50 + l };
};

// Clean string for ZPL (remove caret, tilde and non-printable characters)
export const cleanZplString = (text: string): string => {
  return (text || '')
    .replace(/[\^~]/g, '')
    .replace(/\r/g, '')
    .replace(/[^\x00-\x7F]/g, '?'); // ZPL standard default font A0 handles printable ASCII
};

// Generate ZPL commands for a single field's lines of text
export const generateFieldZpl = (
  text: string,
  yPercent: number,
  fontSizePt: number,
  fontWeight: number,
  dpi: number,
  widthDots: number,
  heightDots: number
): string[] => {
  const lineHeightPercent = (fontSizePt / 72) * 100 * 1.25;
  const lines = (text || '').split('\n');
  const commands: string[] = [];

  lines.forEach((line, index) => {
    const currentYPercent = yPercent + index * lineHeightPercent;
    const limits = getChordLimits(currentYPercent);

    const xDots = Math.max(0, Math.round((limits.left / 100) * widthDots));
    const blockWidthDots = Math.max(10, Math.round(((limits.right - limits.left) / 100) * widthDots));
    const targetYDots = Math.round((currentYPercent / 100) * heightDots);
    
    const fontHeightDots = Math.max(10, Math.round((fontSizePt / 72) * dpi));
    const fontWidthDots = Math.round(fontHeightDots * (fontWeight >= 800 ? 0.92 : 0.82));
    const topYDots = Math.max(0, Math.round(targetYDots - fontHeightDots / 2));
    
    const sanitized = cleanZplString(line);
    if (sanitized) {
      commands.push(`^FO${xDots},${topYDots}^A0N,${fontHeightDots},${fontWidthDots}^FB${blockWidthDots},1,0,C,0^FD${sanitized}^FS`);
    }
  });

  return commands;
};

// Generate complete ZPL string for a sticker
export const generateLabelZpl = (
  texts: Record<FieldKey, string>,
  positions: Record<FieldKey, { x: number; y: number }>,
  fontSizes: Record<FieldKey, number>,
  weights: Record<FieldKey, number>,
  dpi: number,
  drawBorder: boolean,
  qty: number
): string => {
  const widthDots = dpi;
  const heightDots = dpi;
  
  let zpl = `^XA\n^CI28\n`;
  zpl += `^PW${widthDots}\n^LL${heightDots}\n`;
  
  if (drawBorder) {
    zpl += `^FO0,0^GC${widthDots},2,B^FS\n`;
  }

  (Object.keys(positions) as FieldKey[]).forEach((key) => {
    const pos = positions[key];
    const text = texts[key];
    const size = fontSizes[key];
    const weight = weights[key];
    
    const fieldZpl = generateFieldZpl(text, pos.y, size, weight, dpi, widthDots, heightDots);
    fieldZpl.forEach((cmd) => {
      zpl += cmd + '\n';
    });
  });

  zpl += `^PQ${qty}\n^XZ`;
  return zpl;
};

// Device interface for local Zebra Browser Print
export interface ZebraDevice {
  name: string;
  uid: string;
  type: string;
}

// Zebra Browser Print Direct HTTP API Connector
export const zebraPrintApi = {
  // Discover available local printers via Zebra service
  async discoverPrinters(): Promise<ZebraDevice[]> {
    try {
      // First try HTTPS, fallback to HTTP if needed
      const response = await fetch('https://localhost:9101/available', {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      const data = await response.json();
      return (data.printers || []) as ZebraDevice[];
    } catch (e) {
      console.warn("HTTPS discovery failed, trying HTTP:", e);
      try {
        const response = await fetch('http://localhost:9100/available', {
          method: 'GET',
          headers: { 'Accept': 'application/json' },
        });
        const data = await response.json();
        return (data.printers || []) as ZebraDevice[];
      } catch (httpError) {
        throw new Error("ZEBRA_SERVICE_OFFLINE");
      }
    }
  },

  // Get the default printer from Zebra service
  async getDefaultPrinter(): Promise<ZebraDevice> {
    try {
      const response = await fetch('https://localhost:9101/default', {
        method: 'GET',
        headers: { 'Accept': 'application/json' },
      });
      const data = await response.text();
      // Zebra API sometimes returns raw string or simple text, parse if needed
      try {
        const json = JSON.parse(data);
        return json as ZebraDevice;
      } catch {
        return { name: data.trim(), uid: data.trim(), type: 'printer' };
      }
    } catch (e) {
      console.warn("HTTPS default printer fetch failed, trying HTTP:", e);
      try {
        const response = await fetch('http://localhost:9100/default', {
          method: 'GET',
          headers: { 'Accept': 'application/json' },
        });
        const data = await response.text();
        try {
          const json = JSON.parse(data);
          return json as ZebraDevice;
        } catch {
          return { name: data.trim(), uid: data.trim(), type: 'printer' };
        }
      } catch (httpError) {
        throw new Error("ZEBRA_SERVICE_OFFLINE");
      }
    }
  },

  // Print raw ZPL text to the selected printer
  async printZpl(printerName: string, zplCode: string): Promise<void> {
    const payload = {
      device: {
        name: printerName,
        uid: printerName,
        type: 'printer'
      },
      data: zplCode
    };

    try {
      const response = await fetch('https://localhost:9101/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        throw new Error(`PRINT_FAILED_${response.status}`);
      }
    } catch (e) {
      console.warn("HTTPS print failed, trying HTTP:", e);
      try {
        const response = await fetch('http://localhost:9100/write', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!response.ok) {
          throw new Error(`PRINT_FAILED_${response.status}`);
        }
      } catch (httpError) {
        throw new Error("ZEBRA_SERVICE_OFFLINE");
      }
    }
  }
};
