import { jest } from "@jest/globals"
import YtdlpService from "../src/services/ytdlp.service.js"

describe("YtdlpService", function () {
    afterEach(() => {
        jest.restoreAllMocks()
    })

    it("extracts metadata safely using argument array", async function () {
        const service = new YtdlpService()
        const runSpy = jest.spyOn(service, "run").mockResolvedValue(
            JSON.stringify({
                id: "HXYNW0ft5o4",
                title: "Rapaz (Xaropinho) - (Áudio)",
                uploader: "Armazém de memes",
                duration: 2,
                duration_string: "2",
                thumbnail: "https://i.ytimg.com/vi/HXYNW0ft5o4/maxresdefault.jpg",
            }),
        )

        const response = await service.getData("https://www.youtube.com/watch?v=HXYNW0ft5o4")

        expect(runSpy).toHaveBeenCalledWith([
            "--dump-json",
            "--no-warnings",
            "--",
            "https://www.youtube.com/watch?v=HXYNW0ft5o4",
        ])
        expect(response).toEqual({
            channel: "Armazém de memes",
            duration: 2,
            duration_string: "2",
            id: "HXYNW0ft5o4",
            thumbnail: "https://i.ytimg.com/vi/HXYNW0ft5o4/maxresdefault.jpg",
            title: "Rapaz (Xaropinho) - (Áudio)",
        })
    })

    it("downloads audio and returns metadata", async function () {
        const service = new YtdlpService()
        const runSpy = jest
            .spyOn(service, "run")
            .mockResolvedValueOnce(
                JSON.stringify({
                    id: "HXYNW0ft5o4",
                    title: "Rapaz (Xaropinho) - (Áudio)",
                    uploader: "Armazém de memes",
                    duration: 2,
                    duration_string: "2",
                    thumbnail: "https://i.ytimg.com/vi/HXYNW0ft5o4/maxresdefault.jpg",
                }),
            )
            .mockResolvedValueOnce("")

        const response = await service.getAudioFromYoutube(
            "https://www.youtube.com/watch?v=HXYNW0ft5o4",
        )

        expect(runSpy).toHaveBeenNthCalledWith(2, [
            "-x",
            "--audio-format",
            "mp3",
            "--no-warnings",
            "--no-progress",
            "-o",
            "./downloads/HXYNW0ft5o4.mp3",
            "--",
            "https://www.youtube.com/watch?v=HXYNW0ft5o4",
        ])
        expect(response).toEqual({
            channel: "Armazém de memes",
            duration: 2,
            duration_string: "2",
            from_url: "https://www.youtube.com/watch?v=HXYNW0ft5o4",
            id: "HXYNW0ft5o4",
            path: "./downloads/HXYNW0ft5o4.mp3",
            thumbnail: "https://i.ytimg.com/vi/HXYNW0ft5o4/maxresdefault.jpg",
            title: "Rapaz (Xaropinho) - (Áudio)",
        })
    })
})
