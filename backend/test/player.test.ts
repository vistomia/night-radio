import PlayerService from "../src/services/player.service.js"

describe("1", function () {
	it("getData", async function () {
		const playerService = new PlayerService()

		playerService.playStart("a")
	}, 20000)
})
