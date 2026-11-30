import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import * as echarts from 'echarts/core';
import { BumiIcon } from './icon';
import { BumiEChart, EChartOption } from './echart';
import { Api, currency, dateText, errorText, folio } from './api';

interface Operation {
  id: number;
  module: 'ventas' | 'cotizaciones';
  party: string;
  owner: string;
  date: string;
  total: number;
  status: string;
}

interface Dashboard {
  start: string;
  end: string;
  salesTotal: number | null;
  previousTotal: number | null;
  activeQuotes: number | null;
  activeQuoteValue: number | null;
  newClients: number | null;
  previousNewClients: number | null;
  conversionRate: number | null;
  acceptedQuotes: number;
  resolvedQuotes: number;
  analyst: {
    openCount: number;
    dueSoon: number;
    suggestions: {
      id: number;
      party: string;
      description: string;
      stage: string;
      value: number;
      expectedClose: string | null;
      recommendation: string;
    }[];
  } | null;
  series: { from: string; through: string; total: number }[];
  operations: Operation[];
}

interface Workspace {
  pending: number;
  overdue: number;
  openValue: number;
  expiring: number;
  lowStock: number;
  tasks: { id: number; title: string; type: string; party: string | null; due: string }[];
  recent: { key: string; party: string; type: string; description: string; at: string }[];
}

const region = { timeZone: 'America/Mexico_City' };
const shortDate = new Intl.DateTimeFormat('es-MX', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const compact = new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 });
const dateLabel = new Intl.DateTimeFormat('es-MX', { dateStyle: 'full', ...region });
const percentage = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 1 });
const taskDate = new Intl.DateTimeFormat('es-MX', { dateStyle: 'medium', timeStyle: 'short', ...region });
const signedPercent = new Intl.NumberFormat('es-MX', {
  style: 'percent',
  signDisplay: 'exceptZero',
  maximumFractionDigits: 1,
});

@Component({
  imports: [RouterLink, BumiIcon, BumiEChart],
  templateUrl: './home.html',
  styleUrl: './home.css',
})
export class HomePage implements OnInit {
  readonly api = inject(Api);
  readonly panel = signal<Dashboard | null>(null);
  readonly workspace = signal<Workspace | null>(null);
  readonly busy = signal(true);
  readonly message = signal('');
  readonly workspaceError = signal('');
  readonly days = signal(90);
  readonly query = signal('');
  readonly page = signal(1);
  readonly pageSize = 6;
  readonly today = dateLabel.format(new Date()).replace(/^./u, (letter) => letter.toLocaleUpperCase('es-MX'));
  readonly analystOpen = signal(false);
  readonly percent = (value: number) => percentage.format(value / 100);
  readonly money = currency;
  readonly date = dateText;
  readonly formatTask = (value: string) => taskDate.format(new Date(value));
  readonly short = (value: string) => shortDate.format(new Date(value + 'T00:00:00Z'));

