# Safety and privacy

**What leaves your computer:** nothing. The server listens on 127.0.0.1 only, and the page is not allowed to contact any other address.

**Camera.** It starts only after you press “My camera” and agree. Pictures are studied in memory and never saved. Switching back to the practice page turns the camera off.

**Microphone.** It is on only while the button says “Listening”. Speech is turned into text by your browser on this computer. If your browser can only do that by sending sound to a company, speaking stays off and you type instead. The browser may need a language pack, and asks first.

**Language model.** If Ollama is running on this computer, labels, positions and your words are sent to it at 127.0.0.1. No picture is sent. Without it, everything else still works.

## What a drawing can and cannot do

A drawing can only choose from the actions in `src/core/actions.js`. It cannot contain code, commands, addresses or file names, and neither can spoken words or the language model's answer. Each is checked when it is connected and again each time it runs.

Actions outside the window are separate:

- They are limited to this Mac's volume and mute, and play, next and previous in the Music app.
- Each group is off until you tick it. The tick ends when Replicator stops.
- The server has its own fixed list and does not trust the page. The only thing that varies is a whole number from 0 to 100.

macOS may also ask before letting Replicator control Music. That is a system permission, and you can remove it in System Settings.

## Protection against other web pages

Other sites cannot use the local services. Every request needs a key that is new each time the server starts, requests from other origins are refused, and so are requests that reach the server under any other name.

## Known limits

Someone who can already run programs as you on this computer could do everything Replicator can. Replicator is a controller for harmless things. Do not use it where an accidental or missed press could hurt someone or lose something.
