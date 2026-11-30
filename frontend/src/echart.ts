import { AfterViewInit, Component, ElementRef, OnDestroy, effect, inject, input } from '@angular/core';
import * as echarts from 'echarts/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { GraphicComponent, GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  LineChart,
  BarChart,
  PieChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  GraphicComponent,
  CanvasRenderer,
]);

export type EChartOption = Parameters<echarts.ECharts['setOption']>[0];

const reducedMotion =
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Envoltorio ligero de ECharts para Angular: recibe una opción y la mantiene
 * sincronizada, se redimensiona solo y respeta la preferencia de menos movimiento.
 */
@Component({
  selector: 'bumi-echart',
  template: `<div
    class="bumi-echart"
    [style.height.px]="height()"
    role="img"
    [attr.aria-label]="caption()"
  ></div>`,
  styles: [
    `
      :host {
        display: block;
        min-width: 0;
      }
      .bumi-echart {
        width: 100%;
      }
    `,
  ],
})
export class BumiEChart implements AfterViewInit, OnDestroy {
  readonly option = input.required<EChartOption>();
  readonly height = input(300);
  readonly caption = input('');
  private readonly host = inject(ElementRef<HTMLElement>);
  private chart?: echarts.ECharts;
  private observer?: ResizeObserver;

  constructor() {
    effect(() => {
      const option = this.option();
      if (this.chart) this.apply(option);
    });
  }

  ngAfterViewInit() {
    const element = this.host.nativeElement.querySelector('.bumi-echart') as HTMLElement;
    this.chart = echarts.init(element, undefined, { renderer: 'canvas' });
    this.apply(this.option());
    this.observer = new ResizeObserver(() => this.chart?.resize());
    this.observer.observe(element);
  }

  ngOnDestroy() {
    this.observer?.disconnect();
    this.chart?.dispose();
  }

  private apply(option: EChartOption) {
    this.chart?.setOption({ animation: !reducedMotion, ...(option as object) }, { notMerge: true });
  }
}
