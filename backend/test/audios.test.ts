import { jest } from "@jest/globals"
import jwt from "jsonwebtoken"
import request from "supertest"
import app from "../src/app.js"
import { AppDataSource } from "../src/database/data-source.js"
import User from "../src/database/entities/user.js"
import YtdlpService from "../src/services/ytdlp.service.js"
import { initializeDatabase, resetDatabase } from "./fixtures.js"

const TEST_SECRET = "test-jwt-secret"

async function createUser(login: string, email: string, type = "common") {
    const repo = AppDataSource.getRepository(User)
    const user = new User()
    user.login = login
    user.password = "123456"
    user.email = email
    user.type = type
    return repo.save(user)
}

function signToken(user: User) {
    return jwt.sign({ id: user.id, email: user.email, role: user.type }, TEST_SECRET)
}

beforeAll(async () => {
    process.env.SECRET = TEST_SECRET
    await initializeDatabase()
})

beforeEach(() => {
    jest.spyOn(YtdlpService.prototype, "getAudioFromYoutube").mockResolvedValue({
        id: "HXYNW0ft5o4",
        title: "Rapaz (Xaropinho) - (Áudio)",
        channel: "Armazém de memes",
        duration: 2,
        duration_string: "2",
        thumbnail: "https://i.ytimg.com/vi/HXYNW0ft5o4/maxresdefault.jpg",
        path: "./downloads/HXYNW0ft5o4.mp3",
        from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
    })
})

afterEach(async () => {
    jest.restoreAllMocks()
    await resetDatabase()
})

describe("POST /audios and PATCH /audios/:id JWT user linking", () => {
    it("rejects POST /audios without token", async () => {
        const response = await request(app).post("/audios").send({
            from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
            message: "Toca essa!",
        })

        expect(response.status).toBe(401)
    })

    it("rejects POST /audios with invalid token", async () => {
        const response = await request(app)
            .post("/audios")
            .set("Authorization", "Bearer invalid-token")
            .send({
                from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
                message: "Toca essa!",
            })

        expect(response.status).toBe(403)
    })

    it("links user_requester automatically from JWT on POST /audios", async () => {
        const requester = await createUser("requester", "requester@example.com", "common")
        const token = signToken(requester)

        const response = await request(app)
            .post("/audios")
            .set("Authorization", `Bearer ${token}`)
            .send({
                from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
                message: "Toca essa!",
            })

        expect(response.status).toBe(201)
        expect(response.body.status).toBe("pending")
        expect(response.body.user_requester).toMatchObject({
            id: requester.id,
            login: "requester",
            email: "requester@example.com",
        })
        expect(response.body.user_validator).toBeUndefined()
    })

    it("links user_validator automatically from JWT when approving or rejecting on PATCH /audios/:id", async () => {
        const requester = await createUser("requester", "requester@example.com", "common")
        const validator = await createUser("validator", "validator@example.com", "validator")

        const createRes = await request(app)
            .post("/audios")
            .set("Authorization", `Bearer ${signToken(requester)}`)
            .send({
                from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
                message: "Toca essa!",
            })

        expect(createRes.status).toBe(201)
        const audioId = createRes.body.id

        const approveRes = await request(app)
            .patch(`/audios/${audioId}`)
            .set("Authorization", `Bearer ${signToken(validator)}`)
            .send({ status: "active" })

        expect(approveRes.status).toBe(200)
        expect(approveRes.body.status).toBe("active")
        expect(approveRes.body.user_requester.id).toBe(requester.id)
        expect(approveRes.body.user_validator).toMatchObject({
            id: validator.id,
            login: "validator",
            email: "validator@example.com",
        })

        const rejectRes = await request(app)
            .patch(`/audios/${audioId}`)
            .set("Authorization", `Bearer ${signToken(validator)}`)
            .send({ status: "rejected" })

        expect(rejectRes.status).toBe(200)
        expect(rejectRes.body.status).toBe("rejected")
        expect(rejectRes.body.user_validator.id).toBe(validator.id)
    })

    it("does not set user_validator when PATCH /audios/:id only updates other_details", async () => {
        const requester = await createUser("requester", "requester@example.com", "common")

        const createRes = await request(app)
            .post("/audios")
            .set("Authorization", `Bearer ${signToken(requester)}`)
            .send({
                from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
                message: "Toca essa!",
            })

        const patchRes = await request(app)
            .patch(`/audios/${createRes.body.id}`)
            .set("Authorization", `Bearer ${signToken(requester)}`)
            .send({ other_details: '{"note":"updated"}' })

        expect(patchRes.status).toBe(200)
        expect(patchRes.body.user_validator).toBeNull()
        expect(patchRes.body.user_requester.id).toBe(requester.id)
    })

    it("rejects PATCH /audios/:id status change by common user", async () => {
        const requester = await createUser("requester", "requester@example.com", "common")
        const token = signToken(requester)

        const createRes = await request(app)
            .post("/audios")
            .set("Authorization", `Bearer ${token}`)
            .send({
                from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
                message: "Toca essa!",
            })

        const approveRes = await request(app)
            .patch(`/audios/${createRes.body.id}`)
            .set("Authorization", `Bearer ${token}`)
            .send({ status: "active" })

        expect(approveRes.status).toBe(403)
    })

    it("rejects PATCH /audios/:id without token", async () => {
        const response = await request(app).patch("/audios/1").send({ status: "active" })
        expect(response.status).toBe(401)
    })
})
