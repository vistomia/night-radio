import {
    userCreate,
    userCreatePartial,
    userPublic,
    userSchema,
} from "../src/schemas/user.schema.js"
import {
    audioCreate,
    audioPublic,
    audioPut,
    audioUpdate,
    audioUpdatePartial,
} from "../src/schemas/audio.schema.js"
import { playoutQueueSchema, playoutQueueUpdate } from "../src/schemas/playoutQueue.schema.js"
import { playlistCreate, playlistLinkAudio } from "../src/schemas/playlist.schema.js"

describe("user schemas", () => {
    it("accepts valid userCreate", () => {
        const result = userCreate.safeParse({
            login: "victorfarias",
            password: "secretPassword",
            email: "victor@example.com",
        })
        expect(result.success).toBe(true)
    })

    it("rejects invalid email in userCreate", () => {
        const result = userCreate.safeParse({
            login: "victorfarias",
            password: "secretPassword",
            email: "not-an-email",
        })
        expect(result.success).toBe(false)
    })

    it("rejects password shorter than 6 characters", () => {
        expect(
            userCreate.safeParse({
                login: "victorfarias",
                password: "12345",
                email: "victor@example.com",
            }).success,
        ).toBe(false)

        expect(
            userSchema.safeParse({
                login: "victorfarias",
                password: "12345",
            }).success,
        ).toBe(false)

        expect(
            userCreatePartial.safeParse({
                password: "123",
            }).success,
        ).toBe(false)
    })

    it("validates user type enum in userPublic", () => {
        expect(
            userPublic.safeParse({
                id: 1,
                login: "victorfarias",
                email: "victor@example.com",
                type: "common",
            }).success,
        ).toBe(true)

        expect(
            userPublic.safeParse({
                id: 1,
                login: "victorfarias",
                email: "victor@example.com",
                type: "validator",
            }).success,
        ).toBe(true)

        expect(
            userPublic.safeParse({
                id: 1,
                login: "victorfarias",
                email: "victor@example.com",
                type: "admin",
            }).success,
        ).toBe(true)

        expect(
            userPublic.safeParse({
                id: 1,
                login: "victorfarias",
                email: "victor@example.com",
                type: "superuser",
            }).success,
        ).toBe(false)
    })
})

describe("audio schemas", () => {
    it("accepts valid HTTP/HTTPS URL in audioCreate", () => {
        expect(
            audioCreate.safeParse({
                from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
                message: "Toca essa!",
            }).success,
        ).toBe(true)

        expect(
            audioCreate.safeParse({
                from_url: "http://example.com/audio.mp3",
                message: "Pedido",
            }).success,
        ).toBe(true)
    })

    it("rejects invalid or non-HTTP URLs in audioCreate", () => {
        expect(
            audioCreate.safeParse({
                from_url: "not-a-url",
                message: "Toca essa!",
            }).success,
        ).toBe(false)

        expect(
            audioCreate.safeParse({
                from_url: "javascript:alert(1)",
                message: "Toca essa!",
            }).success,
        ).toBe(false)

        expect(
            audioCreate.safeParse({
                from_url: "ftp://example.com/audio.mp3",
                message: "Toca essa!",
            }).success,
        ).toBe(false)
    })

    it("validates audio status enum in audioUpdate and audioUpdatePartial", () => {
        for (const status of ["pending", "active", "rejected", "inactive"]) {
            expect(
                audioUpdate.safeParse({
                    status,
                    other_details: "{}",
                }).success,
            ).toBe(true)
        }

        expect(
            audioUpdate.safeParse({
                status: "invalid_status",
                other_details: "{}",
            }).success,
        ).toBe(false)

        expect(
            audioUpdatePartial.safeParse({
                status: "unknown",
            }).success,
        ).toBe(false)
    })

    it("validates audio type and status enums in audioPublic and audioPut", () => {
        const validAudioPut = {
            title: "Sample Audio",
            path: "/path/to/audio.mp3",
            duration_seconds: 120,
            type: "mp3",
            from_url: "https://example.com/audio.mp3",
            creator: "Carlos",
            other_details: "Sample details",
            message: "Sample message",
            status: "active",
        }

        expect(audioPut.safeParse(validAudioPut).success).toBe(true)
        expect(audioPut.safeParse({ ...validAudioPut, type: "exe" }).success).toBe(false)
        expect(audioPut.safeParse({ ...validAudioPut, status: "done" }).success).toBe(false)
        expect(audioPut.safeParse({ ...validAudioPut, from_url: "invalid" }).success).toBe(false)

        expect(
            audioPublic.safeParse({
                ...validAudioPut,
                id: 1,
                user_validator: null,
                user_requester: 2,
            }).success,
        ).toBe(true)
    })
})

describe("playoutQueue schemas", () => {
    it("validates playoutQueueSchema numeric constraints", () => {
        expect(
            playoutQueueSchema.safeParse({
                audio_id: 1,
                position: 0,
                duration_seconds: 120,
            }).success,
        ).toBe(true)

        expect(
            playoutQueueSchema.safeParse({
                audio_id: 0,
                position: 1,
                duration_seconds: 120,
            }).success,
        ).toBe(false)

        expect(
            playoutQueueSchema.safeParse({
                audio_id: 1,
                position: -1,
                duration_seconds: 120,
            }).success,
        ).toBe(false)
    })

    it("validates playoutQueue status enum in playoutQueueUpdate", () => {
        for (const status of ["not_played", "playing", "played", "skipped"]) {
            expect(playoutQueueUpdate.safeParse({ status }).success).toBe(true)
        }

        expect(playoutQueueUpdate.safeParse({ status: "invalid" }).success).toBe(false)
    })
})

describe("playlist schemas", () => {
    it("validates playlistCreate and playlistLinkAudio", () => {
        expect(
            playlistCreate.safeParse({
                title: "GameNight Hits",
                description: "Melhores músicas",
                photo: null,
            }).success,
        ).toBe(true)

        expect(
            playlistCreate.safeParse({
                title: "",
                description: "Melhores músicas",
                photo: null,
            }).success,
        ).toBe(false)

        expect(playlistLinkAudio.safeParse({ audio_id: 1 }).success).toBe(true)
        expect(playlistLinkAudio.safeParse({ audio_id: -5 }).success).toBe(false)
    })
})
