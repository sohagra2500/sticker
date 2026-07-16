export interface BatchData {
  batchno: string;
  customerpo: string;
  color: string;
  count: string;
  shadeno: string;
}

export type PrinterMode = 'browser' | 'zpl';

export type FieldKey = 'sty' | 'count' | 'col' | 'shade' | 'batch';

export interface FieldConfig {
  x: number;
  y: number;
  fontSize: number;
  text: string;
}

export interface LabelTemplate {
  texts: Record<FieldKey, string>;
  positions: Record<FieldKey, { x: number; y: number }>;
  fontSizes: Record<FieldKey, number>;
}