  readonly filtered = computed(() => {
    const term = this.query().trim().toLocaleLowerCase('es-MX');
    return (this.panel()?.operations ?? []).filter((row) =>
      [this.folio(row), row.party, row.owner, row.status, this.kind(row)].some((value) =>
        value.toLocaleLowerCase('es-MX').includes(term)
      )
    );
  });
  readonly pageCount = computed(() => Math.max(1, Math.ceil(this.filtered().length / this.pageSize)));
  readonly visible = computed(() =>
    this.filtered().slice((this.page() - 1) * this.pageSize, this.page() * this.pageSize)
  );
  readonly salesChange = computed(() => {
    const state = this.panel();
    return state?.salesTotal != null && state.previousTotal
      ? (state.salesTotal - state.previousTotal) / state.previousTotal
      : null;
  });
  readonly changeLabel = computed(() => {
    const change = this.salesChange();
    return change === null ? '' : signedPercent.format(change);
  });
  readonly chart = computed(() => {
    const points = this.panel()?.series ?? [];
    return { points, max: Math.max(0, ...points.map((item) => item.total)) };
  });
  readonly salesOption = computed<EChartOption>(() => {
    const points = this.chart().points;
    return {
      grid: { left: 6, right: 12, top: 14, bottom: 4, containLabel: true },
      textStyle: { fontFamily: 'Bumi Inter, system-ui, sans-serif', color: '#4e6475' },
      tooltip: {
        trigger: 'axis',
        backgroundColor: 'rgba(16,45,67,.95)',
        borderWidth: 0,
        padding: [8, 11],
        textStyle: { color: '#fff', fontSize: 12 },
        extraCssText:
          'border-radius:11px;box-shadow:0 12px 30px rgba(13,44,71,.32);backdrop-filter:blur(3px);',
        formatter: (params: unknown) => {
          const row = (Array.isArray(params) ? params[0] : params) as { dataIndex: number };
          const point = points[row.dataIndex];
          return `<strong>${this.short(point.from)} – ${this.short(point.through)}</strong><br>${this.money.format(point.total)}`;
        },
      },
      xAxis: {
        type: 'category',
        data: points.map((point) => this.short(point.from)),
        boundaryGap: false,
        axisLine: { lineStyle: { color: '#dce5eb' } },
        axisTick: { show: false },
        axisLabel: { color: '#4e6475', fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: '#8597a6',
          fontSize: 11,
          formatter: (value: number) => '$' + compact.format(value),
        },
        splitLine: { lineStyle: { color: '#eef3f7', type: [5, 5] } },
      },
      animationDuration: 900,
      animationEasing: 'cubicOut',
      series: [
        {
          type: 'line',
          data: points.map((point) => point.total),
          smooth: 0.35,
          showSymbol: false,
          symbolSize: 7,
          lineStyle: {
            width: 2.5,
            color: new echarts.graphic.LinearGradient(0, 0, 1, 0, [
              { offset: 0, color: '#1d7fb8' },
              { offset: 1, color: '#103554' },
            ]),
            shadowColor: 'rgba(16,53,84,.22)',
            shadowBlur: 6,
            shadowOffsetY: 3,
          },
          itemStyle: { color: '#103554', borderColor: '#fff', borderWidth: 2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(8,120,139,.20)' },
              { offset: 1, color: 'rgba(8,120,139,0)' },
            ]),
          },
          emphasis: { focus: 'series', scale: 1.5 },
        },
      ],
    };
  });

  ngOnInit() {
    void this.load(this.days());
    void this.loadWorkspace();
  }

  async load(days: number) {
    this.days.set(days);
    this.busy.set(true);
    this.message.set('');
    try {
      this.panel.set(await this.api.get<Dashboard>('inicio/panel?days=' + days));
      this.page.set(1);
    } catch (error) {
      this.message.set(errorText(error));
    } finally {
      this.busy.set(false);
    }
  }
  async loadWorkspace() {
    this.workspaceError.set('');
    try {
      this.workspace.set(await this.api.get<Workspace>('inicio?includeNotices=false'));
    } catch (error) {
      this.workspaceError.set(errorText(error));
    }
  }

  readonly previousPage = (page: number) => Math.max(1, page - 1);
  readonly nextPage = (page: number) => Math.min(this.pageCount(), page + 1);

  search(value: string) {
    this.query.set(value);
    this.page.set(1);
  }

  folio(row: Operation) {
    return folio(row.module === 'ventas' ? 'VTA' : 'COT', row.id);
  }
  kind(row: Operation) {
    return row.module === 'ventas' ? 'Venta' : 'Cotización';
  }
  initials(name: string) {
    return name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
  }

  exportOperations() {
    const rows = [
      ['Folio', 'Tipo', 'Cliente', 'Responsable', 'Fecha', 'Importe MXN', 'Estado'],
      ...this.filtered().map((row) => [
        this.folio(row),
        this.kind(row),
        row.party,
        row.owner,
        row.date,
        row.total,
        row.status,
      ]),
    ];
    const csv = rows
      .map((row) =>
        row
          .map((cell) => {
            const text = typeof cell === 'string' && /^[\s]*[=+@-]/.test(cell) ? "'" + cell : String(cell);
            return '"' + text.replaceAll('"', '""') + '"';
          })
          .join(',')
      )
      .join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BUMI-operaciones-' + this.panel()?.end + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
