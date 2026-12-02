import { z } from "zod"
import { userPublic } from "./user.schema.js"

export const audioStatusEnum = z.enum(["pending", "active", "rejected", "inactive"])

export const audioTypeEnum = z.enum(["mp3", "wav", "ogg", "aac", "m4a", "flac", "webm"])

export const audioCreate = z.object({
    from_url: z.url({ protocol: /^https?$/ }),
    message: z.string(),
})

export const audioUpdate = z.object({
    status: audioStatusEnum,
    other_details: z.string(),
})

export const audioUpdatePartial = audioUpdate.partial()

export const audioPublic = z.object({
    id: z.number(),
    title: z.string(),
    path: z.string(),
    duration_seconds: z.number().nonnegative(),
    type: audioTypeEnum,
    from_url: z.url({ protocol: /^https?$/ }),
    creator: z.string(),
    other_details: z.string(),
    message: z.string(),
    status: audioStatusEnum,
    user_validator: z.union([z.number(), userPublic]).nullable(),
    user_requester: z.union([z.number(), userPublic]).nullable(),
})

export const audioPut = audioPublic.omit({
    id: true,
    user_validator: true,
    user_requester: true,
})

export const audioPublicWithPosition = audioPublic.extend({
    position: z.number().int().nonnegative(),
})
