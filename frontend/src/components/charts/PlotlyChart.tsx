"use client";

import React from "react";
import dynamic from "next/dynamic";
import type { Data, Layout, Config } from "plotly.js";
import { useTheme } from "@/components/providers/AppProviders";
import { Skeleton } from "@/components/ui/FeedbackStates";
import { getChartPalette } from "@/lib/theme/palette";

const Plot = dynamic(() => import("react-plotly.js"), {
  ssr: false,
  loading: () => <Skeleton className="h-[280px] w-full" />,
});

export function PlotlyChart({
  data,
  layout = {},
  height = 300,
  ariaSummary,
}: {
  data: Data[];
  layout?: Partial<Layout>;
  height?: number;
  ariaSummary: string;
}) {
  const { theme } = useTheme();
  const cp = getChartPalette(theme);

  const {
    xaxis: userXAxis,
    yaxis: userYAxis,
    legend: userLegend,
    margin: userMargin,
    hoverlabel: userHoverlabel,
    font: userFont,
    ...restLayout
  } = layout;

  const themedLayout: Partial<Layout> = {
    autosize: true,
    height,
    paper_bgcolor: cp.paperBg,
    plot_bgcolor: cp.plotBg,
    ...restLayout,
    font: {
      family: "Inter, ui-sans-serif, system-ui, sans-serif",
      size: 13,
      color: cp.text,
      ...(userFont ?? {}),
    },
    margin: {
      l: 56,
      r: 24,
      t: 24,
      b: 54,
      ...(userMargin ?? {}),
    },
    xaxis: {
      gridcolor: cp.grid,
      zerolinecolor: cp.zeroLine,
      tickfont: { size: 13, color: cp.text },
      title: { font: { size: 13, color: cp.text } },
      ...(userXAxis ?? {}),
    },
    yaxis: {
      gridcolor: cp.grid,
      zerolinecolor: cp.zeroLine,
      tickfont: { size: 13, color: cp.text },
      title: { font: { size: 13, color: cp.text } },
      ...(userYAxis ?? {}),
    },
    legend: {
      orientation: "h",
      y: -0.24,
      font: { size: 13, color: cp.text },
      ...(userLegend ?? {}),
    },
    hoverlabel: {
      bgcolor: cp.hoverBg,
      bordercolor: cp.hoverBorder,
      font: { color: cp.hoverText, size: 13 },
      ...(userHoverlabel ?? {}),
    },
  };

  const config: Partial<Config> = {
    displaylogo: false,
    responsive: true,
    modeBarButtonsToRemove: ["lasso2d", "select2d", "autoScale2d"],
  };

  return (
    <div
      role="img"
      aria-label={ariaSummary}
      className="w-full min-w-0"
      style={{ minHeight: `${height}px` }}
    >
      <Plot
        data={data}
        layout={themedLayout}
        config={config}
        useResizeHandler
        style={{ width: "100%", height: `${height}px` }}
      />
    </div>
  );
}
