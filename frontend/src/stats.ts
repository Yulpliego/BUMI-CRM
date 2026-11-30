import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ReportTools, Validation, Variation } from './report-tools';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Api, currency, dateText, errorText } from './api';
import { AnalyticChart } from './analytic-chart';
import { BumiEChart, EChartOption } from './echart';

interface Month {
  label: string;
  total: number;
  count: number;
  month: string;
}
interface Projection {
  label: string;
  estimate: number;
  low: number;
  high: number;
}
interface Forecast {
  model: string | null;
  months: number;
  through: string | null;
  meanError: number | null;
  forecast: Projection[];
  reason: string | null;
}
interface Breakdown {
  status: string;
  value: number;
}
interface Stats {
  clients: number;
  leads: number;
  quoteCount: number;
  accepted: number;
  salesCount: number;
  revenue: number;
  start: string;
  end: string;
  months: Month[];
  forecast: Forecast;
  owners: { id: number; name: string }[];
  stages: { stage: string; count: number }[];
  products: { name: string; quantity: number; breakdown?: Breakdown[] }[];
  byOwner: { name: string; total: number; breakdown?: Breakdown[] }[];
  byStatus: { status: string; count: number }[];
  validation: Validation[];
  variation: Variation | null;
}

const statusColors: Record<string, string> = {
  Registrada: '#0068a2',
  'En proceso': '#6543a5',
  Completada: '#08788b',
  Cancelada: '#9b591b',
};

@Component({
  imports: [FormsModule, RouterLink, ReportTools, AnalyticChart, BumiEChart],
  templateUrl: './stats.html',
  styleUrl: './stats.css',
})
export class DashboardPage {
  api = inject(Api);
  money = currency;
  date = dateText;
  number = new Intl.NumberFormat('es-MX');
  signed = new Intl.NumberFormat('es-MX', { signDisplay: 'exceptZero' });
  percentage = new Intl.NumberFormat('es-MX', { style: 'percent', maximumFractionDigits: 1 });
  stats = signal<Stats | null>(null);
  message = signal('');
  busy = signal(false);
  metric = signal<'total' | 'count'>('total');
  horizon = signal(3);
  scenario = signal(0);
  private readonly route = inject(ActivatedRoute);
  readonly analyst = signal(
    this.route.snapshot.data['analyst'] === true || this.route.snapshot.queryParamMap.get('panel') === 'ia'
  );
  applied = '';
  periodQuery: Record<string, string> = {};
  start = this.route.snapshot.queryParamMap.get('desde') ?? '';
  end = this.route.snapshot.queryParamMap.get('hasta') ?? '';
  status = this.route.snapshot.queryParamMap.get('estado') ?? '';
  owner = this.route.snapshot.queryParamMap.get('responsable') ?? '';
  statuses = ['Registrada', 'En proceso', 'Completada', 'Cancelada'];
  stages = ['Nueva', 'En seguimiento', 'Propuesta', 'Negociación', 'Ganada', 'Perdida'];

  readonly salesChart = computed(() =>
    (this.stats()?.months ?? []).map((month) => ({
      key: month.month,
      label: month.label,
      value: month[this.metric()],
      note:
        this.metric() === 'total'
          ? month.count + ' operaciones'
          : this.money.format(month.total) + ' en ventas',
    }))
  );

  private readonly projections = computed(() =>
    (this.stats()?.forecast.forecast ?? []).slice(0, this.horizon()).map((point) => ({
      key: 'forecast-' + point.label,
      label: point.label,
      value: this.adjust(point.estimate),
      low: this.adjust(point.low),
      high: this.adjust(point.high),
    }))
  );

  readonly projection = computed(() => {
    const data = this.stats();
    const through = data?.forecast.through;
    if (!data || !through) return [];
    const actual = data.months
      .filter((month) => month.month >= data.start && month.month <= through)
      .slice(-12);
    return [
      ...actual.map((month) => ({
        key: month.month,
        label: month.label,
        value: month.total,
        note: 'Venta registrada',
      })),
      ...this.projections(),
    ];
  });

  readonly scenarioTotals = computed(() =>
    this.projections().reduce(
      (sum, point) => ({
        value: sum.value + point.value,
        low: sum.low + point.low,
        high: sum.high + point.high,
      }),
      { value: 0, low: 0, high: 0 }
    )
  );

