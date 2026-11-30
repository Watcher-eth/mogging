import type { AnalysisGender, DesktopAnalysisPreferences, DesktopCaptureStep, DesktopSetupStep } from '@/components/analysis/desktop-onboarding'
import type { CaptureFrameImagePosition } from '@/components/analysis/capture-frame'
import type { MobileOnboardingProgress } from './scan-onboarding'
import type { WebAnalysisProduct } from '@/lib/payments/web-analysis-plans'
import type { LandmarkInput } from '@/lib/analysis-v2/measurements'
import type { FaceLandmarksPayload } from '@/lib/analysis/landmarks'
import type { HairColor, SkinColor } from '@/lib/appearance/types'

const DB_NAME = 'mogging-analysis'
const STORE_NAME = 'drafts'
const DRAFT_KEY = 'current'

export type AnalysisDraftImage = {
  id: string
  name: string
  dataUrl: string
  view?: 'side'
  hairColor?: HairColor | null
  skinColor?: SkinColor | null
  landmarks?: FaceLandmarksPayload | null
  mesh?: LandmarkInput | null
}

export type AnalysisDraft = {
  images: AnalysisDraftImage[]
  gender: 'male' | 'female' | 'other'
  savedAt: number
  preferences?: DesktopAnalysisPreferences
  desktopConsent?: boolean
  requestIds?: string[]
}

export type PaywallIntroCheckpoint = { flowId: string; deadline: number }

export type AnalysisCheckpoint = AnalysisDraft & {
  step: 'intro' | 'story' | 'desktop-setup' | 'upload' | 'preview-analysis' | 'desktop-scan' | 'actual-analysis'
  flowId?: string
  creatorClickId?: string
  mobileProfile: MobileOnboardingProgress
  desktopSetup: DesktopSetupStep
  captureStep: DesktopCaptureStep
  chosenProfile: AnalysisGender | null
  background: string
  selectedImageId: string | null
  cameraFront?: AnalysisDraftImage
  imageFramePositions: Record<string, CaptureFrameImagePosition>
  previewDeadline: number | null
  desktopScanStartedAt?: number
  autoPaywall: boolean
  paywallOpen: boolean
  paywallPlan?: WebAnalysisProduct
  paywallIntro?: PaywallIntroCheckpoint
}

const checkpointMaxAge = 7 * 24 * 60 * 60 * 1000
const checkpointKey = (scope: string) => `checkpoint:v1:${scope}`
let checkpointDb: IDBDatabase | undefined
let openingCheckpointDb: Promise<IDBDatabase> | undefined

function openCheckpointDb() {
  openingCheckpointDb ??= openDraftDb().then(db => {
    checkpointDb = db
    const reset = () => {
      db.close()
      checkpointDb = undefined
      openingCheckpointDb = undefined
    }
    db.onversionchange = reset
    db.onclose = reset
    return db
  }).catch(error => {
    openingCheckpointDb = undefined
    throw error
  })
  return openingCheckpointDb
}

export async function loadAnalysisCheckpoint(scope: string) {
  const db = await openCheckpointDb()
  const checkpoint = await requestToPromise<AnalysisCheckpoint | undefined>(
    db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(checkpointKey(scope)),
  )
  if (checkpoint && Date.now() - checkpoint.savedAt > checkpointMaxAge) {
    await updateDraft(undefined, checkpointKey(scope), saved => saved.savedAt === checkpoint.savedAt)
    return null
  }
  return checkpoint ?? null
}

export async function saveAnalysisCheckpoint(scope: string, checkpoint: AnalysisCheckpoint) {
  // Start the write in the same turn as the UI update. An explicit commit can
  // finish without waiting for callbacks on a page that's closing.
  const db = checkpointDb ?? await openCheckpointDb()
  await writeDraft(db, checkpoint, checkpointKey(scope), undefined, true)
}
export const clearAnalysisCheckpoint = (scope: string, photoId?: string) => updateDraft(
  undefined, checkpointKey(scope), photoId ? saved => saved.images.some(image => image.id === photoId) : undefined,
)

export const saveAnalysisDraft = (draft: AnalysisDraft) => updateDraft(draft)

export const saveCheckoutAnalysisDraft = (sessionId: string, draft: AnalysisDraft) => updateDraft(draft, `checkout:${sessionId}`)
export const loadCheckoutAnalysisDraft = (sessionId: string) => readDraft<AnalysisDraft>(`checkout:${sessionId}`)
export const clearCheckoutAnalysisDraft = (sessionId: string) => updateDraft(undefined, `checkout:${sessionId}`)

export const saveAnalysisSidePhoto = (reportId: string, image: AnalysisDraftImage) =>
  updateDraft(image, `side:${reportId}`)

export const loadAnalysisSidePhoto = (reportId: string) =>
  readDraft<AnalysisDraftImage>(`side:${reportId}`)

export const loadAnalysisDraft = () => readDraft<AnalysisDraft>(DRAFT_KEY)

async function readDraft<T>(key: string) {
  const db = await openDraftDb()
  try {
    const draft = await requestToPromise<T | undefined>(
      db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key)
    )
    return draft ?? null
  } finally { db.close() }
}

export const clearAnalysisDraft = () => updateDraft()

export async function clearAllAnalysisDrafts() {
  if (typeof indexedDB === 'undefined') return
  const db = await openDraftDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      transaction.objectStore(STORE_NAME).clear()
    })
  } finally { db.close() }
}

async function updateDraft(draft?: AnalysisDraft | AnalysisDraftImage, key = DRAFT_KEY, deleteIf?: (saved: AnalysisCheckpoint) => boolean) {
  const db = await openDraftDb()
  try { await writeDraft(db, draft, key, deleteIf) }
  finally { db.close() }
}

function writeDraft(db: IDBDatabase, draft: AnalysisDraft | AnalysisDraftImage | undefined, key: string, deleteIf?: (saved: AnalysisCheckpoint) => boolean, commitImmediately = false) {
  return new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(transaction.error ?? new Error('Unable to save checkout photos'))
    transaction.onerror = () => reject(transaction.error ?? new Error('Unable to save checkout photos'))
    const store = transaction.objectStore(STORE_NAME)
    if (draft) {
      store.put(draft, key)
      if (commitImmediately) transaction.commit?.()
    } else if (deleteIf) {
      const request = store.get(key)
      request.onsuccess = () => { if (request.result && deleteIf(request.result)) store.delete(key) }
    } else store.delete(key)
  })
}

function openDraftDb() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)

    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function requestToPromise<T = unknown>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}
