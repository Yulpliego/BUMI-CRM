import { Component, computed, input } from '@angular/core';
import * as echarts from 'echarts/core';
import { BumiEChart, EChartOption } from './echart';
import { currency } from './api';

export interface ChartPoint {
  key: string;
  label: string;
  value: number;
  low?: number;
  high?: number;
  baseline?: number;
  note?: string;
}

const NAVY = '#103554';
const TEAL = '#08788b';
const number = new Intl.NumberFormat('es-MX');
const compact = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });

/** Gráfica de barras o de línea con banda de pronóstico, renderizada con ECharts. */
@Component({
  selector: 'bumi-analytic-chart',
  imports: [BumiEChart],
  template: `<bumi-echart [option]="option()" [caption]="caption()" [height]="300" />`,
})
export class AnalyticChart {
  readonly plot = input.required<ChartPoint[]>();
  readonly caption = input.required<string>();
  readonly money = input(true);
  readonly line = input(false);

  readonly option = computed<EChartOption>(() => (this.line() ? this.lineOption() : this.barOption()));

  private fmt(value: number | null | undefined): string {
    return value === null || value === undefined ? '' : (this.money() ? currency : number).format(value);
  }
  private axisFmt = (value: number) => (this.money() ? '$' : '') + compact.format(value);

  private base(categories: string[]): EChartOption {
    return {
      grid: { left: 8, right: 14, top: 22, bottom: 6, containLabel: true },
      textStyle: { fontFamily: 'Bumi Inter, system-ui, sans-serif', color: '#4e6475' },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(16,45,67,.95)',
        borderWidth: 0,
        padding: [8, 11],
        textStyle: { color: '#fff', fontSize: 12 },
        extraCssText:
          'border-radius:11px;box-shadow:0 12px 30px rgba(13,44,71,.32);backdrop-filter:blur(3px);',
      },
      xAxis: {
        type: 'category',
        data: categories,
        boundaryGap: !this.line(),
        axisLine: { lineStyle: { color: '#dce5eb' } },
        axisTick: { show: false },
        axisLabel: { color: '#4e6475', fontSize: 11.5 },
      },
      yAxis: {
        type: 'value',
        axisLabel: { color: '#8597a6', fontSize: 11, formatter: this.axisFmt },
        splitLine: { lineStyle: { color: '#eef3f7', type: [5, 5] } },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      animationDuration: 850,
      animationEasing: 'cubicOut',
    };
  }

  private barOption(): EChartOption {
    const plot = this.plot();
    const hasBaseline = plot.some((point) => point.baseline !== undefined);
    const series: Record<string, unknown>[] = [];
    if (hasBaseline) {
      series.push({
        name: 'Pronóstico',
        type: 'bar',
        barGap: '-100%',
        barMaxWidth: 46,
        z: 1,
        itemStyle: { color: '#c3d2dd', borderRadius: [6, 6, 2, 2] },
        data: plot.map((point) => point.baseline ?? 0),
      });
    }
    series.push({
      name: hasBaseline ? 'Real' : 'Valor',
      type: 'bar',
      barMaxWidth: 46,
      z: 2,
      itemStyle: {
        borderRadius: [7, 7, 2, 2],
        color: new echarts.graphic.LinearGradient(0, 1, 0, 0, [
          { offset: 0, color: NAVY },
          { offset: 1, color: '#1b86a0' },
        ]),
      },
      emphasis: {
        itemStyle: {
          color: new echarts.graphic.LinearGradient(0, 1, 0, 0, [
            { offset: 0, color: '#1b86a0' },
            { offset: 1, color: '#2aa6c0' },
          ]),
        },
      },
      animationDelay: (index: number) => index * 55,
      data: plot.map((point) => point.value),
    });
    return {
      ...this.base(plot.map((point) => point.label)),
      tooltip: {
        ...(this.base([]).tooltip as object),
        valueFormatter: (value: unknown) => this.fmt(value as number),
      },
      legend: hasBaseline
        ? { top: 0, right: 0, itemWidth: 11, itemHeight: 11, textStyle: { color: '#4e6475', fontSize: 11 } }
        : undefined,
      series,
    };
  }

  private lineOption(): EChartOption {
    const plot = this.plot();
    const labels = plot.map((point) => point.label);
    const start = plot.findIndex((point) => point.low !== undefined);
    const isForecast = (index: number) => start >= 0 && index >= start;
    const actual = plot.map((point, index) => (isForecast(index) ? null : point.value));
    const projection = plot.map((point, index) =>
      (start > 0 && index === start - 1) || isForecast(index) ? point.value : null
    );
    const lower = plot.map((point, index) => (isForecast(index) ? (point.low ?? point.value) : null));
    const range = plot.map((point, index) =>
      isForecast(index) ? (point.high ?? point.value) - (point.low ?? point.value) : null
    );
    return {
      ...this.base(labels),
      tooltip: {
        ...(this.base([]).tooltip as object),
        formatter: (params: unknown) => {
          const rows = (Array.isArray(params) ? params : [params]) as {
            seriesName?: string;
            value?: number | null;
            axisValueLabel?: string;
          }[];
          let low: number | null = null,
            range: number | null = null,
            mainName = '',
            mainValue: number | null = null;
          for (const row of rows) {
            if (row.seriesName === 'min') low = row.value ?? null;
            else if (row.seriesName === 'Rango') range = row.value ?? null;
            else if (row.value !== null && row.value !== undefined) {
              mainName = row.seriesName ?? '';
              mainValue = row.value;
            }
          }
          let html = `<strong>${rows[0]?.axisValueLabel ?? ''}</strong>`;
          if (mainValue !== null) html += `<br>${mainName}: ${this.fmt(mainValue)}`;
          if (low !== null && range !== null) html += `<br>Rango ${this.fmt(low)} a ${this.fmt(low + range)}`;
          return html;
        },
      },
      series: [
        {
          name: 'min',
          type: 'line',
          stack: 'band',
          data: lower,
          lineStyle: { opacity: 0 },
          areaStyle: { opacity: 0 },
          symbol: 'none',
          silent: true,
          z: 1,
        },
        {
          name: 'Rango',
          type: 'line',
          stack: 'band',
          data: range,
          lineStyle: { opacity: 0 },
          areaStyle: { color: TEAL, opacity: 0.16 },
          symbol: 'none',
          silent: true,
          z: 1,
        },
        {
          name: 'Ventas reales',
          type: 'line',
          data: actual,
          smooth: 0.35,
          showSymbol: false,
          symbolSize: 8,
          connectNulls: false,
          z: 3,
          lineStyle: {
            width: 3,
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: '#1d7fb8' },
              { offset: 1, color: NAVY },
            ]),
            shadowColor: 'rgba(16,53,84,.22)',
            shadowBlur: 6,
            shadowOffsetY: 3,
          },
          itemStyle: { color: NAVY, borderColor: '#fff', borderWidth: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(29,127,184,.18)' },
              { offset: 1, color: 'rgba(29,127,184,0)' },
            ]),
          },
          emphasis: { focus: 'series', scale: 1.4 },
        },
        {
          name: 'Pronóstico',
          type: 'line',
          data: projection,
          smooth: 0.35,
          showSymbol: false,
          symbolSize: 8,
          connectNulls: true,
          z: 2,
          lineStyle: { width: 3, color: TEAL, type: [6, 5] },
          itemStyle: { color: TEAL, borderColor: '#fff', borderWidth: 2 },
          emphasis: { focus: 'series', scale: 1.4 },
        },
      ],
    };
  }
}
