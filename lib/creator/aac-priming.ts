// WebCodecs can timestamp AAC encoder padding from zero. Measure the codec's
// leading packets once per configuration so beat cuts stay on the audible hits.
const packetSamples = 1024
const measurements = new Map<string, Promise<number>>()

export function aacPrimingPackets(config: AudioEncoderConfig) {
  const key = JSON.stringify(config)
  let measurement = measurements.get(key)
  if (!measurement) {
    measurement = measure(config).catch(() => 0)
    measurements.set(key, measurement)
  }
  return measurement
}

async function measure(config: AudioEncoderConfig) {
  const { numberOfChannels, sampleRate } = config
  const probe = new Float32Array(packetSamples * 4)
  const tone = probe.subarray(packetSamples, packetSamples * 2)
  for (let i = 0; i < tone.length; i++) {
    tone[i] = .7 * Math.sin(i * (.09 + i * .0004)) * Math.sin(Math.PI * i / tone.length)
  }
  let codecError: DOMException | undefined
  const packets: EncodedAudioChunk[] = []
  let decoderConfig: AudioDecoderConfig | undefined
  const encoder = new AudioEncoder({
    output: (packet, metadata) => {
      packets.push(packet)
      decoderConfig ??= metadata?.decoderConfig
    },
    error: error => { codecError = error },
  })
  try {
    encoder.configure(config)
    const interleaved = new Float32Array(probe.length * numberOfChannels)
    for (let i = 0; i < probe.length; i++) interleaved.fill(probe[i], i * numberOfChannels, (i + 1) * numberOfChannels)
    const input = new AudioData({ format: 'f32', sampleRate, numberOfChannels, numberOfFrames: probe.length, timestamp: 0, data: interleaved })
    try { encoder.encode(input) } finally { input.close() }
    await encoder.flush()
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
  if (codecError || !decoderConfig) return 0

  const samples: number[] = []
  const decoder = new AudioDecoder({
    output: data => {
      try {
        const channel = new Float32Array(data.numberOfFrames)
        data.copyTo(channel, { planeIndex: 0, format: 'f32-planar' })
        for (const value of channel) samples.push(value)
      } finally { data.close() }
    },
    error: error => { codecError = error },
  })
  try {
    decoder.configure(decoderConfig)
    for (const packet of packets) decoder.decode(packet)
    await decoder.flush()
  } finally {
    if (decoder.state !== 'closed') decoder.close()
  }
  if (codecError) return 0

  let best = { delay: 0, similarity: 0 }
  for (let delay = 0; delay + 2 * packetSamples <= samples.length; delay += 4) {
    let similarity = 0
    for (let i = 0; i < tone.length; i += 4) similarity += tone[i] * samples[delay + packetSamples + i]
    if (similarity > best.similarity) best = { delay, similarity }
  }
  return Math.floor(best.delay / packetSamples)
}
