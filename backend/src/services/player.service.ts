import { execFile, spawn, type ChildProcess } from "child_process"
import fs from "fs"
import path from "path"
import util from "util"
import type PlayoutQueue from "../database/entities/playoutQueue.js"
import { PlayoutQueueStatus } from "../database/entities/playoutQueue.js"
import PlayoutQueueService from "./playoutQueue.service.js"

const execFileAsync = util.promisify(execFile)

export type PlayerState = "idle" | "playing" | "paused"

export interface PlayerStatus {
    state: PlayerState
    announcing: boolean
    current: PlayoutQueue | null
    announcement: PlayoutQueue | null
    streamUrl: string
}

export interface PlayerServiceOptions {
    streamDir?: string
    ffmpegPath?: string
    ffprobePath?: string
    hlsTime?: number
    hlsListSize?: number
    playoutQueueService?: PlayoutQueueService
}

export default class PlayerService {
    ffmpegPath: string
    ffprobePath: string
    streamDir: string
    hlsTime: number
    hlsListSize: number
    playoutQueueService: PlayoutQueueService

    private state: PlayerState = "idle"
    private hlsProcess: ChildProcess | null = null
    private decoderProcess: ChildProcess | null = null
    private announcementProcess: ChildProcess | null = null
    private currentQueueItem: PlayoutQueue | null = null
    private currentAnnouncement: PlayoutQueue | null = null
    private announcementQueue: PlayoutQueue[] = []
    private decoderPausedByAnnouncement = false
    private startPromise: Promise<PlayerStatus> | null = null

    constructor(options: PlayerServiceOptions = {}) {
        this.ffmpegPath = options.ffmpegPath ?? "ffmpeg"
        this.ffprobePath = options.ffprobePath ?? "ffprobe"
        this.streamDir = options.streamDir ?? path.resolve("stream")
        this.hlsTime = options.hlsTime ?? 1
        this.hlsListSize = options.hlsListSize ?? 10
        this.playoutQueueService = options.playoutQueueService ?? new PlayoutQueueService()
    }

    get playlistPath(): string {
        return path.join(this.streamDir, "stream.m3u8")
    }

    get streamUrl(): string {
        return "/stream/stream.m3u8"
    }

    getStatus(): PlayerStatus {
        return {
            state: this.state,
            announcing: this.announcementProcess !== null,
            current: this.currentQueueItem,
            announcement: this.currentAnnouncement,
            streamUrl: this.streamUrl,
        }
    }

    getCurrentItem(): PlayoutQueue | null {
        return this.currentAnnouncement ?? this.currentQueueItem
    }

    async probeDuration(filePath: string): Promise<number | null> {
        try {
            const { stdout } = await execFileAsync(this.ffprobePath, [
                "-v",
                "error",
                "-show_entries",
                "format=duration",
                "-of",
                "default=noprint_wrappers=1:nokey=1",
                filePath,
            ])
            const parsed = Number.parseFloat(stdout.trim())
            if (!Number.isFinite(parsed) || parsed <= 0) {
                return null
            }
            return Math.max(1, Math.ceil(parsed))
        } catch {
            return null
        }
    }

    private suspendProcess(proc: ChildProcess | null) {
        if (!proc || process.platform === "win32") return
        try {
            proc.kill("SIGSTOP")
        } catch {}
    }

    private resumeProcess(proc: ChildProcess | null) {
        if (!proc || process.platform === "win32") return
        try {
            proc.kill("SIGCONT")
        } catch {}
    }

