const { PassThrough } = require('node:stream')
const config = require('../config')

module.exports = {
  method: 'GET',
  path: '/holding-comments.zip',
  handler: async (request, h) => {
    const { ZipArchive } = await import('archiver')
    const { auth, provider } = request
    const comments = await provider.getFile()
    const holdingComments = comments.filter(comment =>
      comment.type === 'holding' &&
      (auth.credentials.isApprover || comment.createdBy === auth.credentials.profile.email)
    )

    const files = await Promise.all(holdingComments.map(comment =>
      provider.getFile(`${config.holdingCommentsPrefix}/${comment.keyname}`)
    ))

    const archive = new ZipArchive({ zlib: { level: 9 } })
    archive.append(JSON.stringify(holdingComments, null, 2), { name: 'manifest.json' })

    holdingComments.forEach((comment, index) => {
      const filename = comment.keyname.replaceAll('\\', '/').split('/').pop()
      if (!filename || filename === '.' || filename === '..') {
        throw new Error(`Invalid holding comment filename: ${comment.keyname}`)
      }

      archive.append(JSON.stringify(files[index], null, 2), { name: `holding-comments/${filename}` })
    })

    const output = new PassThrough()
    archive.on('error', error => {
      request.log(['error'], error)
      output.destroy(error)
    })
    archive.pipe(output)

    const response = h.response(output)
      .type('application/zip')
      .header('Content-Disposition', 'attachment; filename="holding-comments.zip"')

    archive.finalize().catch(error => {
      if (!output.destroyed) {
        output.destroy(error)
      }
    })
    return response
  }
}
