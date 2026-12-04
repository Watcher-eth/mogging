import dynamic from 'next/dynamic'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { useCallback, useEffect, useRef, useState } from 'react'
import { TextMorph } from 'torph/react'
import { ScanImagePanel } from '@/components/analysis/scan-image-panel'
import { Frame, PreviewStatusBar } from './mobile-preview'
import { previewLandmarks, previewPortrait } from './overlay'
import { scanDuration, scanPortraitFrame, secondScanPass } from './scan-report-motion'
import styles from './scan-to-report-preview.module.css'

const ReportPreview = dynamic(() => import('./report-preview').then(module => module.ReportPreview), { ssr: false })
const enterEase = [.22, 1, .36, 1] as const
const exitEase = [.4, 0, 1, 1] as const

export function ScanToReportPreview() {
  return <Frame priority chrome={false} label="Facial scan and evaluation preview">
    {active => <ScanToReport active={active} />}
  </Frame>
}

function ScanToReport({ active }: { active: boolean }) {
  const reduced = useReducedMotion()
  const [photoReady, setPhotoReady] = useState(false)
  const [reportReady, setReportReady] = useState(false)
  const [featurePass, setFeaturePass] = useState(false)
  const [scanFinished, setScanFinished] = useState(false)
  const scanElapsed = useRef(0)
  const markPhotoReady = useCallback(() => setPhotoReady(true), [])
  const markReportReady = useCallback(() => setReportReady(true), [])

  useEffect(() => {
    if (!active || !photoReady || scanFinished || reduced) return
    const started = performance.now()
    const featureTimer = window.setTimeout(() => setFeaturePass(true), Math.max(0, secondScanPass - scanElapsed.current))
    const reportTimer = window.setTimeout(() => setScanFinished(true), Math.max(0, scanDuration - scanElapsed.current))
    return () => {
      scanElapsed.current += performance.now() - started
      window.clearTimeout(featureTimer)
      window.clearTimeout(reportTimer)
    }
  }, [active, photoReady, scanFinished, reduced])

  const showReport = Boolean(reduced || scanFinished && reportReady)
  const { x: left, y: top, width, height, radius: borderRadius } = scanPortraitFrame
  return <div className={styles.story} data-scan-trailer={showReport ? 'report' : 'scan'}>
    <ReportPreview active={active && showReport} playback="intro" onReady={markReportReady} />
    <AnimatePresence initial={false}>
      {!showReport && <m.div key="scan" className={styles.scan} exit={{ opacity: 0 }} transition={{ duration: .22, ease: exitEase }}>
        <PreviewStatusBar />
        <m.header initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .55, ease: enterEase }} className={styles.heading}>
          <h3>Evaluation</h3>
          <p>Measuring facial features</p>
        </m.header>
        <div className={styles.portrait} style={{ left, top, width, height, borderRadius }}>
          <ScanImagePanel imageSrc={previewPortrait.src} landmarks={previewLandmarks} variant="scanner" fit="cover" showLabel={false}
            paused={!active} focusCategory={featurePass ? 'eyes' : undefined} onImageReady={markPhotoReady} />
        </div>
        {photoReady && <m.div className={styles.status} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ duration: .52, delay: .12, ease: enterEase }}>
          <span className="mobile-scan-shimmer"><TextMorph duration={350} respectReducedMotion>{featurePass ? 'Measuring eye alignment' : 'Mapping facial landmarks'}</TextMorph></span>
        </m.div>}
      </m.div>}
    </AnimatePresence>
  </div>
}
