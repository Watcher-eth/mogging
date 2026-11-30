import type { CreatorContentStyleId } from '@/lib/creator/creator-catalog'

const collection = 'https://www.mogging.com/creator/studio-downloads/nov17-20-f7a2c8e61574'
const novemberCollection = '/creator/content-styles/recent/nov23-24-cf24056a3f9b'

export function studioEpisode(label: string, slug: string, extension = 'png', base = collection) {
  const cover = `${base}/${slug}-cover.${extension}`
  return {
    id: slug,
    label,
    url: `${base}/${slug}.mp4?download=1`,
    playback: `${base}/${slug}.mp4?preview=1`,
    poster: `${cover}?preview=1`,
    thumbnail: `${cover}?download=1`,
    downloadable: true,
  }
}

const novemberEpisode = (label: string, slug: string, extension = 'jpg') =>
  studioEpisode(label, slug, extension, novemberCollection)

export const recentStudioEpisodes = {
  sabrina: novemberEpisode('Sabrina Carpenter · Midface Length', 'sabrina-carpenter-midface-length'),
  philtrum: novemberEpisode('How Long Is Your Philtrum?', 'philtrum-length'),
  jawline: novemberEpisode('What Type of Jawline Do You Have?', 'what-type-of-jawline'),
  dimples: novemberEpisode('What Type of Dimples Do You Have?', 'what-type-of-dimples'),
  eyeProjection: novemberEpisode('Jake Gyllenhaal · Eye Projection', 'jake-gyllenhaal-eye-projection'),
  jennifer: novemberEpisode('Jennifer Lawrence · How to Tell Your Face Shape', 'jennifer-lawrence-face-shapes', 'png'),
  pattinson: novemberEpisode('Why Robert Pattinson Looks Like James Bond', 'robert-pattinson-james-bond', 'png'),
  rami: novemberEpisode('Rami Malek · Facial Hair Tier List', 'rami-malek-facial-hair', 'png'),
  daisy: studioEpisode('Daisy Edgar-Jones · Do Bangs Make Your Eyes Stand Out?', 'daisy-edgar-jones-fringe'),
  lupita: studioEpisode('Lupita Nyong’o · Would Symmetry Change Your Face?', 'lupita-nyongo-facial-symmetry'),
  chris: studioEpisode('Chris Hemsworth · Can Lighting Make Your Jawline Look Sharper?', 'chris-hemsworth-jawline-lighting'),
  noseWidth: studioEpisode('Is Your Nose as Wide as Your Eye Gap?', 'nose-width-eye-gap'),
  styling: studioEpisode('How Styling Changes the Way Your Face Looks', 'styling-changes'),
  gemma: studioEpisode('Gemma Chan · Eyeliner for a Subtle Lift', 'gemma-chan-eyeliner'),
  dev: studioEpisode('Dev Patel · Shape Your Beard for a Sharper Jawline', 'dev-patel-beard'),
  inde: studioEpisode('Inde Navarrette · Jawline Definition', 'inde-navarrette-jawline'),
  leni: studioEpisode('How Leni Klum Frames Her Face', 'leni-klum'),
  forehead: studioEpisode('Lily-Rose Depp · Forehead Shapes', 'lily-rose-forehead-shapes'),
  deepika: studioEpisode('Deepika Padukone · Eye Framing', 'deepika-eye-framing', 'jpg'),
  nose: studioEpisode('Does Your Nose Project?', 'nose-projection'),
  selfie: studioEpisode('Why Does Your Face Look Different in Photos?', 'selfie-mirror-distance'),
  maxilla: studioEpisode('Is Your Maxilla Recessed?', 'maxilla-angle', 'jpg'),
}

const {
  sabrina, philtrum, jawline, dimples, eyeProjection, jennifer, pattinson, rami,
  daisy, lupita, chris, noseWidth, styling, gemma, dev, inde, leni, forehead, deepika, nose, selfie, maxilla,
} = recentStudioEpisodes
export const recentStudioExamples = {
  'mogging-editorial': [styling],
  qoves: [sabrina, dimples, jawline, eyeProjection, jennifer, pattinson, rami, daisy, lupita, chris, gemma, dev, inde, leni, forehead, deepika],
  cephra: [philtrum, noseWidth, nose, selfie, maxilla],
  fern: [],
}

export type StudioEpisode = ReturnType<typeof studioEpisode>
export type RecentStudioStyle = 'qoves' | 'cephra'
export const recentStudioStarters = {
  qoves: [...recentStudioExamples.qoves, styling, ...recentStudioExamples.cephra],
  cephra: recentStudioExamples.cephra,
}

export function isRecentStudioStyle(style: CreatorContentStyleId): style is RecentStudioStyle {
  return style === 'qoves' || style === 'cephra'
}

export function nextStudioEpisode(style: RecentStudioStyle, seen: ReadonlySet<string>, current?: string, random = Math.random) {
  const episodes = recentStudioStarters[style]
  const fresh = episodes.filter(episode => !seen.has(episode.id))
  const cycle = fresh.length ? seen : new Set<string>()
  const available = (fresh.length ? fresh : episodes).filter(episode => episode.id !== current)
  // Start with the latest two Cephra episodes, then shuffle the remaining recent cuts.
  const pool = style === 'cephra' && cycle.size === 0 ? available.slice(0, 2) : available
  const episode = pool[style === 'cephra' ? Math.floor(random() * pool.length) : 0] ?? episodes[0]
  return { episode, seen: new Set([...cycle, episode.id]) }
}
