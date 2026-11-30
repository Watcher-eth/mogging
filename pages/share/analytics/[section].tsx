import type { GetStaticPaths, GetStaticProps } from 'next'
import Image from 'next/image'
import { SeoHead } from '@/components/app/seo-head'
import { analyticsPreviews, analyticsSharePath, workspacePreviewImage } from '@/lib/sharing/workspace-previews'

type Props = { preview: (typeof analyticsPreviews)[number] }

export const getStaticPaths: GetStaticPaths = () => ({
  paths: analyticsPreviews.map(({ slug }) => ({ params: { section: slug } })),
  fallback: false,
})

export const getStaticProps: GetStaticProps<Props> = ({ params }) => {
  const preview = analyticsPreviews.find(({ slug }) => slug === params?.section)
  return preview ? { props: { preview } } : { notFound: true }
}

export default function AnalyticsSharePage({ preview }: Props) {
  const image = workspacePreviewImage(preview)
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl flex-col items-center justify-center gap-5 px-6 py-12">
      <SeoHead path={analyticsSharePath(preview.slug)} />
      <h1 className="sr-only">{preview.title}</h1>
      <Image src={image.path} width={image.width} height={image.height} alt={preview.description} priority
        sizes="(max-width: 768px) 100vw, 720px" className="h-auto w-full rounded-2xl border border-zinc-200" />
      <a href={preview.href} className="rounded-full bg-zinc-950 px-5 py-3 text-sm font-medium text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
        Open dashboard
      </a>
      <p className="text-center text-sm text-zinc-600">Mogging admin access required.</p>
    </main>
  )
}
