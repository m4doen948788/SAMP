import React, { useRef, useCallback, useState, useId } from 'react';
import { toPng } from 'html-to-image';
import ExcelJS from 'exceljs';
import { Download, FileSpreadsheet, BarChart2, AlertTriangle } from 'lucide-react';

interface ChartDataPoint {
  label: string;
  value: number;
}

interface ChartSeries {
  name: string;
  data: ChartDataPoint[];
}

interface ChartSpec {
  type: 'bar' | 'column' | 'line' | 'pie' | 'donut';
  title: string;
  data?: ChartDataPoint[];
  series?: ChartSeries[];
  unit?: string;
  color?: string;
}

const COLOR_PALETTES: Record<string, string[]> = {
  indigo:  ['#4f46e5', '#6366f1', '#818cf8', '#38bdf8', '#0ea5e9', '#8b5cf6', '#a78bfa', '#3730a3'],
  emerald: ['#059669', '#10b981', '#34d399', '#14b8a6', '#0d9488', '#6ee7b7', '#047857', '#065f46'],
  rose:    ['#e11d48', '#f43f5e', '#fb7185', '#f97316', '#ec4899', '#fda4af', '#be123c', '#9f1239'],
  amber:   ['#d97706', '#f59e0b', '#fbbf24', '#f97316', '#eab308', '#fcd34d', '#b45309', '#92400e'],
  sky:     ['#0284c7', '#0ea5e9', '#38bdf8', '#6366f1', '#14b8a6', '#7dd3fc', '#0369a1', '#075985'],
};

const MULTI_SERIES_COLORS = [
  '#4f46e5', // Indigo
  '#e11d48', // Rose
  '#059669', // Emerald
  '#d97706', // Amber
  '#0284c7', // Sky
  '#7c3aed', // Violet
];

const formatNum = (val: number): string => {
  if (!Number.isFinite(val)) return '0';
  return Number.isInteger(val)
    ? val.toLocaleString('id-ID')
    : val.toLocaleString('id-ID', { maximumFractionDigits: 2 });
};

