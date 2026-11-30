import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { reportInstrumentIsVisible } from '@/lib/creator/report-tour';
import { drawMockProgress, drawProgressSpotlight, sampleProgress, mockProgressScrollMax, type MockProgress } from '@/lib/creator/mock-progress';
export function ProgressPreview({ data, active = true, onScroll, liftGauge = false }: {
    data: MockProgress;
    active?: boolean;
    liftGauge?: boolean;
    onScroll?: (scroll: number) => void;
}) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const overlay = useRef<HTMLCanvasElement>(null);
    const [portal, setPortal] = useState<HTMLElement | null>(null);
    useEffect(() => {
        if (liftGauge) {
            setPortal(canvas.current?.closest('[data-preview-device]')?.querySelector<HTMLElement>('[data-preview-popout]') ?? null);
        }
    }, [liftGauge]);
    const clock = useRef(0);
    const entries = useRef(new Map<string, number>());
    useEffect(() => {
        const element = canvas.current;
        const context = element?.getContext('2d');
        if (!element || !context)
            return;
        const spotlight = overlay.current?.getContext('2d');
        let frame = 0;
        let spotlightTime = 0;
        let entering = false;
        let lastGaugeLifted = false;
        const reduced = matchMedia('(prefers-reduced-motion: reduce)');
        let previous = performance.now();
        function draw(source?: number | Event) {
            cancelAnimationFrame(frame);
            const now = performance.now();
            const running = active && !document.hidden && !reduced.matches;
            const delta = Math.min(50, now - previous);
            if (active && !document.hidden) clock.current += delta;
            previous = now;
            const bounds = element!.getBoundingClientRect(), scale = bounds.width / 390;
            const viewportTop = Math.max(104, -bounds.top / scale), viewportBottom = Math.min(734, (window.innerHeight - bounds.top) / scale);
            const animateGauge = Boolean(spotlight && liftGauge && running && data.scroll < 1);
            let gaugeLifted = false;
            if (spotlight) {
                spotlight.clearRect(0, 0, spotlight.canvas.width, spotlight.canvas.height);
                if (animateGauge) {
                    spotlightTime += delta;
                    spotlight.setTransform(2, 0, 0, 2, 220, 240);
                    gaugeLifted = drawProgressSpotlight(spotlight, data.score, spotlightTime);
                    spotlight.resetTransform();
                }
            }
            // The scene rests while only the floating gauge or chart is moving.
            if (typeof source !== 'number' || entering || lastGaugeLifted !== gaugeLifted) {
                entering = false;
                lastGaugeLifted = gaugeLifted;
                drawMockProgress(context!, data, 1560, 3376, clock.current, (id, top, height) => {
                    if (reduced.matches) return 1200;
                    if (active && !entries.current.has(id) && reportInstrumentIsVisible(top, height, data.scroll, viewportTop, viewportBottom)) entries.current.set(id, clock.current);
                    const started = entries.current.get(id);
                    if (started === undefined) return 0;
                    const elapsed = clock.current - started;
                    if (elapsed < 1200) entering = true;
                    return elapsed;
                }, gaugeLifted);
            }
            if ((entering || animateGauge) && running) frame = requestAnimationFrame(draw);
        }
        draw();
        document.addEventListener('visibilitychange', draw);
        reduced.addEventListener('change', draw);
        window.addEventListener('scroll', draw, { passive: true });
        window.addEventListener('resize', draw);
        return () => { cancelAnimationFrame(frame); document.removeEventListener('visibilitychange', draw); reduced.removeEventListener('change', draw); window.removeEventListener('scroll', draw); window.removeEventListener('resize', draw); };
    }, [data, active, liftGauge, portal]);
    return <><canvas ref={canvas} width={1560} height={3376} role="img" aria-label={`Progress dashboard example, overall score ${data.score} out of 10`} className="block w-full" style={{ aspectRatio: '390 / 844' }} onWheel={onScroll ? event => onScroll(data.scroll + event.deltaY) : undefined}/>
      {liftGauge && portal && createPortal(
        <canvas ref={overlay} width={1220} height={1060} aria-hidden="true"
          className="pointer-events-none absolute left-[-110px] top-[-120px] h-[530px] w-[610px]" />,
        portal
      )}
    </>;
}
export function ProgressDemo({ active, liftGauge }: { active: boolean; liftGauge?: boolean }) {
  const [scroll, setScroll] = useState(0)
  return <div className="h-[844px] overflow-y-auto overscroll-contain [scrollbar-width:none]" onScroll={event => setScroll(event.currentTarget.scrollTop)}>
    <div style={{ height: 844 + mockProgressScrollMax }}>
      <div className="sticky top-0 h-[844px]"><ProgressPreview data={{ ...sampleProgress, scroll }} active={active} liftGauge={liftGauge} /></div>
    </div>
  </div>
}
