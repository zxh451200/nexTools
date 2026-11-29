import { useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Can } from '@/framework/auth/Can'
import { useConfirm } from '@/framework/components/ConfirmDialog'
import { DataTable, type Column } from '@/framework/components/DataTable'
import { DictSelect } from '@/framework/components/DictSelect'
import { DictTag } from '@/framework/components/DictTag'
import { FilterBar } from '@/framework/components/FilterBar'
import { PageContainer, PageHeader } from '@/framework/components/PageHeader'
import { Button } from '@/framework/ui/button'
import { Input } from '@/framework/ui/input'
import { CATEGORIES, useDeleteNextoolss, useNextoolsList, useNextoolsStats, type Nextools, type NextoolsQuery } from './api'
import { NextoolsFormDialog } from './NextoolsFormDialog'

function StatsPanel() {
  const { t } = useTranslation()
  const { data } = useNextoolsStats()
  if (!data) return null
  const catMax = Math.max(1, ...data.categories.map((c) => c.uses))
  const dayMax = Math.max(1, ...data.daily.map((d) => d.uses))
  const tiles = [
    { label: t('nextools.stats.totalTools'), value: data.totalTools },
    { label: t('nextools.stats.enabled'), value: data.enabled },
    { label: t('nextools.stats.totalUses'), value: data.totalUses },
  ]
  return (
    <section className="space-y-3" aria-label={t('nextools.stats.title')}>
      <div className="grid gap-3 md:grid-cols-3">
        {tiles.map((x) => (
          <div key={x.label} className="rounded-xl border border-border bg-card p-4">
            <div className="text-xs text-muted-foreground">{x.label}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{x.value.toLocaleString()}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-medium">{t('nextools.stats.byCategory')}</h3>
          {data.categories.length ? (
            <ul className="mt-3 space-y-2">
              {data.categories.map((c) => (
                <li key={c.category}>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate">{c.category}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {c.tools} {t('nextools.stats.tools')} · {c.uses} {t('nextools.stats.uses')}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.round((c.uses / catMax) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">{t('nextools.stats.empty')}</p>
          )}
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <h3 className="text-sm font-medium">{t('nextools.stats.top')}</h3>
          {data.top.length ? (
            <ol className="mt-3 space-y-1.5">
              {data.top.map((x, i) => (
                <li key={x.name} className="flex items-center gap-2 text-xs">
                  <span className="w-5 shrink-0 text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="truncate">{x.name}</span>
                  <span className="ms-auto shrink-0 tabular-nums text-muted-foreground">
                    {x.uses} {t('nextools.stats.uses')}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">{t('nextools.stats.empty')}</p>
          )}
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="text-sm font-medium">{t('nextools.stats.daily')}</h3>
        {data.daily.length ? (
          <div className="mt-3 flex h-24 items-end gap-1">
            {data.daily.map((d) => (
              <div key={d.date} className="flex-1" title={`${d.date} · ${d.uses} ${t('nextools.stats.uses')}`}>
                <div
                  className="rounded-t bg-primary/80"
                  style={{ height: `${Math.max(3, Math.round((d.uses / dayMax) * 96))}%` }}
                />
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted-foreground">{t('nextools.stats.empty')}</p>
        )}
      </div>
    </section>
  )
}

export default function NextoolsPage() {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const [draft, setDraft] = useState<NextoolsQuery>({})
  const [filters, setFilters] = useState<NextoolsQuery>({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const { data, isLoading } = useNextoolsList({ ...filters, page, pageSize })
  const remove = useDeleteNextoolss()
  const [selected, setSelected] = useState<string[]>([])
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Nextools | null>(null)

  const openForm = (row: Nextools | null) => {
    setEditing(row)
    setFormOpen(true)
  }

  const onDelete = async (ids: string[]) => {
    if (!(await confirm({ destructive: true, description: t('common.deleteConfirm') }))) return
    try {
      await remove.mutateAsync(ids)
      setSelected((s) => s.filter((x) => !ids.includes(x)))
      toast.success(t('common.operateSuccess'))
    } catch {
      toast.error(t('common.operateFailed'))
    }
  }

  const columns: Column<Nextools>[] = [
    {
      key: 'name',
      title: t('nextools.field.name'),
      mobile: 'title',
    },
    {
      key: 'category',
      title: t('nextools.field.category'),
      mobile: 'sub',
      render: (r) => (
        <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs text-foreground">
          {r.category}
        </span>
      ),
    },
    {
      key: 'icon',
      title: t('nextools.field.icon'),
    },
    {
      key: 'description',
      title: t('nextools.field.description'),
      mobile: 'hidden',
      render: (r) => <span className="line-clamp-2 max-w-sm">{r.description}</span>,
    },
    {
      key: 'sort',
      title: t('nextools.field.sort'),
    },
    {
      key: 'useCount',
      title: t('nextools.field.useCount'),
      mobile: 'hidden',
      render: (r) => <span className="text-xs tabular-nums text-muted-foreground">{r.useCount ?? 0}</span>,
    },
    {
      key: 'status',
      title: t('nextools.field.status'),
      render: (r) => <DictTag dict="sys_status" value={r.status} />,
    },
  ]

  return (
    <PageContainer>
      <PageHeader
        title={t('nextools.menu')}
        description={t('nextools.description')}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                const list = data?.list ?? []
                const head = ['id', 'name', 'category', 'icon', 'description', 'sort', 'status', 'useCount', 'createdAt', 'updatedAt']
                const esc2 = (v: unknown) => {
                  const s = String(v ?? '')
                  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
                }
                const csv = [head.join(','), ...list.map((r) => head.map((k) => esc2((r as unknown as Record<string, unknown>)[k])).join(','))].join('\n')
                const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
                const a = document.createElement('a')
                a.href = url
                a.download = 'nextools.csv'
                a.click()
                URL.revokeObjectURL(url)
                toast.success(t('common.operateSuccess'))
              }}
            >
              {t('nextools.action.export')}
            </Button>
            <Button variant="outline" onClick={() => window.open('/tools.html', '_blank', 'noopener')}>
              {t('nextools.action.previewPortal')}
            </Button>
            <Can perm="nextools:edit">
              <Button onClick={() => openForm(null)}>
                <Plus aria-hidden="true" />
                {t('nextools.action.add')}
              </Button>
            </Can>
          </>
        }
      />

      <StatsPanel />

      <FilterBar
        onSearch={() => {
          setFilters(draft)
          setPage(1)
          setSelected([])
        }}
        onReset={() => {
          setDraft({})
          setFilters({})
          setPage(1)
          setSelected([])
        }}
      >
        <Input
          className="md:w-56"
          value={draft.keyword ?? ''}
          onChange={(e) => setDraft((d) => ({ ...d, keyword: e.target.value }))}
          placeholder={t('nextools.searchPlaceholder')}
          aria-label={t('common.keyword')}
        />
        <select
          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm md:w-40"
          value={(draft.category as string) ?? ''}
          onChange={(e) => setDraft((d) => ({ ...d, category: e.target.value }))}
          aria-label={t('nextools.field.category')}
        >
          <option value="">{t('nextools.field.category')}</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <DictSelect className="md:w-36" dict="sys_status" placeholder={t('nextools.field.status')} value={draft.status as string | undefined} onChange={(v) => setDraft((d) => ({ ...d, status: v }))} />
      </FilterBar>

      <DataTable
        columns={columns}
        data={data?.list ?? []}
        rowKey="id"
        loading={isLoading}
        columnSettingsKey="nextools-list"
        pagination={{
          page,
          pageSize,
          total: data?.total ?? 0,
          onChange: (p, s) => {
            setPage(p)
            setPageSize(s)
          },
        }}
        selection={{ selected, onChange: setSelected }}
        batchActions={(ids) => (
          <Can perm="nextools:delete">
            <Button variant="destructive" size="sm" onClick={() => onDelete(ids)}>
              <Trash2 aria-hidden="true" />
              {t('common.delete')}
            </Button>
          </Can>
        )}
        emptyText={t('nextools.empty')}
        rowActions={(r) => (
          <>
            <Can perm="nextools:edit">
              <Button variant="ghost" size="icon" aria-label={t('common.edit')} onClick={() => openForm(r)}>
                <Pencil aria-hidden="true" />
              </Button>
            </Can>
            <Can perm="nextools:delete">
              <Button variant="ghost" size="icon" className="text-destructive" aria-label={t('common.delete')} onClick={() => onDelete([r.id])}>
                <Trash2 aria-hidden="true" />
              </Button>
            </Can>
          </>
        )}
      />

      <NextoolsFormDialog open={formOpen} onOpenChange={setFormOpen} editing={editing} />
    </PageContainer>
  )
}
