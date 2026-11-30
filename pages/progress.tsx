import type { GetServerSideProps } from 'next'

export const getServerSideProps: GetServerSideProps = async () => ({
  redirect: { destination: '/app/home?tab=progress', permanent: false },
})

export default function MemberPage() { return null }
