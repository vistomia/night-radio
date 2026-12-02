import jwt from "jsonwebtoken"
import request from "supertest"
import app from "../src/app.js"
import { AppDataSource } from "../src/database/data-source.js"
import Audio from "../src/database/entities/audio.js"
import User from "../src/database/entities/user.js"
import { initializeDatabase, resetDatabase } from "./fixtures.js"

const TEST_SECRET = "test-jwt-secret"

beforeAll(async () => {
    process.env.SECRET = TEST_SECRET
    await initializeDatabase()
})

afterEach(resetDatabase)

describe("Playlists link and unlink audio endpoints", () => {
    it("creates playlist, links audio, and unlinks audio via DELETE /playlists/:id/audios/:audioId", async () => {
        const userRepo = AppDataSource.getRepository(User)
        const validator = await userRepo.save(
            userRepo.create({
                login: "dj_validator",
                password: "password123",
                email: "dj@example.com",
                type: "validator",
            }),
        )
        const token = jwt.sign(
            { id: validator.id, email: validator.email, role: "validator" },
            TEST_SECRET,
        )

        const audioRepo = AppDataSource.getRepository(Audio)
        const audio = await audioRepo.save(
            audioRepo.create({
                title: "Theme Song",
                path: "./downloads/HXYNW0ft5o4.mp3",
                duration_seconds: 120,
                type: "mp3",
                from_url: "https://example.com/theme.mp3",
                creator: "GameNight",
                other_details: "{}",
                message: "",
                status: "active",
            }),
        )

        const createRes = await request(app)
            .post("/playlists")
            .set("Authorization", `Bearer ${token}`)
            .send({
                title: "Abertura",
                description: "Faixas de abertura",
                photo: null,
            })
        expect(createRes.status).toBe(201)

        const linkRes = await request(app)
            .post(`/playlists/${createRes.body.id}/audios`)
            .set("Authorization", `Bearer ${token}`)
            .send({ audio_id: audio.id })
        expect(linkRes.status).toBe(200)
        expect(linkRes.body.audioPlaylists).toHaveLength(1)
        expect(linkRes.body.audioPlaylists[0].audio.id).toBe(audio.id)

        const unlinkRes = await request(app)
            .delete(`/playlists/${createRes.body.id}/audios/${audio.id}`)
            .set("Authorization", `Bearer ${token}`)
        expect(unlinkRes.status).toBe(200)
        expect(unlinkRes.body.audioPlaylists).toHaveLength(0)

        const missingUnlink = await request(app)
            .delete(`/playlists/${createRes.body.id}/audios/${audio.id}`)
            .set("Authorization", `Bearer ${token}`)
        expect(missingUnlink.status).toBe(404)
    })
})
