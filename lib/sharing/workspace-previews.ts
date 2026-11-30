import { adminNavigation } from '@/lib/admin/navigation'
import type { MoggingWebIconName } from '@/lib/design/mogging-web-glyphs'

type WorkspacePreview = {
  slug: string
  href: string
  title: string
  description: string
  icon: MoggingWebIconName
  section: 'Creators' | 'Analytics'
}

const creatorPreviews: WorkspacePreview[] = [
  { slug: 'creator-portal', href: '/creator', title: 'Creator Portal', description: 'Your campaigns, submissions, and earnings.', icon: 'overview', section: 'Creators' },
  { slug: 'creator-studio', href: '/creator/studio', title: 'Creator Studio', description: 'Make posts and calls to action for Mogging.', icon: 'creator-studio', section: 'Creators' },
  { slug: 'creator-video-studio', href: '/creator/video-studio', title: 'Video Studio', description: 'Create and export videos in your campaign style.', icon: 'post-compose', section: 'Creators' },
  { slug: 'creator-cta-studio', href: '/creator/cta-generator', title: 'CTA Studio', description: 'Make branded overlays for your videos and slideshows.', icon: 'cta-card', section: 'Creators' },
  { slug: 'creator-campaigns', href: '/creator/sprints', title: 'Creator Campaigns', description: 'Explore campaign briefs, formats, and rewards.', icon: 'campaign', section: 'Creators' },
  { slug: 'creator-submissions', href: '/creator/submissions', title: 'Submissions', description: 'Submit published posts and follow their review status.', icon: 'submitted-video', section: 'Creators' },
  { slug: 'creator-progress', href: '/creator/progress', title: 'Creator Progress', description: 'Follow your score, conversions, and referrals.', icon: 'creator-performance', section: 'Creators' },
  { slug: 'creator-earnings', href: '/creator/money', title: 'Creator Earnings', description: 'See your earnings, bonuses, and payout history.', icon: 'payout', section: 'Creators' },
]

export const analyticsPreviews: WorkspacePreview[] = adminNavigation
  .filter(group => group.label === 'Analytics')
  .flatMap(group => group.items.map(({ href, title, description, icon }): WorkspacePreview => ({
    slug: href === '/admin/analytics' ? 'overview' : href.slice(href.lastIndexOf('/') + 1),
    href,
    title: href === '/admin/analytics' ? 'Product Analytics' : title,
    description,
    icon,
    section: 'Analytics',
  })))

export const workspacePreviews = [...creatorPreviews, ...analyticsPreviews]

export function analyticsSharePath(slug: string) {
  return `/share/analytics/${slug}`
}

export function workspacePreviewForPath(pathname: string) {
  return workspacePreviews.find(preview => preview.href === pathname || (preview.section === 'Analytics' && analyticsSharePath(preview.slug) === pathname))
}

export function workspacePreviewImage(preview: WorkspacePreview) {
  return { path: `/og/workspace/${preview.slug}.png`, width: 1200, height: 630 }
}
