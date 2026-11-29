import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/framework/request/http'
import type { Page, PageQuery } from '@/framework/request/types'

export interface Share {
  id: string
  code: string
  kind: string
  tool: string
  payload: string
  hits: number
  createdAt: string
  updatedAt: string
}

export interface ShareForm {
  code: string
  kind: string
  tool: string
  payload: string
  hits: number
}

/** 列表查询：keyword 与各筛选项（字典 / 引用字段的值）。 */
export type ShareQuery = PageQuery

const KEY = ['share'] as const

export function useShareList(query: ShareQuery) {
  return useQuery({
    queryKey: [...KEY, 'list', query],
    queryFn: () => api.get<Page<Share>>('/shares', query),
    placeholderData: keepPreviousData,
  })
}

export function useSaveShare() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: ShareForm }) =>
      id ? api.put<Share>(`/shares/${id}`, data) : api.post<Share>('/shares', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteShares() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) =>
      ids.length === 1 ? api.del(`/shares/${ids[0]}`) : api.del('/shares', { ids: ids.join(',') }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
