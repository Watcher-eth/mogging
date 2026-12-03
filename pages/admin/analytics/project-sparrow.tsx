import { ownedDistributionPath } from '@/lib/admin/navigation'
import { adminRedirect } from '@/lib/admin/page'

export const getServerSideProps = adminRedirect(ownedDistributionPath)
export default function ProjectSparrowRedirect() { return null }
