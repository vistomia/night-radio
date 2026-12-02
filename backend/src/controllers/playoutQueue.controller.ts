import type { Request, Response } from "express"
import fs from "fs"
import path from "path"
import Audio from "../database/entities/audio.js"
import PlayoutQueue, { PlayoutQueueStatus } from "../database/entities/playoutQueue.js"
import { AppDataSource } from "../database/data-source.js"
import AudioService from "../services/audio.service.js"
import { playerService } from "../services/player.service.js"
import PlayoutQueueService from "../services/playoutQueue.service.js"
import { parseId, parsePagination } from "../utils/http.js"

const playoutQueueService = new PlayoutQueueService()
const audioService = new AudioService()

const MIME_EXTENSIONS: Record<string, string> = {
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/wav": "wav",
    "audio/wave": "wav",
    "audio/x-wav": "wav",
    "audio/ogg": "ogg",
    "audio/webm": "webm",
    "audio/mp4": "m4a",
    "audio/aac": "aac",
    "audio/flac": "flac",
}

const VALID_AUDIO_TYPES = new Set(["mp3", "wav", "ogg", "aac", "m4a", "flac", "webm"])

function extensionFromContentType(contentType: string | undefined): string {
    if (!contentType) return "mp3"
    const mime = contentType.split(";")[0]?.trim().toLowerCase() ?? ""
    return MIME_EXTENSIONS[mime] ?? "mp3"
}

function normalizeAudioType(ext: string): string {
    const clean = ext.replace(/[^a-z0-9]/gi, "").toLowerCase()
    return VALID_AUDIO_TYPES.has(clean) ? clean : "mp3"
}

function saveRecordingBuffer(buffer: Buffer, ext: string): string {
    const recordingsDir = path.resolve("recordings")
    fs.mkdirSync(recordingsDir, { recursive: true })
    const cleanExt = normalizeAudioType(ext)
    const filename = `announcement_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.${cleanExt}`
    const filePath = path.join(recordingsDir, filename)
    fs.writeFileSync(filePath, buffer)
    return filePath
}

function resolveAllowedAudioPath(rawPath: string): string | null {
    const resolved = path.resolve(rawPath.trim())
    if (!fs.existsSync(resolved)) return null
    const realTarget = fs.realpathSync(resolved)
    const allowedDirs = [path.resolve("downloads"), path.resolve("recordings")]
    const isAllowed = allowedDirs.some((dir) => {
        if (!fs.existsSync(dir)) return false
        const realDir = fs.realpathSync(dir)
        const relative = path.relative(realDir, realTarget)
        return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)
    })
    return isAllowed ? realTarget : null
}

