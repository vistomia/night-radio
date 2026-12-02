import jwt from "jsonwebtoken"
import request from "supertest"
import app from "../src/app.js"
import { AppDataSource } from "../src/database/data-source.js"
import User from "../src/database/entities/user.js"
import { getUser, initializeDatabase, resetDatabase } from "./fixtures.js"

const TEST_SECRET = "test-jwt-secret"

beforeAll(async () => {
    process.env.SECRET = TEST_SECRET
    await initializeDatabase()
})

afterEach(resetDatabase)

describe("Users endpoints", function () {
    it("GET /users empty", async function () {
        const response = await request(app).get("/users")

        expect(response.headers["content-type"]).toMatch(/json/)
        expect(response.status).toEqual(200)
        expect(response.body).toEqual({
            users: [],
        })
    })

    it("GET /users one user", async function () {
        await getUser()
        const response = await request(app).get("/users")

        expect(response.headers["content-type"]).toMatch(/json/)
        expect(response.status).toEqual(200)
        expect(response.body).toEqual({
            users: [
                {
                    id: 1,
                    login: "victorfarias",
                    email: "victorfarias@gmail.com",
                    type: "common",
                },
            ],
        })
    })

    it("rejects duplicate email with 409", async function () {
        const payload = {
            login: "alice",
            email: "alice@example.com",
            password: "password123",
        }

        const first = await request(app).post("/users").send(payload)
        expect(first.status).toBe(201)

        const duplicate = await request(app).post("/users").send(payload)
        expect(duplicate.status).toBe(409)
    })

    it("logs in via POST /users/login and hashes password on PATCH /users/:id", async function () {
        const createRes = await request(app).post("/users").send({
            login: "bob",
            email: "bob@example.com",
            password: "oldPassword123",
        })
        expect(createRes.status).toBe(201)

        const badLogin = await request(app).post("/users/login").send({
            email: "bob@example.com",
            password: "wrongPassword",
        })
        expect(badLogin.status).toBe(401)

        const loginRes = await request(app).post("/users/login").send({
            email: "bob@example.com",
            password: "oldPassword123",
        })
        expect(loginRes.status).toBe(200)
        expect(typeof loginRes.body.token).toBe("string")
        expect(loginRes.body.user).toEqual({
            id: createRes.body.id,
            login: "bob",
            email: "bob@example.com",
            type: "common",
        })

        const patchRes = await request(app)
            .patch(`/users/${createRes.body.id}`)
            .set("Authorization", `Bearer ${loginRes.body.token}`)
            .send({ password: "newPassword456" })
        expect(patchRes.status).toBe(200)

        const newLoginRes = await request(app).post("/users/login").send({
            email: "bob@example.com",
            password: "newPassword456",
        })
        expect(newLoginRes.status).toBe(200)
        expect(typeof newLoginRes.body.token).toBe("string")
    })

    it("returns 400 on invalid user ID", async function () {
        const res = await request(app).get("/users/abc")
        expect(res.status).toBe(400)
    })

    it("allows only admin to change user type via PATCH /users/:id", async function () {
        const repo = AppDataSource.getRepository(User)
        const admin = await repo.save(
            repo.create({
                login: "admin_user",
                password: "password123",
                email: "admin@example.com",
                type: "admin",
            }),
        )
        const common = await repo.save(
            repo.create({
                login: "common_user",
                password: "password123",
                email: "common@example.com",
                type: "common",
            }),
        )

        const commonToken = jwt.sign(
            { id: common.id, email: common.email, role: "common" },
            TEST_SECRET,
        )
        const adminToken = jwt.sign(
            { id: admin.id, email: admin.email, role: "admin" },
            TEST_SECRET,
        )

        const selfPromote = await request(app)
            .patch(`/users/${common.id}`)
            .set("Authorization", `Bearer ${commonToken}`)
            .send({ type: "admin" })
        expect(selfPromote.status).toBe(403)

        const adminPromote = await request(app)
            .patch(`/users/${common.id}`)
            .set("Authorization", `Bearer ${adminToken}`)
            .send({ type: "validator" })
        expect(adminPromote.status).toBe(200)
        expect(adminPromote.body.type).toBe("validator")
    })
})
