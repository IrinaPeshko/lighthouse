import { z } from 'zod'
import { REC_TYPES, type Rec } from '../domain/types'

export const recSchema = z.object({
  id: z.string().min(1).max(200),
  type: z.enum(REC_TYPES),
  data: z.record(z.string(), z.unknown()),
  updatedAt: z.number().int().nonnegative(),
  deviceId: z.string().min(1).max(64),
  deletedAt: z.number().int().nonnegative().nullable(),
})

export const syncRequestSchema = z.object({
  since: z.number().int().nonnegative(),
  records: z.array(recSchema).max(2000),
  shadowSync: z.boolean().optional(),
})

export const backupSchema = z.object({
  app: z.literal('mayak'),
  version: z.number().int(),
  exportedAt: z.number().optional(),
  records: z.array(recSchema),
})

export type SyncRequest = z.infer<typeof syncRequestSchema>
export interface SyncResponse { rev: number; records: Rec[] }
