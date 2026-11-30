import { StudioPersonPicker } from './studio-person-picker'
import { RenderTimeRemaining } from './render-time-remaining'
import dynamic from 'next/dynamic'
import { BorderBeam } from '@/components/ui/border-beam'
import { StudioPostingGuide } from './studio-posting-guide'
import { TextMorph } from 'torph/react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Download, Loader2, Pencil, RotateCcw, Moon, Sun, Check } from '@/components/ui/mogging-glyphs'
import useSWR from 'swr'
import { toast } from 'sonner'
import { bufferToWav } from '@web-kits/audio'
import { apiGet, apiPost } from '@/lib/api/client'
import { creatorAnalysisInput, creatorAnalysisReports, creatorStoryDirections, creatorStoryOptions, creatorStoryCut, loadSculptureStory, loadCreatorStoryCatalog, loadCreatorStory, type CreatorStory, type CreatorStoryOption, type CreatorSubjectAnalysis } from '@/lib/creator/creator-stories'
import { creatorSubjects, creatorVideoStyles, creatorContentStyle, contentStyleSupportsScript, chooseCreatorTake, type CreatorTake, type CreatorContentStyleId } from '@/lib/creator/creator-catalog'
import { editorialRatingReports, editorialRatingInput, editorialRatingVisibility, type PrivateCharacterDetail } from '@/lib/creator/private-character'
import { mixVideoSounds, suggestVideoSounds } from '@/lib/creator/video-sound'
import { compileAnalysisVideo, type VideoRecipe, type VideoComposition } from '@/lib/creator/video-composition'
import type { PreparedVideo } from '@/lib/creator/video-renderer'
import { compileProductionVideo, productionCut, productionTimingIssues, assembleProductionAudio, restoreProductionRecording, sectionAudioKey, type SectionAudio } from '@/lib/creator/video-production'
import { sculptureScripts } from '@/lib/creator/cephra-scripts'
import { studioSculptureModels, sculptureModelLabels, sculptureMaterialLabels, sculptureFinishes, type SculptureModel, type SculptureMaterial } from '@/lib/creator/cephra-study'
import { reportCategories } from '@/lib/creator/mock-report-data'
import { decodeVoiceover, type VideoVoiceover } from '@/lib/creator/video-voiceover'
import { voiceDirection } from '@/lib/creator/video-speech'
import type { VideoScript } from '@/lib/creator/video-script'
import type { AnalysisPostInput, AnalysisPostPlan } from '@/lib/creator/analysis-post'
import type { GeneratorImage } from '@/lib/creator/content-generator'
import { videoExportSize } from '@/lib/creator/video-layout'
import { customClipPreviewTime } from '@/lib/creator/custom-video'
import { ContentStylePicker } from './content-style-picker'
import { isRecentStudioStyle, nextStudioEpisode, recentStudioStarters, type RecentStudioStyle, type StudioEpisode } from './studio-preview-media'
import type { StudioHistoryEntry } from '@/lib/creator/studio-submission'
import { StudioVideoHistory } from './studio-video-history'
import { StudioPostDialog, type StudioExport } from './studio-post-dialog'
import styles from './video-studio.module.css'

const VideoCompositionPlayer = dynamic(() => import('./video-composition-player').then(module => module.VideoCompositionPlayer))
const PrivateCharacterStudio = dynamic(() => import('./private-character-studio').then(module => module.PrivateCharacterStudio))
const DocumentarySceneEditor = dynamic(() => import('./documentary-scene-editor').then(module => module.DocumentarySceneEditor))
const CustomVideoEditor = dynamic(() => import('./custom-video-editor').then(module => module.CustomVideoEditor))

type Props = { input: AnalysisPostInput; plan: AnalysisPostPlan; images: GeneratorImage[]; trackExports?: boolean; previewSubmission?: boolean; privatePreview?: boolean; marlonCampaignId?: string | null }
type Selection = { storyOptions?: CreatorStoryOption[]; sculpture?: { model: SculptureModel; material: SculptureMaterial }; id: string; name: string; title?: string; images: GeneratorImage[]; assets?: GeneratorImage[]; story?: CreatorStory; analysis?: CreatorSubjectAnalysis; editorialRatings?: PrivateCharacterDetail['editorialRatings'] }
type Step = 'style' | 'recent' | 'preview'
type LengthChoice = 30 | 45 | 'full'
const defaultLength=45
const preferredStarters = ['editorial-portrait', 'jenna-ortega', 'tom-holland', 'beyonce']
const starterSubjects = [
  ...preferredStarters.flatMap(id => creatorSubjects.filter(subject => subject.id === id)),
  ...creatorSubjects.filter(subject => !preferredStarters.includes(subject.id)),
]
const sculpturePresets = studioSculptureModels.flatMap(model => sculptureFinishes(model).map(material => ({ model, material, id: `${model}:${material}` })))

