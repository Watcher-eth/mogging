import { useId } from 'react'
import { MoggingIcon } from '@/components/ui/mogging-icon'
import { ScoreDistribution } from '@/components/analysis/score-distribution'
import { FeatureInstrument } from './feature-instrument'
import { IndustrialHistory } from './industrial-history'

const readings = [5.1, 6.5, 6, 7.3, 7.6].map((score, index) => ({
  id: String(index), score, date: new Date(Date.UTC(2026, 0, index * 7 + 1)).toISOString(),
}))
const details = [
  ['eyes', 'Eye area', '#.?'],
  ['skin', 'Skin texture', '?.#'],
  ['jaw', 'Jaw & chin', '?.?'],
  ['face', 'Face shape', '#.#'],
  ['symmetry', 'Symmetry', '?.#'],
  ['cheeks', 'Cheeks', '#.?'],
] as const

export function ProgressGateBackdrop() {
  const pattern = useId()
  return <div className="locked-progress-backdrop" aria-hidden="true" inert>
    <div className="locked-progress-grid">
      <div className="locked-progress-tile" data-wide>
        <span>Overall score</span><strong>?.#</strong>
        <ScoreDistribution score={6.8} potential={8.2} showSurvey fine />
      </div>
      {details.map(([area, name, placeholder]) => <div className="locked-progress-tile" key={area}>
        <span>{name}</span><strong>{placeholder}</strong>
        <FeatureInstrument area={area} readings={readings} measured={false} caption="Score trend" wide={false} format={() => '–'} />
      </div>)}
      <div className="locked-progress-tile" data-history>
        <span>Scan history</span><strong>#.?</strong>
        <IndustrialHistory readings={readings} />
      </div>
    </div>
    <svg className="locked-progress-pattern" width="100%" height="100%" focusable="false">
      <defs>
        <pattern id={pattern} width="672" height="584" viewBox="0 0 168 146" patternUnits="userSpaceOnUse" patternTransform="rotate(-12)">
          <MoggingIcon name="scan" x={23} y={19} size={31} strokeWidth={1.65} />
          <MoggingIcon name="eyes" x={111} y={37} size={26} strokeWidth={1.65} />
          <MoggingIcon name="jaw" x={63} y={97} size={24} strokeWidth={1.65} />
          <MoggingIcon name="harmony" x={139} y={112} size={21} strokeWidth={1.65} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${pattern})`} />
    </svg>
  </div>
}
