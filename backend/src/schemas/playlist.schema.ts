import { z } from "zod"
import { audioPublic } from "./audio.schema.js"

export const audioPositionPublic = audioPublic.extend({
    position: z.number().int().nonnegative(),
})

export const playlistCreate = z.object({
    title: z.string().min(1),
    description: z.string(),
    photo: z.string().nullable(),
})

export const playlistUpdate = playlistCreate.partial()

export const playlistLinkAudio = z.object({
    audio_id: z.number().int().positive(),
})

export const playlistPublic = z.object({
    id: z.number(),
    title: z.string(),
    description: z.string(),
    photo: z.string().nullable(),
    audioPlaylists: z.array(audioPositionPublic),
})
