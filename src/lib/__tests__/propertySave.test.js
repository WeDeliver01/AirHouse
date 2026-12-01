import { describe, expect, it, vi } from 'vitest'

vi.mock('../supabase', () => ({ uploadPropertyPhoto: vi.fn() }))
vi.mock('react-hot-toast', () => ({ toast: { error: vi.fn() } }))

import { describeFailedUploads, storedPhotoUrls, uploadPendingPhotos } from '../propertySave'

const file = (name) => ({ name, type: 'image/jpeg' })

describe('uploadPendingPhotos', () => {
  it('uploads only pending photos and keeps the order the user chose', async () => {
    const upload = vi.fn(async (_owner, _prop, f) => ({ url: `https://cdn/${f.name}` }))
    const photos = [
      { url: 'blob:cover', isNew: true, file: file('cover.jpg') },
      { url: 'https://cdn/old.jpg' },
      { url: 'blob:b', isNew: true, file: file('b.jpg') },
    ]

    const { photos: next, failed } = await uploadPendingPhotos({ ownerId: 'u1', propertyId: 'p1', photos, upload })

    expect(upload).toHaveBeenCalledTimes(2)
    expect(upload).toHaveBeenCalledWith('u1', 'p1', photos[0].file)
    expect(failed).toEqual([])
    expect(storedPhotoUrls(next)).toEqual(['https://cdn/cover.jpg', 'https://cdn/old.jpg', 'https://cdn/b.jpg'])
  })

  it('keeps the photos that uploaded when another fails, and leaves the failed one pending', async () => {
    const upload = vi.fn(async (_owner, _prop, f) => {
      if (f.name === 'big.jpg') throw new Error('The object exceeded the maximum allowed size')
      return { url: `https://cdn/${f.name}` }
    })
    const photos = [
      { url: 'blob:big', isNew: true, file: file('big.jpg') },
      { url: 'blob:ok', isNew: true, file: file('ok.jpg') },
    ]

    const { photos: next, failed } = await uploadPendingPhotos({ ownerId: 'u1', propertyId: 'p1', photos, upload })

    expect(storedPhotoUrls(next)).toEqual(['https://cdn/ok.jpg'])
    expect(next[0]).toBe(photos[0])
    expect(failed).toEqual([{ name: 'big.jpg', reason: 'The object exceeded the maximum allowed size' }])

    // A retry uploads only what is still pending.
    upload.mockClear()
    await uploadPendingPhotos({ ownerId: 'u1', propertyId: 'p1', photos: next, upload })
    expect(upload).toHaveBeenCalledTimes(1)
    expect(upload.mock.calls[0][2].name).toBe('big.jpg')
  })
})

describe('describeFailedUploads', () => {
  it('names the photos, the reason and what to do next', () => {
    expect(describeFailedUploads([{ name: 'big.jpg', reason: 'Too large' }]))
      .toBe('Saved, but 1 photo did not upload: big.jpg (Too large). Press Save to try again.')
  })
})
