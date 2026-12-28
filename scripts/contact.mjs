import sharp from 'sharp'
const names = process.argv.slice(2)
const images = await Promise.all(
  names.map(async (name, i) => ({
    input: await sharp('qa/' + name + '.png')
      .resize(530, 332, { fit: 'contain' })
      .toBuffer(),
    left: (i % 2) * 534,
    top: Math.floor(i / 2) * 336,
  })),
)
await sharp({
  create: { width: 1068, height: 336 * Math.ceil(names.length / 2), channels: 3, background: '#717177' },
})
  .composite(images)
  .png()
  .toFile('qa/contact.png')
