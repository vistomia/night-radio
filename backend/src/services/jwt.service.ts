import jwt from "jsonwebtoken"
import bcrypt from "bcrypt"
import UserService from "./user.service.js"

const userService = new UserService()

export default class TokenService {
    async getToken(email: string, password: string) {
        const user = await userService.getUserByEmailWithPassword(email)
        if (!user) return null

        const isPasswordValid = await bcrypt.compare(password, user.password)
        if (!isPasswordValid) return null

        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.type ?? "user" },
            process.env.SECRET as string,
        )

        return token
    }

    async verifyToken(token: string) {
        try {
            const decoded = jwt.verify(token, process.env.SECRET as string)
            return decoded
        } catch (e) {
            return null
        }
    }
}
