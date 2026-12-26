import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError } from './api'
import type { ThemePreference, User } from './types'

type AuthContextValue = {
  user: User | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  refresh: () => Promise<void>
  setTheme: (theme: ThemePreference) => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = async () => {
    try {
      const me = await api<User>('/api/me')
      setUser(me)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setUser(null)
      } else {
        setUser(null)
      }
    }
  }

  useEffect(() => {
    refresh().finally(() => setLoading(false))
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      refresh,
      login: async (username, password) => {
        const me = await api<User>('/api/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        })
        setUser(me)
      },
      logout: async () => {
        await api('/api/logout', { method: 'POST' })
        setUser(null)
      },
      setTheme: async (theme) => {
        const me = await api<User>('/api/me/theme', {
          method: 'PUT',
          body: JSON.stringify({ theme }),
        })
        setUser(me)
      },
    }),
    [user, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
