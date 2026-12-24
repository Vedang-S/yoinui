import { useEffect, useId, useMemo, useState } from 'react';
import rough from 'roughjs';
import { buildPersonalConstellationEdges, seededUnit } from '../lib/skyCraft.js';
import { useTheme } from '../themes/useTheme.js';
import './MonthConstellationLayer.css';

/**
 * Draws whisper-faint stitched thread between nearby saved stars within a
 * calendar month, trimming cleanly around each star's stitches so the
 * sky gradually connects personal memories without feeling cluttered.
 */
export function MonthConstellationLayer({
  calendarRef,
  calendar,
  entries,
  monthKey,
  highlightDay = null,
  animateNewDay = false,
}) {
  const { theme } = useTheme();
  const ambient = theme.animation?.ambient;
  const enabled = Boolean(ambient && ambient.personalConstellation !== false);
  const maskUid = useId();
  const [measured, setMeasured] = useState(null);

  const renderKey = useMemo(() => {
    const days = entries.map((e) => e.day).join(',');
    return `${monthKey}:${days}`;
  }, [entries, monthKey]);

  useEffect(() => {
    if (!enabled || entries.length < 2) return undefined;
    const container = calendarRef?.current;
    if (!container || typeof ResizeObserver === 'undefined') return undefined;

    const cellByDay = new Map();
    for (const cell of calendar?.cells ?? []) {
      if (cell.kind === 'day') {
        cellByDay.set(cell.day, cell);
      }
    }
    const entryByDay = new Map(entries.map((entry) => [entry.day, entry]));

    const measure = () => {
      const calRect = container.getBoundingClientRect();
      if (calRect.width < 1 || calRect.height < 1) return;

      const starNodes = container.querySelectorAll('[data-saved-day]');
      const points = [];

      for (const el of starNodes) {
        const day = Number(el.dataset.savedDay);
        const cell = cellByDay.get(day);
        const entry = entryByDay.get(day);
        if (!cell || !entry) continue;

        const rect = el.getBoundingClientRect();
        const x = Number((rect.left + rect.width / 2 - calRect.left).toFixed(1));
        const y = Number((rect.top + rect.height / 2 - calRect.top).toFixed(1));

        points.push({
          day,
          col: cell.col,
          row: cell.row,
          x,
          y,
          seed: entry.seed,
        });
      }

      setMeasured({
        key: renderKey,
        width: Math.round(calRect.width),
        height: Math.round(calRect.height),
        points,
      });
    };

    const observer = new ResizeObserver(measure);
    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, [calendar, calendarRef, enabled, entries, renderKey]);

  const threadPaths = useMemo(() => {
    if (!enabled || !measured || measured.key !== renderKey || measured.points.length < 2) {
      return [];
    }

    const edges = buildPersonalConstellationEdges(measured.points);
    if (edges.length === 0) return [];

    const generator = rough.generator();
    const list = [];

    for (const edge of edges) {
      const dx = edge.to.x - edge.from.x;
      const dy = edge.to.y - edge.from.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 36) continue;

      const inset = Math.min(23, dist * 0.28);
      const ux = dx / dist;
      const uy = dy / dist;

      const sx = Number((edge.from.x + ux * inset).toFixed(1));
      const sy = Number((edge.from.y + uy * inset).toFixed(1));
      const ex = Number((edge.to.x - ux * inset).toFixed(1));
      const ey = Number((edge.to.y - uy * inset).toFixed(1));

      const px = -uy;
      const py = ux;
      const bowSign = seededUnit(edge.seed, 5) > 0.5 ? 1 : -1;
      const bowMag = Math.min(12, dist * 0.085) * bowSign;
      const mx = Number(((sx + ex) / 2 + px * bowMag).toFixed(1));
      const my = Number(((sy + ey) / 2 + py * bowMag).toFixed(1));

      const curve = generator.curve(
        [
          [sx, sy],
          [mx, my],
          [ex, ey],
        ],
        {
          seed: edge.seed,
          roughness: 1.35,
          bowing: 1.1,
          disableMultiStroke: true,
        },
      );

      const isNewLink =
        animateNewDay &&
        highlightDay !== null &&
        (edge.from.day === highlightDay || edge.to.day === highlightDay);

      list.push({
        id: edge.id,
        maskId: isNewLink ? `${maskUid}-p-${edge.id}` : null,
        paths: generator.toPaths(curve),
      });
    }

    return list;
  }, [animateNewDay, enabled, highlightDay, maskUid, measured, renderKey]);

  if (!enabled || entries.length < 2 || !measured || measured.key !== renderKey) {
    return null;
  }

  if (threadPaths.length === 0) {
    return null;
  }

  const threadOpacity = ambient.personalThreadOpacity ?? 0.22;
  const threadColor =
    theme.colors[ambient.personalThreadColorToken] ?? theme.colors.threadSoft;

  return (
    <svg
      className="month-constellation"
      viewBox={`0 0 ${measured.width} ${measured.height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {threadPaths
          .filter((item) => Boolean(item.maskId))
          .map((item) => (
            <mask
              key={item.maskId}
              id={item.maskId}
              maskUnits="userSpaceOnUse"
              x="-20"
              y="-20"
              width={measured.width + 40}
              height={measured.height + 40}
            >
              {item.paths.map((info, pIdx) => (
                <path
                  key={`pm-${item.id}-${pIdx}`}
                  className="month-constellation__reveal"
                  d={info.d}
                  pathLength="100"
                  fill="none"
                  stroke="white"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
              ))}
            </mask>
          ))}
      </defs>

      <g opacity={threadOpacity}>
        {threadPaths.map((item) => (
          <g
            key={item.id}
            className={item.maskId ? 'month-constellation__edge--animated' : undefined}
            mask={item.maskId ? `url(#${item.maskId})` : undefined}
          >
            {item.paths.map((info, pIdx) => (
              <path
                key={`pe-${item.id}-${pIdx}`}
                d={info.d}
                fill="none"
                stroke={threadColor}
                strokeWidth="1.05"
                strokeDasharray="2.5 5.5"
                strokeLinecap="round"
              />
            ))}
          </g>
        ))}
      </g>
    </svg>
  );
}
