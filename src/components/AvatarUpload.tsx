import { useRef, useState } from 'react'
import { useApp } from '../ctx'
import { Avatar, Icon } from './Icon'
import { errMsg } from '../util'
import { looksLikeImage, openImage } from '../image'
import CropDialog from './CropDialog'

/** Prófílmynd sem hægt er að smella á til að skipta um */
export default function AvatarUpload({ profileId, src, name, size = 112 }: { profileId: string; src: string | null | undefined; name: string; size?: number }) {
  const { api, me, toast, refresh, reloadMe } = useApp()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)

  const [img, setImg] = useState<HTMLImageElement | null>(null)

  async function pick(f?: File) {
    if (!f) return
    if (!looksLikeImage(f)) { toast('Veldu mynd'); return }
    setBusy(true)
    try { setImg(await openImage(f)) } catch (e) { toast(errMsg(e)) } finally { setBusy(false); if (input.current) input.current.value = '' }
  }
  async function save(jpeg: Blob) {
    setImg(null); setBusy(true)
    try {
      setPreview(URL.createObjectURL(jpeg))
      await api.uploadAvatar(profileId, jpeg)
      toast('Mynd vistuð'); refresh(); if (profileId === me.id) reloadMe?.()
    } catch (e) { setPreview(null); toast(errMsg(e)) } finally { setBusy(false) }
  }

  return (
    <>
    <button type="button" className="av-up" style={{ width: size, height: size }} onClick={() => input.current?.click()} disabled={busy} aria-label="Skipta um mynd">
      <Avatar src={preview ?? src} name={name || '?'} size={size} />
      <span className="av-cam">{busy ? <span className="spinner" style={{ width: 18, height: 18, margin: 0, borderWidth: 2 }} /> : <Icon name="edit" size={16} />}</span>
    </button>
    <input ref={input} type="file" accept="image/*,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw,.raf,.orf,.rw2" hidden onChange={(e) => pick(e.target.files?.[0])} />
    {img && <CropDialog img={img} onDone={save} onClose={() => setImg(null)} />}
    </>
  )
}
