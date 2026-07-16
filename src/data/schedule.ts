import { BatchData } from '../types';

export const INITIAL_SCHEDULE: BatchData[] = [
  { 
    batchno: "2466818", 
    customerpo: "2284:SAM:2602284", 
    color: "599 DEEP BLACK", 
    count: "40S1-ORG COTTON-100%-CH COMP", 
    shadeno: "62938" 
  },
  { 
    batchno: "2554182", 
    customerpo: "LP8943-VINTAGE", 
    color: "302 CHARCOAL SLATE", 
    count: "20/1 COM CARDED YARN", 
    shadeno: "76731" 
  },
  { 
    batchno: "2604812", 
    customerpo: "GAP-P920381", 
    color: "111 BRIGHT CRIMSON", 
    count: "32S/2 T/C COMBED BLEND", 
    shadeno: "88419" 
  }
];

export const INITIAL_POSITIONS = {
  sty: { x: 50, y: 18 },
  count: { x: 50, y: 32 },
  col: { x: 50, y: 65 },
  shade: { x: 50, y: 77 },
  batch: { x: 50, y: 89 }
};

export const INITIAL_FONT_SIZES = {
  sty: 7.5,
  count: 5.0,
  col: 6.0,
  shade: 6.0,
  batch: 6.0
};

export const INITIAL_FONT_WEIGHTS = {
  sty: 800,
  count: 800,
  col: 700,
  shade: 700,
  batch: 700
};
