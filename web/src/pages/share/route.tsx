import { lazy } from 'react'
import type { ModuleRoute } from '@/framework/router/types'

export const routes: ModuleRoute[] = [
  {
    path: 'share',
    component: lazy(() => import('./SharePage')),
    perm: 'share:list',
    menu: { title: 'share.menu', icon: 'FileText', order: 100, group: 'content' },
  },
]
