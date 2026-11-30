import app from "./app.js"
import { AppDataSource } from "./database/data-source.js"

try {
    await AppDataSource.initialize()
} catch (e) {
    console.log(e)
}

app.listen(process.env.PORT, () => {
    console.log("ligou!")
})
