import { marlonExampleUrl } from '@/lib/creator/marlon-examples'
import dynamic from 'next/dynamic'
import { TextMorph } from 'torph/react'
import { useSWRConfig } from 'swr'
import { creatorSetupStatusPath } from '@/components/creator/types'
import { useEffect, useRef, useState } from 'react'
import { Activity, Check, Download, Film, Loader2, MoveHorizontal, Music2, Search, Shuffle, Upload } from '@/components/ui/mogging-glyphs'
import { Button } from '@/components/ui/button'
import { CreatorHeader } from './creator-header'
import { StudioPlaybackControls } from './studio-playback-controls'
import { StudioFeedPreview } from './studio-feed-preview'
import studioStyles from './video-studio.module.css'
import styles from './beat-studio.module.css'
import { CreatorIcon } from './creator-icon'
import { beatCasts, beatEditLength, beatRatios, beatStyles, beatTransitionModes, detectBeatGrid, minimumSoundtrackLength, steadyBeatGrid, type BeatCast, type BeatRatio, type BeatStyle, type BeatTransitionMode } from '@/lib/creator/beat-edit-plan'

import { beatTracks, beatTrackUrl, type BeatTrack } from '@/lib/creator/beat-music-catalog'

type Soundtrack = { track: BeatTrack } | { file: File }
type Preview = { url: string; ratio: BeatRatio; cast: BeatCast; style: BeatStyle; transitionMode: BeatTransitionMode; number: number; soundtrack?: Soundtrack; hook: string; start: number; length: number; keepCaption: boolean }
const styleIcons = { faster: Activity, motion: MoveHorizontal, cinematic: Film }
const defaultHook = 'What makes Marlon stand out?'

