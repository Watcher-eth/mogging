import type { GetServerSideProps } from 'next'
import { ownedDistributionPath } from '@/lib/admin/navigation'
import { adminPageProps, adminRedirect } from '@/lib/admin/page'

export { default } from '@/components/admin/analytics-workspace'

export const getServerSideProps: GetServerSideProps = context =>
  context.query.view === 'sparrow'
    ? adminRedirect(ownedDistributionPath)(context)
    : adminPageProps(context)
