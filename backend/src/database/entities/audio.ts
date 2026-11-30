import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany } from "typeorm"
import AudioPlaylist from "./audioPlaylist.js"
import User from "./user.js"

@Entity()
export default class Audio {
    @PrimaryGeneratedColumn()
    id!: number

    @Column()
    title!: string

    @Column()
    path!: string

    @Column()
    duration_seconds!: number

    @Column()
    type!: string

    @Column()
    from_url!: string

    @Column()
    creator!: string

    @Column()
    other_details!: string

    @Column()
    message!: string

    @Column()
    status!: string

    @ManyToOne(() => User, { nullable: true })
    user_validator!: User | null

    @ManyToOne(() => User, { nullable: true })
    user_requester!: User | null

    @OneToMany("AudioPlaylist", (audioPlaylist: AudioPlaylist) => audioPlaylist.audio)
    audioPlaylists!: AudioPlaylist[]
}
