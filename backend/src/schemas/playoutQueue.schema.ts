import { z } from "zod"
import { audioPublic } from "./audio.schema.js"

export const playoutQueueStatusEnum = z.enum(["not_played", "playing", "played", "skipped"])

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

export const playoutQueueCreate = playoutQueuePublic.omit({
    id: true,
})

export const playoutQueueUpdate = playoutQueueCreate.partial()
