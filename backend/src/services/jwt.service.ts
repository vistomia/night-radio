import jwt from "jsonwebtoken"
import bcrypt from "bcrypt"
import UserService from "./user.service.js"

const userService = new UserService()

export default class TokenService {
    async getToken(email: string, password: string) {
        const SECRET = "testando-nator"

        const user = await userService.getUserByEmailWithPassword(email)
        if (!user) return null

        const isPasswordValid = await bcrypt.compare(password, user.password)
        if (!isPasswordValid) return null

        const token = jwt.sign({ email, role: "user" }, SECRET)

        return token
    }

    async verifyToken(token: string) {
        const SECRET = "testando-nator"

        try {
            const decoded = jwt.verify(token, SECRET)
            return decoded
        } catch (e) {
            return null
        }
    }
}
