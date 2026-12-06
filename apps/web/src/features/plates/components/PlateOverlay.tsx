// The highlight over a plate, the same in a card, the viewer and the zoom: a layer that takes the image's whole box. The
// lines keep their width at any size; the current mark is orange, the others yellow.
import { FONT_SIZE, LAYER_WIDTH, layerHeight, overlayShapes } from '../model/overlay';
import type { NameShape } from '../model/overlay';
import type { LitMark } from '../model/plateMarks';

const YELLOW = { fill: 'rgba(250,204,21,.42)', stroke: '#eab308' };
const ORANGE = { fill: 'rgba(234,88,12,.35)', stroke: '#ea580c' };
const thin = { vectorEffect: 'non-scaling-stroke' } as const;

export function PlateOverlay({
  marks,
  width,
  height,
  current = -1,
  names,
}: {
  marks: readonly LitMark[];
  width: number;
  height: number;
  current?: number;
  names: boolean;
}) {
  const shapes = overlayShapes(marks, { width, height }, current, names);
  return (
    <svg
      viewBox={`0 0 ${String(LAYER_WIDTH)} ${String(layerHeight(width, height))}`}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full"
    >
      {shapes.map((s) => {
        const color = s.current ? ORANGE : YELLOW;
        if (s.kind === 'rect') {
          return (
            <g key={s.key}>
              <rect
                x={s.rect.x}
                y={s.rect.y}
                width={s.rect.w}
                height={s.rect.h}
                rx={4}
                fill={color.fill}
                stroke={color.stroke}
                strokeWidth={s.current ? 3.5 : 2}
                style={thin}
              />
              {s.name ? <Name name={s.name} current={s.current} /> : null}
            </g>
          );
        }
        const width = s.current ? 4 : 3;
        return (
          <g key={s.key}>
            <circle
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="none"
              stroke="#fff"
              strokeWidth={6}
              style={thin}
            />
            <circle
              cx={s.cx}
              cy={s.cy}
              r={s.r}
              fill="none"
              stroke={color.stroke}
              strokeWidth={width}
              style={thin}
            />
            {s.name ? (
              <>
                <line
                  {...s.name.line}
                  stroke={color.stroke}
                  strokeWidth={s.current ? 4 : 2.5}
                  style={thin}
                />
                <Name name={s.name} current={s.current} />
              </>
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}

function Name({ name, current }: { name: NameShape; current: boolean }) {
  return (
    <>
      <rect
        x={name.box.x}
        y={name.box.y}
        width={name.box.w}
        height={name.box.h}
        rx={6}
        fill={current ? ORANGE.stroke : '#fffbe8'}
        stroke={current ? ORANGE.stroke : YELLOW.stroke}
        strokeWidth={2}
        style={thin}
      />
      <text
        x={name.at.x}
        y={name.at.y}
        fill={current ? '#fff' : '#14202a'}
        fontSize={FONT_SIZE}
        fontWeight={600}
      >
        {name.text}
      </text>
    </>
  );
}
