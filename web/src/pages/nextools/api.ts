import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '@/framework/request/http'
import type { Page, PageQuery } from '@/framework/request/types'

export interface Nextools {
  id: string
  name: string
  category: string
  icon: string
  description: string
  sort: number
  status: string
  useCount: number
  createdAt: string
  updatedAt: string
}

export interface NextoolsForm {
  name: string
  category: string
  icon: string
  description: string
  sort: number
  status: string
}

/** 工具分类常量表：业务字典，不走框架 sys_dict。 */
export const CATEGORIES = [
  'AI 工具',
  '图像处理',
  '文档处理',
  '音视频处理',
  '开发工具',
  '计算转换',
  '设计工具',
  '办公工具',
  '生活工具',
] as const

export type Category = (typeof CATEGORIES)[number]

/** 列表查询：keyword 与各筛选项（字典 / 引用字段的值）。 */
export type NextoolsQuery = PageQuery

const KEY = ['nextools'] as const

export function useNextoolsList(query: NextoolsQuery) {
  return useQuery({
    queryKey: [...KEY, 'list', query],
    queryFn: () => api.get<Page<Nextools>>('/nextoolses', query),
    placeholderData: keepPreviousData,
  })
}

export interface NextoolsStats {
  totalTools: number
  enabled: number
  totalUses: number
  categories: { category: string; tools: number; uses: number }[]
  top: { name: string; category: string; uses: number }[]
  daily: { date: string; uses: number }[]
}

export function useNextoolsStats() {
  return useQuery({
    queryKey: [...KEY, 'stats'],
    queryFn: () => api.get<NextoolsStats>('/nextoolses/stats'),
    staleTime: 60_000,
  })
}

export function useSaveNextools() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id?: string; data: NextoolsForm }) =>
      id ? api.put<Nextools>(`/nextoolses/${id}`, data) : api.post<Nextools>('/nextoolses', data),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useDeleteNextoolss() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (ids: string[]) =>
      ids.length === 1 ? api.del(`/nextoolses/${ids[0]}`) : api.del('/nextoolses', { ids: ids.join(',') }),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  })
}