const formatCompactTick = (val: number): string => {
  if (Math.abs(val) >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (Math.abs(val) >= 1_000_000) return `${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}Jt`;
  if (Math.abs(val) >= 10_000) return `${(val / 1_000).toFixed(0)}rb`;
  return formatNum(val);
};

const truncateLabel = (text: string, maxLen: number): string =>
  text.length > maxLen ? `${text.slice(0, maxLen - 1)}…` : text;

const BAR_HEIGHT = 38;

function NayaxaBarChart({
  data,
  unit,
  colors,
  width,
  uid,
}: {
  data: ChartDataPoint[];
  unit: string;
  colors: string[];
  width: number;
  uid: string;
}) {
  const PAD = { top: 14, right: 78, bottom: 18, left: 175 };
  const maxValue = Math.max(...data.map(d => d.value), 1);
  const innerWidth = width - PAD.left - PAD.right;
  const innerHeight = data.length * BAR_HEIGHT;
  const totalHeight = innerHeight + PAD.top + PAD.bottom;

  return (
    <svg viewBox={`0 0 ${width} ${totalHeight}`} className="w-full h-auto block select-none">
      <defs>
        {colors.map((c, idx) => (
          <linearGradient key={idx} id={`${uid}-bar-${idx}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor={c} stopOpacity="0.88" />
            <stop offset="100%" stopColor={c} stopOpacity="1" />
          </linearGradient>
        ))}
      </defs>
      {/* Vertical guide lines */}
      {[0.25, 0.5, 0.75, 1].map(pct => {
        const gx = PAD.left + pct * innerWidth;
        return (
          <line
            key={pct}
            x1={gx}
            y1={PAD.top}
            x2={gx}
            y2={PAD.top + innerHeight}
            stroke="#e2e8f0"
            strokeWidth={1}
            strokeDasharray="3 3"
          />
        );
      })}
      {data.map((d, i) => {
        const barWidth = (Math.max(0, d.value) / maxValue) * innerWidth;
        const y = PAD.top + i * BAR_HEIGHT + 7;
        const h = BAR_HEIGHT - 14;
        const colorIdx = i % colors.length;
        const color = colors[colorIdx];
        return (
          <g key={i}>
            <title>{`${d.label}: ${formatNum(d.value)}${unit}`}</title>
            <rect x={PAD.left} y={y} width={innerWidth} height={h} rx={6} fill="#f1f5f9" />
            <rect
              x={PAD.left}
              y={y}
              width={Math.max(barWidth, 4)}
              height={h}
              rx={6}
              fill={`url(#${uid}-bar-${colorIdx})`}
            />
            <text
              x={PAD.left - 10}
              y={y + h / 2}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={11.5}
              fontWeight="500"
              fill="#334155"
              fontFamily="inherit"
            >
              {truncateLabel(d.label, 23)}
            </text>
            <text
              x={PAD.left + Math.max(barWidth, 4) + 8}
              y={y + h / 2}
              dominantBaseline="middle"
              fontSize={11.5}
              fontWeight="700"
              fill={color}
              fontFamily="inherit"
            >
              {formatNum(d.value)}
              {unit}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function NayaxaColumnChart({
  data,
  unit,
  colors,
  width,
  uid,
}: {
  data: ChartDataPoint[];
  unit: string;
  colors: string[];
  width: number;
  uid: string;
}) {
  const rotateLabels = data.length > 6 || data.some(d => d.label.length > 9);
  const PAD = { top: 26, right: 18, bottom: rotateLabels ? 68 : 44, left: 54 };
  const maxValue = Math.max(...data.map(d => d.value), 1);
  const innerWidth = width - PAD.left - PAD.right;
  const innerHeight = 205;
  const totalHeight = innerHeight + PAD.top + PAD.bottom;
  const slotW = innerWidth / Math.max(data.length, 1);
  const barWidth = Math.min(Math.max(slotW * 0.62, 12), 46);

  return (
    <svg viewBox={`0 0 ${width} ${totalHeight}`} className="w-full h-auto block select-none">
      <defs>
        {colors.map((c, idx) => (
          <linearGradient key={idx} id={`${uid}-col-${idx}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={c} stopOpacity="1" />
            <stop offset="100%" stopColor={c} stopOpacity="0.78" />
          </linearGradient>
        ))}
      </defs>
      {/* Grid lines & Y ticks */}
      {[0, 0.25, 0.5, 0.75, 1].map(pct => {
        const y = PAD.top + innerHeight - pct * innerHeight;
        const tickVal = maxValue * pct;
        return (
          <g key={pct}>
            <line
              x1={PAD.left}
              y1={y}
              x2={PAD.left + innerWidth}
              y2={y}
              stroke={pct === 0 ? '#cbd5e1' : '#e2e8f0'}
              strokeWidth={1}
              strokeDasharray={pct === 0 ? undefined : '4 3'}
            />
            <text
              x={PAD.left - 8}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={10}
              fill="#64748b"
              fontFamily="inherit"
            >
              {formatCompactTick(tickVal)}
            </text>
          </g>
        );
      })}
      {data.map((d, i) => {
        const barH = (Math.max(0, d.value) / maxValue) * innerHeight;
        const x = PAD.left + i * slotW + (slotW - barWidth) / 2;
        const y = PAD.top + innerHeight - barH;
        const colorIdx = i % colors.length;
        const color = colors[colorIdx];
        const labelX = x + barWidth / 2;
        const labelY = PAD.top + innerHeight + 12;

        return (
          <g key={i}>
            <title>{`${d.label}: ${formatNum(d.value)}${unit}`}</title>
            <rect
              x={x}
              y={y}
              width={barWidth}
              height={Math.max(barH, 3)}
              rx={5}
              fill={`url(#${uid}-col-${colorIdx})`}
            />
            <text
              x={labelX}
              y={y - 6}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight="700"
              fill={color}
              fontFamily="inherit"
            >
              {formatNum(d.value)}
              {data.length <= 7 ? unit : ''}
            </text>
            {rotateLabels ? (
              <text
                x={labelX}
                y={labelY}
                textAnchor="end"
                fontSize={10.5}
                fill="#475569"
                fontFamily="inherit"
                transform={`rotate(-30 ${labelX} ${labelY})`}
              >
                {truncateLabel(d.label, 14)}
              </text>
            ) : (
              <text
                x={labelX}
                y={labelY + 4}
                textAnchor="middle"
                fontSize={11}
                fill="#475569"
                fontFamily="inherit"
              >
                {truncateLabel(d.label, 12)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function NayaxaLineChart({
  data,
  unit,
  colors,
  width,
  uid,
}: {
  data: ChartDataPoint[];
  unit: string;
  colors: string[];
  width: number;
  uid: string;
}) {
  const rotateLabels = data.length > 7 || data.some(d => d.label.length > 9);
  const PAD = { top: 28, right: 26, bottom: rotateLabels ? 64 : 42, left: 54 };
  const maxValue = Math.max(...data.map(d => d.value), 1);
  const innerWidth = width - PAD.left - PAD.right;
  const innerHeight = 195;
  const totalHeight = innerHeight + PAD.top + PAD.bottom;
  const color = colors[0];

  const points = data.map((d, i) => {
    const x = PAD.left + (i / Math.max(data.length - 1, 1)) * innerWidth;
    const y = PAD.top + innerHeight - (Math.max(0, d.value) / maxValue) * innerHeight;
    return { x, y, ...d };
  });
  const polyline = points.map(p => `${p.x},${p.y}`).join(' ');
  const area =
    points.length > 0
      ? `M${points[0].x},${PAD.top + innerHeight} ` +
        points.map(p => `L${p.x},${p.y}`).join(' ') +
        ` L${points[points.length - 1].x},${PAD.top + innerHeight} Z`
      : '';

  return (
    <svg viewBox={`0 0 ${width} ${totalHeight}`} className="w-full h-auto block select-none">
      <defs>
        <linearGradient id={`${uid}-lineGrad`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map(pct => {
        const y = PAD.top + innerHeight - pct * innerHeight;
        return (
          <g key={pct}>
            <line
              x1={PAD.left}
              y1={y}
              x2={PAD.left + innerWidth}
              y2={y}
              stroke={pct === 0 ? '#cbd5e1' : '#e2e8f0'}
              strokeWidth={1}
              strokeDasharray={pct === 0 ? undefined : '4 3'}
            />
            <text
              x={PAD.left - 8}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={10}
              fill="#64748b"
              fontFamily="inherit"
            >
              {formatCompactTick(maxValue * pct)}
            </text>
          </g>
        );
      })}
      {area && <path d={area} fill={`url(#${uid}-lineGrad)`} />}
      <polyline
        points={polyline}
        fill="none"
        stroke={color}
        strokeWidth={2.75}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {points.map((p, i) => {
        const labelY = PAD.top + innerHeight + 14;
        return (
          <g key={i}>
            <title>{`${p.label}: ${formatNum(p.value)}${unit}`}</title>
            <circle cx={p.x} cy={p.y} r={4.5} fill="#ffffff" stroke={color} strokeWidth={2.5} />
            <text
              x={p.x}
              y={p.y - 10}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight="700"
              fill={color}
              fontFamily="inherit"
            >
              {formatNum(p.value)}
              {data.length <= 7 ? unit : ''}
            </text>
            {rotateLabels ? (
              <text
                x={p.x}
                y={labelY}
                textAnchor="end"
                fontSize={10.5}
                fill="#475569"
                fontFamily="inherit"
                transform={`rotate(-30 ${p.x} ${labelY})`}
              >
                {truncateLabel(p.label, 14)}
              </text>
            ) : (
              <text
                x={p.x}
                y={labelY + 2}
                textAnchor="middle"
                fontSize={11}
                fill="#475569"
                fontFamily="inherit"
              >
                {truncateLabel(p.label, 12)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function NayaxaMultiLineChart({
  series,
  unit,
  width,
  uid,
}: {
  series: ChartSeries[];
  unit: string;
  width: number;
  uid: string;
}) {
  const labels = series[0]?.data.map(d => d.label) || [];
  const rotateLabels = labels.length > 7 || labels.some(l => l.length > 8);
  const PAD = { top: 24, right: 24, bottom: rotateLabels ? 64 : 42, left: 54 };
  const innerWidth = width - PAD.left - PAD.right;
  const innerHeight = 195;
  const legendRows = Math.ceil(series.length / 3);
  const legendHeight = legendRows * 22 + 12;
  const totalHeight = innerHeight + PAD.top + PAD.bottom + legendHeight;

  const allValues = series.flatMap(s => s.data.map(d => d.value));
  const maxValue = Math.max(...allValues, 1);

  const getPoints = (s: ChartSeries) =>
    s.data.map((d, i) => ({
      x: PAD.left + (i / Math.max(labels.length - 1, 1)) * innerWidth,
      y: PAD.top + innerHeight - (Math.max(0, d.value) / maxValue) * innerHeight,
      ...d,
    }));

  const legendStartY = PAD.top + innerHeight + (rotateLabels ? 60 : 38);

  return (
    <svg viewBox={`0 0 ${width} ${totalHeight}`} className="w-full h-auto block select-none">
      <defs>
        {series.map((_, i) => {
          const c = MULTI_SERIES_COLORS[i % MULTI_SERIES_COLORS.length];
          return (
            <linearGradient key={i} id={`${uid}-ml-${i}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={c} stopOpacity="0.18" />
              <stop offset="100%" stopColor={c} stopOpacity="0.01" />
            </linearGradient>
          );
        })}
      </defs>
      {[0, 0.25, 0.5, 0.75, 1].map(pct => {
        const y = PAD.top + innerHeight - pct * innerHeight;
        return (
          <g key={pct}>
            <line
              x1={PAD.left}
              y1={y}
              x2={PAD.left + innerWidth}
              y2={y}
              stroke={pct === 0 ? '#cbd5e1' : '#e2e8f0'}
              strokeWidth={1}
              strokeDasharray={pct === 0 ? undefined : '4 3'}
            />
            <text
              x={PAD.left - 8}
              y={y}
              textAnchor="end"
              dominantBaseline="middle"
              fontSize={10}
              fill="#64748b"
              fontFamily="inherit"
            >
              {formatCompactTick(maxValue * pct)}
            </text>
          </g>
        );
      })}
      {series.map((s, si) => {
        const pts = getPoints(s);
        const color = MULTI_SERIES_COLORS[si % MULTI_SERIES_COLORS.length];
        const polyline = pts.map(p => `${p.x},${p.y}`).join(' ');
        const area =
          pts.length > 0
            ? `M${pts[0].x},${PAD.top + innerHeight} ` +
              pts.map(p => `L${p.x},${p.y}`).join(' ') +
              ` L${pts[pts.length - 1].x},${PAD.top + innerHeight} Z`
            : '';
        return (
          <g key={si}>
            {area && <path d={area} fill={`url(#${uid}-ml-${si})`} />}
            <polyline
              points={polyline}
              fill="none"
              stroke={color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {pts.map((p, i) => (
              <g key={i}>
                <title>{`${s.name} (${p.label}): ${formatNum(p.value)}${unit}`}</title>
                <circle cx={p.x} cy={p.y} r={3.8} fill="#ffffff" stroke={color} strokeWidth={2.2} />
              </g>
            ))}
          </g>
        );
      })}
      {getPoints(series[0] || { name: '', data: [] }).map((p, i) => {
        const labelY = PAD.top + innerHeight + 14;
        return rotateLabels ? (
          <text
            key={i}
            x={p.x}
            y={labelY}
            textAnchor="end"
            fontSize={10}
            fill="#475569"
            fontFamily="inherit"
            transform={`rotate(-30 ${p.x} ${labelY})`}
          >
            {truncateLabel(labels[i] || '', 12)}
          </text>
        ) : (
          <text
            key={i}
            x={p.x}
            y={labelY + 2}
            textAnchor="middle"
            fontSize={10.5}
            fill="#475569"
            fontFamily="inherit"
          >
            {truncateLabel(labels[i] || '', 10)}
          </text>
        );
      })}
      {series.map((s, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const lx = PAD.left + col * ((width - PAD.left - 16) / Math.min(series.length, 3));
        const ly = legendStartY + row * 22;
        const c = MULTI_SERIES_COLORS[i % MULTI_SERIES_COLORS.length];
        return (
          <g key={i}>
            <circle cx={lx + 6} cy={ly + 6} r={5} fill={c} />
            <text
              x={lx + 16}
              y={ly + 6}
              dominantBaseline="middle"
              fontSize={11}
              fontWeight="600"
              fill="#334155"
              fontFamily="inherit"
            >
              {truncateLabel(s.name, 18)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function NayaxaPieChart({
  data,
  unit,
  colors,
  width,
  donut,
}: {
  data: ChartDataPoint[];
  unit: string;
  colors: string[];
  width: number;
  donut?: boolean;
}) {
  const cx = width / 2;
  const r = 94;
  const cy = r + 16;
  const innerR = donut ? r * 0.56 : 0;
  const total = Math.max(
    data.reduce((s, d) => s + Math.max(0, d.value), 0),
    1
  );

  let angle = -Math.PI / 2;
  const slices = data.map((d, i) => {
    const val = Math.max(0, d.value);
    const ratio = val / total;
    const slice = ratio * 2 * Math.PI;
    const startAngle = angle;
    angle += slice;
    const endAngle = angle;
    const midAngle = startAngle + slice / 2;

    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const large = slice > Math.PI ? 1 : 0;
    const path =
      ratio >= 0.999
        ? `M${cx},${cy - r} A${r},${r} 0 1,1 ${cx - 0.01},${cy - r} Z`
        : `M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large},1 ${x2},${y2} Z`;

    const labelR = donut ? (r + innerR) / 2 : r * 0.64;
    const lx = cx + labelR * Math.cos(midAngle);
    const ly = cy + labelR * Math.sin(midAngle);
    const pct = Math.round(ratio * 100);
    return { path, color: colors[i % colors.length], label: d.label, value: d.value, pct, ratio, lx, ly };
  });

  const legendY = cy + r + 24;
  const legendRows = Math.ceil(data.length / 2);
  const totalHeight = legendY + legendRows * 24 + 12;

  return (
    <svg viewBox={`0 0 ${width} ${totalHeight}`} className="w-full h-auto block select-none">
      {slices.map((s, i) => (
        <g key={i}>
          <title>{`${s.label}: ${formatNum(s.value)}${unit} (${s.pct}%)`}</title>
          <path d={s.path} fill={s.color} stroke="#ffffff" strokeWidth={2} />
          {s.ratio >= 0.06 && (
            <text
              x={s.lx}
              y={s.ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={11}
              fontWeight="700"
              fill="#ffffff"
              fontFamily="inherit"
            >
              {s.pct}%
            </text>
          )}
        </g>
      ))}
      {donut && (
        <g>
          <circle cx={cx} cy={cy} r={innerR} fill="#ffffff" />
          <text
            x={cx}
            y={cy - 7}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={10}
            fontWeight="600"
            fill="#64748b"
            fontFamily="inherit"
          >
            TOTAL
          </text>
          <text
            x={cx}
            y={cy + 10}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={13.5}
            fontWeight="800"
            fill="#1e293b"
            fontFamily="inherit"
          >
            {formatCompactTick(total)}
          </text>
        </g>
      )}
      {slices.map((s, i) => {
        const col = i % 2;
        const row = Math.floor(i / 2);
        const lx2 = col === 0 ? 18 : width / 2 + 10;
        const ly2 = legendY + row * 24;
        return (
          <g key={i}>
            <rect x={lx2} y={ly2} width={11} height={11} rx={3} fill={s.color} />
            <text
              x={lx2 + 17}
              y={ly2 + 6}
              dominantBaseline="middle"
              fontSize={11}
              fontWeight="500"
              fill="#334155"
              fontFamily="inherit"
            >
              {truncateLabel(s.label, 17)} ({formatNum(s.value)} • {s.pct}%)
            </text>
          </g>
        );
      })}
    </svg>
  );
}

interface NayaxaChartProps {
  spec: ChartSpec;
}

const CHART_TYPE_LABELS: Record<string, string> = {
  bar: 'Bar Horizontal',
  column: 'Kolom',
  line: 'Garis Tren',
  pie: 'Lingkaran',
  donut: 'Donat',
};

const NayaxaChart: React.FC<NayaxaChartProps> = ({ spec }) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const rawUid = useId();
  const uid = rawUid.replace(/:/g, '');

  const hasSingleSeries = spec?.data && Array.isArray(spec.data) && spec.data.length > 0;
  const hasMultiSeries = spec?.series && Array.isArray(spec.series) && spec.series.length > 0;
  if (!spec || (!hasSingleSeries && !hasMultiSeries)) {
    return (
      <div className="mt-3 p-4 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs flex items-center gap-2">
        <AlertTriangle size={14} />
        <span>Data grafik tidak lengkap atau format tidak didukung.</span>
      </div>
    );
  }

  const colors = COLOR_PALETTES[spec.color || 'indigo'] || COLOR_PALETTES.indigo;
  const unit = spec.unit ? ` ${spec.unit}` : '';
  const chartWidth = 540;
  const accentColor = colors[0];
  const safeFilename = (spec.title || 'Grafik_Nayaxa').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_') || 'Grafik_Nayaxa';

  const handleDownloadPng = useCallback(async () => {
    if (!chartRef.current) return;
    try {
      const dataUrl = await toPng(chartRef.current, { backgroundColor: '#ffffff', pixelRatio: 2 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${safeFilename}.png`;
      a.click();
    } catch (e) {
      console.error('PNG export failed:', e);
    }
  }, [safeFilename]);

  const handleDownloadExcel = useCallback(async () => {
    if (isExportingExcel) return;
    setIsExportingExcel(true);
    try {
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Nayaxa AI';
      wb.created = new Date();
      const ws = wb.addWorksheet('Grafik & Data', {
        views: [{ showGridLines: true }],
      });

      const isMulti = Boolean(spec.series && spec.series.length > 0);
      const headers = isMulti
        ? ['Label', ...spec.series!.map(s => s.name)]
        : ['Label', spec.unit ? `Nilai (${spec.unit})` : 'Nilai'];

      const tableRows: (string | number)[][] = isMulti
        ? (() => {
            const labels = [...new Set(spec.series!.flatMap(s => s.data.map(d => d.label)))];
            return labels.map(label => [
              label,
              ...spec.series!.map(s => {
                const pt = s.data.find(d => d.label === label);
                return pt?.value ?? '';
              }),
            ]);
          })()
        : (spec.data || []).map(d => [d.label, d.value]);

      const colCount = headers.length;
      const lastColLetter = String.fromCharCode(64 + Math.min(colCount, 26));
      const accentHex = accentColor.replace('#', '').toUpperCase();

      // Baris 1: Judul Grafik
      ws.mergeCells(`A1:${lastColLetter}1`);
      const titleCell = ws.getCell('A1');
      titleCell.value = spec.title || 'Grafik Nayaxa';
      titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
      titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${accentHex}` } };
      titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      ws.getRow(1).height = 28;

      // Baris 2: Subjudul (Satuan & Tanggal Ekspor)
      ws.mergeCells(`A2:${lastColLetter}2`);
      const subCell = ws.getCell('A2');
      const dateStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
      subCell.value = `${spec.unit ? `Satuan: ${spec.unit}  •  ` : ''}Diekspor dari Nayaxa AI (${dateStr})`;
      subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
      subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
      subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
      ws.getRow(2).height = 20;

      // Baris 4: Header Tabel
      const headerRow = ws.getRow(4);
      headerRow.height = 24;
      headers.forEach((h, idx) => {
        const cell = headerRow.getCell(idx + 1);
        cell.value = h;
        cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E293B' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
        cell.alignment = { vertical: 'middle', horizontal: idx === 0 ? 'left' : 'right' };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'medium', color: { argb: `FF${accentHex}` } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });

      // Baris Data
      tableRows.forEach((rowVals, rIdx) => {
        const row = ws.getRow(5 + rIdx);
        row.height = 20;
        const isEven = rIdx % 2 === 1;
        rowVals.forEach((val, cIdx) => {
          const cell = row.getCell(cIdx + 1);
          cell.value = val;
          cell.font = { name: 'Calibri', size: 11, color: { argb: 'FF334155' } };
          if (isEven) {
            cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
          }
          if (cIdx > 0 && typeof val === 'number') {
            cell.numFmt = Number.isInteger(val) ? '#,##0' : '#,##0.##';
            cell.alignment = { vertical: 'middle', horizontal: 'right' };
          } else {
            cell.alignment = { vertical: 'middle', horizontal: 'left' };
          }
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
        });
      });

      // Auto-width kolom tabel
      headers.forEach((h, cIdx) => {
        const maxLen = Math.max(
          h.length + 4,
          ...tableRows.map(r => String(r[cIdx] ?? '').length + 4),
          cIdx === 0 ? 22 : 14
        );
        ws.getColumn(cIdx + 1).width = Math.min(maxLen, 40);
      });

      // Sematkan gambar grafik PNG (lengkap dengan judul) di samping tabel
      if (chartRef.current) {
        const dataUrl = await toPng(chartRef.current, { backgroundColor: '#ffffff', pixelRatio: 2 });
        const base64 = dataUrl.split(',')[1];
        if (base64) {
          const imgId = wb.addImage({ base64, extension: 'png' });
          const rect = chartRef.current.getBoundingClientRect();
          const targetW = 540;
          const targetH = rect.width > 0 ? Math.round((rect.height / rect.width) * targetW) : 360;
          ws.addImage(imgId, {
            tl: { col: colCount + 1, row: 0 },
            ext: { width: targetW, height: targetH },
          });
        }
      }

      const buffer = await wb.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeFilename}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      console.error('Excel export failed:', e);
    } finally {
      setIsExportingExcel(false);
    }
  }, [spec, accentColor, safeFilename, isExportingExcel]);

  const renderChart = () => {
    if (spec.series && spec.series.length > 0) {
      return <NayaxaMultiLineChart series={spec.series} unit={unit} width={chartWidth} uid={uid} />;
    }
    const data = spec.data || [];
    switch (spec.type) {
      case 'bar':
        return <NayaxaBarChart data={data} unit={unit} colors={colors} width={chartWidth} uid={uid} />;
      case 'column':
        return <NayaxaColumnChart data={data} unit={unit} colors={colors} width={chartWidth} uid={uid} />;
      case 'line':
        return <NayaxaLineChart data={data} unit={unit} colors={colors} width={chartWidth} uid={uid} />;
      case 'pie':
        return <NayaxaPieChart data={data} unit={unit} colors={colors} width={chartWidth} />;
      case 'donut':
        return <NayaxaPieChart data={data} unit={unit} colors={colors} width={chartWidth} donut />;
      default:
        return <NayaxaBarChart data={data} unit={unit} colors={colors} width={chartWidth} uid={uid} />;
    }
  };

  const chartTypeLabel = hasMultiSeries ? 'Multi-Garis' : (CHART_TYPE_LABELS[spec.type] || 'Grafik');

  return (
    <div className="mt-3 rounded-2xl border border-slate-200/90 overflow-hidden shadow-sm bg-white w-full max-w-[560px]">
      {/* Toolbar atas */}
      <div className="px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${accentColor}15`, color: accentColor }}
          >
            <BarChart2 size={14} />
          </span>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
            Visualisasi Data • {chartTypeLabel}
          </span>
        </div>
        {spec.unit && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/70 text-slate-600 shrink-0">
            {spec.unit}
          </span>
        )}
      </div>

      {/* Area yang diekspor ke PNG & disematkan ke Excel (Judul + Grafik) */}
      <div ref={chartRef} className="px-4 pt-4 pb-3 bg-white">
        <div className="mb-3 pb-2 border-b border-slate-100">
          <h4 className="text-sm font-bold text-slate-800 leading-snug">{spec.title}</h4>
          {spec.unit && (
            <p className="text-[11px] text-slate-500 mt-0.5">Satuan: {spec.unit}</p>
          )}
        </div>
        {renderChart()}
      </div>

      {/* Tombol Ekspor */}
      <div className="flex gap-2 px-4 pb-3.5 pt-2 border-t border-slate-100 bg-slate-50/40">
        <button
          onClick={handleDownloadPng}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-2xs"
        >
          <Download size={13} />
          Unduh PNG
        </button>
        <button
          onClick={handleDownloadExcel}
          disabled={isExportingExcel}
          className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-xl border border-emerald-200 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-100/70 disabled:opacity-60 transition-colors shadow-2xs"
        >
          <FileSpreadsheet size={13} />
          {isExportingExcel ? 'Menyiapkan Excel...' : 'Unduh Excel'}
        </button>
      </div>
    </div>
  );
};

export default NayaxaChart;
