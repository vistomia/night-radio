import { execFile } from "child_process"
import util from "util"

const execFilePromise = util.promisify(execFile)

export default class YtdlpService {
    ytdlp: string = "./yt-dlp"
    outputFolder: string = "./downloads"

    async run(args: string[]): Promise<string> {
        const { stdout } = await execFilePromise(this.ytdlp, args)
        return stdout
    }

    async getAudioFromYoutube(youtube_url: string) {
        const data = await this.getData(youtube_url)
        if (data.duration >= 10000) {
            throw new Error("Duration")
        }
        const outputPath = await this.download(youtube_url, `${this.outputFolder}/${data.id}.mp3`)

        return { ...data, from_url: youtube_url, path: outputPath }
    }

    async getData(youtube_url: string) {
        try {
            const stdout = await this.run(["--dump-json", "--no-warnings", "--", youtube_url])

            const rawData = JSON.parse(stdout)

            return {
                id: rawData.id,
                title: rawData.title,
                channel: rawData.uploader,
                duration: rawData.duration,
                duration_string: rawData.duration_string,
                thumbnail: rawData.thumbnail,
            }
        } catch {
            throw new Error("Cant extract data")
        }
    }

    async download(youtube_url: string, output: string) {
        try {
            await this.run([
                "-x",
                "--audio-format",
                "mp3",
                "--no-warnings",
                "--no-progress",
                "-o",
                output,
                "--",
                youtube_url,
            ])

            return output
        } catch (e) {
            console.error(e)
            throw new Error("Cant download data")
        }
    }
}
