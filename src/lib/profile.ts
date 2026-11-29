export type Profile = { displayName: string; username: string; avatar: string | null }

export type ProfileErrors = Partial<Record<'displayName' | 'username' | 'avatar' | 'save', string>>

export const profileStorageKey = 'chamnay.profile.v1'
export const defaultProfile: Profile = { displayName: 'Sarin Meas', username: 'sarin.meas', avatar: null }

export function validateProfile(profile: Profile): ProfileErrors {
  const errors: ProfileErrors = {}
  if (!profile.displayName.trim()) errors.displayName = 'Enter a display name.'
  if (!/^[a-zA-Z0-9._]{3,20}$/.test(profile.username)) errors.username = 'Use 3–20 letters, numbers, dots, or underscores.'
  return errors
}

export function loadProfile(storage: Pick<Storage, 'getItem'>): Profile {
  try {
    const saved = storage.getItem(profileStorageKey)
    if (saved) {
      const value: unknown = JSON.parse(saved)
      if (value && typeof value === 'object') {
        const profile = value as Partial<Profile>
        if (typeof profile.displayName === 'string' && typeof profile.username === 'string' && (typeof profile.avatar === 'string' || profile.avatar === null)) {
          const loaded: Profile = { displayName: profile.displayName, username: profile.username, avatar: profile.avatar }
          if (Object.keys(validateProfile(loaded)).length === 0) return loaded
        }
      }
    }
  } catch { /* Browser storage may be disabled or contain old data. */ }
  return defaultProfile
}

export function persistProfile(storage: Pick<Storage, 'setItem'>, profile: Profile): void {
  storage.setItem(profileStorageKey, JSON.stringify(profile))
}