  readonly validationChart = computed(() =>
    (this.stats()?.validation ?? []).map((row) => ({
      key: row.label,
      label: row.label,
      value: row.actual,
      baseline: row.expected,
      note: 'Error ' + this.money.format(row.error),
    }))
  );

  readonly segments = computed(() => {
    const data = this.stats();
    if (!data?.salesCount) return [];
    return data.byStatus
      .filter((item) => item.count > 0)
      .map((item) => ({
        label: item.status,
        value: item.count,
        color: statusColors[item.status] ?? '#567783',
      }));
  });

  readonly statusOption = computed<EChartOption>(() => {
    const total = this.stats()?.salesCount ?? 0;
    const segments = this.segments();
    return {
      textStyle: { fontFamily: 'Bumi Inter, system-ui, sans-serif' },
      tooltip: {
        trigger: 'item',
        backgroundColor: 'rgba(16,45,67,.95)',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 12 },
        extraCssText: 'border-radius:10px;box-shadow:0 12px 30px rgba(13,44,71,.3);',
        formatter: (p: unknown) => {
          const row = p as { marker: string; name: string; value: number; percent: number };
          return `${row.marker} <strong>${row.name}</strong><br>${this.number.format(row.value)} operaciones · ${row.percent}%`;
        },
      },
      legend: {
        orient: 'vertical',
        right: 0,
        top: 'center',
        icon: 'roundRect',
        itemWidth: 11,
        itemHeight: 11,
        textStyle: { color: '#4e6475', fontSize: 12 },
      },
      animationDuration: 900,
      animationEasing: 'cubicOut',
      series: [
        {
          type: 'pie',
          radius: ['60%', '86%'],
          center: ['34%', '50%'],
          avoidLabelOverlap: true,
          itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 7 },
          label: {
            show: true,
            position: 'center',
            formatter: () => `{v|${this.number.format(total)}}\n{l|Operaciones}`,
            rich: {
              v: { fontSize: 24, fontWeight: 700, color: '#103554' },
              l: { fontSize: 11, color: '#4e6475' },
            },
          },
          emphasis: { scale: true, scaleSize: 6, label: { show: true } },
          data: segments.map((segment) => ({
            name: segment.label,
            value: segment.value,
            itemStyle: { color: segment.color },
          })),
        },
      ],
    };
  });

  readonly rankOptions = computed(() => {
    const data = this.stats();
    if (!data) return [];
    const present = this.statuses.filter((status) =>
      data.byStatus.some((item) => item.status === status && item.count > 0)
    );
    const stacks = (rows: { breakdown?: Breakdown[] }[]) =>
      present.map((status) => ({
        name: status,
        color: statusColors[status],
        data: rows.map((row) => row.breakdown?.find((part) => part.status === status)?.value ?? 0),
      }));
    return [
      {
        title: 'Ventas por responsable',
        subtitle: 'Importe en MXN desglosado por estado de venta',
        empty: 'Sin ventas en el periodo.',
        has: data.byOwner.length > 0,
        height: this.rankHeight(data.byOwner.length, true),
        option: this.rankBar(
          data.byOwner.map((item) => item.name),
          stacks(data.byOwner),
          this.money
        ),
      },
      {
        title: 'Productos más vendidos',
        subtitle: 'Unidades por estado de venta',
        empty: 'Sin productos vendidos en el periodo.',
        has: data.products.length > 0,
        height: this.rankHeight(data.products.length, true),
        option: this.rankBar(
          data.products.map((item) => item.name),
          stacks(data.products),
          this.number
        ),
      },
      {
        title: 'Oportunidades por etapa',
        subtitle: 'Distribución actual de las oportunidades',
        empty: 'Sin oportunidades en la cartera activa.',
        has: this.stages.some((stage) => this.stageCount(stage, data) > 0),
        height: this.rankHeight(this.stages.length, false),
        option: this.rankBar(
          this.stages,
          [
            {
              name: 'Oportunidades',
              data: this.stages.map((stage) => ({
                value: this.stageCount(stage, data),
                itemStyle: {
                  color: stage === 'Ganada' ? '#08788b' : stage === 'Perdida' ? '#9b591b' : '#0068a2',
                  borderRadius: [0, 5, 5, 0],
                },
              })),
            },
          ],
          this.number
        ),
      },
    ];
  });

  private rankHeight(rows: number, legend: boolean) {
    return Math.max(120, rows * 34 + (legend ? 34 : 14));
  }

  private rankBar(
    categories: string[],
    series: { name: string; color?: string; data: unknown[] }[],
    formatter: Intl.NumberFormat
  ): EChartOption {
    const stacked = series.length > 1;
    return {
      grid: { left: 4, right: 14, top: stacked ? 28 : 8, bottom: 2, containLabel: true },
      textStyle: { fontFamily: 'Bumi Inter, system-ui, sans-serif' },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: 'rgba(16,45,67,.95)',
        borderWidth: 0,
        textStyle: { color: '#fff', fontSize: 12 },
        extraCssText: 'border-radius:10px;',
        valueFormatter: (value: unknown) => formatter.format(value as number),
      },
      legend: stacked
        ? { top: 0, right: 0, itemWidth: 11, itemHeight: 11, textStyle: { color: '#4e6475', fontSize: 11 } }
        : undefined,
      xAxis: {
        type: 'value',
        axisLabel: { show: false },
        splitLine: { show: false },
        axisLine: { show: false },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: categories,
        inverse: true,
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: '#2a3f52', fontSize: 12 },
      },
      animationDuration: 700,
      animationEasing: 'cubicOut',
      animationDelay: (index: number) => index * 45,
      series: series.map((item, index) => ({
        name: item.name,
        type: 'bar',
        stack: 'total',
        barMaxWidth: 22,
        data: item.data,
        itemStyle: item.color
          ? { color: item.color, borderRadius: index === series.length - 1 ? [0, 5, 5, 0] : 0 }
          : undefined,
        emphasis: { focus: 'series' },
      })),
    };
  }

  ngOnInit() {
    void this.load();
  }

  async load() {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    const params = new URLSearchParams();
    if (this.start) params.set('desde', this.start);
    if (this.end) params.set('hasta', this.end);
    if (this.status) params.set('estado', this.status);
    if (this.owner) params.set('responsable', this.owner);
    try {
      const data = await this.api.get<Stats>('estadisticas?' + params);
      params.set('desde', data.start);
      params.set('hasta', data.end);
      this.applied = params.toString();
      const query: Record<string, string> = {};
      params.forEach((value, key) => (query[key] = value));
      this.periodQuery = query;
      this.stats.set(data);
      if (!this.start) this.start = data.start;
      if (!this.end) this.end = data.end;
    } catch (error) {
      this.message.set(errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  exportCsv() {
    const data = this.stats();
    if (!data) return;
    const rows: (string | number)[][] = [
      ['Informe comercial BUMI', data.start, data.end],
      ['Indicador', 'Valor'],
      ['Ventas', data.salesCount],
      ['Importe de ventas MXN', data.revenue],
      ['Clientes activos', data.clients],
      ['Prospectos activos', data.leads],
      ['Cotizaciones', data.quoteCount],
      ['Cotizaciones aceptadas', data.accepted],
      [],
      ['Mes', 'Ventas MXN', 'Operaciones'],
      ...data.months.map((item) => [item.label, item.total, item.count]),
      [],
      ['Etapa', 'Oportunidades'],
      ...this.stages.map((stage) => [stage, this.stageCount(stage, data)]),
      [],
      ['Responsable', 'Ventas MXN'],
      ...data.byOwner.map((item) => [item.name, item.total]),
      [],
      ['Producto', 'Unidades'],
      ...data.products.map((item) => [item.name, item.quantity]),
    ];
    const escape = (value: string | number) => {
      if (typeof value === 'number') return String(value);
      const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const content = '\uFEFF' + rows.map((values) => values.map(escape).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'BUMI-estadisticas-' + data.start + '-' + data.end + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  percent(value: number, max: number) {
    return this.percentage.format(this.ratio(value, max) / 100);
  }
  ratio(value: number, max: number) {
    return max > 0 ? (100 * value) / max : 0;
  }
  adjust(value: number) {
    return value * (1 + this.scenario() / 100);
  }
  stageCount(stage: string, stats: Stats) {
    return stats.stages.find((x) => x.stage === stage)?.count || 0;
  }
}
