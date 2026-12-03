import type { GetServerSideProps } from 'next'
import Link from 'next/link'
import { eq } from 'drizzle-orm'
import { db, schema } from '@/lib/db'
import { CREATOR_INVITER_COOKIE, CREATOR_INVITE_MAX_AGE, readCreatorInviter, signCreatorInviter, validCreatorReferralCode } from '@/lib/creator/creator-referral-cookie'

type InviteProps = { inviterName: string; payoutSharePercent: number }

export default function CreatorReferralInvite({ inviterName, payoutSharePercent }: InviteProps) {
  return <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-6 text-zinc-950">
    <section className="w-full rounded-3xl border border-zinc-200 bg-white p-8 shadow-sm">
      <p className="text-sm text-zinc-500">Mogging Creator Program</p>
      <h1 className="mt-2 text-2xl font-semibold">Creator invite from {inviterName}</h1>
      <p className="mt-4 text-sm leading-6 text-zinc-700">
        You receive {100 - payoutSharePercent}% of your approved post payouts. {inviterName} receives the other {payoutSharePercent}% through this invite. Separate campaign bonuses are paid in full to you.
      </p>
      <form method="post" action={`?share=${payoutSharePercent}`} className="mt-6">
        <button type="submit" className="rounded-full bg-zinc-950 px-5 py-3 text-sm font-medium text-white">Accept split and continue</button>
      </form>
      <Link href="/creator" className="mt-4 inline-block text-sm text-zinc-600 underline">Go to Creator without this invite</Link>
    </section>
  </main>
}

export const getServerSideProps: GetServerSideProps<InviteProps> = async ({ params, query, req, res }) => {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const code = typeof params?.code === 'string' ? params.code : ''
  if (!validCreatorReferralCode(code)) return { notFound: true }
  const link = await db.query.creatorReferralLinks.findFirst({ where: eq(schema.creatorReferralLinks.code, code) })
  const inviter = link && await db.query.creatorProfiles.findFirst({ where: eq(schema.creatorProfiles.id, link.creatorProfileId) })
  if (!link || !inviter || inviter.authStatus === 'suspended') return { notFound: true }
  const acceptedInvite = readCreatorInviter(req.cookies[CREATOR_INVITER_COOKIE])
  const acceptedShare = req.method === 'POST' && req.headers['sec-fetch-site'] !== 'cross-site' && query.share === String(link.payoutSharePercent)
  if (link.payoutSharePercent && !acceptedInvite && !acceptedShare) {
    return { props: { inviterName: inviter.displayName, payoutSharePercent: link.payoutSharePercent } }
  }
  if (!acceptedInvite) {
    res.setHeader('Set-Cookie', CREATOR_INVITER_COOKIE + '=' + signCreatorInviter(code, Date.now(), link.payoutSharePercent) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + CREATOR_INVITE_MAX_AGE + (process.env.NODE_ENV === 'production' ? '; Secure' : ''))
  }
  return { redirect: req.method === 'POST'
    ? { destination: '/creator', statusCode: 303 }
    : { destination: '/creator', permanent: false } }
}
