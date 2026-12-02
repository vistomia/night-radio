import type { Request, Response } from "express"
import Audio from "../database/entities/audio.js"
import type User from "../database/entities/user.js"
import AudioService from "../services/audio.service.js"
import UserService from "../services/user.service.js"
import { parseId, parsePagination } from "../utils/http.js"

const audioService = new AudioService()
const userService = new UserService()

const VALIDATION_STATUSES = new Set(["active", "rejected"])
const VALIDATOR_ROLES = new Set(["validator", "admin"])

async function resolveAuthenticatedUser(localsUser: unknown): Promise<User | null> {
    if (!localsUser || typeof localsUser !== "object") return null

    const payload = localsUser as { id?: unknown; email?: unknown }

    if (typeof payload.id === "number") {
        return userService.getById(payload.id)
    }

    if (typeof payload.email === "string") {
        return userService.getByEmail(payload.email)
    }

    return null
}

export async function getAudios(req: Request, res: Response) {
    try {
        const { limit, skip } = parsePagination(req.query)
        const audios = await audioService.getAll(limit, skip)

        return res.json({ audios: audios })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getAudioById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid audio ID" })

        const audio = await audioService.getById(id)

        if (audio === null) return res.status(404).json({ message: "Audio not found" })

        return res.json(audio)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function postAudio(req: Request, res: Response) {
    try {
        const requester = await resolveAuthenticatedUser(res.locals.user)
        if (!requester) {
            return res.status(401).json({ message: "Usuário autenticado não encontrado" })
        }

        const audio = new Audio()
        audio.from_url = req.body.from_url
        audio.message = req.body.message
        audio.status = "pending"
        audio.user_requester = requester

        const audioDB = await audioService.post(audio)

        return res.status(201).json(audioDB)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function putAudioById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid audio ID" })

        const audio = await audioService.getById(id)

        if (audio === null) return res.status(404).json({ message: "Audio not found" })

        const updateData: Partial<Audio> = {
            title: req.body.title,
            path: req.body.path,
            duration_seconds: req.body.duration_seconds,
            type: req.body.type,
            from_url: req.body.from_url,
            creator: req.body.creator,
            other_details: req.body.other_details,
            message: req.body.message,
            status: req.body.status,
        }

        if (req.body.status && VALIDATION_STATUSES.has(req.body.status)) {
            const validator = await resolveAuthenticatedUser(res.locals.user)
            if (!validator) {
                return res.status(401).json({ message: "Usuário autenticado não encontrado" })
            }
            if (!VALIDATOR_ROLES.has(validator.type)) {
                return res.status(403).json({ message: "Permissão insuficiente" })
            }
            updateData.user_validator = validator
        }

        const updatedAudio = await audioService.patch(audio, updateData)

        return res.json(updatedAudio)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function patchAudioById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid audio ID" })

        const audio = await audioService.getById(id)

        if (audio === null) return res.status(404).json({ message: "Audio not found" })

        const updateData: Partial<Audio> = { ...req.body }

        if (req.body.status && VALIDATION_STATUSES.has(req.body.status)) {
            const validator = await resolveAuthenticatedUser(res.locals.user)
            if (!validator) {
                return res.status(401).json({ message: "Usuário autenticado não encontrado" })
            }
            if (!VALIDATOR_ROLES.has(validator.type)) {
                return res.status(403).json({ message: "Permissão insuficiente" })
            }
            updateData.user_validator = validator
        }

        const updatedAudio = await audioService.patch(audio, updateData)

        return res.json(updatedAudio)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function deleteAudioById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid audio ID" })

        const result = await audioService.deleteById(id)

        if (result.affected === 0) return res.status(404).json({ message: "Audio not found" })

        return res.json({ message: "Audio deleted" })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}
