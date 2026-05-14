import api from './client'

export const register = (email, password) =>
  api.post('/auth/register', { email, password }).then((r) => r.data)

export const login = (email, password) =>
  api.post('/auth/login', { email, password }).then((r) => r.data)

export const getMe = () =>
  api.get('/auth/me').then((r) => r.data)

export const loginAsGuest = () =>
  api.post('/auth/guest').then((r) => r.data)
