import { defineMock, genId } from '@/framework/request/mock'
import type { Nextools, NextoolsForm } from './api'

const T = new Date().toISOString()

let items: Nextools[] = [
  { id: '1880000000000000001', name: 'AI 写作助手', category: 'AI 工具', icon: '✧', description: '生成文案、文章、邮件，提升写作效率', sort: 1, status: '1', useCount: 1284, createdAt: T, updatedAt: T },
  { id: '1880000000000000002', name: '图片压缩', category: '图像处理', icon: '▧', description: '无损压缩图片，支持多种格式', sort: 2, status: '1', useCount: 3521, createdAt: T, updatedAt: T },
  { id: '1880000000000000003', name: 'PDF 合并', category: '文档处理', icon: '▣', description: '多个 PDF 文件合并为一个文件', sort: 3, status: '1', useCount: 942, createdAt: T, updatedAt: T },
  { id: '1880000000000000004', name: '视频转音频', category: '音视频处理', icon: '▶', description: '一键提取视频中的音频文件', sort: 4, status: '1', useCount: 517, createdAt: T, updatedAt: T },
  { id: '1880000000000000005', name: 'JSON 格式化', category: '开发工具', icon: '{}', description: '美化、压缩、校验 JSON 数据', sort: 5, status: '1', useCount: 4218, createdAt: T, updatedAt: T },
  { id: '1880000000000000006', name: '二维码生成', category: '设计工具', icon: '▦', description: '快速生成自定义二维码', sort: 6, status: '1', useCount: 1876, createdAt: T, updatedAt: T },
  { id: '1880000000000000007', name: '图片去水印', category: '图像处理', icon: '◈', description: '智能处理图片水印区域', sort: 7, status: '1', useCount: 2341, createdAt: T, updatedAt: T },
  { id: '1880000000000000008', name: 'Excel 转 PDF', category: '办公工具', icon: '▤', description: '将 Excel 文件转换为 PDF', sort: 8, status: '1', useCount: 634, createdAt: T, updatedAt: T },
  { id: '1880000000000000009', name: 'Base64 编码', category: '开发工具', icon: '64', description: '文本与图片 Base64 编码转换', sort: 9, status: '1', useCount: 1102, createdAt: T, updatedAt: T },
  { id: '1880000000000000010', name: '字数统计', category: '文档处理', icon: 'Aa', description: '统计字数、字符数和阅读时间', sort: 10, status: '1', useCount: 758, createdAt: T, updatedAt: T },
]

const find = (id: string) => items.find((x) => x.id === id)

const order = (a: Nextools, b: Nextools) => a.sort - b.sort

defineMock([
  {
    method: 'GET',
    url: '/nextoolses',
    handler: ({ query }) => {
      let rows = items.slice()
      const kw = String(query.keyword ?? '').trim().toLowerCase()
      if (kw) rows = rows.filter((x) => x.name.toLowerCase().includes(kw) || x.description.toLowerCase().includes(kw))
      if (query.category) rows = rows.filter((x) => x.category === query.category)
      if (query.status) rows = rows.filter((x) => x.status === query.status)
      rows.sort(order)
      const page = Number(query.page ?? 1)
      const pageSize = Number(query.pageSize ?? 10)
      return { list: rows.slice((page - 1) * pageSize, page * pageSize), total: rows.length, page, pageSize }
    },
  },
  { method: 'GET', url: '/nextoolses/:id', handler: ({ params }) => find(params.id!) || null },
  {
    method: 'POST',
    url: '/nextoolses',
    handler: ({ body }) => {
      const now = new Date().toISOString()
      const f = body as NextoolsForm
      const row: Nextools = { ...f, useCount: 0, id: genId(), createdAt: now, updatedAt: now }
      items = [...items, row]
      return row
    },
  },
  {
    method: 'PUT',
    url: '/nextoolses/:id',
    handler: ({ params, body }) => {
      const cur = find(params.id)
      if (!cur) return null
      const next: Nextools = { ...cur, ...(body as NextoolsForm), id: cur.id, useCount: cur.useCount, updatedAt: new Date().toISOString() }
      items = items.map((x) => (x.id === cur.id ? next : x))
      return next
    },
  },
  {
    method: 'DELETE',
    url: '/nextoolses/:id',
    handler: ({ params }) => {
      items = items.filter((x) => x.id !== params.id)
      return null
    },
  },
  {
    method: 'DELETE',
    url: '/nextoolses',
    handler: ({ query }) => {
      const ids = String(query.ids ?? '').split(',').filter(Boolean)
      items = items.filter((x) => !ids.includes(x.id))
      return null
    },
  },
])
