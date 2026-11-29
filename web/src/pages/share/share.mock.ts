import { defineMock, genId, mockError } from '@/framework/request/mock'
import type { Share, ShareForm } from './api'

const T = '2025-03-01T10:00:00.000Z'

let items: Share[] = [
  {
    id: '1880000000000000001',
    code: 'Code 1',
    kind: 'Kind 1',
      tool: '分享短链（存到本站）',
    payload: 'Payload 1',
    hits: 10,
    createdAt: T,
    updatedAt: T,
  },
  {
    id: '1880000000000000002',
    code: 'Code 2',
    kind: 'Kind 2',
      tool: '批量 URL 解析与拆分',
    payload: 'Payload 2',
    hits: 20,
    createdAt: T,
    updatedAt: T,
  },
  {
    id: '1880000000000000003',
    code: 'Code 3',
    kind: 'Kind 3',
      tool: '网页 SEO 体检',
    payload: 'Payload 3',
    hits: 30,
    createdAt: T,
    updatedAt: T,
  },
  {
    id: '1880000000000000004',
    code: 'Code 4',
    kind: 'Kind 4',
      tool: '图片 OCR 文字识别',
    payload: 'Payload 4',
    hits: 40,
    createdAt: T,
    updatedAt: T,
  },
  {
    id: '1880000000000000005',
    code: 'Code 5',
    kind: 'Kind 5',
      tool: 'CSV 透视与分组聚合',
    payload: 'Payload 5',
    hits: 50,
    createdAt: T,
    updatedAt: T,
  },
]

const find = (id: string) => items.find((x) => x.id === id) ?? mockError(404, 'Not found')
const order = (a: Share, b: Share) => b.id.localeCompare(a.id)

// 固定路径必须先于 /:id 注册
defineMock([
  {
    method: 'GET',
    url: '/shares',
    handler: ({ query }) => {
      let rows = items.slice()
      const kw = String(query.keyword ?? '').trim().toLowerCase()
      if (kw) rows = rows.filter((x) => x.code.toLowerCase().includes(kw) || x.kind.toLowerCase().includes(kw))
      rows.sort(order)
      const page = Number(query.page ?? 1)
      const pageSize = Number(query.pageSize ?? 10)
      return { list: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize }
    },
  },
  { method: 'GET', url: '/shares/:id', handler: ({ params }) => find(params.id) },
  {
    method: 'POST',
    url: '/shares',
    handler: ({ body }) => {
      const now = new Date().toISOString()
      const f = body as ShareForm
      const row: Share = { ...f, id: genId(), createdAt: now, updatedAt: now }
      items = [...items, row]
      return row
    },
  },
  {
    method: 'PUT',
    url: '/shares/:id',
    handler: ({ params, body }) => {
      const cur = find(params.id)
      const next: Share = { ...cur, ...(body as ShareForm), id: cur.id, updatedAt: new Date().toISOString() }
      items = items.map((x) => (x.id === cur.id ? next : x))
      return next
    },
  },
  {
    method: 'DELETE',
    url: '/shares/:id',
    handler: ({ params }) => {
      items = items.filter((x) => x.id !== params.id)
      return null
    },
  },
  {
    method: 'DELETE',
    url: '/shares',
    handler: ({ query }) => {
      const ids = String(query.ids ?? '').split(',')
      items = items.filter((x) => !ids.includes(x.id))
      return null
    },
  },
])
