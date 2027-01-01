# Custom sounds

Drop a file named after the action in this folder and it replaces the built-in sound on the next build:

- `present.mp3`
- `absent.mp3`
- `suspended.mp3`

To give an action more sounds, add `present-2.mp3`, `present-3.mp3` and so on. Each tap plays a random one of them,
never the same one twice in a row.

`.mp3`, `.wav`, `.ogg` and `.m4a` all work. Aim for 1 to 2 seconds and under 200 KB each.
Only add sounds you have the right to publish.

The volume is set in the files themselves, because iPhones ignore a volume set by a web page. Compared with the
original recordings, present and absent are at 25% and suspended at 40%. The numbered ones are all at 40%. To make a file quieter, for example to half:
`ffmpeg -i loud.mp3 -af volume=0.5 present.mp3`

The files in `iphone/` are the same sounds at half that level, and only iPhones play them. When you add or replace
a sound, do the same in `iphone/`.
