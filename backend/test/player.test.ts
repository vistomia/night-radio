import fs from "fs"
import jwt from "jsonwebtoken"
import path from "path"
import request from "supertest"
import app from "../src/app.js"
import { AppDataSource } from "../src/database/data-source.js"
import Audio from "../src/database/entities/audio.js"
import PlayoutQueue, { PlayoutQueueStatus } from "../src/database/entities/playoutQueue.js"
import User from "../src/database/entities/user.js"
import { playerService } from "../src/services/player.service.js"
import { initializeDatabase, resetDatabase } from "./fixtures.js"

const TEST_SECRET = "test-jwt-secret"
const SHORT_AUDIO_PATH = "./downloads/HXYNW0ft5o4.mp3"
const LONG_AUDIO_PATH = "./downloads/YIklKscfj20.mp3"

async function waitFor(condition: () => Promise<boolean> | boolean, timeoutMs = 10000) {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
        if (await condition()) return
        await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`Condition not met within ${timeoutMs}ms`)
}

async function createTokenForRole(role = "validator") {
    const repo = AppDataSource.getRepository(User)
    const suffix = Math.random().toString(36).slice(2, 8)
    const user = await repo.save(
        repo.create({
            login: `user_${suffix}`,
            password: "password123",
            email: `user_${suffix}@example.com`,
            type: role,
        }),
    )
    return jwt.sign({ id: user.id, email: user.email, role: user.type }, TEST_SECRET)
}

async function createActiveAudio(audioPath: string, title: string, duration = 2) {
    const repo = AppDataSource.getRepository(Audio)
    const audio = repo.create({
        title,
        path: audioPath,
        duration_seconds: duration,
        type: "mp3",
        from_url: "https://example.com/audio.mp3",
        creator: "tester",
        other_details: "{}",
        message: "test",
        status: "active",
    })
    return repo.save(audio)
}

function cleanArtifacts() {
    const recordingsDir = path.resolve("recordings")
    if (fs.existsSync(recordingsDir)) {
        fs.rmSync(recordingsDir, { recursive: true, force: true })
    }
    if (fs.existsSync(playerService.streamDir)) {
        for (const entry of fs.readdirSync(playerService.streamDir)) {
            if (entry.endsWith(".ts") || entry.endsWith(".m3u8")) {
                fs.rmSync(path.join(playerService.streamDir, entry), { force: true })
            }
        }
    }
}

beforeAll(async () => {
    process.env.SECRET = TEST_SECRET
    await initializeDatabase()
})

afterEach(async () => {
    await playerService.stop()
    await resetDatabase()
    cleanArtifacts()
})

afterAll(async () => {
    await playerService.stop()
    cleanArtifacts()
    if (AppDataSource.isInitialized) {
        await AppDataSource.destroy()
    }
})

