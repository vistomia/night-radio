import type User from "../database/entities/user.js"
import userRepository from "../repositories/user.repository.js"
import { Repository } from "typeorm"
import bcrypt from "bcrypt"

export default class UserService {
    repository: Repository<User> = userRepository

    async getAll(limit?: number, skip?: number) {
        const options: { take?: number; skip?: number } = {}
        if (limit !== undefined) options.take = limit
        if (skip !== undefined) options.skip = skip
        return await this.repository.find(options)
    }

    async getById(id: number) {
        return await this.repository.findOne({
            where: { id: id },
        })
    }

    async getByEmail(email: string) {
        return await this.repository.findOne({
            where: { email: email },
        })
    }

    async getUserByEmailWithPassword(email: string) {
        return await this.repository.findOne({
            where: { email: email },
            select: { id: true, login: true, email: true, password: true, type: true },
        })
    }

    async deleteById(id: number) {
        return await this.repository.delete({ id: id })
    }

    async post(user: User) {
        user.password = await bcrypt.hash(user.password, 10)
        const userDB = await this.repository.save(user)
        const { password, ...userPublic } = userDB
        return userPublic
    }

    async patch(user: User, newUser: Partial<User>) {
        const updateData: Partial<User> = { ...newUser }
        if (typeof updateData.password === "string" && updateData.password.length > 0) {
            updateData.password = await bcrypt.hash(updateData.password, 10)
        }
        this.repository.merge(user, updateData)
        return await this.repository.save(user)
    }
}
