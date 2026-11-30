import Head from 'next/head'
import { workspacePreviewForPath } from '@/lib/sharing/workspace-previews'
import { useRouter } from 'next/router'
import { canonicalUrl as getCanonicalUrl, homeAlternates, homepageSchema, robotsForPath, serializeJsonLd, siteUrl, socialImageForPath } from '@/lib/seo'

type SeoHeadProps = {
  title?: string
  description?: string
  path?: string
  structuredData?: Record<string, unknown>
}

const defaultTitle = 'Mogging'
const defaultDescription = 'Explore your facial features with detailed analysis, personalized routines, and progress tracking. Download Mogging for iPhone.'
const iosAppStoreId = '6771414050'

export function SeoHead({
  title: customTitle,
  description: customDescription,
  path,
  structuredData,
}: SeoHeadProps) {
  const router = useRouter()
  const unprefixedPath = path ?? router.asPath ?? '/'
  const currentPath = router.locale && router.locale !== 'en' ? `/${router.locale}${unprefixedPath === '/' ? '' : unprefixedPath}` : unprefixedPath
  const canonicalUrl = getCanonicalUrl(currentPath)
  const metadataPath = path ?? router.pathname
  const preview = workspacePreviewForPath(metadataPath)
  const title = customTitle ?? (preview ? `${preview.title} | Mogging` : defaultTitle)
  const description = customDescription ?? preview?.description ?? defaultDescription
  const image = socialImageForPath(metadataPath)
  const imageUrl = new URL(image.path, siteUrl).href
  const schema = structuredData ?? (router.pathname === '/' ? homepageSchema : undefined)

  return (
    <Head>
      <meta key="robots" name="robots" content={router.locale && router.locale !== 'en' && router.pathname !== '/' ? 'noindex, follow' : robotsForPath(router.pathname)} />
      {schema && (
        <script key="structured-data" type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(schema) }} />
      )}
      <title key="title">{title}</title>
      <meta key="description" name="description" content={description} />
      {router.pathname !== '/analysis' && router.pathname !== '/app/home' && <meta key="apple-itunes-app" name="apple-itunes-app" content={`app-id=${iosAppStoreId}, app-argument=${canonicalUrl}`} />}
      {router.pathname === '/' && homeAlternates.map(({ locale, url }) => <link key={`alternate-${locale}`} rel="alternate" hrefLang={locale} href={url} />)}
      {router.pathname === '/' && <link key="alternate-default" rel="alternate" hrefLang="x-default" href={`${siteUrl}/`} />}
      <link key="canonical" rel="canonical" href={canonicalUrl} />

      <meta key="og:type" property="og:type" content="website" />
      <meta key="og:site_name" property="og:site_name" content="Mogging" />
      <meta key="og:title" property="og:title" content={title} />
      <meta key="og:description" property="og:description" content={description} />
      <meta key="og:url" property="og:url" content={canonicalUrl} />
      <meta key="og:image" property="og:image" content={imageUrl} />
      <meta key="og:image:width" property="og:image:width" content={String(image.width)} />
      <meta key="og:image:height" property="og:image:height" content={String(image.height)} />
      <meta key="og:image:alt" property="og:image:alt" content={title} />

      <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
      <meta key="twitter:title" name="twitter:title" content={title} />
      <meta key="twitter:description" name="twitter:description" content={description} />
      <meta key="twitter:image" name="twitter:image" content={imageUrl} />
    </Head>
  )
}
