// Delete my account and data: the cloud, the sign-in, and this device. Nothing of it can be undone.
import { deleteCloud } from '../sync/account'
import { clearDevice } from '../sync/aside'
import { confirmWithGoogle, deleteSignIn } from '../sync/firebase'
import { cloudUid, pauseSync } from '../sync/sync'

/** Said once after the page has loaded again (friends.ts). */
export const GONE_NOTE = 'doneby-gone'

/** `step` hears that Google said yes and the deleting has begun. Throws when something is left; it can be run again. */
export async function deleteAccount(step: () => void) {
  const uid = cloudUid()
  if (!uid) return
  // Google asks first: without a fresh sign-in the last step would fail, with the data gone already
  await confirmWithGoogle()
  step()
  await pauseSync(true)
  try {
    await deleteCloud(uid)
    await deleteSignIn()
  } catch (e) {
    await pauseSync(false)
    throw e
  }
  await clearDevice(uid)
  localStorage.removeItem('dp-sync-enabled')
  sessionStorage.setItem(GONE_NOTE, '1')
  location.reload()
}