describe("PlayerService, HLS streaming, controls and recorder", () => {
    it("enforces authentication and role authorization on player controls and recorder", async () => {
        const unauthRes = await request(app).post("/playoutQueue/play")
        expect(unauthRes.status).toBe(401)

        const commonToken = await createTokenForRole("common")
        const forbiddenRes = await request(app)
            .post("/playoutQueue/play")
            .set("Authorization", `Bearer ${commonToken}`)
        expect(forbiddenRes.status).toBe(403)

        const validatorToken = await createTokenForRole("validator")
        const traversalRes = await request(app)
            .post("/playoutQueue/recorder")
            .set("Authorization", `Bearer ${validatorToken}`)
            .send({ path: "/etc/passwd" })
        expect(traversalRes.status).toBe(400)
    })

    it("plays queue in position order, updates status not_played -> playing -> played, and serves HLS stream", async () => {
        const token = await createTokenForRole("validator")
        const audio = await createActiveAudio(SHORT_AUDIO_PATH, "Short Clip", 2)

        const q2Res = await request(app)
            .post("/playoutQueue")
            .set("Authorization", `Bearer ${token}`)
            .send({
                audio_id: audio.id,
                position: 2,
                duration_seconds: 2,
            })
        const q1Res = await request(app)
            .post("/playoutQueue")
            .set("Authorization", `Bearer ${token}`)
            .send({
                audio_id: audio.id,
                position: 1,
                duration_seconds: 2,
            })

        expect(q2Res.status).toBe(201)
        expect(q1Res.status).toBe(201)
        expect(q1Res.body.status).toBe(PlayoutQueueStatus.NOT_PLAYED)

        const playRes = await request(app)
            .post("/playoutQueue/play")
            .set("Authorization", `Bearer ${token}`)
        expect(playRes.status).toBe(200)
        expect(playRes.body.state).toBe("playing")
        expect(playRes.body.current.id).toBe(q1Res.body.id)
        expect(playRes.body.current.status).toBe(PlayoutQueueStatus.PLAYING)
        expect(playRes.body.streamUrl).toBe("/stream/stream.m3u8")

        const currentRes = await request(app).get("/playoutQueue/current")
        expect(currentRes.status).toBe(200)
        expect(currentRes.body.id).toBe(q1Res.body.id)
        expect(currentRes.body.audio.id).toBe(audio.id)

        let playlistBody = ""
        await waitFor(async () => {
            const res = await request(app).get("/stream/stream.m3u8")
            if (res.status === 200 && res.text.includes(".ts")) {
                playlistBody = res.text
                return true
            }
            return false
        }, 8000)

        const m3u8Res = await request(app).get("/stream/stream.m3u8")
        expect(m3u8Res.status).toBe(200)
        expect(m3u8Res.headers["content-type"]).toContain("mpegurl")
        expect(playlistBody).toContain("#EXTM3U")

        const segmentLine = playlistBody
            .split("\n")
            .map((line) => line.trim())
            .find((line) => line.endsWith(".ts"))
        expect(segmentLine).toBeDefined()

        const segmentRes = await request(app).get(`/stream/${segmentLine}`)
        expect(segmentRes.status).toBe(200)
        expect(segmentRes.headers["content-type"]).toContain("video/mp2t")
        expect(segmentRes.body.length).toBeGreaterThan(0)

        const queueRepo = AppDataSource.getRepository(PlayoutQueue)
        await waitFor(async () => {
            const first = await queueRepo.findOneBy({ id: q1Res.body.id })
            const second = await queueRepo.findOneBy({ id: q2Res.body.id })
            return (
                first?.status === PlayoutQueueStatus.PLAYED &&
                second?.status === PlayoutQueueStatus.PLAYED &&
                playerService.getStatus().state === "idle"
            )
        }, 10000)

        const firstAfter = await queueRepo.findOneBy({ id: q1Res.body.id })
        const secondAfter = await queueRepo.findOneBy({ id: q2Res.body.id })
        expect(firstAfter?.status).toBe(PlayoutQueueStatus.PLAYED)
        expect(secondAfter?.status).toBe(PlayoutQueueStatus.PLAYED)
    }, 20000)

    it("supports play, pause, resume and skip controls", async () => {
        const token = await createTokenForRole("validator")
        const longAudio = await createActiveAudio(LONG_AUDIO_PATH, "Long Track", 512)
        const shortAudio = await createActiveAudio(SHORT_AUDIO_PATH, "Next Short", 2)

        const q1Res = await request(app)
            .post("/playoutQueue")
            .set("Authorization", `Bearer ${token}`)
            .send({
                audio_id: longAudio.id,
                position: 1,
                duration_seconds: 512,
            })
        const q2Res = await request(app)
            .post("/playoutQueue")
            .set("Authorization", `Bearer ${token}`)
            .send({
                audio_id: shortAudio.id,
                position: 2,
                duration_seconds: 2,
            })

        const playRes = await request(app)
            .post("/playoutQueue/play")
            .set("Authorization", `Bearer ${token}`)
        expect(playRes.status).toBe(200)
        expect(playRes.body.state).toBe("playing")
        expect(playRes.body.current.id).toBe(q1Res.body.id)

        const pauseRes = await request(app)
            .post("/playoutQueue/pause")
            .set("Authorization", `Bearer ${token}`)
        expect(pauseRes.status).toBe(200)
        expect(pauseRes.body.state).toBe("paused")
        expect(pauseRes.body.current.id).toBe(q1Res.body.id)

        const resumeRes = await request(app)
            .post("/playoutQueue/play")
            .set("Authorization", `Bearer ${token}`)
        expect(resumeRes.status).toBe(200)
        expect(resumeRes.body.state).toBe("playing")
        expect(resumeRes.body.current.id).toBe(q1Res.body.id)

        const skipRes = await request(app)
            .post("/playoutQueue/skip")
            .set("Authorization", `Bearer ${token}`)
        expect(skipRes.status).toBe(200)
        expect(skipRes.body.state).toBe("playing")
        expect(skipRes.body.current.id).toBe(q2Res.body.id)

        const queueRepo = AppDataSource.getRepository(PlayoutQueue)
        const skippedItem = await queueRepo.findOneBy({ id: q1Res.body.id })
        expect(skippedItem?.status).toBe(PlayoutQueueStatus.SKIPPED)

        await waitFor(async () => {
            const second = await queueRepo.findOneBy({ id: q2Res.body.id })
            return (
                second?.status === PlayoutQueueStatus.PLAYED &&
                playerService.getStatus().state === "idle"
            )
        }, 8000)
    }, 15000)

    it("interrupts playback for urgent announcement on POST /playoutQueue/recorder and resumes music", async () => {
        const token = await createTokenForRole("validator")
        const longAudio = await createActiveAudio(LONG_AUDIO_PATH, "Background Track", 512)
        const q1Res = await request(app)
            .post("/playoutQueue")
            .set("Authorization", `Bearer ${token}`)
            .send({
                audio_id: longAudio.id,
                position: 1,
                duration_seconds: 512,
            })

        await request(app).post("/playoutQueue/play").set("Authorization", `Bearer ${token}`)

        const rawAudio = fs.readFileSync(path.resolve(SHORT_AUDIO_PATH))
        const recRes = await request(app)
            .post("/playoutQueue/recorder")
            .set("Authorization", `Bearer ${token}`)
            .set("Content-Type", "audio/mpeg")
            .set("x-title", "Aviso urgente")
            .send(rawAudio)

        expect(recRes.status).toBe(201)
        expect(recRes.body.position).toBe(0)
        expect(recRes.body.status).toBe(PlayoutQueueStatus.PLAYING)
        expect(recRes.body.audio.title).toBe("Aviso urgente")

        const statusDuring = await request(app).get("/playoutQueue/status")
        expect(statusDuring.status).toBe(200)
        expect(statusDuring.body.announcing).toBe(true)
        expect(statusDuring.body.announcement.id).toBe(recRes.body.id)

        const currentDuring = await request(app).get("/playoutQueue/current")
        expect(currentDuring.status).toBe(200)
        expect(currentDuring.body.id).toBe(recRes.body.id)

        const queueRepo = AppDataSource.getRepository(PlayoutQueue)
        await waitFor(async () => {
            const ann = await queueRepo.findOneBy({ id: recRes.body.id })
            return (
                ann?.status === PlayoutQueueStatus.PLAYED && !playerService.getStatus().announcing
            )
        }, 8000)

        expect(fs.existsSync(recRes.body.audio.path)).toBe(false)

        const statusAfter = await request(app).get("/playoutQueue/status")
        expect(statusAfter.body.state).toBe("playing")
        expect(statusAfter.body.announcing).toBe(false)
        expect(statusAfter.body.current.id).toBe(q1Res.body.id)
    }, 15000)

    it("accepts base64 audio and rejects empty payload on POST /playoutQueue/recorder", async () => {
        const token = await createTokenForRole("validator")
        const badRes = await request(app)
            .post("/playoutQueue/recorder")
            .set("Authorization", `Bearer ${token}`)
            .send({})
        expect(badRes.status).toBe(400)

        const base64 = fs.readFileSync(path.resolve(SHORT_AUDIO_PATH)).toString("base64")
        const okRes = await request(app)
            .post("/playoutQueue/recorder")
            .set("Authorization", `Bearer ${token}`)
            .send({
                audio_base64: base64,
                format: "mp3",
                title: "Locução Base64",
            })

        expect(okRes.status).toBe(201)
        expect(okRes.body.audio.title).toBe("Locução Base64")
        expect(okRes.body.status).toBe(PlayoutQueueStatus.PLAYING)

        const queueRepo = AppDataSource.getRepository(PlayoutQueue)
        await waitFor(async () => {
            const ann = await queueRepo.findOneBy({ id: okRes.body.id })
            return ann?.status === PlayoutQueueStatus.PLAYED
        }, 8000)
    }, 15000)
})