function rotatedAfter<T extends { id: string }>(items: readonly T[], id: string | null) {
  const start = items.findIndex(item => item.id === id) + 1
  return [...items.slice(start), ...items.slice(0, start)]
}

function lastStarter(style: CreatorContentStyleId) {
  try { return localStorage.getItem(`creator-starter:${style}`) } catch { return null }
}

function rememberStarter(style: CreatorContentStyleId, id: string) {
  try { localStorage.setItem(`creator-starter:${style}`, id) } catch { /* Storage is optional. */ }
}
const takeStorageKey=(person:string,style:CreatorContentStyleId)=>`creator-take:${style}:${person}`
function previousTake(person:string,style:CreatorContentStyleId):CreatorTake|undefined {
  try { const value=JSON.parse(localStorage.getItem(takeStorageKey(person,style))??'null');return value && typeof value.storyId==='string' && typeof value.recipe==='string' && Number.isInteger(value.variation)?{...value,storyCycle:Array.isArray(value.storyCycle)?value.storyCycle.filter((id:unknown)=>typeof id==='string'):undefined}:undefined } catch { return }
}
function rememberTake(person:string,style:CreatorContentStyleId,take:CreatorTake){
  try { localStorage.setItem(takeStorageKey(person,style),JSON.stringify(take)) } catch { /* Private browsing can disable storage. */ }
}

