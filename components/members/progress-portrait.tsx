import type { CSSProperties } from 'react'

const portrait = '/scan/progress-portrait-study.webp'
const description = 'Illustrative face study with four panels showing eye alignment, skin clarity, facial balance, and jaw definition.'

// Positions are percentages of a tile, so every move stays aligned when the portrait scales.
const placements = [[0, 0], [100, 0], [0, 100], [100, 100]]
const poses = {
  spread: [[-24, -11, -8], [110, -18, 7], [-7, 114, 4], [118, 103, 6]],
  turn: [[33, -22, 15], [120, 30, 18], [-20, 69, -16], [67, 120, -16]],
  shuffled: [[111, -6, 9], [107, 108, 15], [-9, -6, -9], [-10, 110, -14]],
  unwind: [[45, -19, -8], [119, 48, 10], [-19, 51, -7], [53, 118, -11]],
  lift: [[-4, -21, -4], [106, 5, 7], [3, 98, -5], [103, 115, 9]],
}
const corners = ['17px 0 0 0', '0 17px 0 0', '0 0 0 17px', '0 0 17px 0']

const tiles = placements.map(([left, top], index) => ({
  backgroundImage: `url(${portrait})`,
  backgroundPosition: `${left}% ${top}%`,
  borderRadius: corners[index],
  ...Object.fromEntries(Object.entries(poses).map(([name, points]) => {
    const [x, y, angle] = points[index]
    return [`--portrait-${name}`, `translate(${x - left}%, ${y - top}%) rotate(${angle}deg)`]
  })),
}) satisfies CSSProperties)

export function ProgressPortrait() {
  return <div className="locked-progress-portrait" role="img" aria-label={description}>
    {tiles.map(style => <span key={style.backgroundPosition} aria-hidden="true" style={style} />)}
  </div>
}
