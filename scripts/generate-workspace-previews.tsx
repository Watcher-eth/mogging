import { mkdir, readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { renderToStaticMarkup } from 'react-dom/server'
import type { CSSProperties } from 'react'
import { getMoggingWebGlyph } from '@/lib/design/mogging-web-glyphs'
import { workspacePreviewImage, workspacePreviews } from '@/lib/sharing/workspace-previews'

type Preview = (typeof workspacePreviews)[number]

const assets = {
  logo: 'favicon-48.png',
  font: 'fonts/AlloVariable.woff2',
  pattern: 'creator-invite-background.png',
  face: 'creator-guide/live-activity-portrait.png',
  sydney: 'creator/people/sydney-sweeney.webp',
  jordan: 'creator/people/jordan-barrett.webp',
  alexa: 'creator/people/alexa-demie.webp',
  editorial: 'creator/content-styles/mogging-editorial-1.jpg',
  qoves: 'creator/content-styles/qoves-1.jpg',
  cephra: 'creator/content-styles/cephra-1.jpg',
  fern: 'creator/content-styles/fern-1.jpg',
  report: 'creator-guide/evaluation-video.webp',
  rewards: 'creator/support/rewards.png',
} as const
type Asset = keyof typeof assets
const images = Object.fromEntries(await Promise.all(Object.entries(assets).map(async ([name, path]) => {
  const type = name === 'font' ? 'font/woff2' : path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.webp') ? 'image/webp' : 'image/png'
  return [name, `data:${type};base64,${(await readFile('public/' + path)).toString('base64')}`]
}))) as Record<Asset, string>

const analyticsArt: Record<string, { mode: string; accent: string }> = {
  overview: { mode: 'panorama', accent: '#008ed3' },
  acquisition: { mode: 'branches', accent: '#008ed3' },
  experiments: { mode: 'split', accent: '#6258bd' },
  onboarding: { mode: 'steps', accent: '#007fa7' },
  revenue: { mode: 'bars', accent: '#08795b' },
  retention: { mode: 'cohorts', accent: '#6258bd' },
  attribution: { mode: 'attribution', accent: '#025ed0' },
  economics: { mode: 'balance', accent: '#08795b' },
  web: { mode: 'funnel', accent: '#1a68a8' },
  purchases: { mode: 'receipt', accent: '#007d82' },
  engagement: { mode: 'rings', accent: '#146aa4' },
  quality: { mode: 'checks', accent: '#08795b' },
  reliability: { mode: 'pulse', accent: '#00768f' },
}

function Picture({ asset, className = '', style }: { asset: Asset; className?: string; style?: CSSProperties }) {
  // Embedded images are rendered into the final PNG in Chrome.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={images[asset]} alt="" className={className} style={style} />
}

function Glyph({ icon, size = 38 }: { icon: Preview['icon']; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
    <path d={getMoggingWebGlyph(icon).ink} />
  </svg>
}

function Frames({ assets }: { assets: Asset[] }) {
  return <div className="frames">{assets.map(asset => <Picture key={asset} asset={asset} className="frame" />)}</div>
}

function CreatorArt({ preview }: { preview: Preview }) {
  switch (preview.slug) {
    case 'creator-portal':
      return <div className="portrait-cluster">
        <Picture asset="sydney" className="portrait portrait-left" />
        <Picture asset="alexa" className="portrait portrait-right" />
        <Picture asset="jordan" className="portrait portrait-main" />
        <div className="portrait-mark"><Glyph icon={preview.icon} size={34} /></div>
      </div>
    case 'creator-studio':
      return <Frames assets={['qoves', 'fern', 'cephra']} />
    case 'creator-video-studio':
      return <Frames assets={['cephra', 'editorial', 'report']} />
    case 'creator-cta-studio':
      return <div className="cta-art">
        <Picture asset="face" className="cta-face" />
        <div className="cta-notification"><Picture asset="logo" /><div><strong>Mogging</strong><span>Try a face scan</span></div></div>
      </div>
    case 'creator-campaigns':
      return <div className="milestones">
        <Picture asset="pattern" className="milestone-texture" />
        <div className="milestone-track">
          {(['post-compose', 'submitted-video', 'payout'] as const).map(icon => <div key={icon}><Glyph icon={icon} size={34} /></div>)}
        </div>
      </div>
    case 'creator-submissions':
      return <div className="submission-art"><Frames assets={['fern', 'report', 'editorial']} /><span className="status"><Glyph icon="review-queue" size={31} /></span></div>
    case 'creator-earnings':
      return <Picture asset="rewards" className="wallet" />
    default:
      return <Chart mode="trend" icon={preview.icon} />
  }
}

function Chart({ mode, icon }: { mode: string; icon: Preview['icon'] }) {
  return <div className={`chart chart-${mode}`}>
    <div className="chart-icon"><Glyph icon={icon} /></div>
    <svg className="plot" viewBox={mode === 'panorama' ? '0 0 1060 226' : '0 0 390 226'} fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      {mode === 'panorama' && <>
        <path d="M16 177C78 177 116 144 169 150S266 161 329 137S429 105 487 117S588 129 648 99S761 54 830 62S944 84 1043 31V226H16Z" fill="url(#wash)" />
        <path d="M16 177C78 177 116 144 169 150S266 161 329 137S429 105 487 117S588 129 648 99S761 54 830 62S944 84 1043 31" className="trace" />
        <circle cx="1043" cy="31" r="8" className="node" />
      </>}
      {mode === 'trend' && <>
        <path d="M12 176C56 176 65 131 109 131S154 151 189 145S219 87 264 87S312 113 378 32V226H12Z" fill="url(#wash)" />
        <path d="M12 176C56 176 65 131 109 131S154 151 189 145S219 87 264 87S312 113 378 32" className="trace" />
        <circle cx="378" cy="32" r="8" className="node" />
      </>}
      {mode === 'branches' && <>
        <path d="M38 46h42q50 0 50 55t48 55h163M38 112h48q35 0 56 25t62 19M38 184h62q40 0 65-16t62-12" className="trace" />
        {[46, 112, 184].map(y => <circle key={y} cx="38" cy={y} r="8" className="node" />)}
        <circle cx="341" cy="156" r="13" className="node" />
      </>}
      {mode === 'split' && <>
        <path d="M22 172C100 172 117 156 170 127S236 92 360 45" className="trace" />
        <path d="M22 172C104 172 129 159 181 156S256 134 360 143" className="trace muted" />
        <circle cx="360" cy="45" r="8" className="node" />
        <circle cx="360" cy="143" r="8" className="node" />
      </>}
      {mode === 'steps' && <>
        <path d="M28 178h73V138h79V98h83V57h92" className="trace" />
        {[[28, 178], [101, 138], [180, 98], [263, 57], [355, 57]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="8" className="node" />)}
      </>}
      {mode === 'bars' && [63, 92, 78, 131, 159, 193].map((height, i) => <rect key={i} x={19 + i * 62} y={206 - height} width="42" height={height} rx="12" fill="currentColor" opacity={0.21 + i * 0.14} />)}
      {mode === 'cohorts' && [6, 6, 5, 4, 3].map((columns, row) => Array.from({ length: columns }, (_, col) => (
        <rect key={`${row}-${col}`} x={35 + col * 56} y={20 + row * 39} width="45" height="29" rx="8" fill="currentColor" opacity={Math.max(0.14, 0.95 - 0.13 * col - 0.09 * row)} />
      )))}
      {mode === 'attribution' && <>
        <path d="M45 113h65m42 0h65m42 0h63" className="trace" />
        {[45, 152, 259, 352].map((x, i) => <g key={x}>
          <circle cx={x} cy="113" r="25" className="node" />
          <circle cx={x} cy="113" r={5 + i * 2} fill="currentColor" opacity={0.35 + i * 0.2} />
        </g>)}
      </>}
      {mode === 'balance' && <>
        <path d="M194 35v156" className="trace muted" />
        {[111, 63, 141].map((width, i) => <g key={width}>
          <rect x={178 - width} y={48 + i * 50} width={width} height="29" rx="10" fill="currentColor" opacity=".29" />
          <rect x="212" y={48 + i * 50} width={[141, 92, 120][i]} height="29" rx="10" fill="currentColor" opacity={0.45 + i * 0.2} />
        </g>)}
      </>}
      {mode === 'funnel' && [320, 244, 172, 101].map((width, i) => (
        <rect key={width} x={(390 - width) / 2} y={28 + i * 46} width={width} height="29" rx="10" fill="currentColor" opacity={0.29 + i * 0.21} />
      ))}
      {mode === 'receipt' && <>
        <path d="M105 25h161a12 12 0 0 1 12 12v154l-14 11-14-11-14 11-14-11-14 11-14-11-14 11-14-11-14 11-14-11-14 11-14-11-17 11V37a12 12 0 0 1 12-12Z" className="node" />
        <path d="M128 65h65m-65 33h113m-113 33h89m-89 33h56" className="trace" opacity=".4" />
        <circle cx="269" cy="161" r="30" fill="currentColor" />
        <path d="m255 161 9 10 18-21" stroke="white" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      </>}
      {mode === 'rings' && <>
        <circle cx="210" cy="114" r="86" className="trace" opacity=".24" />
        <circle cx="210" cy="114" r="58" className="trace" opacity=".48" />
        <circle cx="210" cy="114" r="29" fill="currentColor" />
        <circle cx="149" cy="53" r="10" className="node" />
        <circle cx="268" cy="114" r="10" className="node" />
        <circle cx="210" cy="200" r="8" className="node" />
      </>}
      {mode === 'checks' && [45, 110, 175].map((y, i) => <g key={y}>
        <circle cx="45" cy={y} r="19" className="node" />
        <path d={`M36 ${y}l6 7 12-14`} className="trace" />
        <rect x="86" y={y - 6} width={252 - i * 39} height="12" rx="6" fill="currentColor" opacity={0.55 - i * 0.1} />
      </g>)}
      {mode === 'pulse' && <path d="M14 132H103l27-25 23 25h26l26-80 36 129 28-49h105" className="trace" />}
    </svg>
  </div>
}

function Card({ preview }: { preview: Preview }) {
  const art = analyticsArt[preview.slug]
  return <article className={`card ${preview.slug} ${art ? 'analytics' : 'creator'}`} style={art ? { '--accent': art.accent } as CSSProperties : undefined}>
    <header><span><Picture asset="logo" />Mogging</span><span>{preview.section}</span></header>
    <div className="copy">
      <h1>{preview.title}</h1>
      <p>{preview.description}</p>
    </div>
    <div className="art">
      {art ? <Chart mode={art.mode} icon={preview.icon} /> : <CreatorArt preview={preview} />}
    </div>
    <footer>mogging.com</footer>
  </article>
}

const css = await readFile(new URL('./workspace-previews.css', import.meta.url), 'utf8')
// Run with bun scripts/generate-workspace-previews.tsx and Google Chrome installed.
await mkdir('public/og/workspace', { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })

try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  for (const preview of workspacePreviews) {
    const { path, width, height } = workspacePreviewImage(preview)
    await page.setViewportSize({ width, height })
    await page.setContent(`<!doctype html><style>
      @font-face { font-family: Allo; src: url('${images.font}') format('woff2'); font-weight: 100 900; }
      ${css}
    </style>${renderToStaticMarkup(<Card preview={preview} />)}`)
    await page.evaluate(async () => {
      await document.fonts.ready
      if (!document.fonts.check('550 78px Allo')) throw new Error('Allo failed to load')
      const heading = document.querySelector('h1')!
      const copy = heading.parentElement!
      if (heading.scrollWidth > copy.clientWidth) throw new Error('Title overflow: ' + heading.textContent)
    })
    await page.screenshot({ path: `public${path}` })
  }
} finally {
  await browser.close()
}