    private cleanupRecordingFile(audioPath: string | undefined) {
        if (!audioPath) return
        const resolved = path.resolve(audioPath)
        const recordingsDir = path.resolve("recordings")
        const relative = path.relative(recordingsDir, resolved)
        if (relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative)) {
            fs.rmSync(resolved, { force: true })
        }
    }

    private ensureHlsProcess(): ChildProcess {
        if (this.hlsProcess && !this.hlsProcess.killed && this.hlsProcess.exitCode === null) {
            return this.hlsProcess
        }

        fs.mkdirSync(this.streamDir, { recursive: true })
        for (const entry of fs.readdirSync(this.streamDir)) {
            if (entry.endsWith(".ts") || entry.endsWith(".m3u8")) {
                fs.rmSync(path.join(this.streamDir, entry), { force: true })
            }
        }

        const proc = spawn(
            this.ffmpegPath,
            [
                "-hide_banner",
                "-loglevel",
                "error",
                "-fflags",
                "+nobuffer",
                "-probesize",
                "32",
                "-analyzeduration",
                "0",
                "-f",
                "s16le",
                "-ar",
                "44100",
                "-ac",
                "2",
                "-i",
                "pipe:0",
                "-c:a",
                "aac",
                "-b:a",
                "128k",
                "-f",
                "hls",
                "-hls_time",
                String(this.hlsTime),
                "-hls_list_size",
                String(this.hlsListSize),
                "-hls_flags",
                "delete_segments+independent_segments+omit_endlist",
                "-hls_segment_filename",
                path.join(this.streamDir, "segment_%05d.ts"),
                this.playlistPath,
            ],
            { stdio: ["pipe", "ignore", "ignore"] },
        )

        proc.stdin?.on("error", () => {})
        proc.on("exit", () => {
            if (this.hlsProcess === proc) {
                this.hlsProcess = null
            }
        })
        proc.on("error", () => {
            if (this.hlsProcess === proc) {
                this.hlsProcess = null
            }
        })

        this.hlsProcess = proc
        return proc
    }

    private async stopHlsProcessIfIdle(): Promise<void> {
        if (this.decoderProcess || this.announcementProcess || this.announcementQueue.length > 0) {
            return
        }
        const hlsProc = this.hlsProcess
        this.hlsProcess = null
        if (!hlsProc) return
        if (hlsProc.stdin && !hlsProc.stdin.destroyed) {
            try {
                hlsProc.stdin.end()
            } catch {}
        }
        await this.killProcess(hlsProc)
    }

    private spawnDecoder(filePath: string): ChildProcess {
        const decoder = spawn(
            this.ffmpegPath,
            [
                "-hide_banner",
                "-loglevel",
                "error",
                "-re",
                "-i",
                filePath,
                "-vn",
                "-f",
                "s16le",
                "-ar",
                "44100",
                "-ac",
                "2",
                "pipe:1",
            ],
            { stdio: ["ignore", "pipe", "ignore"] },
        )

        decoder.stdout?.on("data", (chunk: Buffer) => {
            const stdin = this.hlsProcess?.stdin
            if (!stdin || stdin.destroyed || !stdin.writable) return
            const ok = stdin.write(chunk)
            if (!ok && decoder.stdout) {
                decoder.stdout.pause()
                stdin.once("drain", () => {
                    decoder.stdout?.resume()
                })
            }
        })

        return decoder
    }

    private killProcess(proc: ChildProcess | null): Promise<void> {
        if (!proc || proc.exitCode !== null || proc.signalCode !== null) {
            return Promise.resolve()
        }
        return new Promise((resolve) => {
            const timer = setTimeout(resolve, 1000)
            timer.unref()
            proc.once("close", () => {
                clearTimeout(timer)
                resolve()
            })
            try {
                proc.kill("SIGKILL")
            } catch {
                clearTimeout(timer)
                resolve()
            }
        })
    }

    private async playQueueItem(item: PlayoutQueue): Promise<PlayerStatus> {
        const audioPath = item.audio?.path ? path.resolve(item.audio.path) : null
        if (!audioPath || !fs.existsSync(audioPath)) {
            await this.playoutQueueService.updateStatus(item.id, PlayoutQueueStatus.SKIPPED)
            return this.advanceQueue()
        }

        const playingItem =
            (await this.playoutQueueService.updateStatus(item.id, PlayoutQueueStatus.PLAYING)) ??
            item

        this.currentQueueItem = playingItem
        this.state = "playing"
        this.ensureHlsProcess()

        const decoder = this.spawnDecoder(audioPath)
        this.decoderProcess = decoder

        if (this.announcementProcess) {
            this.suspendProcess(decoder)
            this.decoderPausedByAnnouncement = true
        }

        decoder.on("close", async () => {
            if (this.decoderProcess !== decoder) return
            this.decoderProcess = null
            this.decoderPausedByAnnouncement = false
            const finishedItem = this.currentQueueItem
            this.currentQueueItem = null

            try {
                if (finishedItem) {
                    await this.playoutQueueService.updateStatus(
                        finishedItem.id,
                        PlayoutQueueStatus.PLAYED,
                    )
                }
                await this.advanceQueue()
            } catch {
                this.state = "idle"
            }
        })

        return this.getStatus()
    }

    private async advanceQueue(): Promise<PlayerStatus> {
        const next = await this.playoutQueueService.getNext()
        if (!next) {
            this.state = "idle"
            this.currentQueueItem = null
            await this.stopHlsProcessIfIdle()
            return this.getStatus()
        }
        return this.playQueueItem(next)
    }

    private async startFromQueue(): Promise<PlayerStatus> {
        const item =
            (await this.playoutQueueService.getCurrent()) ??
            (await this.playoutQueueService.getNext())
        if (!item) {
            this.state = "idle"
            this.currentQueueItem = null
            return this.getStatus()
        }
        return this.playQueueItem(item)
    }

    async play(): Promise<PlayerStatus> {
        if (this.startPromise) {
            return this.startPromise
        }

        if (this.state === "paused") {
            this.state = "playing"
            if (this.announcementProcess) {
                this.resumeProcess(this.announcementProcess)
                return this.getStatus()
            }
            if (this.decoderProcess) {
                this.resumeProcess(this.decoderProcess)
                return this.getStatus()
            }
        }

        if (this.state === "playing" && (this.decoderProcess || this.announcementProcess)) {
            return this.getStatus()
        }

        this.startPromise = this.startFromQueue().finally(() => {
            this.startPromise = null
        })
        return this.startPromise
    }

    pause(): PlayerStatus {
        if (this.state !== "playing") {
            return this.getStatus()
        }

        this.state = "paused"
        if (this.announcementProcess) {
            this.suspendProcess(this.announcementProcess)
        } else if (this.decoderProcess) {
            this.suspendProcess(this.decoderProcess)
        }
        return this.getStatus()
    }

    async skip(): Promise<PlayerStatus> {
        if (this.announcementProcess && this.currentAnnouncement) {
            const proc = this.announcementProcess
            const skipped = this.currentAnnouncement
            this.announcementProcess = null
            this.currentAnnouncement = null
            await this.killProcess(proc)
            this.cleanupRecordingFile(skipped.audio?.path)
            await this.playoutQueueService.updateStatus(skipped.id, PlayoutQueueStatus.SKIPPED)
            await this.finishAnnouncementTransition()
            return this.getStatus()
        }

        if (this.decoderProcess || this.currentQueueItem) {
            const proc = this.decoderProcess
            const skipped = this.currentQueueItem
            this.decoderProcess = null
            this.decoderPausedByAnnouncement = false
            this.currentQueueItem = null
            await this.killProcess(proc)
            if (skipped) {
                await this.playoutQueueService.updateStatus(skipped.id, PlayoutQueueStatus.SKIPPED)
            }
            return this.advanceQueue()
        }

        const dbCurrent = await this.playoutQueueService.getCurrent()
        if (dbCurrent) {
            await this.playoutQueueService.updateStatus(dbCurrent.id, PlayoutQueueStatus.SKIPPED)
            return this.advanceQueue()
        }

        return this.getStatus()
    }

    async playAnnouncement(queueItem: PlayoutQueue): Promise<PlayoutQueue> {
        const audioPath = queueItem.audio?.path ? path.resolve(queueItem.audio.path) : null
        if (!audioPath || !fs.existsSync(audioPath)) {
            await this.playoutQueueService.updateStatus(queueItem.id, PlayoutQueueStatus.SKIPPED)
            throw new Error("Announcement audio file not found")
        }

        if (this.announcementProcess) {
            this.announcementQueue.push(queueItem)
            return queueItem
        }

        return this.startAnnouncement(queueItem)
    }

    private async startAnnouncement(queueItem: PlayoutQueue): Promise<PlayoutQueue> {
        const audioPath = path.resolve(queueItem.audio.path)
        if (!fs.existsSync(audioPath)) {
            await this.playoutQueueService.updateStatus(queueItem.id, PlayoutQueueStatus.SKIPPED)
            await this.finishAnnouncementTransition()
            return queueItem
        }

        if (this.decoderProcess && this.state === "playing" && !this.decoderPausedByAnnouncement) {
            this.suspendProcess(this.decoderProcess)
            this.decoderPausedByAnnouncement = true
        }

        const playingAnnouncement =
            (await this.playoutQueueService.updateStatus(
                queueItem.id,
                PlayoutQueueStatus.PLAYING,
            )) ?? queueItem

        this.currentAnnouncement = playingAnnouncement
        this.ensureHlsProcess()

        const proc = this.spawnDecoder(audioPath)
        this.announcementProcess = proc

        proc.on("close", async () => {
            if (this.announcementProcess !== proc) return
            this.announcementProcess = null
            const finished = this.currentAnnouncement
            this.currentAnnouncement = null

            this.cleanupRecordingFile(finished?.audio?.path)

            try {
                if (finished) {
                    await this.playoutQueueService.updateStatus(
                        finished.id,
                        PlayoutQueueStatus.PLAYED,
                    )
                }
                await this.finishAnnouncementTransition()
            } catch {}
        })

        return playingAnnouncement
    }

    private async finishAnnouncementTransition(): Promise<void> {
        if (this.announcementQueue.length > 0) {
            const nextAnnouncement = this.announcementQueue.shift()
            if (nextAnnouncement) {
                await this.startAnnouncement(nextAnnouncement)
                return
            }
        }

        if (this.decoderProcess && this.decoderPausedByAnnouncement) {
            this.decoderPausedByAnnouncement = false
            if (this.state === "playing") {
                this.resumeProcess(this.decoderProcess)
            }
            return
        }

        await this.stopHlsProcessIfIdle()
    }

    async stop(): Promise<void> {
        const pendingAnnouncements = this.announcementQueue
        this.announcementQueue = []
        this.startPromise = null

        const announcementProc = this.announcementProcess
        const activeAnnouncement = this.currentAnnouncement
        this.announcementProcess = null
        this.currentAnnouncement = null

        const decoderProc = this.decoderProcess
        this.decoderProcess = null
        this.decoderPausedByAnnouncement = false
        this.currentQueueItem = null

        const hlsProc = this.hlsProcess
        this.hlsProcess = null
        if (hlsProc?.stdin && !hlsProc.stdin.destroyed) {
            try {
                hlsProc.stdin.end()
            } catch {}
        }

        this.state = "idle"

        await Promise.all([
            this.killProcess(announcementProc),
            this.killProcess(decoderProc),
            this.killProcess(hlsProc),
        ])

        this.cleanupRecordingFile(activeAnnouncement?.audio?.path)
        for (const pending of pendingAnnouncements) {
            this.cleanupRecordingFile(pending.audio?.path)
        }
    }
}

export const playerService = new PlayerService()
