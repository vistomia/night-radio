import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from "typeorm"
import Audio from "./audio.js"

@Entity()
export default class PlayoutQueue {
    @PrimaryGeneratedColumn()
    id!: number

    @Column()
    position!: number

    @Column()
    status!: string

    @Column()
    duration_seconds!: number

    @ManyToOne(() => Audio)
    audio!: Audio
}