function formatTrimTime(value: number) {
  const tenths = Math.round(value * 10)
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`
}

const SubmissionDialog = dynamic(() => import('./submission-dialog').then(module => module.SubmissionDialog), { ssr: false })

export default function BeatStudio({ campaignId, submitAfterDownload }: { campaignId?: string; submitAfterDownload?: boolean }) {
  const { mutate } = useSWRConfig()
  const [submissionOpen, setSubmissionOpen] = useState(false)
  const [hasDownloaded, setHasDownloaded] = useState(false)
  const [query, setQuery] = useState('')
  const [soundtrack, setSoundtrack] = useState<Soundtrack>()
  const [length, setLength] = useState<number>(beatEditLength.default)
  const [start, setStart] = useState(0)
  const [keepCaption, setKeepCaption] = useState(false)
  const [uploadInfo, setUploadInfo] = useState<{ file: File; duration: number }>()
  const uploadedAudio = useRef<HTMLAudioElement>(null)
  const selectionDrag = useRef<{ x: number; start: number; width: number } | null>(null)
  const upload = useRef<HTMLInputElement>(null)
  const audioPreview = useRef<HTMLAudioElement>(null)
  const videoPreview = useRef<HTMLVideoElement>(null)
  const hoverDelay = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const previewTrack = useRef<string | undefined>(undefined)
  const [ratio, setRatio] = useState<BeatRatio>('9:16')
  const [cast, setCast] = useState<BeatCast>('solo')
  const [style, setStyle] = useState<BeatStyle>('faster')
  const [transitionMode, setTransitionMode] = useState<BeatTransitionMode>('auto')
  const [active, setActive] = useState<Preview>()
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [hook, setHook] = useState(defaultHook)
  const controller = useRef<AbortController | null>(null)
  const variation = useRef(0)
  const usedClips = useRef<number[]>([])
  const preparedAudio = useRef<{ key: string | File; audio: AudioBuffer }>(undefined)
  const busy = progress !== null
  const selectedTrack = soundtrack && 'track' in soundtrack ? soundtrack.track : undefined
  const selectedFile = soundtrack && 'file' in soundtrack ? soundtrack.file : undefined
  const uploadDuration = selectedFile && uploadInfo?.file === selectedFile ? uploadInfo.duration : 0
  const validUpload = !selectedFile || uploadDuration >= minimumSoundtrackLength
  const matchesSettings = !!active && active.ratio === ratio && active.cast === cast && active.style === style && active.transitionMode === transitionMode && active.hook === hook.trim() &&
    active.start === start && active.length === length && active.keepCaption === keepCaption &&
    (!active.soundtrack ? !soundtrack : 'track' in active.soundtrack ? active.soundtrack.track.id === selectedTrack?.id : active.soundtrack.file === selectedFile)
  const downloadReady = matchesSettings && !busy
  const matchingPreview = downloadReady ? active : undefined
  const exampleFormats = { '1:1': 'square', '9:16': 'vertical', stretched: 'stretched' } as const
  const example = `${cast}-${exampleFormats[ratio]}`
  const status = progress === null
    ? downloadReady ? 'Download' : 'Generate edit'
    : progress === 0 ? 'Preparing clips…' : progress >= 1 ? 'Finishing MP4…' : `Rendering · ${Math.floor(progress * 10) * 10}%`
  const tracks = beatTracks.filter(track => `${track.title} ${track.description}`.toLowerCase().includes(query.trim().toLowerCase()))
  useEffect(() => {
    const audio = audioPreview.current
    window.addEventListener('blur', stopSoundPreview)
    return () => {
      window.removeEventListener('blur', stopSoundPreview)
      clearTimeout(hoverDelay.current)
      audio?.pause()
      controller.current?.abort()
    }
  }, [])

  useEffect(() => {
    if (active && !matchesSettings) setActive(undefined)
  }, [active, matchesSettings])

  useEffect(() => {
    if (active) return () => URL.revokeObjectURL(active.url)
  }, [active])

  useEffect(() => {
    const player = uploadedAudio.current
    if (!selectedFile || !player) return
    const url = URL.createObjectURL(selectedFile)
    player.src = url
    return () => {
      player.pause()
      player.removeAttribute('src')
      player.load()
      URL.revokeObjectURL(url)
    }
  }, [selectedFile])

  function stopSoundPreview(track?: BeatTrack | Event) {
    if (track && 'id' in track && previewTrack.current !== track.id) return
    clearTimeout(hoverDelay.current)
    previewTrack.current = undefined
    audioPreview.current?.pause()
  }

  function playSoundPreview(track: BeatTrack) {
    const audio = audioPreview.current
    if (!audio || controller.current) return
    clearTimeout(hoverDelay.current)
    previewTrack.current = track.id
    const url = beatTrackUrl(track)
    if (audio.getAttribute('src') !== url) audio.src = url
    if (!audio.paused) return
    audio.currentTime = 0
    audio.volume = .45
    videoPreview.current?.pause()
    uploadedAudio.current?.pause()
    // The first hover may be blocked by autoplay policy. A row click retries from a user gesture.
    void audio.play().catch(() => {})
  }

  function queueSoundPreview(track: BeatTrack) {
    stopSoundPreview()
    previewTrack.current = track.id
    hoverDelay.current = setTimeout(() => playSoundPreview(track), 140)
  }

  function primaryAction() {
    if (!downloadReady || !active) { void generate(); return }
    const link = document.createElement('a')
    link.href = active.url
    link.download = `marlon-${active.style}-${active.number}.mp4`
    link.click()
    if (submitAfterDownload) {
      setHasDownloaded(true)
      setSubmissionOpen(true)
    }
  }

  async function generate() {
    if (!validUpload || controller.current) return
    stopSoundPreview()
    uploadedAudio.current?.pause()
    const request = new AbortController()
    controller.current = request
    setActive(undefined)
    setProgress(0)
    setError('')
    try {
      const renderer = await import('@/lib/creator/beat-edit-render')
      let audio: AudioBuffer | undefined
      let duration = length
      if (soundtrack) {
        const key = 'file' in soundtrack ? soundtrack.file : soundtrack.track.id
        let source = preparedAudio.current?.key === key ? preparedAudio.current.audio : undefined
        if (!source) {
          const file = 'file' in soundtrack ? soundtrack.file : await fetch(beatTrackUrl(soundtrack.track), { signal: request.signal }).then(response => {
            if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
              throw new Error(`“${soundtrack.track.title}” is unavailable. Reload Studio and try again.`)
            }
            return response.blob()
          })
          source = await renderer.readBeatAudio(file)
          preparedAudio.current = { key, audio: source }
        }
        request.signal.throwIfAborted()
        const offset = Math.round(start * source.sampleRate)
        const frames = Math.floor(Math.min(length, (source.length - offset) / source.sampleRate) * 30 + 1e-6)
        if (frames < minimumSoundtrackLength * 30) throw new Error('Choose at least 5 seconds of audio.')
        duration = frames / 30
        const samples = Math.round(duration * source.sampleRate)
        audio = new AudioBuffer({ length: samples, sampleRate: source.sampleRate, numberOfChannels: Math.min(2, source.numberOfChannels) })
        for (let channel = 0; channel < audio.numberOfChannels; channel++) {
          audio.copyToChannel(source.getChannelData(channel).slice(offset, offset + samples), channel)
        }
      }
      let rhythm = steadyBeatGrid(duration)
      if (audio) {
        try { rhythm = detectBeatGrid(audio) } catch { /* Keep a steady cut rhythm when the selected section has no clear beat. */ }
      }
      const seed = crypto.getRandomValues(new Uint32Array(1))[0]
      const { blob, clips } = await renderer.exportBeatEdit(audio, rhythm, {
        style, variation: seed, onProgress: setProgress, signal: request.signal, hook: hook.trim(),
        previousClips: usedClips.current, transitionMode, durationSeconds: duration, keepCaption, ratio, cast,
      })
      request.signal.throwIfAborted()
      const url = URL.createObjectURL(blob)
      usedClips.current.push(...clips)
      setActive({ url, ratio, cast, style, transitionMode, number: ++variation.current, soundtrack, hook: hook.trim(), start, length, keepCaption })
    } catch (failure) {
      if (!request.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not create the edit.')
    } finally {
      controller.current = null
      if (!request.signal.aborted || request.signal.reason === 'cancelled') setProgress(null)
    }
  }

  return <div className={`mx-auto max-w-5xl ${studioStyles.studio}`}>
    {submissionOpen && <SubmissionDialog
      open
      initialSprintId={campaignId}
      afterDownload
      onOpenChange={setSubmissionOpen}
      onSubmitted={async () => {
        await Promise.all([mutate('/api/creator?view=submissions'), mutate(creatorSetupStatusPath)])
      }}
    />}
    <CreatorHeader title="Marlon beat edits" description="Pick an editing style and add an optional soundtrack. Studio cuts Marlon clips to fit your edit." />
    <div className={styles.layout}>
      <section aria-label="Edit preview" className={styles.preview}>
        <BeatVideoPreview key={busy ? 'rendering' : matchingPreview?.url ?? example} videoRef={videoPreview} ratio={ratio}
          onPlay={() => { stopSoundPreview(); uploadedAudio.current?.pause() }}
          url={busy ? undefined : matchingPreview?.url ?? marlonExampleUrl(`${example}.mp4`)} title={(matchingPreview ? matchingPreview.hook : defaultHook) || 'Marlon beat edit'}
          poster={busy || matchingPreview ? undefined : marlonExampleUrl(`${example}.jpg`)} loading={busy} />
      </section>
      <div className={styles.editor}>
        <div className={styles.formatControls}>
          <BeatOptions name="Format" options={beatRatios} value={ratio} onChange={next => {
            setRatio(next)
            if (next !== '9:16') setCast('solo')
          }} disabled={busy} />
          {ratio === '9:16' && <BeatOptions name="Cast" options={beatCasts} value={cast} onChange={setCast} disabled={busy} />}
        </div>
        <section className="space-y-4">
          <h2 className="text-base font-semibold leading-6">Soundtrack</h2>
          <div className={styles.search}>
            <Search className="size-4 shrink-0" aria-hidden="true" />
            <input aria-label="Search Studio tracks" placeholder="Search by song, artist, or genre" maxLength={100} value={query} onChange={event => {
              stopSoundPreview()
              setQuery(event.target.value)
            }} />
          </div>
          {tracks.length ? <ul className="max-h-60 overflow-y-auto overscroll-contain">
            {tracks.map(track => <li key={track.id}><button type="button" disabled={busy} className="flex h-12 w-full items-center gap-3 text-left text-sm hover:text-zinc-500 aria-pressed:font-semibold focus-visible:-outline-offset-2" aria-pressed={selectedTrack?.id === track.id}
              onPointerEnter={event => { if (event.pointerType === 'mouse') queueSoundPreview(track) }}
              onPointerLeave={event => { if (event.pointerType === 'mouse') stopSoundPreview(track) }}
              onBlur={() => stopSoundPreview(track)}
              onClick={() => {
              uploadedAudio.current?.pause()
              playSoundPreview(track)
              setStart(0)
              setLength(Math.max(beatEditLength.min, length))
              setSoundtrack({ track })
              if (upload.current) upload.current.value = ''
            }}>
              {track.cover ? <img src={track.cover} alt="" loading="lazy" width={36} height={36} className="shrink-0 rounded-md" /> : <Music2 className="mx-2 size-5 shrink-0 text-zinc-400" aria-hidden="true" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate">{track.title}</span><span className="block truncate text-xs text-zinc-500">{track.description}</span>
              </span>
              {selectedTrack?.id === track.id && <Check className="mr-2 size-4 shrink-0" aria-hidden="true" />}
            </button></li>)}
          </ul> : <p role="status" className="text-sm text-zinc-600">No Studio tracks found.</p>}
          <audio ref={audioPreview} preload="none" />
          <label className={styles.upload}>
            <Upload className="size-5 shrink-0 text-zinc-500" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">Upload your own sound</span>
              <span className="block truncate text-xs text-zinc-500">{soundtrack && 'file' in soundtrack ? soundtrack.file.name : 'MP3, WAV, or M4A'}</span>
            </span>
            <input ref={upload} className="sr-only" type="file" accept="audio/*,.m4a,.wav,.mp3,.aac" disabled={busy} onChange={event => {
              const file = event.target.files?.[0]
              if (file) {
                stopSoundPreview()
                setError('')
                setStart(0)
                setLength(beatEditLength.default)
                setSoundtrack({ file })
              }
            }} />
          </label>
          {soundtrack && <Button type="button" variant="ghost" disabled={busy} onClick={() => {
            stopSoundPreview()
            setSoundtrack(undefined)
            setStart(0)
            setLength(Math.max(beatEditLength.min, length))
            setError('')
            if (upload.current) upload.current.value = ''
          }}>Remove soundtrack</Button>}
          <audio ref={uploadedAudio} preload="metadata"
            onLoadedMetadata={event => {
              if (!selectedFile) return
              const seconds = Math.floor(event.currentTarget.duration * 10) / 10
              if (!Number.isFinite(seconds)) return
              setUploadInfo({ file: selectedFile, duration: seconds })
              const nextStart = Math.max(0, Math.min(start, seconds - minimumSoundtrackLength))
              setStart(nextStart)
              setLength(Math.max(0, Math.min(length, seconds - nextStart)))
            }}
            onError={() => { if (selectedFile) setError('This audio file could not be opened.') }}
            onTimeUpdate={event => {
              if (event.currentTarget.currentTime >= start + length) event.currentTarget.pause()
            }}
          />
          {selectedFile && validUpload && <fieldset className={styles.trim} disabled={busy}>
            <legend className="text-sm font-medium">Soundtrack timeline</legend>
            <div className="flex justify-between gap-3 text-xs tabular-nums text-zinc-600">
              <span>{formatTrimTime(start)} – {formatTrimTime(start + length)}</span>
              <span>{formatTrimTime(uploadDuration)} total</span>
            </div>
            <div className={styles.trimTrack}>
              <div className={styles.trimSelection} style={{ left: `${start / uploadDuration * 100}%`, width: `${length / uploadDuration * 100}%` }}
                onPointerDown={event => {
                  if (busy || event.button !== 0 || !event.currentTarget.parentElement) return
                  uploadedAudio.current?.pause()
                  selectionDrag.current = { x: event.clientX, start, width: event.currentTarget.parentElement.clientWidth }
                  event.currentTarget.setPointerCapture(event.pointerId)
                }}
                onPointerMove={event => {
                  const drag = selectionDrag.current
                  if (!drag?.width || !event.currentTarget.hasPointerCapture(event.pointerId)) return
                  const next = drag.start + (event.clientX - drag.x) / drag.width * uploadDuration
                  setStart(Math.max(0, Math.min(uploadDuration - length, Math.round(next * 10) / 10)))
                }}
                onLostPointerCapture={() => { selectionDrag.current = null }}
              />
              <input type="range" aria-label="Soundtrack start" aria-valuetext={formatTrimTime(start)}
                min={0} max={uploadDuration} step={0.1} value={start}
                onChange={event => {
                  uploadedAudio.current?.pause()
                  const end = start + length
                  const requested = Number(event.target.value)
                  const next = Math.max(0, Math.min(uploadDuration - minimumSoundtrackLength, requested))
                  setStart(next)
                  setLength(Math.min(beatEditLength.max, Math.max(minimumSoundtrackLength, end - next)))
                }} />
              <input type="range" aria-label="Soundtrack end" aria-valuetext={formatTrimTime(start + length)}
                min={0} max={uploadDuration} step={0.1} value={start + length}
                onChange={event => {
                  uploadedAudio.current?.pause()
                  setLength(Math.min(beatEditLength.max, Math.max(minimumSoundtrackLength, Number(event.target.value) - start)))
                }} />
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => {
              const player = uploadedAudio.current
              if (!player) return
              stopSoundPreview()
              videoPreview.current?.pause()
              player.currentTime = start
              void player.play().catch(() => setError('Could not preview this audio selection.'))
            }}>Play selection</Button>
          </fieldset>}
          {selectedFile && uploadDuration > 0 && !validUpload && <p role="status" className="text-sm text-zinc-600">Choose an audio file that is at least 5 seconds long.</p>}
        </section>
        <section className="space-y-6">
          <label className="block space-y-2 text-sm">
            <span className="flex justify-between gap-3"><span>Video length</span><span className="tabular-nums"><TextMorph>{Number(length.toFixed(1)) + 's'}</TextMorph></span></span>
            <input className="block w-full accent-zinc-900" aria-label="Video length" aria-valuetext={`${Number(length.toFixed(1))} seconds`}
              type="range" min={selectedFile ? minimumSoundtrackLength : beatEditLength.min}
              max={selectedFile ? Math.max(minimumSoundtrackLength, Math.min(beatEditLength.max, uploadDuration - start)) : beatEditLength.max}
              step={0.1} value={length} disabled={busy || !validUpload}
              onChange={event => {
                uploadedAudio.current?.pause()
                setLength(Number(event.target.value))
              }} />
          </label>
          <label className="block space-y-2 text-sm"><span>Opening caption</span><input className={styles.field} maxLength={60} value={hook} disabled={busy} onChange={event => setHook(event.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={keepCaption} disabled={busy} onChange={event => setKeepCaption(event.target.checked)} className="size-4 accent-zinc-900" />
            {ratio !== '9:16' ? 'Keep caption through all clips' : 'Keep caption for full video'}
          </label>
          <fieldset disabled={busy}>
            <legend className="mb-4 text-base font-semibold leading-6">Editing style</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(beatStyles) as BeatStyle[]).map(key => {
                const Icon = styleIcons[key]
                return <label key={key} className={styles.styleCard}>
                  <input type="radio" name="beat-style" value={key} checked={style === key} onChange={() => setStyle(key)} className="sr-only" />
                  <Icon className="size-5" aria-hidden="true" />
                  <span><strong className="block text-sm">{beatStyles[key].label}</strong><span className="text-xs text-zinc-500">{beatStyles[key].description}</span></span>
                </label>
              })}
            </div>
          </fieldset>
          <label className={styles.transitionControl}>
            <span>Transitions</span>
            <select value={transitionMode} disabled={busy} onChange={event => setTransitionMode(event.target.value as BeatTransitionMode)}>
              {Object.entries(beatTransitionModes).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
            </select>
          </label>
          <div className={styles.actions}>
            <Button type="button" size="lg" className={styles.primary} aria-label={busy ? 'Rendering edit' : status} disabled={busy || !validUpload} onClick={primaryAction}>
              {busy ? <Loader2 className={styles.spinner} aria-hidden="true" /> : downloadReady ? <Download className="size-5" aria-hidden="true" /> : <CreatorIcon name="cta" className="size-5" />}
              <TextMorph>{status}</TextMorph>
            </Button>
            {downloadReady && <Button type="button" size="lg" variant="outline" className={styles.secondary} onClick={() => void generate()}><Shuffle className="size-4" aria-hidden="true" /> Variation</Button>}
            {busy && <Button type="button" variant="ghost" onClick={() => controller.current?.abort('cancelled')}>Cancel</Button>}
            <span className="sr-only" role="status">{busy ? 'Rendering edit' : downloadReady ? 'Edit ready to download' : ''}</span>
          </div>
          {hasDownloaded && <Button type="button" variant="ghost" className="rounded-full" onClick={() => setSubmissionOpen(true)}>
            Submit a post
          </Button>}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </section>
      </div>
    </div>
  </div>
}

function BeatOptions<Value extends string>({ name, options, value, onChange, disabled }: {
  name: string; options: Record<Value, string>; value: Value; onChange: (value: Value) => void; disabled: boolean
}) {
  return <fieldset disabled={disabled}>
    <legend className="mb-2 text-sm font-medium">{name}</legend>
    <div className={styles.options}>
      {(Object.keys(options) as Value[]).map(key => <label key={key}>
        <input type="radio" name={name} value={key} checked={key === value} onChange={() => onChange(key)} className="sr-only" />
        {options[key]}
      </label>)}
    </div>
  </fieldset>
}

function BeatVideoPreview({ videoRef, onPlay, url, title, ratio, poster, loading }: {
  videoRef: React.RefObject<HTMLVideoElement | null>; onPlay: () => void; url?: string; title: string; ratio: BeatRatio; poster?: string; loading: boolean
}) {
  const playback = useMediaPlayback(videoRef, loading)
  return <div className={`${studioStyles.player} ${styles.player}`} data-ratio={ratio}>
    <StudioFeedPreview title={title} showFeedHeader={false} theme="dark">
      {url && <video ref={videoRef} src={url} aria-label={poster ? 'Marlon example edit' : 'Generated Marlon edit'}
        className={styles.video} poster={poster} playsInline preload="metadata" {...playback.events} onPlay={() => {
          onPlay()
          playback.events.onPlay()
        }} />}
      {(loading || (!poster && !playback.duration && !playback.error)) && <div className={styles.skeleton} aria-hidden="true">
        <span /><span /><span />
      </div>}
    </StudioFeedPreview>
    <StudioPlaybackControls label="Video" {...playback.controls} />
    {playback.error && <p role="status" className="text-xs text-zinc-500">Video preview unavailable.</p>}
  </div>
}

function useMediaPlayback(ref: { current: HTMLMediaElement | null }, suspended: boolean) {
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { if (suspended) ref.current?.pause() }, [ref, suspended])
  return {
    error, duration,
    events: {
      onLoadedMetadata: () => {
        const seconds = ref.current?.duration
        setDuration(typeof seconds === 'number' && Number.isFinite(seconds) ? seconds * 1000 : 0)
      },
      onTimeUpdate: () => setPosition((ref.current?.currentTime ?? 0) * 1000),
      onPlay: () => setPlaying(true),
      onPause: () => setPlaying(false),
      onEnded: () => setPlaying(false),
      onError: () => setError(true),
    },
    controls: {
      position, duration, playing, disabled: !duration || error || suspended,
      onSeek: (ms: number) => { if (ref.current) ref.current.currentTime = ms / 1000 },
      onToggle: () => {
        const media = ref.current
        if (!media) return
        if (media.paused) void media.play().catch(() => setError(true))
        else media.pause()
      },
    },
  }
}
