import Image from 'next/image'
import { useState, type CSSProperties } from 'react'
import { kateToloCase } from '@/lib/courses/originals'
import { AccordionContent, Disclosure, DisclosureSummary } from '@/components/ui/accordion'
import { ArrowUpRight } from '@/components/ui/mogging-glyphs'

const source = kateToloCase
const media = '/courses/originals/'

export function KateResearchNotice() {
  return (
    <aside className="creator-notice co-research" aria-label="Kate Tolo’s research and disclaimer">
      <strong>Kate Tolo’s case study</strong>
      <p>{source.disclaimer}</p>
      <div className="co-research-links">
        <a href={source.protocol} target="_blank" rel="noreferrer">Kate’s published protocol <ArrowUpRight size={13} /></a>
        <a href={source.study} target="_blank" rel="noreferrer">VISIA reproducibility study <ArrowUpRight size={13} /></a>
      </div>
    </aside>
  )
}

export function KateCaseStudy({ presentation }: { presentation?: 'member' }) {
  const [reveal, setReveal] = useState(50)

  const live = presentation === 'member'
  const comparison = (
      <figure className="co-figure">
        <h2>Compare tone under matched lighting</h2>
        <div className="co-compare" style={{ '--co-reveal': `${100 - reveal}%` } as CSSProperties}>
          <Image src={`${media}tolo-editorial-after.jpg`} alt="After illustration with more even cheek tone" fill sizes="(max-width: 700px) 90vw, 375px" />
          <Image src={`${media}tolo-editorial-before.jpg`} alt="Before illustration with more visible cheek redness" className="co-compare-before" fill sizes="(max-width: 700px) 90vw, 375px" />
          {reveal > 0 && reveal < 100 && <span className="co-compare-line" aria-hidden="true" />}
        </div>
        <label className="co-compare-control">
          <span>Before</span>
          <input type="range" min="0" max="100" value={reveal} aria-label="Compare generated before and after portraits" onChange={event => setReveal(event.currentTarget.valueAsNumber)} />
          <span>After</span>
        </label>
        <figcaption>Generated editorial illustration. Kate’s original photos appear above.</figcaption>
      </figure>
  )

  return (
    <section className="co-case" aria-labelledby="co-case-title">
      {!live && <KateResearchNotice />}
      <section className="co-source-figure" data-original-lead={live || undefined}>
        <h2 id="co-case-title">Kate Tolo’s original photos</h2>
        <figure>
          <a href={source.article} target="_blank" rel="noreferrer">
            {/* Original media stays on its publisher’s CDN. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={source.photos} alt="Kate Tolo’s published photographs from April 2019 and June 2026" referrerPolicy="no-referrer" />
          </a>
          <figcaption>{source.photoCredit}</figcaption>
        </figure>
        <div className="co-research-links">
          <a href={source.article} target="_blank" rel="noreferrer">Read Kate’s original case report <ArrowUpRight size={13} /></a>
        </div>
        <Disclosure className="creator-notice co-scan-disclosure">
          <DisclosureSummary>See Kate’s original VISIA scan</DisclosureSummary>
          <AccordionContent>
            <figure className="co-scan-figure">
              <a href={source.scan} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={source.scan} alt="Kate Tolo’s June 2023 VISIA scan, showing TruSkin Age 26 at chronological age 27" loading="lazy" referrerPolicy="no-referrer" />
              </a>
              <figcaption>{source.scanCredit}</figcaption>
            </figure>
          </AccordionContent>
        </Disclosure>
      </section>
      {live && <KateResearchNotice />}
      {live ? <Disclosure className="co-scan-disclosure creator-notice">
        <DisclosureSummary>Try the matched-lighting illustration</DisclosureSummary>
        <AccordionContent>{comparison}</AccordionContent>
      </Disclosure> : comparison}
    </section>
  )
}
