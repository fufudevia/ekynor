import { useQuery } from '@tanstack/react-query'
import { getResults, getStats } from '../api/results'

export function useResults(jobId, filters = {}) {
  return useQuery({
    queryKey: ['results', jobId, filters],
    queryFn: () => getResults(jobId, filters),
    enabled: !!jobId,
    staleTime: 1000 * 60 * 5, // 5 min
  })
}

export function useJobStats(jobId) {
  return useQuery({
    queryKey: ['stats', jobId],
    queryFn: () => getStats(jobId),
    enabled: !!jobId,
    staleTime: Infinity,
  })
}
