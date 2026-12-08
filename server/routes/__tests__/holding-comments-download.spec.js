const createServer = require('../..')
const config = require('../../config')

let server

const ownComment = { type: 'holding', createdBy: 'test@example.com', keyname: 'own.json' }
const otherComment = { type: 'holding', createdBy: 'other@example.com', keyname: 'other.json' }
const llfaComment = { type: 'llfa', createdBy: 'test@example.com', keyname: 'llfa.json' }

const downloadRequest = (isApprover) => ({
  method: 'GET',
  url: '/holding-comments.zip',
  auth: {
    credentials: { profile: { email: 'test@example.com' }, isApprover },
    strategy: 'session'
  }
})

beforeAll(async () => {
  const Provider = require('../../providers/unittest')
  server = await createServer(Provider)
  await server.initialize()
})

afterAll(async () => {
  await server.stop()
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('GET /holding-comments.zip', () => {
  beforeEach(() => {
    jest.spyOn(server.provider, 'getFile')
      .mockResolvedValue({ features: [] })
      .mockResolvedValueOnce([ownComment, otherComment, llfaComment])
  })

  test.each([
    ['approver', true, [ownComment, otherComment]],
    ['non-approver', false, [ownComment]]
  ])('downloads only authorized holding comments for %s', async (_role, isApprover, expected) => {
    const response = await server.inject(downloadRequest(isApprover))

    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('application/zip')
    expect(response.headers['content-disposition']).toBe('attachment; filename="holding-comments.zip"')
    expect(response.rawPayload.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 0x03, 0x04]))
    expect(server.provider.getFile.mock.calls).toEqual([
      [],
      ...expected.map(comment => [`${config.holdingCommentsPrefix}/${comment.keyname}`])
    ])
  })
})
