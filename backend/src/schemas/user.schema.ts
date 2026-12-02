import { z } from "zod"

export const userTypeEnum = z.enum(["common", "validator", "admin"])

export const userSchema = z.object({
    login: z.string().min(1),
    password: z.string().min(8),
})

export const userLogin = z.object({
    email: z.email(),
    password: z.string().min(1),
})

export const userCreate = z.object({
    login: z.string().min(1),
    password: z.string().min(8),
    email: z.email(),
})

export const userCreatePartial = userCreate.partial()

export const userPatch = userCreatePartial.extend({
    type: userTypeEnum.optional(),
})

export const userPublic = z.object({
    id: z.number(),
    login: z.string(),
    email: z.email(),
    type: userTypeEnum,
})

export const usersPublic = z.object({
    users: z.array(userPublic),
})
