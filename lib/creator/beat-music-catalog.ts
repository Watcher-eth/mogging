export type BeatTrack = {
  id: string
  title: string
  description: string
  source?: string
  cover?: string
}

export const beatTracks: readonly BeatTrack[] = [
  {
    id: 'submission-01',
    title: 'Woman',
    description: 'Doja Cat · Afropop',
    source: 'DfiOlXaoJ_Y',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/b5/a4/a8/b5a4a8a0-2a94-52bb-6e43-c47429a07ddf/886449138852.jpg/100x100bb.jpg',
  },
  {
    id: 'submission-02',
    title: 'Own Brand Freestyle (feat. Finch Fetti)',
    description: 'FelixThe1st & Dréya Mac · Hip-Hop/Rap',
    source: 'DfAekOsoHvC',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/55/ae/ab/55aeabd6-17ae-b58d-b127-414e43cae2a4/21UM1IM45875.rgb.jpg/100x100bb.jpg',
  },
  {
    id: 'submission-03',
    title: 'MONEY',
    description: 'LISA · K-Pop',
    source: 'DfIicIutD0j',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/ee/8a/62/ee8a62ef-d973-b255-204e-be6a1fad0da7/21UMGIM86117.rgb.jpg/100x100bb.jpg',
  },
  {
    id: 'submission-04',
    title: "ФРУКТОВЫЙ 2.0 - BASS BOOSTED (SLOWED)",
    description: "FORGET777 · Alternative",
    source: 'Dfh6xXdIdN6',
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/c3/45/26/c34526cf-8fa9-c654-e7ce-e7c96747ba79/artwork.jpg/400x400cc.jpg",
  },
  {
    id: 'submission-05',
    title: "London View (slowed ver.)",
    description: "Asivus · Hip-Hop/Rap",
    source: 'Dfh6u0oI6dq',
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/ee/40/9e/ee409eba-198e-a927-b0e4-dfb4e69e498f/artwork.jpg/400x400cc.jpg",
  },
  {
    id: 'submission-06',
    title: "Psyho",
    description: "GANSKID-MUSIC · New Age",
    source: 'DfNqAhStQbg',
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/fa/b1/58/fab158fc-ad65-f610-f05c-6b9f88514092/5064089390341_cover.jpg/400x400cc.jpg",
  },
  { id: 'submission-07', title: 'Submission 07', description: 'Unidentified campaign audio', source: 'DfIixnCNbM0' },
  {
    id: 'submission-08',
    title: "COOOK PARDON",
    description: "Lvbel C5 & AKDO · Hip-Hop/Rap",
    source: 'Dez6Y5lNv5Y',
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/2e/0b/98/2e0b98ad-7d4d-65a0-8d70-5f0997860a0a/25UM1IM37307.rgb.jpg/400x400cc.jpg",
  },
  { id: 'submission-09', title: 'Submission 09', description: 'Unidentified campaign audio', source: 'DeyhTm0tViY' },
  {
    id: 'submission-10',
    title: 'Own Brand Freestyle (feat. Finch Fetti)',
    description: 'FelixThe1st & Dréya Mac · Hip-Hop/Rap · Cut 2',
    source: 'DfDYu2htGMu',
    cover: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/55/ae/ab/55aeabd6-17ae-b58d-b127-414e43cae2a4/21UM1IM45875.rgb.jpg/100x100bb.jpg',
  },
  { id: 'night-shift', title: 'Night Shift', description: 'Fast bass · 140 BPM' },
  { id: 'glass-motion', title: 'Glass Motion', description: 'Electronic · 112 BPM' },
  { id: 'slow-burn', title: 'Slow Burn', description: 'Cinematic bass · 88 BPM' },
]

export function beatTrackUrl(track: BeatTrack) {
  return `/creator/beat-music/${track.id}.mp3?v=2`
}