export default function VideoStudio({ input, plan, images, trackExports = false, previewSubmission = false, privatePreview = false, marlonCampaignId }: Props) {
  const reduced=useReducedMotion()
  const [step,setStep]=useState<Step>('style')
  const [recent, setRecent] = useState<{ style: RecentStudioStyle; episode: StudioEpisode } | null>(null)
  const seenRecent = useRef<Record<RecentStudioStyle, Set<string>>>({ qoves: new Set(), cephra: new Set() })
  const [backwards,setBackwards]=useState(false)
  const headingRef=useRef<HTMLHeadingElement>(null)
  const requestRef=useRef(false)
  const activeTakeRef=useRef<{person:string;style:CreatorContentStyleId;take:CreatorTake}|null>(null)
  const { data: exports, mutate: refreshExports } = useSWR<{ history: StudioHistoryEntry[] }>(trackExports ? '/api/creator/studio?view=history' : null, apiGet)
  const [postExport, setPostExport] = useState<StudioExport | null>(() => previewSubmission ? { id: 'preview', title: 'Tom Holland · Detailed analysis', campaignName: 'Mogging Detailed Analysis MGC', minimumViews: 5000 } : null)
  const [master,setMaster]=useState<VideoScript|null>(null)
  const [voice,setVoice]=useState(()=>voiceDirection('editorial'))
  const [variation,setVariation]=useState(0)
  const [lengthChoice,setLengthChoice]=useState<LengthChoice>(defaultLength)
  const [clips,setClips]=useState<ReadonlyMap<string,SectionAudio>>(new Map())
  const [audioCut,setAudioCut]=useState<{source:VideoComposition;composition:VideoComposition;audio:VideoVoiceover}|null>(null)
  const [selection,setSelection]=useState<Selection|null>(null)
  const [recipe,setRecipe]=useState<VideoRecipe>('portrait-audit')
  const [themeOverride,setThemeOverride]=useState<'light'|'dark'|null>(null)
  const [stylePreview,setStylePreview]=useState<CreatorContentStyleId|null>(null)
  const [editing,setEditing]=useState(false)
  const [customComposition,setCustomComposition]=useState<VideoComposition|null>(null)
  const [seekMs,setSeekMs]=useState(0)
  const [playhead,setPlayhead]=useState(0)
  const previewPositionRef=useRef(0)
  const abortRef=useRef<AbortController|null>(null)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState('')
  const [progress,setProgress]=useState<number|null>(null)
  const [downloaded,setDownloaded]=useState(false)
  const [exportStatus,setExportStatus]=useState('Preparing video…')
  const [remainingSeconds,setRemainingSeconds]=useState<number|null>(null)
  const contentStyle=creatorContentStyle(recipe)
  const busy=loading || progress!==null
  const sourceImages=useMemo(()=>{
    if(!selection) return images
    if(!selection.assets) return selection.images
    const selected=new Map(selection.images.map(image=>[image.id,image]))
    if(recipe==='documentary-studio') return selection.assets.map(image=>selected.get(image.id)??image)
    const extra=selection.assets.filter(image=>!selected.has(image.id) && !image.retouch && !image.comparison &&
      image.purpose!=='reference' && (image.status==='ready' || image.status==='warning'))
    return [...selection.images,...extra]
  },[recipe,selection,images])
  const studioInput=useMemo(()=>selection?.editorialRatings?editorialRatingInput(input,selection.name,selection.editorialRatings):selection?creatorAnalysisInput(input,selection.name,selection.analysis):input,[input,selection])
  const studioReports=useMemo(()=>selection?.editorialRatings?editorialRatingReports(selection.editorialRatings,selection.story?.images[0]?.id):selection?.analysis?creatorAnalysisReports(selection.analysis):reportCategories,[selection])
  const cuts=useMemo(()=>{
    const available=new Map<LengthChoice,VideoScript>()
    if(master)for(const choice of [30,45,'full'] as const){try{available.set(choice,creatorStoryCut(master,choice==='full'?75:choice,selection?.story))}catch{/* A length is available only when its complete recorded sections fit. */}}
    return available
  },[master,selection?.story])
  const activeLength=cuts.has(lengthChoice)?lengthChoice:'full'
  const length=activeLength==='full'?75:activeLength
  const cut=cuts.get(activeLength)??null
  const fullSeconds=master?Math.round(master.cues.reduce((sum,cue)=>sum+(clips.get(sectionAudioKey(cue,voice))?.pcm.byteLength??0)/48000,0)*10)/10:0
  const baseComposition=useMemo(()=>{
    if(!cut)return compileAnalysisVideo(plan,input,sourceImages.map(image=>image.id),'brand',reportCategories,{recipe})
    const directions=selection?.story?creatorStoryDirections(selection.story,cut,studioInput,sourceImages,studioReports,recipe,variation):undefined
    const compiled=compileProductionVideo(cut,studioInput,sourceImages,studioReports,recipe,voice,variation,undefined,selection?.editorialRatings?0:1,directions,selection?.story?.media)
    const sculpture = selection?.sculpture
    if (sculpture) compiled.scenes = compiled.scenes.map(scene => scene.sculpture
      ? { ...scene, sculpture: { ...scene.sculpture, ...sculpture } }
      : scene)
    return {...(selection?.editorialRatings?editorialRatingVisibility(compiled,selection.editorialRatings):compiled),title:selection?.title??selection?.story?.title??`${selection?.name??input.subject} · Editorial`,disclosure:recipe==='sculpture-study'?'Illustrative sculpture · App demo values, not a person’s assessment':selection?.editorialRatings?'Creator’s subjective ratings · No new provider analysis':selection?.analysis?'Editorial photo study · Saved front-photo assessment · No endorsement implied':'Editorial photo study · No measured subject scores supplied'}
  },[cut,plan,input,sourceImages,recipe,selection,studioInput,studioReports,variation,voice])
  const draft=customComposition??baseComposition
  const activeAudio=audioCut?.source===draft?audioCut:null
  const timedComposition=activeAudio?.composition??draft
  const videoTheme=themeOverride??draft.theme
  const composition=useMemo(()=>({...timedComposition,theme:videoTheme}),[timedComposition,videoTheme])
  const renderImages=sourceImages
  const voiceBuffer=activeAudio?.audio.buffer
  const soundPlan=useMemo(()=>suggestVideoSounds(timedComposition),[timedComposition])
  const [soundMix,setSoundMix]=useState<{source:typeof timedComposition;voice:AudioBuffer} & ({buffer:AudioBuffer;url:string;error?:never}|{buffer?:never;url?:never;error:true})>()
  const currentMix=soundMix?.source===timedComposition && soundMix.voice===voiceBuffer?soundMix:undefined
  const soundActive=soundPlan.length>0
  const outputAudio=soundActive?currentMix?.buffer:voiceBuffer
  const timingIssues=useMemo(()=>activeAudio?productionTimingIssues(composition,length):[],[activeAudio,composition,length])
  const [preparation,setPreparation]=useState<{source:typeof composition;video:PreparedVideo;thumbnail?: {blob:Blob;url:string}}|null>(null)
  const activePreparation = preparation?.source === composition ? preparation : null
  const prepared = activePreparation?.video ?? null
  const thumbnail = activePreparation?.thumbnail

  async function downloadThumbnail() {
    if (!thumbnail) return
    const { downloadBlob } = await import('@/lib/creator/export-slides')
    const name = composition.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    downloadBlob(thumbnail.blob, `${name || 'mogging'}-thumbnail.png`)
  }

  useEffect(()=>{
    if(!selection || step!=='preview' || !activeAudio)return
    const controller=new AbortController()
    let cleanup: (() => void) | undefined
    setError('');setPreparation(null)
    void import('@/lib/creator/video-renderer').then(async ({prepareVideo,disposePreparedVideo,seekPreparedMedia,drawVideoFrame})=>{
      const video = await prepareVideo(composition,renderImages,'video',{registerPortraits:Boolean(selection.story && !selection.sculpture),signal:controller.signal})
      if (controller.signal.aborted) { disposePreparedVideo(video); return }
      let posterUrl: string | undefined
      cleanup = () => { disposePreparedVideo(video); if (posterUrl) URL.revokeObjectURL(posterUrl) }
      let thumbnail: { blob: Blob; url: string } | undefined
      try {
        const time = Math.min(350, composition.durationMs - 1, (composition.scenes[0]?.durationMs ?? 351) - 1)
        await seekPreparedMedia(video, time, controller.signal)
        if (controller.signal.aborted) return
        const canvas = document.createElement('canvas')
        canvas.width = videoExportSize.width
        canvas.height = videoExportSize.height
        const context = canvas.getContext('2d')
        if (context) {
          drawVideoFrame(context, video, time, canvas.width, canvas.height)
          const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
          if (blob && !controller.signal.aborted) {
            posterUrl = URL.createObjectURL(blob)
            thumbnail = { blob, url: posterUrl }
          }
        }
      } catch { /* A failed thumbnail must not block the editor or video export. */ }
      if (!controller.signal.aborted) setPreparation({ source: composition, video, thumbnail })
    }).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:'Could not prepare this video.')})
    return()=>{controller.abort();cleanup?.()}
  },[selection,step,composition,renderImages,Boolean(activeAudio)])
  useEffect(()=>{
    if(step!=='preview' || !clips.size || !draft.script)return
    let disposed=false,url:string|undefined
    try{
      const result=assembleProductionAudio(draft,clips)
      void decodeVoiceover(result.file,'mogging-voiceover.wav').then(audio=>{
        url=audio.url;if(disposed){URL.revokeObjectURL(url);return}
        setAudioCut({source:draft,composition:result.composition,audio})
      }).catch(reason=>{if(!disposed)setError(reason instanceof Error?reason.message:'Could not load the narration.')})
    }catch(reason){setError(reason instanceof Error?reason.message:'Could not align the narration.')}
    return()=>{disposed=true;if(url)URL.revokeObjectURL(url)}
  },[step,draft,clips])
  useEffect(()=>{
    if(step!=='preview' || !voiceBuffer || !soundActive)return
    let disposed=false,url:string|undefined
    void mixVideoSounds(timedComposition.durationMs,voiceBuffer,soundPlan,.5).then(buffer=>{
      if(disposed)return
      if(!buffer)throw new Error('Could not mix this recording.')
      url=URL.createObjectURL(bufferToWav(buffer))
      setSoundMix({source:timedComposition,voice:voiceBuffer,buffer,url})
    }).catch(()=>{if(!disposed)setSoundMix({source:timedComposition,voice:voiceBuffer,error:true})})
    return()=>{disposed=true;if(url)URL.revokeObjectURL(url)}
  },[step,timedComposition,voiceBuffer,soundPlan,soundActive])
  useEffect(()=>()=>abortRef.current?.abort(),[])

  function goTo(next: Step) {
    setBackwards(next === 'style')
    setStep(next)
    setEditing(false)
  }

  async function prepareTake(load: () => Promise<void>) {
    if (requestRef.current || busy) return
    requestRef.current = true
    setLoading(true)
    setError('')
    try {
      await load()
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : 'Could not prepare this video.')
    } finally {
      requestRef.current = false
      setLoading(false)
    }
  }

  async function loadSculpture(model: SculptureModel, material: SculptureMaterial, storyId?: string) {
    const previous = activeTakeRef.current?.style === 'cephra' ? activeTakeRef.current.take : previousTake('sculptures', 'cephra')
    const options: CreatorStoryOption[] = sculptureScripts.map(script => ({
      id: script.id, title: script.title, kind: 'sculpture-explainer', recording: script.id,
    }))
    const take = chooseCreatorTake('cephra', storyId ? options.filter(item => item.id === storyId) : options, previous)
    const saved = await loadSculptureStory(take.storyId, material, model)
    productionCut(saved.script, 75)
    setMaster(saved.script);setVoice(saved.voice);setClips(saved.clips);setRecipe(take.recipe);setVariation(take.variation);setAudioCut(null);setCustomComposition(null);setSeekMs(0);previewPositionRef.current=0
    setDownloaded(false)
    setSelection({sculpture:{model,material},id:`sculpture:${model}`,name:sculptureModelLabels[model],images:saved.story.images,story:saved.story,storyOptions:options})
    activeTakeRef.current = { person: 'sculptures', style: 'cephra', take }
    rememberTake('sculptures', 'cephra', take)
  }

  async function loadPerson(subject: (typeof creatorSubjects)[number], style: CreatorContentStyleId, storyId?: string) {
    const options = creatorStoryOptions(await loadCreatorStoryCatalog(subject.id))
      .filter(option => option.recording && contentStyleSupportsScript(style, option)
        && (style !== 'qoves' || option.kind !== 'score-walkthrough'))
    const previous = activeTakeRef.current?.person === subject.id && activeTakeRef.current.style === style
      ? activeTakeRef.current.take : previousTake(subject.id, style)
    const take = chooseCreatorTake(style, storyId ? options.filter(item => item.id === storyId) : options, previous)
    const saved = await loadCreatorStory(subject.id, take.storyId)
    creatorStoryCut(saved.script, 75, saved.story)
    setMaster(saved.script);setVoice(saved.voice);setClips(saved.clips);setRecipe(take.recipe);setVariation(take.variation);setAudioCut(null);setCustomComposition(null);setSeekMs(0);previewPositionRef.current=0
    setDownloaded(false)
    setSelection({id:subject.id,name:subject.name,images:saved.story.images,assets:saved.assets,story:saved.story,analysis:saved.analysis,editorialRatings:saved.story.editorialRatings,storyOptions:options})
    activeTakeRef.current = { person: subject.id, style, take }
    rememberTake(subject.id, style, take)
  }

  function generateTake(style: CreatorContentStyleId, after = lastStarter(style)) {
    void prepareTake(async () => {
      if (style === 'cephra') {
        const preset = rotatedAfter(sculpturePresets, after)[0]
        await loadSculpture(preset.model, preset.material)
        rememberStarter(style, preset.id)
      } else {
        let loaded = false
        for (const subject of rotatedAfter(starterSubjects, after)) {
          try {
            await loadPerson(subject, style)
            rememberStarter(style, subject.id)
            loaded = true
            break
          } catch { /* Try the next recorded starter if this take is unavailable. */ }
        }
        if (!loaded) throw new Error('Could not load a recorded starter. Try selecting the style again.')
      }
      goTo('preview')
    })
  }

  function nextRecent(style: RecentStudioStyle) {
    const next = nextStudioEpisode(style, seenRecent.current[style], recent?.style === style ? recent.episode.id : undefined)
    seenRecent.current[style] = next.seen
    setRecent({ style, episode: next.episode })
    goTo('recent')
  }

  function startStyle(style: CreatorContentStyleId) {
    if (isRecentStudioStyle(style)) nextRecent(style)
    else generateTake(style)
  }

  async function selectPrivateCharacter(character:PrivateCharacterDetail){
    if(!character.recording)throw new Error('Approve and record this story first.')
    const saved=restoreProductionRecording(character.recording)
    productionCut(saved.script,defaultLength)
    setMaster(saved.script);setVoice(saved.voice);setClips(saved.clips);setVariation(Math.floor(Math.random()*10000));setAudioCut(null);setCustomComposition(null);setSeekMs(0);previewPositionRef.current=0
    setSelection({id:`private:${character.id}`,name:character.name||'Your person',title:character.title,images:character.images,analysis:character.analysis,editorialRatings:character.editorialRatings});goTo('preview')
  }
  function newVariation() {
    if (!selection || busy) return
    if (selection.sculpture) {
      generateTake('cephra', `${selection.sculpture.model}:${selection.sculpture.material}`)
      return
    }
    if (!selection.id.startsWith('private:')) {
      generateTake(contentStyle.id, selection.id)
      return
    }
    setVariation(current => (current + 1) % 10000)
    setCustomComposition(null)
    setSeekMs(0)
    previewPositionRef.current = 0
  }

  function selectStory(id: string) {
    if (!selection || id === selection.story?.id) return
    if (selection.sculpture) {
      const { model, material } = selection.sculpture
      void prepareTake(() => loadSculpture(model, material, id))
      return
    }
    const subject = creatorSubjects.find(person => person.id === selection.id)
    if (subject) void prepareTake(() => loadPerson(subject, contentStyle.id, id))
  }
  function edit(){if(!customComposition){setCustomComposition(baseComposition);setSeekMs(customClipPreviewTime(baseComposition.scenes[0]))}setEditing(true)}
  const onPreviewTime=useCallback((time:number)=>{previewPositionRef.current=time;if(editing)setPlayhead(time)},[editing])
  async function downloadVideo() {
    if (!prepared || !outputAudio || busy || timingIssues.length) return
    const controller = new AbortController(); abortRef.current = controller; setProgress(0);setDownloaded(false);setExportStatus('Preparing video…');setRemainingSeconds(null);setSeekMs(previewPositionRef.current)
    try {
      const [{exportCompositionMp4},{downloadBlob}]=await Promise.all([import('@/lib/creator/video-renderer'),import('@/lib/creator/export-slides')])
      const video = await exportCompositionMp4(prepared, outputAudio, setProgress, controller.signal, undefined, setExportStatus, setRemainingSeconds)
      if (controller.signal.aborted) return
      if (trackExports) {
        const bytes = await video.arrayBuffer()
        const contentHash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), byte => byte.toString(16).padStart(2, '0')).join('')
        const { generation } = await apiPost<{ generation: StudioExport | { id: string } }>('/api/creator/studio', { id: crypto.randomUUID(), personId: selection?.id ?? 'custom', storyId: selection?.story?.id ?? composition.script?.revision ?? 'custom', contentHash, composition }, { signal: controller.signal })
        if ('campaignName' in generation) setPostExport(generation)
        void refreshExports()
      }
      const editName=creatorVideoStyles.find(style=>style.id===recipe)?.label.toLowerCase().replace(/[^a-z0-9]+/g,'-') ?? recipe
      const exportStyle=customComposition?'custom':`${contentStyle.id}-${editName}`
      setDownloaded(true)
      downloadBlob(video,`${selection?.name.toLowerCase().replace(/[^a-z0-9]+/g,'-') ?? 'mogging'}-${exportStyle}.mp4`)
    } catch (reason) { if (!controller.signal.aborted) toast.error(reason instanceof Error ? reason.message : 'Could not download the video') }
    finally { abortRef.current = null; setProgress(null) }
  }

  useEffect(()=>setDownloaded(false),[composition])
  const ready=Boolean(prepared && outputAudio && !error && !loading)
  const pageTitle = step === 'style' ? 'Choose a content style' : editing ? 'Edit your post' : 'Your post'
  const ease=[.22,1,.36,1] as const
  return <div className={styles.studio}>
    <StudioPostDialog key={postExport?.id??'closed'} generation={postExport} preview={previewSubmission} onClose={()=>setPostExport(null)} onSubmitted={()=>{setPostExport(null);void refreshExports()}}/>
    <header className={`${styles.flowWidth} ${styles.flowHeader}`}>
      {step!=='style'?<button type="button" disabled={busy} className={styles.flowBack} onClick={()=>editing?setEditing(false):goTo('style')}><ArrowLeft size={16}/>{editing?'Done':'Formats'}</button>:null}
      <h1 ref={headingRef} tabIndex={-1}><TextMorph>{pageTitle}</TextMorph></h1>
      {step === 'style' ? <p>Pick a style to watch a finished post or generate an editable take.</p> : null}
    </header>
    <AnimatePresence mode="wait" initial={false} custom={backwards} onExitComplete={()=>headingRef.current?.focus({preventScroll:true})}>
      <motion.div key={step} className={styles.flowStep} custom={backwards} initial={reduced?false:'enter'} animate="visible" exit="exit" variants={{enter:(back:boolean)=>({opacity:0,transform:`perspective(1400px) translateX(${back?-28:28}px) rotateY(${back?-3:3}deg)`}),visible:{opacity:1,transform:'perspective(1400px) translateX(0px) rotateY(0deg)'},exit:(back:boolean)=>({opacity:0,transform:`perspective(1400px) translateX(${back?20:-20}px) rotateY(${back?2:-2}deg)`})}} transition={{duration:reduced?0:.18,ease}}>
        {step === 'style' ? <div className={`${styles.flowWidth} ${styles.styleStep}`}>
          <ContentStylePicker marlonCampaignId={marlonCampaignId} value={undefined} disabled={busy} previewId={stylePreview} onPreviewChange={setStylePreview} onChange={startStyle}/>
          {loading ? <p className={styles.flowStatus} role="status"><Loader2 size={15} className="animate-spin"/>Preparing your post…</p> : null}
          <StudioVideoHistory entries={exports?.history ?? []} onSubmit={setPostExport}/>
        </div> : null}
        {step === 'recent' && recent ? <div className={styles.result}>
          <section className={styles.resultPreview} aria-label="Post preview">
            <video className={styles.finishedVideo} key={recent.episode.id} src={recent.episode.playback} poster={recent.episode.poster}
              aria-label={recent.episode.label} controls playsInline preload="metadata" />
          </section>
          <aside className={styles.resultDetails}>
            <div><span className={styles.resultStyle}>Recent posts</span><h2>{recent.episode.label}</h2></div>
            <div className={styles.postConfig}>
              <label className={styles.storySelect}>
                <span>Video</span>
                <select value={recent.episode.id} disabled={busy} onChange={event => {
                  const episode = recentStudioStarters[recent.style].find(item => item.id === event.target.value)
                  if (!episode) return
                  seenRecent.current[recent.style].add(episode.id)
                  setRecent({ ...recent, episode })
                }}>
                  {recentStudioStarters[recent.style].map(episode => <option key={episode.id} value={episode.id}>{episode.label}</option>)}
                </select>
              </label>
            </div>
            <footer className={styles.resultActions}>
              <div className={styles.secondaryActions}>
                <button type="button" disabled={busy} onClick={() => generateTake(recent.style)}>{loading ? <Loader2 size={16} className="animate-spin" /> : <Pencil size={16} />}Generate editable take</button>
                <button type="button" disabled={busy} onClick={() => nextRecent(recent.style)}><RotateCcw size={16} />Try another</button>
              </div>
              <a className={styles.download} href={recent.episode.url} download><Download size={19} />Download video</a>
              <a className={styles.thumbnailButton} href={recent.episode.thumbnail} download><Download size={16} />Download thumbnail</a>
              <p className={styles.exportDetails}>{videoExportSize.width} × {videoExportSize.height} · MP4 · Voiceover included</p>
            </footer>
          </aside>
        </div> : null}
        {step==='preview' && selection?<div className={styles.result} data-editing={editing}>
          <section className={styles.resultPreview} aria-label="Post preview">
            <VideoCompositionPlayer prepared={loading?null:prepared} composition={composition} seekMs={seekMs} poster={loading || editing || seekMs > 0 ? undefined : thumbnail?.url} audioUrl={soundActive && currentMix?.url?currentMix.url:activeAudio?.audio.url} onTime={onPreviewTime}/>
          </section>
          <aside className={styles.resultDetails}>
            <div><div className={styles.resultHeadingRow}><span className={styles.resultStyle}>{contentStyle.name}</span><button type="button" className={styles.videoThemeToggle} aria-label="Dark mode" aria-pressed={videoTheme==='dark'} title={`Switch to ${videoTheme==='dark'?'light':'dark'} video`} disabled={busy} onClick={()=>{setSeekMs(previewPositionRef.current);setThemeOverride(videoTheme==='dark'?'light':'dark')}}>{videoTheme==='dark'?<Sun size={16}/>:<Moon size={16}/>}</button></div><h2>{selection.name}</h2><div className={styles.resultTitle}><TextMorph style={{whiteSpace:'normal'}}>{selection.title??selection.story?.title??'Your story'}</TextMorph></div><p className={styles.resultMeta}>{Math.round(composition.durationMs/1000)} seconds · {creatorVideoStyles.find(style=>style.id===recipe)?.label}</p></div>
            <div className={styles.postConfig}>
              {selection.sculpture ? (
                <label className={styles.storySelect}>
                  <span>Sculpture</span>
                  <select value={`${selection.sculpture.model}:${selection.sculpture.material}`} disabled={busy} onChange={event => {
                    const preset = sculpturePresets.find(item => item.id === event.target.value)
                    if (preset) void prepareTake(() => loadSculpture(preset.model, preset.material, selection.story?.id))
                  }}>
                    {sculpturePresets.map(({ id, model, material }) => <option key={id} value={id}>{sculptureModelLabels[model]} · {sculptureMaterialLabels[material]}</option>)}
                  </select>
                </label>
              ) : (
                <StudioPersonPicker name={selection.name} id={selection.id}
                  image={selection.images[0]?.dataUrl} poster={thumbnail?.url} title={composition.title} disabled={busy}
                  onSelect={subject => void prepareTake(() => loadPerson(subject, contentStyle.id))} />
              )}
              {editing && selection.story && selection.storyOptions && selection.storyOptions.length > 1 ? (
                <label className={styles.storySelect}>
                  <span>Script</span>
                  <select value={selection.story.id} disabled={busy} onChange={event => selectStory(event.target.value)}>
                    {selection.storyOptions.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}
                  </select>
                </label>
              ) : null}
              {cuts.size > 0 ? <div className={styles.lengthPicker} role="group" aria-label="Video length">{([30,45,'full'] as const).map(choice=><button key={choice} type="button" aria-pressed={activeLength===choice} disabled={busy || !cuts.has(choice)} onClick={()=>{setLengthChoice(choice);setCustomComposition(null);setSeekMs(0);previewPositionRef.current=0}}>{activeLength===choice?<motion.span className={styles.lengthSelection} layoutId="studio-length-selection" transition={{duration:reduced?0:.2,ease}}/>:null}<span>{choice==='full'?`Full · ${fullSeconds}s`:`${choice}s`}</span></button>)}</div> : null}
            </div>
            {!ready && !error?<p role="status" className={styles.flowStatus}><Loader2 size={15} className="animate-spin"/>{loading?'Creating a new variation…':'Preparing your preview…'}</p>:null}
            {error?<p role="alert" className={styles.flowError}>{error}</p>:null}
            {currentMix?.error?<p role="alert" className={styles.flowError}>Audio effects couldn’t load. Try a new variation.</p>:null}
            <footer className={styles.resultActions}>
              <div className={styles.secondaryActions}><button type="button" disabled={busy || !prepared} onClick={()=>editing?setEditing(false):edit()}><Pencil size={16}/>{editing?'Done editing':'Edit'}</button><motion.button type="button" disabled={busy || !ready && !error && !currentMix?.error} aria-busy={!ready && !error} onClick={newVariation} whileTap={reduced?undefined:{scale:.97}}>{!ready && !error && !reduced?<BorderBeam size={48} duration={2.2} colorFrom="#b5b5ba" colorTo="#52525b"/>:null}<motion.span animate={!ready && !reduced?{rotate:360}:{rotate:0}} transition={{duration:1.4,repeat:!ready?Infinity:0,ease:'linear'}}><RotateCcw size={16}/></motion.span><TextMorph>{!ready && !error?'Preparing video':'Try another'}</TextMorph></motion.button></div>
              <motion.button type="button" whileTap={reduced?undefined:{scale:.985}} className={styles.download} aria-busy={progress!==null || !ready} disabled={!ready || busy || timingIssues.length>0} onClick={()=>void downloadVideo()}>{progress!==null?<Loader2 size={19} className="animate-spin"/>:downloaded?<Check size={19}/>:<Download size={19}/>}<TextMorph>{progress!==null?exportStatus.startsWith('Rendering video')?`Rendering ${Math.min(99,Math.round(progress*100))}%`:exportStatus:!ready?'Preparing video':downloaded?'Download again':'Download video'}</TextMorph>{progress!==null?<motion.span aria-hidden="true" className={styles.downloadProgress} initial={{scaleX:0}} animate={{scaleX:progress}} transition={{duration:reduced?0:.2,ease:'linear'}}/>:null}</motion.button>
              <button type="button" className={styles.thumbnailButton} disabled={!thumbnail || busy} onClick={() => void downloadThumbnail()}><Download size={16} />Download thumbnail</button>
              {progress!==null?<RenderTimeRemaining seconds={remainingSeconds}/>:null}
              {progress!==null?<button type="button" className={styles.cancelExport} onClick={()=>abortRef.current?.abort()}>Cancel download</button>:null}
              <p className={styles.exportDetails}>{videoExportSize.width} × {videoExportSize.height} · MP4 · Voiceover included</p>
              {timingIssues.map(issue=><p key={issue} role="alert" className={styles.flowError}>{issue}</p>)}
              
            </footer>
            {!editing && trackExports ? <details className={styles.postingDetails}><summary>Posting guide</summary><StudioPostingGuide/></details> : null}
          </aside>
          <AnimatePresence initial={false}>{editing?<motion.section className={styles.resultEditor} aria-label="Edit your post" initial={reduced?false:'hidden'} animate="visible" exit="exit" variants={{hidden:{opacity:0,transform:'translateY(14px)',filter:'blur(3px)'},visible:{opacity:1,transform:'translateY(0px)',filter:'blur(0px)'},exit:{opacity:0,transform:'translateY(7px)',filter:'blur(2px)'}}} transition={{duration:reduced?0:.26,ease}}><div className={styles.editBar}><span>Fine-tune your post</span><button type="button" onClick={()=>setEditing(false)}>Back to preview</button></div>{contentStyle.id !== 'cephra' && (trackExports || privatePreview) ? <PrivateCharacterStudio enabled={trackExports} preview={privatePreview} selectedId={selection.id} onSelect={selectPrivateCharacter}/> : null}{recipe==='documentary-studio'?<DocumentarySceneEditor composition={composition} prepared={prepared} images={renderImages} onChange={setCustomComposition} onSeek={setSeekMs}/>:<CustomVideoEditor composition={composition} prepared={prepared} images={renderImages} input={studioInput} reports={studioReports} playhead={playhead} onChange={setCustomComposition} onSeek={setSeekMs}/>}</motion.section>:null}</AnimatePresence>
        </div>:null}
      </motion.div>
    </AnimatePresence>
  </div>
}
