import { Entity, PrimaryGeneratedColumn, Column } from "typeorm"

@Entity()
export default class User {
    @PrimaryGeneratedColumn()
    id!: number

    @Column()
    login!: string

    @Column({ select: false })
    password!: string

    @Column({ unique: true })
    email!: string

    @Column()
    type!: string
}
