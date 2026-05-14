import api from './client'

export const getPlan = () =>
  api.get('/billing/plan').then((r) => r.data)

export const createCheckout = (plan) =>
  api.post('/billing/checkout', { plan }).then((r) => r.data)

export const createPortal = () =>
  api.get('/billing/portal').then((r) => r.data)
