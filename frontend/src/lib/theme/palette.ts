/**
 * FraudGraph AI — Authoritative Dual-Theme Palette Configuration
 * Light Theme: Soft Grey & Violet (#F4F3F8 / #FFFFFF / #7656B5 / #302D3B)
 * Dark Theme: Charcoal & Amber (#141414 / #242424 / #EAB308 / #F5F5F5)
 * Persistent DB Keys: "arctic" (Light) | "obsidian" (Dark)
 */

import type { ThemeMode } from "@/components/providers/AppProviders";

export const LIGHT_PALETTE = {
  softGrey: "#F4F3F8",
  white: "#FFFFFF",
  royalViolet: "#7656B5",
  deepPlum: "#302D3B",
} as const;

export const DARK_PALETTE = {
  charcoal: "#141414",
  graphite: "#242424",
  amber: "#EAB308",
  softWhite: "#F5F5F5",
} as const;

export interface ChartPalette {
  paperBg: string;
  plotBg: string;
  text: string;
  mutedText: string;
  grid: string;
  zeroLine: string;
  hoverBg: string;
  hoverBorder: string;
  hoverText: string;
  primaryAccent: string;
  secondaryAccent: string;
  emphasisHighlight: string;
  iceInfo: string;
  warningAmber: string;
  highOrange: string;
  criticalRed: string;
  positiveGreen: string;
  modelSeries: string[];
}

export interface GraphPalette {
  canvasBg: string;
  labelText: string;
  labelBg: string;
  borderNormal: string;
  borderSelected: string;
  nodeLow: string;
  nodeMedium: string;
  nodeHigh: string;
  nodeCritical: string;
  nodeStandard: string;
  nodeSeed: string;
  nodeSelected: string;
  nodeUnknown: string;
  nodeDimmed: string;
  edgeNormal: string;
  edgeFlagged: string;
  edgeSelected: string;
}

export function isDarkTheme(theme: ThemeMode): boolean {
  return theme === "obsidian";
}

export function getChartPalette(theme: ThemeMode): ChartPalette {
  const dark = isDarkTheme(theme);
  return {
    paperBg: "rgba(0,0,0,0)",
    plotBg: "rgba(0,0,0,0)",
    text: dark ? "#D4D4D4" : "#5E566B",
    mutedText: dark ? "#A3A3A3" : "#71697F",
    grid: dark ? "rgba(64,64,64,0.65)" : "rgba(233,229,240,0.9)",
    zeroLine: dark ? "#404040" : "#E3DFEB",
    hoverBg: dark ? "#303030" : "#302D3B",
    hoverBorder: dark ? "#EAB308" : "#7656B5",
    hoverText: dark ? "#F5F5F5" : "#FFFFFF",
    primaryAccent: dark ? "#EAB308" : "#7656B5",
    secondaryAccent: dark ? "#FDE68A" : "#59398F",
    emphasisHighlight: dark ? "#F5F5F5" : "#302D3B",
    iceInfo: dark ? "#93C5FD" : "#1D4ED8",
    warningAmber: dark ? "#FDBA74" : "#92400E",
    highOrange: dark ? "#FB923C" : "#C2410C",
    criticalRed: dark ? "#FCA5A5" : "#B91C1C",
    positiveGreen: dark ? "#86EFAC" : "#166534",
    // Distinct accessible series strictly per Section 18 Dual-Theme Chart Specification
    modelSeries: dark
      ? ["#EAB308", "#FDE68A", "#D4D4D4", "#C4B5FD", "#5EEAD4", "#FCA5A5"]
      : ["#7656B5", "#59398F", "#A78BCA", "#0F766E", "#64748B", "#B91C1C"],
  };
}

export function getGraphPalette(theme: ThemeMode): GraphPalette {
  const dark = isDarkTheme(theme);
  return {
    canvasBg: dark ? "#141414" : "#F4F3F8",
    labelText: dark ? "#F5F5F5" : "#302D3B",
    labelBg: dark ? "#303030" : "#FFFFFF",
    borderNormal: dark ? "#383838" : "#8B8498",
    borderSelected: dark ? "#EAB308" : "#59398F",
    nodeStandard: dark ? "#D4D4D4" : "#7656B5",
    nodeLow: dark ? "#D4D4D4" : "#7656B5",
    nodeMedium: dark ? "#FDBA74" : "#92400E",
    nodeHigh: dark ? "#FB923C" : "#C2410C",
    nodeCritical: dark ? "#FCA5A5" : "#B91C1C",
    nodeSeed: dark ? "#EAB308" : "#59398F",
    nodeSelected: dark ? "#EAB308" : "#59398F",
    nodeUnknown: dark ? "#A3A3A3" : "#71697F",
    nodeDimmed: dark ? "#2C2C2C" : "#E3DFEB",
    edgeNormal: dark ? "#737373" : "#9B8CB8",
    edgeFlagged: dark ? "#FCA5A5" : "#B91C1C",
    edgeSelected: dark ? "#EAB308" : "#59398F",
  };
}
