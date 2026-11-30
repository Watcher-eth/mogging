import type { NextConfig } from 'next'
import { locales } from './lib/i18n/locales'

const immutableAssetPaths = [
  '/model.png',
  '/model2.png',
  '/model3.png',
  '/model4.png',
  '/model5.png',
  '/model6.png',
  '/model7.png',
  '/model8.png',
  '/model9.png',
  '/model10.png',
  '/model11.png',
  '/model12.png',
  '/model13.png',
  '/model14.png',
  '/Og1.png',
  '/Og2.png',
]

const nextConfig: NextConfig = {
  serverExternalPackages: ['ffmpeg-static', '@sparticuz/chromium'],
  outputFileTracingIncludes: {
    '/api/mobile/v2/face-study-video': ['./node_modules/@mediapipe/tasks-vision/wasm/*', './node_modules/ffmpeg-static/ffmpeg', './node_modules/@sparticuz/chromium/bin/**'],
    '/api/cron/creator-audience': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/creator/submissions': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/creator/submissions/*/rereview': ['./node_modules/ffmpeg-static/ffmpeg'],
  },
  distDir: process.env.NEXT_DIST_DIR || '.next',
  reactStrictMode: true,
  i18n: {
    locales: [...locales],
    defaultLocale: 'en', localeDetection: false,
  },
  async redirects() {
    return [
      { source: '/creator/conversions', destination: '/creator/progress', permanent: true },{ source: '/analyze', destination: '/analysis', permanent: true }]
  },
  async headers() {
    return [
      {
        source: '/scan/sw.js',
        headers: [
          { key: 'Service-Worker-Allowed', value: '/' },
          { key: 'Cache-Control', value: 'no-cache' },
        ],
      },
      {
        source: '/analysis',
        headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=()' }],
      },
      {
        source: '/.well-known/apple-app-site-association',
        headers: [
          {
            key: 'Content-Type',
            value: 'application/json',
          },
          {
            key: 'Cache-Control',
            value: 'public, max-age=300',
          },
        ],
      },
      {
        source: '/sounds/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      ...immutableAssetPaths.map((source) => ({
        source,
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      })),
    ]
  },
  images: {
    dangerouslyAllowSVG: true,
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'pub-5d08741c541340c2b446a6609cd36e29.r2.dev',
      },
      {
        protocol: 'https',
        hostname: 'cdn-blog.prose.com',
      },
      {
        protocol: 'https',
        hostname: 'upload.wikimedia.org',
      },
      {
        protocol: 'https',
        hostname: 'img.magnific.com',
      },
      {
        protocol: 'https',
        hostname: 'cdn.simpleicons.org',
      },
      {
        protocol: 'https',
        hostname: 'lh3.googleusercontent.com',
      },
    ],
  },
}

export default nextConfig
