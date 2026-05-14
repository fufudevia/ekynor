import client from './client'

export const getResults = (jobId, { confidence } = {}) =>
  client.get(`/results/${jobId}`, { params: { confidence } }).then((r) => r.data)

export const getGroups = (jobId, { limit = 20, offset = 0, confidence } = {}) =>
  client.get(`/results/${jobId}/groups`, { params: { limit, offset, confidence } }).then((r) => r.data)

export const getStats = (jobId) =>
  client.get(`/results/${jobId}/stats`).then((r) => r.data)
