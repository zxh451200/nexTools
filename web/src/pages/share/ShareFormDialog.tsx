import { useEffect, useMemo } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { ResponsiveDialog } from '@/framework/components/ResponsiveDialog'
import { FormGrid, FormLayout } from '@/framework/components/FormLayout'
import { Button } from '@/framework/ui/button'
import { Input } from '@/framework/ui/input'
import { Textarea } from '@/framework/ui/textarea'
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/framework/ui/form'
import { useSaveShare, type Share, type ShareForm } from './api'

export interface ShareFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing?: Share | null
}

interface FormValues {
  code: string
  kind: string
  tool: string
  payload: string
  hits: string
}

const empty: FormValues = {
  code: '',
  kind: '',
  tool: '',
  payload: '',
  hits: '',
}

function toValues(r: Share): FormValues {
  return {
    code: r.code,
    kind: r.kind,
    tool: r.tool,
    payload: r.payload,
    hits: String(r.hits),
  }
}

function toBody(v: FormValues): ShareForm {
  return {
    code: v.code.trim(),
    kind: v.kind.trim(),
    tool: v.tool.trim(),
    payload: v.payload,
    hits: Math.trunc(Number(v.hits) || 0),
  }
}

export function ShareFormDialog({ open, onOpenChange, editing }: ShareFormDialogProps) {
  const { t } = useTranslation()
  const save = useSaveShare()

  const schema = useMemo(
    () =>
      z.object({
        code: z.string().trim().max(255).min(1, t('share.validation.codeRequired')),
        kind: z.string().trim().max(255),
        tool: z.string().trim().max(80),
        payload: z.string(),
        hits: z.string().regex(/^-?\d*$/),
      }),
    [t],
  )

  const form = useForm<FormValues>({ resolver: zodResolver(schema) as never, defaultValues: empty })

  useEffect(() => {
    if (open) form.reset(editing ? toValues(editing) : empty)
  }, [open, editing, form])

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await save.mutateAsync({ id: editing?.id, data: toBody(v) })
      toast.success(t('common.operateSuccess'))
      onOpenChange(false)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t('common.operateFailed'))
    }
  })

  const formId = 'share-form'

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? t('share.action.edit') : t('share.action.add')}
      footer={
        <>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" form={formId} disabled={save.isPending}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <Form {...form}>
        <FormLayout id={formId} onSubmit={onSubmit} showRequiredHint>
          <FormGrid cols={1}>
            <FormField
              control={form.control}
              name="code"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('share.field.code')}</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value as string} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="kind"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('share.field.kind')}</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value as string} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="tool"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('share.field.tool')}</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value as string} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="payload"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('share.field.payload')}</FormLabel>
                  <FormControl>
                    <Textarea rows={3} {...field} value={field.value as string} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="hits"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('share.field.hits')}</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value as string} type="number" inputMode="numeric" step={1} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </FormGrid>
        </FormLayout>
      </Form>
    </ResponsiveDialog>
  )
}
