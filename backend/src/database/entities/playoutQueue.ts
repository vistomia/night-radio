import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from "typeorm"
import Audio from "./audio.js"

export enum PlayoutQueueStatus {
    NOT_PLAYED = "not_played",
    PLAYING = "playing",
    PLAYED = "played",
    SKIPPED = "skipped",
}

@Entity()
export default class PlayoutQueue {
    @PrimaryGeneratedColumn()
    id!: number

    @Column()
    position!: number

    @Column({ type: "simple-enum", enum: PlayoutQueueStatus })
    status!: PlayoutQueueStatus

    @Column()
    duration_seconds!: number

    @ManyToOne(() => Audio, { onDelete: "CASCADE" })
    audio!: Audio
}
