import request from "supertest"
import app from "../src/app.js"
import { initializeDatabase, resetDatabase } from "./fixtures.js"

beforeAll(initializeDatabase)

afterEach(resetDatabase)

describe("GET /", function () {
    it("opa mundo", async function () {
        const response = await request(app).get("/")

        expect(response.headers["content-type"]).toMatch(/json/)
        expect(response.status).toEqual(200)
        expect(response.body.message).toEqual("opa mundo")
    })
})
