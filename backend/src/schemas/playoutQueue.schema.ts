import { z } from "zod"
import { audioPublic } from "./audio.schema.js"
import { PlayoutQueueStatus } from "../database/entities/playoutQueue.js"

export const playoutQueueStatusEnum = z.enum(PlayoutQueueStatus)

export const playoutQueueSchema = z.object({
    audio_id: z.number().int().positive(),
    position: z.number().int().nonnegative(),
    duration_seconds: z.number().positive(),
})

export const playoutQueuePublic = z.object({
    id: z.number(),
    audio: audioPublic,
    position: z.number().int().nonnegative(),
    status: playoutQueueStatusEnum,
    duration_seconds: z.number().positive(),
})

export const playoutQueueCreate = z.object({
    audio_id: z.number().int().positive(),
    position: z.number().int().nonnegative(),
    status: playoutQueueStatusEnum,
    duration_seconds: z.number().positive(),
})

export const playoutQueueUpdate = playoutQueueCreate.partial()
