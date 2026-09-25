export type AdminSession = {
  accessToken: string
  refreshToken: string
  expiresAt: number
  email: string | null
}

type AuthTokenResponse = {
  access_token: string
  refresh_token: string
  expires_in: number
  user?: {
    email?: string | null
  }
}

const STORAGE_KEY = 'ferremichac.admin.session.v1'
const AUTH_BASE = '/api/auth/v1'

function getApiKey() {
  const apiKey = import.meta.env.VITE_FERREMICHAC_API_KEY?.trim()

  if (!apiKey) {
    throw new Error(
      'Falta VITE_FERREMICHAC_API_KEY en frontend/.env.local',
    )
  }

  return apiKey
}

function saveSession(session: AdminSession) {
  window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
}

export function loadAdminSession(): AdminSession | null {
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)

    if (!raw) {
      return null
    }

    const parsed = JSON.parse(raw) as AdminSession

    if (
      !parsed.accessToken ||
      !parsed.refreshToken ||
      !parsed.expiresAt
    ) {
      return null
    }

    return parsed
  } catch {
    return null
  }
}

export function clearAdminSession() {
  window.sessionStorage.removeItem(STORAGE_KEY)
}

function normalizeSession(data: AuthTokenResponse): AdminSession {
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + data.expires_in * 1000,
    email: data.user?.email ?? null,
  }
}

async function parseAuthError(response: Response) {
  const details = await response.json().catch(() => null)

  if (details && typeof details.msg === 'string') {
    return details.msg
  }

  if (details && typeof details.message === 'string') {
    return details.message
  }

  if (details && typeof details.error_description === 'string') {
    return details.error_description
  }

  return `Error de autenticación (HTTP ${response.status}).`
}

export async function signInAdmin(
  email: string,
  password: string,
): Promise<AdminSession> {
  const response = await fetch(
    `${AUTH_BASE}/token?grant_type=password`,
    {
      method: 'POST',
      headers: {
        apikey: getApiKey(),
        Authorization: `Bearer ${getApiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password }),
    },
  )

  if (!response.ok) {
    throw new Error(await parseAuthError(response))
  }

  const session = normalizeSession(
    (await response.json()) as AuthTokenResponse,
  )

  saveSession(session)

  return session
}

async function refreshAdminSession(
  session: AdminSession,
): Promise<AdminSession> {
  const response = await fetch(
    `${AUTH_BASE}/token?grant_type=refresh_token`,
    {
      method: 'POST',
      headers: {
        apikey: getApiKey(),
        Authorization: `Bearer ${getApiKey()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        refresh_token: session.refreshToken,
      }),
    },
  )

  if (!response.ok) {
    clearAdminSession()
    throw new Error('La sesión administrativa expiró. Inicia sesión nuevamente.')
  }

  const refreshed = normalizeSession(
    (await response.json()) as AuthTokenResponse,
  )

  if (!refreshed.email) {
    refreshed.email = session.email
  }

  saveSession(refreshed)

  return refreshed
}

export async function getAdminAccessToken() {
  const session = loadAdminSession()

  if (!session) {
    throw new Error('Inicia sesión para administrar pedidos.')
  }

  if (session.expiresAt > Date.now() + 60_000) {
    return session.accessToken
  }

  const refreshed = await refreshAdminSession(session)

  return refreshed.accessToken
}

export async function signOutAdmin() {
  const session = loadAdminSession()

  if (session) {
    await fetch(`${AUTH_BASE}/logout`, {
      method: 'POST',
      headers: {
        apikey: getApiKey(),
        Authorization: `Bearer ${session.accessToken}`,
      },
    }).catch(() => undefined)
  }

  clearAdminSession()
}
