import { lazy } from 'react'
import type { ModuleRoute } from '@/framework/router/types'

export const routes: ModuleRoute[] = [
  {
    path: 'nextools',
    component: lazy(() => import('./NextoolsPage')),
    perm: 'nextools:list',
    menu: { title: 'nextools.menu', icon: 'FileText', order: 100, group: 'content' },
  },
]
