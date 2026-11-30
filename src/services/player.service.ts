import { spawn } from "child_process"
import fs from "fs"

export default class PlayerService {
	ffmpeg: string = "ffmpeg"
	outputFolder: string = "./downloads"
	queue: string[] = []

	async playStart(youtube_url: string) {
		try {
			const args = [
				"-re",
				"-f", "concat",
				"-safe", "0",
				"-i", "pipe:0",
				"-c:a", "aac",
				"-b:a", "128k",
				"-f", "hls",
				"-hls_time", "6",
				"-hls_list_size", "5",
				"-hls_flags", "delete_segments",
				"stream.m3u8"
			]
			const ffmpeg = spawn(this.ffmpeg, args)

			const streamAudio = fs.createReadStream("./stream/stream.out")
			
			streamAudio.pipe(ffmpeg.stdin, { end: false })

			streamAudio.on('end', () => {
				this.playStart('./downloads/HXYNW0ft5o4.mp3'); 
			});	''
		} catch (e) {
			console.log(e)
		}
	}
}