export async function getPlayoutQueues(req: Request, res: Response) {
    try {
        const { limit, skip } = parsePagination(req.query)
        const playoutQueue = await playoutQueueService.getAll(limit, skip)

        return res.json({ playoutQueue: playoutQueue })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getPlayoutQueueById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playoutQueue ID" })

        const playoutQueue = await playoutQueueService.getById(id)

        if (playoutQueue === null)
            return res.status(404).json({ message: "PlayoutQueue not found" })

        return res.json(playoutQueue)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function postPlayoutQueue(req: Request, res: Response) {
    try {
        const playoutQueue = new PlayoutQueue()

        playoutQueue.audio = { id: Number(req.body.audio_id) } as Audio
        playoutQueue.duration_seconds = Number(req.body.duration_seconds)
        playoutQueue.status = PlayoutQueueStatus.NOT_PLAYED
        playoutQueue.position = Number(req.body.position)

        const playoutQueueDB = await playoutQueueService.post(playoutQueue)

        return res.status(201).json(playoutQueueDB)
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : ""
        if (message === "Audio not found") {
            return res.status(404).json({ message })
        }
        if (message === "Audio not active") {
            return res.status(400).json({ message })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function putPlayoutQueueById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playoutQueue ID" })

        const playoutQueue = await playoutQueueService.getById(id)

        if (playoutQueue === null)
            return res.status(404).json({ message: "PlayoutQueue not found" })

        const updatedPlayoutQueue = await playoutQueueService.patch(playoutQueue, {
            audio: { id: Number(req.body.audio_id) } as Audio,
            position: req.body.position,
            status: req.body.status,
            duration_seconds: req.body.duration_seconds,
        })

        return res.json(updatedPlayoutQueue)
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : ""
        if (message === "Audio not found") {
            return res.status(404).json({ message })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function patchPlayoutQueueById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playoutQueue ID" })

        const playoutQueue = await playoutQueueService.getById(id)

        if (playoutQueue === null)
            return res.status(404).json({ message: "PlayoutQueue not found" })

        const { audio_id, ...rest } = req.body as Record<string, unknown>
        const updateData: Partial<PlayoutQueue> = { ...(rest as Partial<PlayoutQueue>) }
        if (typeof audio_id === "number") {
            updateData.audio = { id: audio_id } as Audio
        }

        const updatedPlayoutQueue = await playoutQueueService.patch(playoutQueue, updateData)

        return res.json(updatedPlayoutQueue)
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : ""
        if (message === "Audio not found") {
            return res.status(404).json({ message })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function deletePlayoutQueueById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playoutQueue ID" })

        const result = await playoutQueueService.deleteById(id)

        if (result.affected === 0)
            return res.status(404).json({ message: "PlayoutQueue not found" })

        return res.json({ message: "PlayoutQueue deleted" })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getCurrentPlayout(req: Request, res: Response) {
    try {
        const current = playerService.getCurrentItem() ?? (await playoutQueueService.getCurrent())

        if (!current) return res.status(404).json({ message: "Nenhum áudio a tocar no momento" })

        return res.json(current)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export function getPlayerStatus(req: Request, res: Response) {
    return res.json(playerService.getStatus())
}

export async function playPlayout(req: Request, res: Response) {
    try {
        const status = await playerService.play()
        return res.json(status)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export function pausePlayout(req: Request, res: Response) {
    try {
        const status = playerService.pause()
        return res.json(status)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function skipPlayout(req: Request, res: Response) {
    try {
        const status = await playerService.skip()
        return res.json(status)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function postRecorder(req: Request, res: Response) {
    try {
        const audioRepo = AppDataSource.getRepository(Audio)
        const queueRepo = AppDataSource.getRepository(PlayoutQueue)
        let audio: Audio | null = null

        if (Buffer.isBuffer(req.body) && req.body.length > 0) {
            const ext = extensionFromContentType(req.headers["content-type"])
            const filePath = saveRecordingBuffer(req.body, ext)
            const probed = await playerService.probeDuration(filePath)
            const fallback = Number(req.query.duration_seconds)
            const duration = probed ?? (Number.isFinite(fallback) && fallback > 0 ? fallback : 1)

            const created = audioRepo.create({
                title: String(req.headers["x-title"] ?? req.query.title ?? "Aviso ao vivo"),
                path: filePath,
                duration_seconds: duration,
                type: normalizeAudioType(ext),
                from_url: "https://recorder.local/live",
                creator: String(req.headers["x-creator"] ?? req.query.creator ?? "locutor"),
                other_details: "{}",
                message: String(req.headers["x-message"] ?? req.query.message ?? ""),
                status: "active",
            })
            audio = await audioRepo.save(created)
        } else if (req.body && typeof req.body === "object") {
            if (typeof req.body.audio_id === "number") {
                const found = await audioService.getById(req.body.audio_id)
                if (!found) {
                    return res.status(404).json({ message: "Audio not found" })
                }
                if (!fs.existsSync(path.resolve(found.path))) {
                    return res.status(400).json({ message: "Arquivo de áudio não encontrado" })
                }
                audio = found
            } else if (typeof req.body.audio_base64 === "string" && req.body.audio_base64.trim()) {
                const raw = req.body.audio_base64.trim()
                const dataUrlMatch = raw.match(/^data:([^;]+);base64,(.+)$/)
                const mimeFromDataUrl = dataUrlMatch?.[1]
                const base64Data = dataUrlMatch?.[2] ?? raw
                const buffer = Buffer.from(base64Data, "base64")
                if (buffer.length === 0) {
                    return res.status(400).json({ message: "Áudio base64 inválido" })
                }
                const ext =
                    typeof req.body.format === "string" && req.body.format.trim()
                        ? normalizeAudioType(req.body.format.trim())
                        : mimeFromDataUrl
                          ? extensionFromContentType(mimeFromDataUrl)
                          : "mp3"
                const filePath = saveRecordingBuffer(buffer, ext)
                const probed = await playerService.probeDuration(filePath)
                const fallback = Number(req.body.duration_seconds)
                const duration =
                    probed ?? (Number.isFinite(fallback) && fallback > 0 ? fallback : 1)

                const created = audioRepo.create({
                    title: String(req.body.title ?? "Aviso ao vivo"),
                    path: filePath,
                    duration_seconds: duration,
                    type: ext,
                    from_url: "https://recorder.local/live",
                    creator: String(req.body.creator ?? "locutor"),
                    other_details: "{}",
                    message: String(req.body.message ?? ""),
                    status: "active",
                })
                audio = await audioRepo.save(created)
            } else if (typeof req.body.path === "string" && req.body.path.trim()) {
                const resolved = resolveAllowedAudioPath(req.body.path)
                if (!resolved) {
                    return res
                        .status(400)
                        .json({
                            message: "Arquivo de áudio inválido ou fora dos diretórios permitidos",
                        })
                }
                const probed = await playerService.probeDuration(resolved)
                const fallback = Number(req.body.duration_seconds)
                const duration =
                    probed ?? (Number.isFinite(fallback) && fallback > 0 ? fallback : 1)
                const ext = normalizeAudioType(path.extname(resolved).replace(/^\./, ""))

                const created = audioRepo.create({
                    title: String(req.body.title ?? "Aviso ao vivo"),
                    path: resolved,
                    duration_seconds: duration,
                    type: ext,
                    from_url: "https://recorder.local/live",
                    creator: String(req.body.creator ?? "locutor"),
                    other_details: "{}",
                    message: String(req.body.message ?? ""),
                    status: "active",
                })
                audio = await audioRepo.save(created)
            }
        }

        if (!audio) {
            return res.status(400).json({ message: "Áudio de aviso inválido ou ausente" })
        }

        const gravacao = queueRepo.create({
            position: 0,
            status: PlayoutQueueStatus.NOT_PLAYED,
            duration_seconds: audio.duration_seconds || 1,
            audio,
        })

        const avisoSalvo = await queueRepo.save(gravacao)
        const playingAnnouncement = await playerService.playAnnouncement(avisoSalvo)

        return res.status(201).json(playingAnnouncement)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}
